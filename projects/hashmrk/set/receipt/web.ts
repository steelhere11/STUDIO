/**
 * Runs the real web app (flag-manager apps/web, Next.js) for the receipt set: `next dev` on 127.0.0.1:8792 with its
 * Supabase pointed at the set's stub (stub.ts) and dummy keys, Google Fonts answered from the product's own font files
 * (google-fonts-mock.cjs). Nothing in the flag-manager checkout is edited: env vars and CLI flags only. `next dev`
 * writes its usual gitignored output there (apps/web/.next, next-env.d.ts).
 *
 * Why `next dev` and not a production build: a build compiles every route of the app (many minutes, and it would
 * replace any .next build already there); dev compiles the one route on first request (~15-60 s, then cached).
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FLAG_MANAGER_DIR } from './stub.ts';

export const WEB_PORT = 8792;

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Env vars that make `next dev` believe an AI coding agent runs it (next/dist/compiled/@vercel/detect-agent): it then
 * writes an AGENTS.md into apps/web, a new file in the product repo. The set never wants that.
 */
const AGENT_ENV = [
  'AI_AGENT', 'ANTIGRAVITY_AGENT', 'AUGMENT_AGENT', 'CLAUDECODE', 'CLAUDE_CODE', 'CLAUDE_CODE_IS_COWORK', 'CODEX_CI',
  'CODEX_SANDBOX', 'CODEX_THREAD_ID', 'COPILOT_ALLOW_ALL', 'COPILOT_GITHUB_TOKEN', 'COPILOT_MODEL', 'CURSOR_AGENT',
  'CURSOR_EXTENSION_HOST_ROLE', 'CURSOR_TRACE_ID', 'GEMINI_CLI', 'OPENCODE_CLIENT', 'REPL_ID',
];

/** Real services the app would talk to if their keys were set: never on the set (the rate limiter would call Arcjet). */
const SERVICE_ENV = ['ARCJET_KEY', 'RESEND_API_KEY', 'NEXT_PUBLIC_GOOGLE_MAPS_API_KEY', 'SUPABASE_ACCESS_TOKEN'];

export type WebServer = {
  origin: string;
  /** Every line the dev server printed. */
  log: string[];
  close: () => Promise<void>;
};

/** The dev server's environment: the shell's, minus agents and services, plus the set's Supabase and fonts. */
function webEnv(stubOrigin: string, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of [...AGENT_ENV, ...SERVICE_ENV]) delete env[k];
  // Next reads .env* files of apps/web too; there are none in the checkout (only .env.example), and these win anyway.
  Object.assign(env, {
    NEXT_PUBLIC_SUPABASE_URL: stubOrigin,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'film-anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'film-service-role-key',
    NEXT_FONT_GOOGLE_MOCKED_RESPONSES: join(HERE, 'google-fonts-mock.cjs'),
    RECEIPT_SET_FONTS: `${stubOrigin}/__set/fonts`,
    NEXT_TELEMETRY_DISABLED: '1',
    // CI: next dev then skips its start-up security-advisory query (a request to registry.npmjs.org) and the orange
    // «1 Insight» upgrade badge it pins over the page in dev; nothing else on this page changes.
    CI: '1',
    // Never reach out to a proxy for the stub (the dev server fetches the fonts from it while compiling).
    NO_PROXY: [process.env.NO_PROXY, '127.0.0.1', 'localhost'].filter(Boolean).join(','),
    no_proxy: [process.env.no_proxy, '127.0.0.1', 'localhost'].filter(Boolean).join(','),
  });
  // A set's own additions (the desk's shifted server clock: NODE_OPTIONS=--require …/clock.cjs).
  Object.assign(env, extra);
  return env;
}

function killTree(child: ChildProcess) {
  if (child.exitCode !== null || child.pid === undefined) return;
  // next dev forks its server: on Windows only taskkill /T takes the fork down with it.
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', shell: true });
  else child.kill('SIGTERM');
}

/**
 * Starts `next dev` for apps/web and resolves once it says Ready. `RECEIPT_WEB_URL` reuses a dev server you already
 * run yourself (with the same env, see the report) instead of starting one.
 */
export async function startWeb(opts: { stubOrigin: string; port?: number; echo?: boolean; env?: Record<string, string> }): Promise<WebServer> {
  const log: string[] = [];
  if (process.env.RECEIPT_WEB_URL) return { origin: process.env.RECEIPT_WEB_URL.replace(/\/$/, ''), log, close: async () => {} };

  const port = opts.port ?? WEB_PORT;
  const app = join(FLAG_MANAGER_DIR, 'apps', 'web');
  if (!existsSync(join(app, 'package.json'))) throw new Error(`No flag-manager checkout at ${FLAG_MANAGER_DIR} (set FLAG_MANAGER_DIR).`);
  let nextBin: string;
  try {
    nextBin = createRequire(join(app, 'package.json')).resolve('next/dist/bin/next');
  } catch {
    throw new Error(`next is not installed for ${app}: run npm install in ${FLAG_MANAGER_DIR} first.`);
  }
  const origin = `http://127.0.0.1:${port}`;
  if (await fetch(origin, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false)) {
    throw new Error(`Something already answers on ${origin}. Stop it, or set RECEIPT_WEB_URL=${origin} to use it as the set's web app.`);
  }

  // Node itself runs Next's CLI: no npx, no shell, the same on Windows.
  const child = spawn(process.execPath, [nextBin, 'dev', '--port', String(port), '--hostname', '127.0.0.1'], {
    cwd: app,
    env: webEnv(opts.stubOrigin, opts.env),
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const onExit = () => killTree(child);
  process.once('exit', onExit);

  const ready = new Promise<void>((ok, fail) => {
    const take = (chunk: Buffer) => {
      for (const line of chunk.toString('utf8').split(/\r?\n/)) {
        if (!line.trim()) continue;
        log.push(line);
        if (opts.echo) console.log(`[web] ${line}`);
        if (/Ready in/.test(line)) ok();
      }
    };
    child.stdout?.on('data', take);
    child.stderr?.on('data', take);
    child.once('exit', (code) => fail(new Error(`next dev exited (${code}) before it was ready:\n${log.slice(-20).join('\n')}`)));
  });
  await ready;
  return {
    origin,
    log,
    close: async () => {
      process.removeListener('exit', onExit);
      if (child.exitCode !== null) return;
      const gone = new Promise<void>((done) => child.once('exit', () => done()));
      killTree(child);
      await Promise.race([gone, new Promise((done) => setTimeout(done, 5000))]);
    },
  };
}

/**
 * Asks the page once from Node (the first request compiles the route; minutes on a busy machine), so the browser then
 * opens a compiled page. Throws with the dev server's last lines when it does not answer 200.
 */
export async function warmPage(web: WebServer, path: string, timeoutMs = 600_000): Promise<{ ms: number; status: number }> {
  const t0 = Date.now();
  const res = await fetch(`${web.origin}${path}`, { signal: AbortSignal.timeout(timeoutMs) });
  await res.text();
  if (res.status !== 200) throw new Error(`GET ${path} answered ${res.status}:\n${web.log.slice(-40).join('\n')}`);
  return { ms: Date.now() - t0, status: res.status };
}

export const FLAG_MANAGER_WEB = resolve(FLAG_MANAGER_DIR, 'apps', 'web');
