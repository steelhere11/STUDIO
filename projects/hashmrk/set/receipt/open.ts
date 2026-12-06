/**
 * The receipt set: the page the FAMILY opens after the coach registers a payment (flag-manager apps/web
 * `/receipts/[token]`, the public receipt link), on the made-up receipt of «Registrar un pago» (R-0113, Sofía Ramírez,
 * $850.00 by Transferencia for «Cuota de septiembre», miércoles 14 oct), on the phone at night, the clock frozen.
 *
 *   npx tsx projects/hashmrk/set/receipt/open.ts            # -> scratch/receipt/receipt-top.png, receipt-full.png
 *   npx tsx projects/hashmrk/set/receipt/open.ts --keep     # same, then leave the stub and the web app running
 *   npx tsx projects/hashmrk/set/receipt/open.ts --echo     # print the dev server's output as it goes
 *
 * How it runs (the page reads its data on the server, where Playwright cannot route):
 * 1. stub.ts: a fake Supabase on http://127.0.0.1:8791 answering the page's PostgREST calls from fixtures.ts (derived
 *    from the native set's DEMO), refusing and logging anything else.
 * 2. web.ts: `next dev` of apps/web on http://127.0.0.1:8792 with NEXT_PUBLIC_SUPABASE_URL = the stub, dummy keys,
 *    Google Fonts answered from the product's own font files. Nothing in flag-manager is edited.
 * 3. Here: Chromium as the phone (393 x 852, DPR 3, es-MX, Mexico City, dark, the night theme pinned), every request
 *    that is not the web app's own origin aborted and logged, Playwright's clock installed AND paused before the page
 *    loads (only `run` moves it), then settled and photographed.
 *
 * Exit code 1 when the stub refused a request, the browser tried another host, or the page logged an error.
 * FLAG_MANAGER_DIR (default ../flag-manager) points at the product checkout; RECEIPT_WEB_URL reuses a running web app.
 */
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page, type Request } from 'playwright';

import { PHONE } from '../open.ts';
import { SCENE } from './fixtures.ts';
import { startStub, type Stub } from './stub.ts';
import { startWeb, warmPage, type WebServer } from './web.ts';

/** The receipt's link, as the coach's «Copiar enlace» shares it (the token is the native set's: film0013token). */
export const RECEIPT_PATH = `/receipts/${SCENE.token}`;

/**
 * The frozen clock: a minute after the receipt was issued (created_at 2026-10-15T00:31Z = 18:31 on Wednesday 14 Oct
 * in Mexico City), i.e. the family opens the link right after the coach records the payment. The page prints no
 * "now" (its dates are the payment's), so this only fixes timers and Date for repeatability.
 */
export const RECEIPT_NOW = Date.parse(SCENE.publicReceipt.receipt.created_at) + 60_000;

/** next-themes' storage key (root layout: ThemeProvider attribute="class" defaultTheme="dark"). */
const THEME_KEY = 'theme';

export type OpenedReceipt = {
  page: Page;
  /** Requests to any origin but the web app's (aborted). */
  blocked: string[];
  /** Console errors and page errors. */
  errors: string[];
  clockMs: () => number;
  run: (ms: number, step?: number) => Promise<void>;
  settle: (opts?: { step?: number; quietMs?: number; maxMs?: number }) => Promise<{ movingMs: number; ranMs: number }>;
  /** The document's height in CSS px. */
  height: () => Promise<number>;
};

/** The phone's context: the native set's PHONE (393 x 852, es-MX, America/Mexico_City, dark, touch, iPhone UA). */
export function newReceiptContext(browser: Browser, opts: { deviceScaleFactor?: number } = {}): Promise<BrowserContext> {
  return browser.newContext({ ...PHONE, deviceScaleFactor: opts.deviceScaleFactor ?? 3 });
}

/**
 * Opens the receipt on a fresh page of `newReceiptContext`, settled. `theme`: 'dark' (default) pins next-themes'
 * night look whatever the browser says; 'light' the day look; 'system' leaves it to the stored default (dark).
 */
export async function openReceipt(
  page: Page,
  opts: { webOrigin: string; path?: string; theme?: 'dark' | 'light' | 'system'; onBlocked?: (url: string) => void },
): Promise<OpenedReceipt> {
  const web = new URL(opts.webOrigin);
  const blocked: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text().slice(0, 500)}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message.slice(0, 500)}`));

  // The cut network: only the web app's own origin (its HTML, chunks, fonts, HMR socket) is reachable.
  await page.route(
    (url) => url.origin !== web.origin && /^(https?|wss?):$/.test(url.protocol),
    (route) => {
      blocked.push(`${route.request().method()} ${route.request().url()}`);
      opts.onBlocked?.(route.request().url());
      return route.abort('blockedbyclient');
    },
  );

  const theme = opts.theme ?? 'dark';
  await page.addInitScript(
    ([key, value]) => {
      if (value === 'system') localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    },
    [THEME_KEY, theme] as const,
  );

  // In-flight requests: each clock slice waits for them to land (one hanging 3 s of real time is let go).
  const pending = new Map<Request, number>();
  const inflight = () => [...pending.values()].filter((at) => Date.now() - at < 3000).length;
  page.on('request', (r) => void pending.set(r, Date.now()));
  page.on('requestfinished', (r) => void pending.delete(r));
  page.on('requestfailed', (r) => void pending.delete(r));
  const quiet = async () => {
    for (let round = 0; round < 20; round++) {
      let calm = 0;
      for (let i = 0; i < 400 && calm < 2; i++) {
        await page.waitForTimeout(inflight() > 0 ? 10 : 12);
        calm = inflight() === 0 ? calm + 1 : 0;
      }
      await page.evaluate(() => document.fonts.ready.then(() => document.readyState)).catch(() => 'navigating');
      await page.waitForTimeout(8);
      if (inflight() === 0) return;
    }
  };

  // install() alone lets the fake clock flow with real time; pauseAt freezes it, so only runFor moves it.
  await page.clock.install({ time: RECEIPT_NOW });
  await page.clock.pauseAt(RECEIPT_NOW);
  let ran = 0;
  const run: OpenedReceipt['run'] = async (ms, step = 16) => {
    for (let left = ms; left > 0; left -= step) {
      const slice = Math.min(step, left);
      await page.clock.runFor(slice);
      ran += slice;
      await quiet();
    }
  };
  const frame = () => page.screenshot({ scale: 'css', caret: 'hide', animations: 'allow', fullPage: true });
  const settle: OpenedReceipt['settle'] = async (o = {}) => {
    const step = o.step ?? 32;
    const quietMs = o.quietMs ?? 400;
    const maxMs = o.maxMs ?? 10_000;
    let last = await frame();
    let spent = 0;
    let lastChange = 0;
    while (spent < maxMs) {
      await run(step, Math.min(step, 16));
      spent += step;
      const now = await frame();
      if (!now.equals(last)) {
        lastChange = spent;
        last = now;
      } else if (spent - lastChange >= quietMs) return { movingMs: lastChange, ranMs: spent };
    }
    throw new Error(`openReceipt: the page still moves after ${maxMs} ms of clock`);
  };

  await page.goto(new URL(opts.path ?? RECEIPT_PATH, web).toString(), { waitUntil: 'domcontentloaded' });
  // Drawn: the receipt's folio is on the page, the money font (JetBrains Mono) and the UI font (Satoshi) have loaded.
  // (No named functions inside page.evaluate: tsx wraps them in a __name helper the page does not have.)
  const ready = async () => {
    const s = await page.evaluate(() => ({
      state: document.readyState,
      fonts: document.fonts.status,
      faces: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
      text: document.body ? document.body.innerText : '',
    }));
    return (
      s.state === 'complete' &&
      s.fonts === 'loaded' &&
      s.faces.some((f) => /JetBrains/i.test(f)) &&
      s.faces.some((f) => /satoshi/i.test(f)) &&
      s.text.includes(SCENE_TEXT)
    );
  };
  let spent = 0;
  while (!(await ready().catch(() => false))) {
    if (spent > 15_000) throw new Error('openReceipt: the receipt is not drawn after 15 s of clock');
    await run(50, 50);
    spent += 50;
  }
  await settle();
  return { page, blocked, errors, clockMs: () => ran, run, settle, height: () => page.evaluate(() => document.documentElement.scrollHeight) };
}

/** A line only the receipt draws (the dead-link page for a bad token does not). */
const SCENE_TEXT = SCENE.publicReceipt.receipt.reference_number;

// =============================================================================
// One command: the stub, the web app, the browser, two pictures.
// =============================================================================

async function main() {
  const keep = process.argv.includes('--keep');
  const echo = process.argv.includes('--echo');
  const OUT = 'scratch/receipt';
  mkdirSync(OUT, { recursive: true });

  let stub: Stub | undefined;
  let web: WebServer | undefined;
  let browser: Browser | undefined;
  const problems: string[] = [];
  try {
    stub = await startStub({ log: true });
    console.log(`stub        ${stub.origin} (fake Supabase)`);
    const t0 = Date.now();
    web = await startWeb({ stubOrigin: stub.origin, echo });
    console.log(`web app     ${web.origin} (next dev, ready in ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    const warm = await warmPage(web, RECEIPT_PATH);
    console.log(`compiled    ${RECEIPT_PATH} in ${(warm.ms / 1000).toFixed(1)} s`);

    browser = await chromium.launch();
    const context = await newReceiptContext(browser);
    const page = await context.newPage();
    const set = await openReceipt(page, { webOrigin: web.origin });
    const height = await set.height();
    await page.screenshot({ path: `${OUT}/receipt-top.png`, caret: 'hide' });
    await page.screenshot({ path: `${OUT}/receipt-full.png`, caret: 'hide', fullPage: true });
    const theme = await page.evaluate(() => document.documentElement.className);
    console.log(`\n${OUT}/receipt-top.png   393 x 852 @3x`);
    console.log(`${OUT}/receipt-full.png  393 x ${height} @3x${height > 852 ? `  (the page is ${height - 852} px taller than the screen)` : ''}`);
    console.log(`clock +${set.clockMs()} ms from ${new Date(RECEIPT_NOW).toISOString()}; <html class="${theme}">`);

    const refused = stub.refused();
    const browserHits = stub.hits.filter((h) => h.from === 'browser');
    if (refused.length) problems.push(`the stub refused ${refused.length}: ${refused.map((h) => `${h.method} ${h.path}`).join(' | ')}`);
    if (browserHits.length) problems.push(`the browser reached the stub: ${browserHits.map((h) => `${h.method} ${h.path}`).join(' | ')}`);
    if (set.blocked.length) problems.push(`blocked in the browser: ${set.blocked.join(' | ')}`);
    if (set.errors.length) problems.push(`page errors: ${set.errors.join(' | ')}`);
    console.log(`\nSupabase requests: ${stub.hits.length} (${stub.hits.length - refused.length} answered, ${refused.length} refused)`);
    for (const h of stub.hits) console.log(`  ${h.answered ? h.status : 'REFUSED'} ${h.from === 'browser' ? '(browser) ' : ''}${h.method} ${h.path}`);
    await context.close();
  } catch (e) {
    problems.push(e instanceof Error ? e.message : String(e));
  } finally {
    await browser?.close();
    if (keep && web && stub) {
      console.log(`\n--keep: ${web.origin}${RECEIPT_PATH} stays up (Ctrl+C to stop)`);
      const [w, s] = [web, stub];
      const stop = () => void Promise.all([w.close(), s.close()]).finally(() => process.exit(0));
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    } else {
      await web?.close();
      await stub?.close();
    }
  }
  if (problems.length) {
    console.log(`\nPROBLEMS:\n- ${problems.join('\n- ')}`);
    if (!keep) process.exit(1);
  } else if (!keep) {
    console.log('\nclean: every request answered, nothing blocked, no page errors');
    process.exit(0);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
