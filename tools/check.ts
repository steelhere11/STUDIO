/**
 * The studio's checks, for a person before a long render or for CI:
 *
 *   npm run check [-- --film hashmrk/pago] [--max-set 0.05] [--skip-render]
 *
 * 1. types: tsc --noEmit
 * 2. framing: every film, 16:9 and 9:16, no picture frame shows more than
 *    --max-set of the set (the owner's ruling: the screen is the picture)
 * 3. motion: every film, 16:9 and 9:16, meets the round-3 motion targets
 *    (`TARGETS` in tools/motion.ts; the owner's note "too much motion")
 * 4. determinism: two frames rendered in two separate sessions must be the
 *    same bytes (small preview renders, so it takes seconds, not minutes)
 *
 * Exits 1 on any failure.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { frameCount, formats, type FormatName } from '../core/film';
import { filmIdsNode, loadFilmNode } from './lib/films';
import { args } from './lib/session';
import { coverageAt } from './coverage';
import { missedTargets, motionStats, TARGETS } from './motion';
import { renderFrames } from './render';

const a = args();
const maxSet = Number(a['max-set'] ?? 0.05);
const ids = a.film ? [a.film] : filmIdsNode();
let failed = 0;
const fail = (msg: string) => {
  failed++;
  console.log(`  ✗ ${msg}`);
};

console.log('types');
const tsc = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'], { encoding: 'utf8' });
if (tsc.status === 0) console.log('  ✓ tsc --noEmit');
else fail(`tsc:\n${tsc.stdout}${tsc.stderr}`);

console.log(`framing (set ≤ ${Math.round(maxSet * 100)}% of every picture frame)`);
for (const id of ids) {
  const film = await loadFilmNode(id);
  for (const format of (film.formats ?? ['16:9', '9:16']) as FormatName[]) {
    const fmt = formats[format];
    let worst = { set: 0, f: 0 };
    for (let f = 0; f < frameCount(film); f++) {
      const t = f / film.fps;
      if (film.lookAt(t).fade > 0.98 || (film.overlayAt?.(t)?.opacity ?? 0) > 0.98) continue;
      const set = 1 - coverageAt(film, t, fmt.width / fmt.height, 24).screen;
      if (set > worst.set) worst = { set, f };
    }
    const line = `${id} ${format}: worst ${(worst.set * 100).toFixed(1)}% at f${worst.f}`;
    if (worst.set <= maxSet) console.log(`  ✓ ${line}`);
    else fail(line);
  }
}

console.log(`motion (mean ≤ ${TARGETS.mean}, re-framing ≤ ${TARGETS.max}, moving ≤ ${TARGETS.moving * 100}%, macro drift ≤ ${TARGETS.macro} frame widths/s)`);
for (const id of ids) {
  const film = await loadFilmNode(id);
  for (const format of (film.formats ?? ['16:9', '9:16']) as FormatName[]) {
    const fmt = formats[format];
    const m = motionStats(film, fmt.width / fmt.height);
    const own = film.motion ? ` (its own targets: ${JSON.stringify(film.motion)})` : '';
    const line = `${id} ${format}${own}: mean ${m.mean.toFixed(2)} · max ${m.max.toFixed(2)} · moving ${(m.moving * 100).toFixed(0)}% · macro ${m.macroMax.toFixed(2)} · ${m.cuts} cuts`;
    const miss = missedTargets(m, film);
    if (!miss.length) console.log(`  ✓ ${line}`);
    else fail(`${line}: ${miss.join('; ')}`);
  }
}

if (a['skip-render'] !== 'true') {
  console.log('determinism (two sessions, same frames, same bytes)');
  for (const id of ids) {
    const film = await loadFilmNode(id);
    const frames = [Math.floor(frameCount(film) * 0.3), Math.floor(frameCount(film) * 0.6)];
    const hashes: string[][] = [];
    for (const run of [0, 1]) {
      const out = join('scratch', 'check', id.replace('/', '-'), String(run));
      rmSync(out, { recursive: true, force: true });
      mkdirSync(out, { recursive: true });
      await renderFrames({ film: id, quality: 'preview', frames, scale: 0.25, out });
      hashes.push(frames.map((f) => createHash('sha1').update(readFileSync(join(out, `${String(f).padStart(5, '0')}.png`))).digest('hex')));
    }
    const same = hashes[0].every((h, i) => h === hashes[1][i]);
    if (same) console.log(`  ✓ ${id} f${frames.join(', f')}: ${hashes[0].map((h) => h.slice(0, 8)).join(' ')}`);
    else fail(`${id}: ${hashes[0].join(' ')} ≠ ${hashes[1].join(' ')}`);
  }
}

console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
process.exit(failed ? 1 : 0);
