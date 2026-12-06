/**
 * Render an HTML card (title, end card) to a transparent PNG at a format's size.
 *
 *   npm run card -- --film hashmrk/pago [--format 16:9|all]      the film's own card, with its saved words
 *   npm run card -- --html projects/hashmrk/cards/end.html --out out/hashmrk/pago/cards/end.png [--format 16:9] [--query "line=…"]
 *
 * With --film, the card's page, output and words come from the film (its
 * `card`, with the studio's edits applied): 16:9 and 9:16 unless --format says.
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

import { formats, type FormatName } from '../core/film';
import { loadFilmNode } from './lib/films';
import { args } from './lib/session';

export async function renderCard(html: string, out: string, format: FormatName = '16:9', query = '') {
  return renderCards(html, [{ out, format, query }]);
}

/** Several cards from one page, one dev server and one browser. */
export async function renderCards(html: string, jobs: { out: string; format: FormatName; query?: string }[]) {
  const vite = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', server: { port: 0, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const base = (vite.resolvedUrls?.local[0] ?? '').replace(/\/$/, '');
  const browser = await chromium.launch();
  try {
    for (const j of jobs) {
      const { width, height } = formats[j.format];
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      await page.goto(`${base}/${html}${j.query ? `?${j.query}` : ''}`);
      await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
      mkdirSync(dirname(j.out), { recursive: true });
      await page.screenshot({ path: j.out, omitBackground: true });
      await page.close();
      console.log(`card ${j.out} (${width}×${height})`);
    }
  } finally {
    await browser.close();
    await vite.close();
  }
}

/** The film's own card in the formats asked (default 16:9 and 9:16), with its words as saved. */
export async function renderFilmCards(id: string, format?: string) {
  const film = await loadFilmNode(id);
  if (!film.card) throw new Error(`${id} has no card`);
  const list = (format && format !== 'all' ? [format] : format === 'all' ? ['16:9', '9:16', '1:1', '4:5'] : ['16:9', '9:16']) as FormatName[];
  const query = new URLSearchParams(film.card.query ?? {}).toString();
  await renderCards(
    film.card.html,
    list.map((f) => ({ format: f, query, out: film.card!.out.replace('{aspect}', f.replace(':', 'x')) })),
  );
}

if (process.argv[1]?.endsWith('card.ts')) {
  const a = args();
  const run = a.film
    ? renderFilmCards(a.film, a.format)
    : a.html && a.out
      ? renderCard(a.html, a.out, (a.format ?? '16:9') as FormatName, a.query ?? '')
      : (console.error('usage: npm run card -- --film <project/film> [--format 16:9|all]  |  --html <file.html> --out <file.png> [--format 16:9] [--query "k=v"]'), process.exit(1));
  run.catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
