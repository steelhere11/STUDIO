/**
 * What the frame sees, measured without rendering: for each film frame, the
 * share of the picture that is screen, bezel (the glass border around the
 * display), the phone's side, and the surface it lies on. The owner's ruling
 * (2026-12-04): the screen is the picture; the set is glimpsed at most.
 *
 *   npm run coverage -- --film hashmrk/pago [--format 16:9] [--every 0.25] [--grid 64]
 *
 * Prints a row per sample (with a bar), then the film's totals: mean screen
 * share and how many frames show more than a sliver of the set.
 */
import { formats, frameAt, frameCount, type Film, type FormatName } from '../core/film';
import { coverage, type Coverage } from '../engine/framing';
import { loadFilmNode } from './lib/films';
import { args } from './lib/session';

export type { Coverage };

/** Share of the frame (0–1 each) at film time t. */
export const coverageAt = (film: Film, t: number, aspect: number, grid = 48): Coverage => coverage(film.screen, film.shotAt(t, aspect), aspect, grid);

/** «scr 97 · set 3» for labels: the screen's share and everything else (bezel + side + surface), in %. */
export const coverageLabel = (c: Coverage) => `scr ${Math.round(c.screen * 100)} · set ${Math.round((1 - c.screen) * 100)}`;

if (process.argv[1]?.endsWith('coverage.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run coverage -- --film <project/film> [--format 16:9] [--every 0.25] [--grid 64]');
    process.exit(1);
  }
  const film = await loadFilmNode(a.film);
  const format = (a.format ?? '16:9') as FormatName;
  const fmt = formats[format];
  const aspect = fmt.width / fmt.height;
  const grid = Number(a.grid ?? 48);
  const every = Number(a.every ?? 0.25);
  const markers = [...film.markers].sort((x, y) => x.t - y.t);
  const pct = (x: number) => `${(x * 100).toFixed(0).padStart(3)}%`;
  console.log(`${film.id} · ${format} · share of the frame (screen / bezel / side / surface)`);
  for (let t = 0; t < film.duration - 1e-6; t += every) {
    const c = coverageAt(film, t, aspect, grid);
    const m = markers.filter((x) => x.t <= t + 1e-6).pop();
    const bar = '█'.repeat(Math.round(c.screen * 20)).padEnd(20, '·');
    const fade = film.lookAt(t).fade;
    console.log(`${t.toFixed(2).padStart(6)}s  ${bar} ${pct(c.screen)}  ${pct(c.bezel)} ${pct(c.side)} ${pct(c.surface)}  ${fade > 0.98 ? '(black)' : ''} ${m?.label ?? ''}`);
  }
  // Totals over every frame that is not faded out: the set's share, and frames where it is more than a sliver.
  let n = 0;
  let screen = 0;
  let over5 = 0;
  let over15 = 0;
  let worst = { t: 0, set: 0 };
  for (let f = 0; f < frameCount(film); f++) {
    const t = f / film.fps;
    if (film.lookAt(t).fade > 0.98 || (film.overlayAt?.(t)?.opacity ?? 0) > 0.98) continue;
    const c = coverageAt(film, t, aspect, Math.min(grid, 32));
    const set = 1 - c.screen;
    n++;
    screen += c.screen;
    if (set > 0.05) over5++;
    if (set > 0.15) over15++;
    if (set > worst.set) worst = { t, set };
  }
  console.log(
    `\n${n} picture frames · mean screen ${pct(screen / n)} · set > 5%: ${over5} frames (${((over5 / film.fps)).toFixed(1)} s) · set > 15%: ${over15} frames · worst ${pct(worst.set)} at ${worst.t.toFixed(2)}s (f${frameAt(film, worst.t)})`,
  );
}
