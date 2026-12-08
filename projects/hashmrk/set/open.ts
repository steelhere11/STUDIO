import type { Server } from 'node:http';
import type { Browser, BrowserContext, Page, Request, Route } from 'playwright';

import { serveStatic } from '../../../tools/lib/static-server.ts';
import { answer, answerSite, DEMO, resetFixtures, type FixtureAnswer, type FixtureRequest } from './fixtures.ts';
import { installSession, type SetUser } from './session.ts';

/**
 * Opens the film set: the real HASHMRK app (the Expo web export) signed in as
 * the demo team's head coach, every Supabase request answered by fixtures.ts,
 * every other external host refused, under Playwright's fake clock frozen at
 * DEMO.now, on «Registrar pago»'s player step, fully drawn.
 *
 * Time only moves when this file moves it (`run`): the clock is installed AND
 * paused (install alone lets it flow with real time), and after every slice of
 * clock the page is given real time until no request is in flight, so the same
 * steps draw the same pixels.
 */

export const SUPABASE_ORIGIN = 'https://filmset.supabase.co';
/** The web app the export was built against (EXPO_PUBLIC_WEB_URL): its /api routes are answered by fixtures.answerSite. */
export const SITE_ORIGIN = 'http://localhost:8790';
/** The app's web export for the set: `npm run hashmrk:web` builds it here; HASHMRK_WEB overrides. */
export const DEFAULT_ROOT = process.env.HASHMRK_WEB ?? 'out/hashmrk/web';
export const DEFAULT_PORT = 8790;

/** The phone: an iPhone-15-sized viewport in Mexico City, Spanish, night. */
export const PHONE = {
  viewport: { width: 393, height: 852 },
  locale: 'es-MX',
  timezoneId: DEMO.timeZone,
  colorScheme: 'dark' as const,
  isMobile: true,
  hasTouch: true,
  // An iPhone Safari UA: the kit draws its iPhone chrome (design/hm/theme.tsx hmPlatform reads the UA).
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  reducedMotion: 'no-preference' as const,
};

export type Unanswered = { method: string; url: string; body: string | null };

export type OpenSetOptions = {
  /** Where the static server serves the export (default http://127.0.0.1:8790). */
  baseURL?: string;
  /**
   * How to reach «Registrar pago»:
   * - 'finance' (default): open Finanzas, tap its «+», tap «Registrar pago». The flow then ends where it began: back on
   *   Finanzas with the «Pago registrado» receipt sheet (the app's «Hoja al volver»).
   * - 'url': open /finance/record-payment cold. Inicio is under it, so after the payment the app goes back to Inicio and
   *   no receipt shows (only Finanzas and her charges page host it).
   */
  via?: 'finance' | 'url';
  /** What to do with a Supabase request fixtures.ts does not know: answer `[]` (default) or fail it (500). */
  unknown?: 'empty' | 'fail';
  /** Called for each Supabase / site request fixtures.ts did not answer. */
  onUnanswered?: (r: Unanswered) => void;
  /** Called for each other external request (aborted). */
  onBlocked?: (url: string) => void;
  /** Log every Supabase request (debugging). */
  trace?: boolean;
  /**
   * Called on the way in, each stage settled, before the next tap ('finance': Finanzas drawn; 'bloom': the «+» open
   * with «Registrar pago» in it). Only with via 'finance'.
   */
  onStage?: (stage: 'finance' | 'bloom', set: OpenedSet) => Promise<void>;
  /** Return as soon as Finanzas is settled (a film that starts on Finanzas and taps «+» itself). Needs `via: 'finance'`. */
  stopAt?: 'finance' | 'pick';
};

export type SettleResult = {
  /** Clock ms from the start of the settle to the last frame that changed (the transition's length, ± step). */
  movingMs: number;
  /** Clock ms run in all (movingMs + the quiet window). */
  ranMs: number;
};

export type OpenedSet = {
  page: Page;
  /** Supabase / site requests fixtures.ts did not answer. */
  unanswered: Unanswered[];
  /** Other external requests (aborted). */
  blocked: string[];
  /** Console errors and page errors seen so far. */
  errors: string[];
  /** Clock ms run since the clock was installed (DEMO.now + this = the page's Date.now()). */
  clockMs: () => number;
  /** Advance the frozen clock by `ms` in `step` slices; after each slice, real time until the network is quiet. */
  run: (ms: number, step?: number) => Promise<void>;
  /** Advance until `ready()` holds on two slices in a row. Returns the ms run. Throws after `maxMs`. */
  runUntil: (ready: () => Promise<boolean>, opts?: { maxMs?: number; step?: number; label?: string }) => Promise<number>;
  /**
   * Advance in `step` slices until the screen has not changed for `quietMs` of clock (compared at CSS scale, caret
   * hidden). Throws after `maxMs`.
   */
  settle: (opts?: { step?: number; quietMs?: number; maxMs?: number; label?: string }) => Promise<SettleResult>;
  /** Tap an element by its testID (RN web: data-testid) at a point inside it (fractions of its box; default centre). */
  tap: (testId: string, at?: { x?: number; y?: number }) => Promise<void>;
  /** Wait (advancing the clock) until the testID is on screen. */
  waitFor: (testId: string, opts?: { maxMs?: number }) => Promise<number>;
};

/** One request's body as JSON (null when none; the raw text when not JSON). */
function bodyOf(req: Request): unknown {
  const raw = req.postData();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function corsHeaders(): Record<string, string> {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS',
    'access-control-expose-headers': 'content-range, content-profile, x-client-info',
  };
}

async function fulfill(route: Route, a: FixtureAnswer): Promise<void> {
  const method = route.request().method();
  await route.fulfill({
    status: a.status,
    headers: { ...corsHeaders(), 'content-type': 'application/json; charset=utf-8', ...(a.headers ?? {}) },
    body: a.status === 204 || method === 'HEAD' ? '' : JSON.stringify(a.json),
  });
}

/** What `prepareSet` takes: the wiring part of `OpenSetOptions`, and who is signed in with which fake Supabase. */
export type PrepareSetOptions = Pick<OpenSetOptions, 'baseURL' | 'unknown' | 'onUnanswered' | 'onBlocked' | 'trace'> & {
  /** Who the session signs in (default the coach). */
  user?: SetUser;
  /** The fake Supabase (default fixtures.answer, the coach's). */
  answer?: (req: FixtureRequest) => FixtureAnswer | null;
  /** The fake site's /api routes (default fixtures.answerSite). */
  answerSite?: (req: FixtureRequest) => FixtureAnswer | null;
};

/**
 * Wires a fresh page for the set without opening anything: the fixtures reset, every request routed (Supabase to
 * `answer`, the site's /api to `answerSite`, anything else refused), the session seeded, the clock installed and
 * paused at DEMO.now. Returns the helpers; the caller navigates (`page.goto`) and settles. `openSet` (the coach) and
 * `openFamilySet` (family.ts, the parent) are built on it.
 */
export async function prepareSet(page: Page, opts: PrepareSetOptions = {}): Promise<OpenedSet> {
  const baseURL = opts.baseURL ?? `http://127.0.0.1:${DEFAULT_PORT}`;
  const base = new URL(baseURL);
  const answerSupabase = opts.answer ?? answer;
  const answerSiteApi = opts.answerSite ?? answerSite;
  resetFixtures();
  const unanswered: Unanswered[] = [];
  const blocked: string[] = [];
  const errors: string[] = [];
  const miss = (req: Request, url: URL) => {
    const m = { method: req.method(), url: `${url.origin === SUPABASE_ORIGIN ? '' : url.origin}${url.pathname}${decodeURIComponent(url.search)}`, body: req.postData() };
    unanswered.push(m);
    opts.onUnanswered?.(m);
  };

  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console] ${m.text().slice(0, 500)}`);
  });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message.slice(0, 500)}`));

  // In-flight requests: every slice of clock waits for these to land (one that hangs for 3 s of real time is let go).
  const pending = new Map<Request, number>();
  const inflightNow = () => {
    const now = Date.now();
    let n = 0;
    for (const at of pending.values()) if (now - at < 3000) n++;
    return n;
  };
  page.on('request', (r) => void pending.set(r, Date.now()));
  page.on('requestfinished', (r) => void pending.delete(r));
  page.on('requestfailed', (r) => void pending.delete(r));

  await page.route(
    (url) => url.origin === SUPABASE_ORIGIN,
    async (route: Route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders() });
      const a = answerSupabase({ method: req.method(), url, body: bodyOf(req), headers: req.headers() });
      if (opts.trace) console.log(`[supabase] ${a ? a.status : '???'} ${req.method()} ${url.pathname}${decodeURIComponent(url.search)}`);
      if (a) return fulfill(route, a);
      miss(req, url);
      if (opts.unknown === 'fail') return fulfill(route, { status: 500, json: { message: 'not on the set' } });
      return fulfill(route, { status: 200, json: [] });
    },
  );
  // The site's /api routes, on the app's own origin (the static server would answer index.html, which the page
  // never reads: the request then never finishes) and on the build's EXPO_PUBLIC_WEB_URL.
  await page.route(
    (url) => (url.origin === SITE_ORIGIN || url.origin === base.origin) && url.pathname.startsWith('/api/'),
    async (route: Route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders() });
      const a = answerSiteApi({ method: req.method(), url, body: bodyOf(req), headers: req.headers() });
      if (opts.trace) console.log(`[site] ${a ? a.status : '???'} ${req.method()} ${url.origin}${url.pathname}`);
      if (a) return fulfill(route, a);
      miss(req, url);
      return fulfill(route, { status: 404, json: { ok: false } });
    },
  );
  // Every other external host: refused (web fonts, analytics, anything not on the set).
  await page.route(
    (url) => url.origin !== SUPABASE_ORIGIN && url.origin !== base.origin && url.origin !== SITE_ORIGIN && /^(https?|wss?):$/.test(url.protocol),
    (route) => {
      blocked.push(route.request().url());
      opts.onBlocked?.(route.request().url());
      return route.abort('blockedbyclient');
    },
  );

  await installSession(page, opts.user ? { user: opts.user } : {});
  const start = Date.parse(DEMO.now);
  // install() alone lets the fake clock flow with real time; pauseAt freezes it, so only runFor moves it.
  await page.clock.install({ time: start });
  await page.clock.pauseAt(start);
  let ran = 0;

  /**
   * Real time until the page is idle: no request in flight on two looks in a row, then a round trip through the
   * page's main thread that also waits for the fonts (a script or a font that finished downloading is still parsed,
   * run or decoded after its request ends), then no request again.
   */
  const settledPage = () => page.evaluate(() => document.fonts.ready.then(() => document.readyState)).catch(() => 'navigating');
  const quiet = async () => {
    for (let round = 0; round < 20; round++) {
      let calm = 0;
      for (let i = 0; i < 400 && calm < 2; i++) {
        await page.waitForTimeout(inflightNow() > 0 ? 10 : 12);
        calm = inflightNow() === 0 ? calm + 1 : 0;
      }
      await settledPage();
      await page.waitForTimeout(8);
      if (inflightNow() === 0) return;
    }
  };

  const run = async (ms: number, step = 16) => {
    for (let left = ms; left > 0; left -= step) {
      const slice = Math.min(step, left);
      await page.clock.runFor(slice);
      ran += slice;
      await quiet();
    }
  };

  const runUntil: OpenedSet['runUntil'] = async (ready, o = {}) => {
    const maxMs = o.maxMs ?? 15_000;
    const step = o.step ?? 50;
    let streak = 0;
    let spent = 0;
    while (spent < maxMs && streak < 2) {
      await run(step, step);
      spent += step;
      streak = (await ready()) ? streak + 1 : 0;
    }
    if (streak < 2) throw new Error(`openSet: ${o.label ?? 'step'} not ready after ${maxMs} ms of clock`);
    return spent;
  };

  const frame = () => page.screenshot({ scale: 'css', caret: 'hide', animations: 'allow' });

  const settle: OpenedSet['settle'] = async (o = {}) => {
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
      } else if (spent - lastChange >= quietMs) {
        return { movingMs: lastChange, ranMs: spent };
      }
    }
    throw new Error(`openSet: ${o.label ?? 'screen'} still moving after ${maxMs} ms of clock`);
  };

  const tap: OpenedSet['tap'] = async (testId, at = {}) => {
    const box = await page.getByTestId(testId).first().boundingBox();
    if (!box) throw new Error(`openSet: no ${testId} on screen`);
    await page.mouse.click(box.x + box.width * (at.x ?? 0.5), box.y + box.height * (at.y ?? 0.5));
    await quiet();
  };

  const visible = (testId: string) => page.getByTestId(testId).first().isVisible().catch(() => false);
  const waitFor: OpenedSet['waitFor'] = (testId, o = {}) => runUntil(() => visible(testId), { maxMs: o.maxMs ?? 10_000, label: testId });

  return { page, unanswered, blocked, errors, clockMs: () => ran, run, runUntil, settle, tap, waitFor };
}

/** Is the testID on screen (the first match)? */
export const isOnScreen = (page: Page, testId: string) => page.getByTestId(testId).first().isVisible().catch(() => false);

/** The kit's face (Archivo) has loaded, and no other font is still loading. */
export const fontsReady = (page: Page) =>
  page.evaluate(() => document.fonts.status === 'loaded' && [...document.fonts].some((f) => /Archivo/i.test(f.family) && f.status === 'loaded'));

/**
 * Wires the page and opens the set on the record-payment player step, settled.
 * Call on a fresh page of a context made by `newSetContext` (the phone, night,
 * es-MX), with the static server up (`startSetServer`).
 */
export async function openSet(page: Page, opts: OpenSetOptions = {}): Promise<OpenedSet> {
  const baseURL = opts.baseURL ?? `http://127.0.0.1:${DEFAULT_PORT}`;
  const set = await prepareSet(page, opts);
  const { runUntil, settle, tap, waitFor } = set;
  const visible = (testId: string) => isOnScreen(page, testId);
  const fontsLoaded = () => fontsReady(page);

  if ((opts.via ?? 'finance') === 'finance') {
    await page.goto(new URL('/finance', baseURL).toString(), { waitUntil: 'domcontentloaded' });
    await runUntil(async () => (await visible('finance-hero-amount')) && (await visible('finance-plus')) && (await fontsLoaded()), {
      label: 'Finanzas',
    });
    await settle({ label: 'Finanzas' });
    await opts.onStage?.('finance', set);
    if (opts.stopAt === 'finance') return set;
    await tap('finance-plus');
    await waitFor('nuevo-record-payment');
    await settle({ label: 'the «+» bloom' });
    await opts.onStage?.('bloom', set);
    await tap('nuevo-record-payment');
  } else {
    await page.goto(new URL('/finance/record-payment', baseURL).toString(), { waitUntil: 'domcontentloaded' });
  }
  const firstRow = `pick-player-${DEMO.players[0].id}`;
  await runUntil(async () => (await visible('record-payment-pick')) && (await visible(firstRow)) && (await fontsLoaded()), {
    label: 'the player step',
  });
  await settle({ label: 'the player step' });
  return set;
}

/** The phone's context (viewport, DPR 3 by default, es-MX, Mexico City, night, touch). */
export function newSetContext(browser: Browser, opts: { deviceScaleFactor?: number } = {}): Promise<BrowserContext> {
  return browser.newContext({ ...PHONE, deviceScaleFactor: opts.deviceScaleFactor ?? 3 });
}

/** Starts the static server for the export (once per process; close it at the end). */
export function startSetServer(root = DEFAULT_ROOT, port = DEFAULT_PORT): Promise<Server> {
  return serveStatic(root, port);
}
