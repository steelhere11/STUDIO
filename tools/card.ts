/**
 * Render an HTML card (title, end card) to a transparent PNG at a format's size.
 *
 *   npm run card -- --html projects/hashmrk/cards/end.html --out out/hashmrk/pago/cards/end.png [--format 16:9] [--query "line=…"]
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

import { formats, type FormatName } from '../core/film';
import { args } from './lib/session';

export async function renderCard(html: string, out: string, format: FormatName = '16:9', query = '') {
  const { width, height } = formats[format];
  const vite = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', server: { port: 0, strictPort: false } });
  await vite.listen();
  const base = (vite.resolvedUrls?.local[0] ?? '').replace(/\/$/, '');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.goto(`${base}/${html}${query ? `?${query}` : ''}`);
    await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
    mkdirSync(dirname(out), { recursive: true });
    await page.screenshot({ path: out, omitBackground: true });
    console.log(`card ${out} (${width}×${height})`);
  } finally {
    await browser.close();
    await vite.close();
  }
}

if (process.argv[1]?.endsWith('card.ts')) {
  const a = args();
  if (!a.html || !a.out) {
    console.error('usage: npm run card -- --html <file.html> --out <file.png> [--format 16:9] [--query "k=v"]');
    process.exit(1);
  }
  renderCard(a.html, a.out, (a.format ?? '16:9') as FormatName, a.query ?? '').catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
