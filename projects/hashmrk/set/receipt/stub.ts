/**
 * The fake Supabase for the receipt set: a local HTTP server the web app's SERVER talks to (its
 * NEXT_PUBLIC_SUPABASE_URL points here), answering the PostgREST calls of the public receipt page from fixtures.ts and
 * refusing everything else (404, logged). Playwright cannot route a server-side fetch, so this is the cut network.
 *
 *   npx tsx projects/hashmrk/set/receipt/stub.ts          # alone, on http://127.0.0.1:8791 (prints every request)
 */
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { answerReceipt, type StubAnswer } from './fixtures.ts';

export const STUB_PORT = 8791;
/** The flag-manager checkout (FLAG_MANAGER_DIR, default ../flag-manager from the studio root). */
export const FLAG_MANAGER_DIR = resolve(process.env.FLAG_MANAGER_DIR ?? '../flag-manager');
/** The money font the web app downloads from Google Fonts, served from the product's own files (google-fonts-mock.cjs). */
const FONTS_DIR = join(FLAG_MANAGER_DIR, 'apps', 'native', 'assets', 'fonts');

export type StubHit = { method: string; path: string; status: number; answered: boolean; body: string | null; from: 'server' | 'browser' };

export type Stub = {
  server: Server;
  origin: string;
  /** Every request, in order. */
  hits: StubHit[];
  /** The ones fixtures.ts did not know (refused). */
  refused: () => StubHit[];
  close: () => Promise<void>;
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, HEAD, OPTIONS',
  'access-control-expose-headers': 'content-range, content-profile, x-client-info',
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((ok, fail) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

/**
 * Starts the stub. `log`: print each request as it lands (default true). A request from a browser (it has an Origin
 * header; supabase-js on the server sends none) is marked `browser`: the page itself should make none.
 */
export function startStub(opts: { port?: number; log?: boolean } = {}): Promise<Stub> {
  const port = opts.port ?? STUB_PORT;
  const log = opts.log ?? true;
  const hits: StubHit[] = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    const method = req.method ?? 'GET';
    const raw = await readBody(req).catch(() => '');
    const from = req.headers.origin ? 'browser' : 'server';
    const path = `${url.pathname}${decodeURIComponent(url.search)}`;
    // The set's own files: JetBrains Mono for Next's font loader (not Supabase; logged apart, never counted as refused).
    if (url.pathname.startsWith('/__set/fonts/')) {
      const file = join(FONTS_DIR, basename(url.pathname));
      const known = /^JetBrainsMono-[A-Za-z]+\.ttf$/.test(basename(url.pathname)) && existsSync(file);
      if (log) console.log(`[stub] ${known ? 200 : 404} font ${basename(url.pathname)}`);
      res.writeHead(known ? 200 : 404, { 'content-type': known ? 'font/ttf' : 'text/plain' });
      res.end(known ? readFileSync(file) : 'no such font on the set');
      return;
    }
    if (method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
      return;
    }
    let body: unknown = null;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        body = raw;
      }
    }
    const a: StubAnswer | null = answerReceipt({ method, url, body, headers: req.headers });
    const hit: StubHit = { method, path, status: a?.status ?? 404, answered: !!a, body: raw || null, from };
    hits.push(hit);
    if (log) console.log(`[stub] ${a ? hit.status : `REFUSED ${hit.status}`} ${from === 'browser' ? '(browser) ' : ''}${method} ${path}${raw ? `  ${raw.slice(0, 200)}` : ''}`);
    if (!a) {
      res.writeHead(404, { ...CORS, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code: 'PGRST000', message: `not on the film set: ${method} ${url.pathname}`, details: null, hint: null }));
      return;
    }
    const headers = { ...CORS, 'content-type': 'application/json; charset=utf-8', ...(a.headers ?? {}) };
    res.writeHead(a.status, headers);
    res.end(a.status === 204 || method === 'HEAD' ? '' : JSON.stringify(a.json));
  });
  return new Promise((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () =>
      ok({
        server,
        origin: `http://127.0.0.1:${port}`,
        hits,
        refused: () => hits.filter((h) => !h.answered),
        close: () => new Promise((done) => server.close(() => done())),
      }),
    );
  });
}

// Run alone: `npx tsx projects/hashmrk/set/receipt/stub.ts`
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const stub = await startStub();
  console.log(`[stub] fake Supabase for the receipt set on ${stub.origin} (Ctrl+C to stop)`);
}
