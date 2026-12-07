/**
 * One look at a desk page with serve.ts and dev.ts running: the page at 1440 x 900 (night), a screenshot, and every
 * request the stub saw (refused ones first). Temporary, while the fixtures are written.
 *   npx tsx projects/hashmrk/set/desk/discover.ts [/dashboard/team/<id>/…] [--out name]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { DESK, sessionCookies } from './fixtures.ts';

const STUB = 'http://127.0.0.1:8791';
const WEB = 'http://127.0.0.1:8792';
const args = process.argv.slice(2);
const path = args.find((a) => a.startsWith('/')) ?? `/dashboard/team/${DESK.team.id}`;
const outName = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'discover';
mkdirSync('scratch/desk', { recursive: true });
await fetch(`${STUB}/__set/reset`, { method: 'POST' });
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'es-MX', timezoneId: 'America/Mexico_City', colorScheme: 'dark' });
  await ctx.addCookies(sessionCookies(STUB).map((c) => ({ ...c, url: WEB })));
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text().slice(0, 400)));
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 400)));
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  const t0 = Date.now();
  const res = await page.goto(WEB + path, { waitUntil: 'load', timeout: 600_000 });
  console.log('status', res?.status(), 'url', page.url(), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `scratch/desk/${outName}.png` });
} finally {
  await browser.close();
}
const hits = (await (await fetch(`${STUB}/__set/hits`)).json()) as { method: string; path: string; status: number; answered: boolean; body: string | null; from: string }[];
const seen = new Map<string, number>();
for (const h of hits.filter((x) => !x.path.startsWith('/__set'))) {
  const k = `${h.answered ? h.status : 'REFUSED'} ${h.from} ${h.method} ${h.path}${h.body ? '  ' + h.body.slice(0, 400) : ''}`;
  seen.set(k, (seen.get(k) ?? 0) + 1);
}
const lines = [...seen].sort((a, b) => Number(b[0].startsWith('REFUSED')) - Number(a[0].startsWith('REFUSED')));
for (const [k, n] of lines) console.log(`${n}x ${k}`);
