/**
 * A project's web kit: every film × format its kit.json lists, encoded for a web page (tools/web.ts: MP4 + WebM under
 * a budget, posters, the loop's seam), and a manifest.json beside them (names, sizes, slots) for whoever places them.
 *
 *   npm run kit -- --kit projects/hashmrk/landing/kit.json [--only escritorio-16x9,pago-4x5]
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { args } from './lib/session';
import { webMedia } from './web';

type KitFilm = { film: string; format: string; name: string; width: number; budget?: number; webmBudget?: number; poster?: number; slot: string; title: string; note: string };
type Kit = { out: string; about: string; films: KitFilm[] };

const a = args();
if (!a.kit) {
  console.error('usage: npm run kit -- --kit projects/<p>/<kit>/kit.json [--only name,name]');
  process.exit(1);
}
const kit = JSON.parse(readFileSync(a.kit, 'utf8')) as Kit;
const only = a.only ? new Set(a.only.split(',')) : null;
const report: Record<string, { seam: number; p90: number; mp4Crf: number; webmCrf: number; wrap: string }> = {};
for (const f of kit.films) {
  if (only && !only.has(f.name)) continue;
  const fmt = f.format.replace(':', 'x');
  if (!existsSync(join('out', f.film, fmt, 'frames'))) {
    console.log(`skip ${f.name}: no frames in out/${f.film}/${fmt}/frames`);
    continue;
  }
  const r = await webMedia({ film: f.film, format: f.format, name: f.name, width: f.width, budgetKb: f.budget, webmBudgetKb: f.webmBudget, poster: f.poster, out: kit.out });
  report[f.name] = { seam: r.seam, p90: r.p90, mp4Crf: r.mp4.crf, webmCrf: r.webm.crf, wrap: r.wrap };
}

// The manifest: every kit film whose files exist.
const kb = (p: string) => Math.round(statSync(p).size / 1024);
const have = new Set(existsSync(kit.out) ? readdirSync(kit.out) : []);
const old = existsSync(join(kit.out, 'manifest.json')) ? (JSON.parse(readFileSync(join(kit.out, 'manifest.json'), 'utf8')) as { films: { base: string; loop?: unknown }[] }) : { films: [] };
const films = kit.films
  .filter((f) => have.has(`${f.name}.mp4`))
  .map((f) => {
    const files = [`${f.name}.mp4`, `${f.name}.webm`, `${f.name}-poster.avif`, `${f.name}-poster.webp`, `${f.name}-poster.jpg`].filter((n) => have.has(n));
    const [w, h] = f.format.split(':').map(Number);
    return {
      base: f.name,
      film: f.film,
      format: f.format,
      aspect: `${w}/${h}`,
      width: f.width,
      height: Math.round((f.width * h) / w / 2) * 2,
      slot: f.slot,
      title: f.title,
      note: f.note,
      files: files.map((n) => ({ name: n, kb: kb(join(kit.out, n)) })),
      loop: report[f.name] ?? old.films.find((x) => x.base === f.name)?.loop ?? null,
    };
  });
writeFileSync(join(kit.out, 'manifest.json'), `${JSON.stringify({ about: kit.about, films }, null, 2)}\n`);
console.log(`manifest → ${join(kit.out, 'manifest.json')} (${films.length} films)`);
