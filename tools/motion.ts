/**
 * How much the camera moves the picture, measured without rendering: for each
 * frame, nine points of the screen seen at the frame's lattice are projected
 * one frame later, and their mean travel is reported as a share of the
 * frame's width per second. The owner found round 2's 16:9 cut "too much
 * motion" (2026-12-06): this is the number to bring down.
 *
 *   npm run motion -- --film hashmrk/pago [--format 16:9] [--every 0.5]
 *
 * Prints a row per sample (with a bar), then: mean and 90th percentile speed,
 * the share of picture time the camera is visibly moving (> 4% of the frame
 * width per second), the number of separate moves and of cuts. A cut is a
 * frame whose picture jumps more than a quarter of the frame (> 6 frame widths
 * per second): it is counted apart and left out of the speeds (a cut is not
 * motion, it is an edit).
 *
 * The round-3 targets (owner, 2026-12-06: "too much motion") are `TARGETS`;
 * `npm run check` fails a film that misses them in 16:9 or 9:16.
 */
import { formats, type FormatName } from '../core/film';
import { CUT, imageSpeed, isCut, missedTargets, motionStats, TARGETS, targetsOf } from '../engine/motion';
import { loadFilmNode } from './lib/films';
import { args } from './lib/session';

export { CUT, imageSpeed, isCut, missedTargets, motionStats, TARGETS };

if (process.argv[1]?.endsWith('motion.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run motion -- --film <project/film> [--format 16:9] [--every 0.5]');
    process.exit(1);
  }
  const film = await loadFilmNode(a.film);
  const format = (a.format ?? '16:9') as FormatName;
  const fmt = formats[format];
  const aspect = fmt.width / fmt.height;
  const every = Number(a.every ?? 0.5);
  const markers = [...film.markers].sort((x, y) => x.t - y.t);
  const visible = (t: number) => film.lookAt(t).fade < 0.98 && (film.overlayAt?.(t)?.opacity ?? 0) < 0.98;
  console.log(`${film.id} · ${format} · image speed (frame widths per second)`);
  for (let t = 0; t < film.duration - 1e-6; t += every) {
    if (!visible(t)) continue;
    const s = imageSpeed(film, t, aspect);
    const m = markers.filter((x) => x.t <= t + 1e-6).pop();
    const bar = isCut(film, t, aspect, s) ? 'cut'.padEnd(40, ' ') : '█'.repeat(Math.min(40, Math.round(s * 40))).padEnd(40, '·');
    console.log(`${t.toFixed(2).padStart(6)}s  ${bar} ${s.toFixed(3)}  ${m?.label ?? ''}`);
  }
  const m = motionStats(film, aspect);
  console.log(
    `\n${m.frames} picture frames · mean ${m.mean.toFixed(3)} · p90 ${m.p90.toFixed(3)} · max ${m.max.toFixed(3)} at ${m.maxAt.toFixed(2)} s · macro ${m.macroMax.toFixed(3)} · moving ${(m.moving * 100).toFixed(0)}% of the time · ${m.moves} moves · ${m.cuts} cuts`,
  );
  const miss = missedTargets(m, film);
  const T = targetsOf(film);
  console.log(miss.length ? `targets missed: ${miss.join('; ')}` : `targets met (mean ≤ ${T.mean}, max ≤ ${T.max}, moving ≤ ${T.moving * 100}%, macro ≤ ${T.macro})${film.motion ? ' (the film\'s own targets)' : ''}`);
}
