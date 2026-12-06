/**
 * A contact sheet for review: one still per marker (or every N seconds),
 * labelled with time and marker, tiled into one PNG. The quickest way for a
 * person or an agent to look at a whole film.
 *
 *   npm run sheet -- --film hashmrk/pago [--every 1] [--quality preview] [--format 16:9] [--offset 0.4]
 */
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { formats, frameAt, type FormatName } from '../core/film';
import { coverageAt } from './coverage';
import { loadFilmNode } from './lib/films';
import { args, ffmpeg } from './lib/session';
import { renderFrames } from './render';

const a = args();
if (!a.film) {
  console.error('usage: npm run sheet -- --film <project/film> [--every seconds] [--offset s] [--quality preview] [--format 16:9]');
  process.exit(1);
}
const film = await loadFilmNode(a.film);
const format = (a.format ?? '16:9') as FormatName;
const offset = Number(a.offset ?? 0.4);
const times = a.every
  ? Array.from({ length: Math.floor(film.duration / Number(a.every)) }, (_, i) => i * Number(a.every) + offset)
  : film.markers.map((m) => Math.min(film.duration - 0.05, m.t + offset));
const frames = [...new Set(times.map((t) => frameAt(film, t)))];
const dir = join('scratch', 'sheet', `${a.film.replace('/', '-')}-${format.replace(':', 'x')}`);
mkdirSync(dir, { recursive: true });
await renderFrames({ film: a.film, format, quality: a.quality ?? 'preview', frames, scale: 0.5, out: dir });

const cols = 3;
const fmt = formats[format];
const w = Math.round(fmt.width / 2 / 2) * 2;
const h = Math.round(fmt.height / 2 / 2) * 2;
const font = resolve('studio/fonts/JetBrainsMono-Medium.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
const inputs = frames.flatMap((f) => ['-i', join(dir, `${String(f).padStart(5, '0')}.png`)]);
const label = (f: number) => {
  const t = f / film.fps;
  const m = [...film.markers].sort((x, y) => x.t - y.t).filter((x) => x.t <= t + 1e-6).pop();
  // The screen's share of the frame (the owner wants the set, surface and phone edge, rarely seen).
  const scr = Math.round(coverageAt(film, t, fmt.width / fmt.height, 32).screen * 100);
  return `${t.toFixed(2)}s  f${f}  ${m?.label ?? ''}  screen ${scr}`.replace(/:/g, '\\:').replace(/'/g, '');
};
const pads = frames.map((f, i) => `[${i}]scale=${w}:${h},drawtext=fontfile='${font}':text='${label(f)}':x=14:y=14:fontsize=18:fontcolor=white@0.9:box=1:boxcolor=black@0.55:boxborderw=6[v${i}]`);
const rows = Math.ceil(frames.length / cols);
const blanks: string[] = [];
for (let i = frames.length; i < rows * cols; i++) blanks.push(`color=c=black:s=${w}x${h}:d=1[v${i}]`);
const layout = Array.from({ length: rows * cols }, (_, i) => `${(i % cols) * w}_${Math.floor(i / cols) * h}`).join('|');
const out = join('scratch', `${a.film.replace('/', '-')}-${format.replace(':', 'x')}-sheet.png`);
await ffmpeg([
  '-y',
  ...inputs,
  '-filter_complex',
  `${[...pads, ...blanks].join(';')};${Array.from({ length: rows * cols }, (_, i) => `[v${i}]`).join('')}xstack=inputs=${rows * cols}:layout=${layout}`,
  '-frames:v',
  '1',
  out,
]);
console.log(`sheet → ${out}`);
