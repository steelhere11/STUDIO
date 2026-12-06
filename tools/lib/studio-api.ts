/**
 * The studio's server side: a Vite plugin on the dev server that the studio
 * (and the headless render page) talks to.
 *
 *   GET  /__studio/edits?film=<id>        the film's edits.json ({} if none)
 *   PUT  /__studio/edits?film=<id>        save it (the studio's Save)
 *   GET  /__studio/jobs                   render jobs started from the studio
 *   POST /__studio/jobs                   start one: { kind, film, format? }
 *   GET  /__studio/jobs/<n>               one job with its whole log
 *   POST /__studio/jobs/<n>/stop          stop it
 *   GET  /__studio/files?film=<id>        what the film has delivered (out/<id>/deliver)
 *
 * Only films under projects/ are touched, and only their edits.json is ever
 * written; jobs run this repo's own npm scripts.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import type { Plugin } from 'vite';

import { filmDir } from './films';
import { JOB_KINDS, jobSteps, type JobKind } from './jobs';

interface Job {
  id: number;
  kind: JobKind;
  film: string;
  format: string;
  label: string;
  status: 'running' | 'done' | 'failed' | 'stopped';
  started: number;
  ended?: number;
  step: string;
  log: string[];
  progress?: { done: number; total: number };
  proc?: ChildProcess;
}

const jobs: Job[] = [];
let nextId = 1;

const send = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
};

const readBody = (req: IncomingMessage) =>
  new Promise<string>((ok, fail) => {
    let s = '';
    req.on('data', (d) => {
      s += d;
      if (s.length > 2_000_000) fail(new Error('too large'));
    });
    req.on('end', () => ok(s));
    req.on('error', fail);
  });

const publicJob = (j: Job, full = false) => ({
  id: j.id,
  kind: j.kind,
  film: j.film,
  format: j.format,
  label: j.label,
  status: j.status,
  started: j.started,
  ended: j.ended,
  step: j.step,
  progress: j.progress,
  log: full ? j.log : j.log.slice(-6),
});

function runJob(job: Job, steps: { label: string; args: string[] }[]) {
  const next = (i: number) => {
    if (job.status !== 'running') return;
    if (i >= steps.length) {
      job.status = 'done';
      job.ended = Date.now();
      job.step = 'done';
      return;
    }
    const step = steps[i];
    job.step = step.label;
    job.progress = undefined;
    job.log.push(`$ npm run ${step.args.join(' ')}`);
    // npm on Windows is npm.cmd; shell: true finds it there and runs the same on Linux and macOS.
    const p = spawn('npm', ['run', ...step.args], { shell: process.platform === 'win32', env: process.env });
    job.proc = p;
    const onLine = (chunk: Buffer) => {
      for (const raw of chunk.toString().split(/\r?\n|\r/)) {
        const line = raw.trimEnd();
        if (!line) continue;
        job.log.push(line);
        // tools/render prints "frame 119 (120/444) · …": show it as progress.
        const m = /\((\d+)\/(\d+)\)/.exec(line);
        if (m && /frame/i.test(line)) job.progress = { done: Number(m[1]), total: Number(m[2]) };
      }
      if (job.log.length > 4000) job.log.splice(0, job.log.length - 4000);
    };
    p.stdout?.on('data', onLine);
    p.stderr?.on('data', onLine);
    p.on('close', (code) => {
      job.proc = undefined;
      if (job.status !== 'running') return;
      if (code === 0) next(i + 1);
      else {
        job.status = 'failed';
        job.ended = Date.now();
        job.log.push(`(exit ${code})`);
      }
    });
  };
  next(0);
}

function filesOf(film: string) {
  const dir = join('out', film, 'deliver');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.(mp4|webm|jpg|png|wav)$/i.test(f))
    .map((f) => {
      const st = statSync(join(dir, f));
      return { name: f, url: `/${dir.replace(/\\/g, '/')}/${f}`, bytes: st.size, modified: st.mtimeMs };
    })
    .sort((a, b) => b.modified - a.modified);
}

export function studioApi(): Plugin {
  return {
    name: 'studio-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, nextMw) => {
        const url = new URL(req.url ?? '/', 'http://x');
        if (!url.pathname.startsWith('/__studio/')) return nextMw();
        try {
          const film = url.searchParams.get('film') ?? '';
          if (url.pathname === '/__studio/edits') {
            const dir = filmDir(film);
            if (!existsSync(join(dir, 'film.ts'))) return send(res, 404, { error: `no film ${film}` });
            const file = join(dir, 'edits.json');
            if (req.method === 'GET') return send(res, 200, existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {});
            if (req.method === 'PUT') {
              const body = JSON.parse(await readBody(req));
              if (!body || typeof body !== 'object' || Array.isArray(body)) return send(res, 400, { error: 'edits must be an object' });
              writeFileSync(file, `${JSON.stringify(body, null, 2)}\n`);
              return send(res, 200, { saved: file.replace(/\\/g, '/') });
            }
          }
          if (url.pathname === '/__studio/files') return send(res, 200, filesOf(film && filmDir(film) ? film : ''));
          if (url.pathname === '/__studio/jobs' && req.method === 'GET') return send(res, 200, { kinds: JOB_KINDS, jobs: jobs.map((j) => publicJob(j)).reverse() });
          if (url.pathname === '/__studio/jobs' && req.method === 'POST') {
            const b = JSON.parse(await readBody(req)) as { kind: JobKind; film: string; format?: string };
            filmDir(b.film);
            const kind = JOB_KINDS.find((k) => k.kind === b.kind);
            if (!kind) return send(res, 400, { error: `unknown job ${b.kind}` });
            if (jobs.some((j) => j.status === 'running')) return send(res, 409, { error: 'a job is already running: wait for it or stop it' });
            const format = b.format ?? '16:9';
            const job: Job = { id: nextId++, kind: b.kind, film: b.film, format, label: kind.label, status: 'running', started: Date.now(), step: 'starting', log: [] };
            jobs.push(job);
            mkdirSync(join('out', b.film), { recursive: true });
            runJob(job, jobSteps(b.kind, b.film, format));
            return send(res, 200, publicJob(job));
          }
          const m = /^\/__studio\/jobs\/(\d+)(\/stop)?$/.exec(url.pathname);
          if (m) {
            const job = jobs.find((j) => j.id === Number(m[1]));
            if (!job) return send(res, 404, { error: 'no such job' });
            if (m[2] && req.method === 'POST') {
              if (job.status === 'running') {
                job.status = 'stopped';
                job.ended = Date.now();
                job.proc?.kill();
              }
            }
            return send(res, 200, publicJob(job, true));
          }
          return send(res, 404, { error: 'unknown studio route' });
        } catch (err) {
          return send(res, 400, { error: String((err as Error)?.message ?? err) });
        }
      });
    },
  };
}
