/**
 * Capture a film's UI from the real product, one PNG per film frame of UI
 * time, under a frozen clock stepped by this loop.
 *
 *   npm run capture -- --film hashmrk/pago [--to 4.5] [--every 1]
 *
 * The film's folder supplies `capture.ts` (how to open the product on the set
 * and how to perform each cue); this loop owns time: for every frame it runs
 * the cues that fall due at their exact instants, advances the clock to the
 * frame, screenshots, and deduplicates identical frames by hash. It writes
 * out/<film>/ui/{manifest.json, f00000.png…} and the film's layout.json (the
 * boxes of named elements, in screen points, for aiming the camera).
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright';

import { frameCount, type Cue, type Film } from '../core/film';
import { loadFilmNode } from './lib/films';
import { makeProxies } from './proxies';
import { args, fmtTime } from './lib/session';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a film's capture.ts provides. */
export interface CaptureScript {
  /** Open the product on the set at UI time 0, clock frozen. */
  open(browser: Browser, film: Film): Promise<CaptureSession>;
}

export interface CaptureSession {
  page: Page;
  /** Advance the product's clock by ms (and let it settle its network). */
  advance(ms: number): Promise<void>;
  /** Perform one cue (tap, key) at the current instant. */
  perform(cue: Cue): Promise<void>;
  /** Named element boxes (screen points) worth recording at this instant, e.g. for camera targets. */
  probe?(): Promise<Record<string, Rect | null>>;
  /** Screenshot the screen as PNG bytes. */
  shoot(): Promise<Buffer>;
  close(): Promise<void>;
}

export async function capture(id: string, opts: { to?: number } = {}) {
  const film = await loadFilmNode(id);
  const [project, name] = id.split('/');
  const filmDir = resolve(join('projects', project, 'films', name));
  const script = ((await import(pathToFileURL(join(filmDir, 'capture.ts')).href)) as { default: CaptureScript }).default;
  const out = resolve(film.uiDir);
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (f.endsWith('.png')) rmSync(join(out, f));
  rmSync(join(out, 'proxy'), { recursive: true, force: true });

  const browser = await chromium.launch();
  const session = await script.open(browser, film);
  const total = opts.to ? Math.min(frameCount(film), Math.round(opts.to * film.fps)) : frameCount(film);
  const cues = [...film.cues].filter((c) => c.kind === 'tap' || c.kind === 'key').sort((a, b) => a.t - b.t);
  const files: string[] = [];
  const seen = new Map<string, string>();
  const layout: Record<string, Rect & { t: number }> = {};
  let clock = 0; // UI ms run since time 0
  let next = 0;
  const t0 = Date.now();

  const recordLayout = async (t: number, cue?: Cue) => {
    if (!session.probe) return;
    // `name` is where an element was first seen; `name.rest` where it was last seen (a sheet that rises comes to
    // rest); `name@<cue target>` where it was just before that cue (a sheet at rest before a tap closes it).
    const tag = cue?.target ? cue.target.split('@')[0] : null;
    for (const [k, r] of Object.entries(await session.probe())) {
      if (!r) continue;
      const rec = { ...r, t: Math.round(t * 1000) / 1000 };
      if (!layout[k]) layout[k] = rec;
      layout[`${k}.rest`] = rec;
      if (tag && cue?.kind === 'tap') layout[`${k}@${tag}`] = rec;
    }
  };

  try {
    await recordLayout(0);
    for (let i = 0; i < total; i++) {
      const target = Math.round((i / film.fps) * 1000);
      while (next < cues.length && Math.round(cues[next].t * 1000) <= target) {
        const cue = cues[next++];
        const at = Math.round(cue.t * 1000);
        if (at > clock) {
          await session.advance(at - clock);
          clock = at;
        }
        await recordLayout(cue.t, cue);
        await session.perform(cue);
      }
      if (target > clock) {
        await session.advance(target - clock);
        clock = target;
      }
      const png = await session.shoot();
      const hash = createHash('sha1').update(png).digest('hex');
      let file = seen.get(hash);
      if (!file) {
        file = `f${String(i).padStart(5, '0')}.png`;
        writeFileSync(join(out, file), png);
        seen.set(hash, file);
      }
      files.push(file);
      if (i % 12 === 0 || i === total - 1) await recordLayout(i / film.fps);
      const el = (Date.now() - t0) / 1000;
      if (process.stdout.isTTY) process.stdout.write(`\r  ui frame ${i + 1}/${total} · ${seen.size} unique · ${fmtTime(el)} elapsed   `);
      else if ((i + 1) % 48 === 0 || i === total - 1) console.log(`  ui frame ${i + 1}/${total} · ${seen.size} unique · ${fmtTime(el)} elapsed`);
    }
    process.stdout.write('\n');
  } finally {
    await session.close();
    await browser.close();
  }

  const { width, height, scale } = film.screen;
  writeFileSync(join(out, 'manifest.json'), JSON.stringify({ fps: film.fps, width, height, scale, frames: files }, null, 1));
  writeFileSync(join(filmDir, 'layout.json'), `${JSON.stringify(layout, null, 2)}\n`);
  console.log(`capture ${id}: ${files.length} frames, ${seen.size} unique → ${film.uiDir}; layout → projects/${project}/films/${name}/layout.json`);
  console.log(`  ${await makeProxies(film.uiDir)} playback proxies → ${film.uiDir}/proxy`);
}

if (process.argv[1]?.endsWith('capture.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run capture -- --film <project/film> [--to seconds]');
    process.exit(1);
  }
  capture(a.film, { to: a.to ? Number(a.to) : undefined }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
