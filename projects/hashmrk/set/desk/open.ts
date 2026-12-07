/**
 * The desk set: the web app's «Escritorio» (flag-manager apps/web, /dashboard/team/<id>) signed in as the demo
 * team's head coach, on a computer screen (1440 × 900 pt at 2×, es-MX, Mexico City, night), every Supabase request
 * answered by fixtures.ts through the local stub, every other host refused, the browser's clock installed and paused
 * at the server's moment (clock.cjs shifts the server to the same instant), so the same steps draw the same pixels.
 *
 *   npx tsx projects/hashmrk/set/desk/open.ts [path] [--keep]     # stub + next dev + one settled screenshot
 *
 * How it runs (the pages read their data on the server, where Playwright cannot route):
 * 1. ../receipt/stub.ts with this set's answers (fixtures.ts): a fake Supabase on http://127.0.0.1:8791. It also signs
 *    the coach's session (ES256, the web app verifies it against the stub's JWKS) and answers the browser's own reads.
 * 2. ../receipt/web.ts: `next dev` of apps/web on http://127.0.0.1:8792, its Supabase pointed at the stub, the server's
 *    Date shifted to the set's moment (clock.cjs). Nothing in flag-manager is edited.
 * 3. Here: Chromium as a laptop, the session cookie set, the night theme pinned, Next's dev overlay hidden.
 *
 * DESK_WEB_URL reuses a web app already running with the same env (dev.ts), DESK_STUB_URL a stub (serve.ts).
 */
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page, type Request } from 'playwright';

import { startStub, type Stub } from '../receipt/stub.ts';
import { startWeb, warmPage, type WebServer } from '../receipt/web.ts';
import { answerDesk, DESK, SERVER_NOW, sessionCookies } from './fixtures.ts';

/** The computer: a 1440 × 900 pt screen (a 13–14" laptop) at 2×, Spanish, Mexico City, night. */
export const DESKTOP = {
  viewport: { width: 1440, height: 900 },
  locale: 'es-MX',
  timezoneId: DESK.timeZone,
  colorScheme: 'dark' as const,
  reducedMotion: 'no-preference' as const,
};

export const HOME_PATH = `/dashboard/team/${DESK.team.id}`;

export type DeskServers = { stub: { origin: string; refused: () => { method: string; path: string }[] }; web: WebServer; close: () => Promise<void> };

/** The stub and the web app (or the ones already running: DESK_STUB_URL, DESK_WEB_URL). */
export async function startDesk(opts: { echo?: boolean; warm?: string[] } = {}): Promise<DeskServers> {
  let stub: Stub | null = null;
  let stubOrigin = process.env.DESK_STUB_URL?.replace(/\/$/, '');
  if (!stubOrigin) {
    stub = await startStub({ log: false, answer: answerDesk });
    stubOrigin = stub.origin;
  }
  const env = { NODE_OPTIONS: `--require ${fileURLToPath(new URL('./clock.cjs', import.meta.url))}`, FILM_SERVER_NOW: String(SERVER_NOW) };
  if (process.env.DESK_WEB_URL) process.env.RECEIPT_WEB_URL = process.env.DESK_WEB_URL;
  const web = await startWeb({ stubOrigin, echo: opts.echo, env });
  for (const p of opts.warm ?? []) await warmPage(web, p).catch(() => undefined);
  const origin = stubOrigin;
  return {
    stub: {
      origin,
      refused: () => (stub ? stub.refused().map((h) => ({ method: h.method, path: h.path })) : []),
    },
    web,
    close: async () => {
      await web.close();
      await stub?.close();
    },
  };
}

export type OpenedDesk = {
  page: Page;
  /** Requests to any host but the web app and the stub (aborted). */
  blocked: string[];
  /** Console errors and page errors. */
  errors: string[];
  clockMs: () => number;
  /** Advance the frozen clock by `ms` in `step` slices; after each slice, real time until the network is quiet. */
  run: (ms: number, step?: number) => Promise<void>;
  /** Advance until the screen has not changed for `quietMs` of clock. */
  settle: (opts?: { step?: number; quietMs?: number; maxMs?: number }) => Promise<{ movingMs: number; ranMs: number }>;
};

export function newDeskContext(browser: Browser, opts: { deviceScaleFactor?: number } = {}): Promise<BrowserContext> {
  return browser.newContext({ ...DESKTOP, deviceScaleFactor: opts.deviceScaleFactor ?? 2 });
}

/** Opens `path` on the desk (signed in, night, clock frozen at the set's moment), drawn and settled. */
export async function openDesk(page: Page, opts: { webOrigin: string; stubOrigin: string; path?: string; ready?: (page: Page) => Promise<boolean> }): Promise<OpenedDesk> {
  const web = new URL(opts.webOrigin);
  const stub = new URL(opts.stubOrigin);
  const blocked: string[] = [];
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text().slice(0, 400)}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message.slice(0, 400)}`));
  await page.context().addCookies(sessionCookies(opts.stubOrigin).map((c) => ({ ...c, url: opts.webOrigin })));
  // The cut network: the web app (pages, chunks, fonts, HMR) and the stub (the browser's own Supabase reads) only.
  await page.route(
    (url) => url.origin !== web.origin && url.origin !== stub.origin && /^(https?|wss?):$/.test(url.protocol),
    (route) => {
      blocked.push(`${route.request().method()} ${route.request().url()}`);
      return route.abort('blockedbyclient');
    },
  );
  // Night (next-themes' key; the root layout defaults to dark anyway), and Next's dev overlay out of the picture.
  // A string, not a function: tsx would wrap a named function in a __name helper the page does not have.
  await page.addInitScript(`
    localStorage.setItem('theme', 'dark');
    (function hide() {
      if (!document.head) return requestAnimationFrame(hide);
      var s = document.createElement('style');
      s.textContent = 'nextjs-portal{display:none!important}';
      document.head.appendChild(s);
    })();
  `);

  const pending = new Map<Request, number>();
  const inflight = () => [...pending.values()].filter((t) => Date.now() - t < 3000).length;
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

  await page.clock.install({ time: SERVER_NOW });
  await page.clock.pauseAt(SERVER_NOW);
  let ran = 0;
  const run: OpenedDesk['run'] = async (ms, step = 16) => {
    for (let left = ms; left > 0; left -= step) {
      const slice = Math.min(step, left);
      await page.clock.runFor(slice);
      ran += slice;
      await quiet();
    }
  };
  const frame = () => page.screenshot({ scale: 'css', caret: 'hide', animations: 'allow' });
  const settle: OpenedDesk['settle'] = async (o = {}) => {
    const step = o.step ?? 32;
    const quietMs = o.quietMs ?? 500;
    const maxMs = o.maxMs ?? 15_000;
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
    throw new Error(`openDesk: the page still moves after ${maxMs} ms of clock`);
  };

  await page.goto(new URL(opts.path ?? HOME_PATH, web).toString(), { waitUntil: 'domcontentloaded', timeout: 600_000 });
  const drawn = async () => {
    const s = await page.evaluate(() => ({
      state: document.readyState,
      fonts: document.fonts.status,
      faces: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
      text: document.body ? document.body.innerText : '',
    }));
    return s.state === 'complete' && s.fonts === 'loaded' && s.faces.some((f) => /JetBrains/i.test(f)) && s.faces.some((f) => /satoshi/i.test(f)) && s.text.includes(DESK.team.name);
  };
  let spent = 0;
  while (!(await drawn().catch(() => false)) || (opts.ready && !(await opts.ready(page).catch(() => false)))) {
    if (spent > 30_000) throw new Error(`openDesk: ${opts.path ?? HOME_PATH} is not drawn after 30 s of clock`);
    await run(50, 50);
    spent += 50;
  }
  await settle();
  return { page, blocked, errors, clockMs: () => ran, run, settle };
}

// One command: the servers, the page, a picture.
async function main() {
  const path = process.argv.slice(2).find((a) => a.startsWith('/')) ?? HOME_PATH;
  const keep = process.argv.includes('--keep');
  mkdirSync('scratch/desk', { recursive: true });
  let browser: Browser | undefined;
  const servers = await startDesk({ echo: process.argv.includes('--echo'), warm: [path] });
  const problems: string[] = [];
  try {
    browser = await chromium.launch();
    const context = await newDeskContext(browser);
    const page = await context.newPage();
    const set = await openDesk(page, { webOrigin: servers.web.origin, stubOrigin: servers.stub.origin, path });
    await page.screenshot({ path: 'scratch/desk/desk.png', caret: 'hide' });
    console.log(`scratch/desk/desk.png  1440 x 900 @2x  (clock +${set.clockMs()} ms)`);
    if (set.blocked.length) problems.push(`blocked: ${set.blocked.join(' | ')}`);
    if (set.errors.length) problems.push(`page errors: ${set.errors.join(' | ')}`);
    const refused = servers.stub.refused();
    if (refused.length) problems.push(`refused: ${refused.map((r) => `${r.method} ${r.path}`).join(' | ')}`);
  } finally {
    await browser?.close();
    if (!keep) await servers.close();
  }
  console.log(problems.length ? `PROBLEMS:\n- ${problems.join('\n- ')}` : 'clean: every request answered, nothing blocked, no page errors');
  if (!keep) process.exit(problems.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
