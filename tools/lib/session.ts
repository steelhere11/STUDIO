import { spawn, spawnSync } from 'node:child_process';
import { chromium, type Browser, type Page } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';

/** Parse `--key value` / `--flag` arguments. */
export function args(argv = process.argv.slice(2)): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = 'true';
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

export const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';

export function hasFfmpeg(): boolean {
  return spawnSync(FFMPEG, ['-version'], { stdio: 'ignore' }).status === 0;
}

/** Run ffmpeg to completion; throws with its stderr on failure. */
export function ffmpeg(argv: string[], opts: { quiet?: boolean } = {}): Promise<string> {
  return new Promise((ok, fail) => {
    const p = spawn(FFMPEG, ['-hide_banner', ...argv], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.stdout.on('data', (d) => (err += d));
    p.on('close', (code) => (code === 0 ? ok(err) : fail(new Error(`ffmpeg ${argv.join(' ')}\n${err.slice(-2000)}`))));
    if (!opts.quiet) p.stderr.on('data', () => {});
  });
}

export interface RenderSession {
  vite: ViteDevServer;
  browser: Browser;
  page: Page;
  base: string;
  close(): Promise<void>;
}

/**
 * Starts the studio's dev server and a browser on the render page.
 * STUDIO_GPU=1 asks Chromium for the machine's GPU (Windows/macOS); the
 * default works everywhere, in software if there is no GPU.
 */
export async function openRenderPage(query: Record<string, string | number>, viewport: { width: number; height: number }): Promise<RenderSession> {
  // No HMR and no file watching: an edit made while a long render runs must not reload the page under it (a reload
  // dropped window.__render mid-film), and every frame of a render must come from the code it started with.
  const vite = await createServer({ configFile: 'vite.config.ts', logLevel: 'error', server: { port: 0, strictPort: false, hmr: false, watch: null } });
  await vite.listen();
  const base = (vite.resolvedUrls?.local[0] ?? 'http://localhost:5190/').replace(/\/$/, '');
  const gpu = process.env.STUDIO_GPU === '1';
  const browser = await chromium.launch({
    args: gpu ? ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=default'] : ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    // SwiftShader reports every readPixels as a "GPU stall": expected when rendering offline.
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall')) console.log(`[page ${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => console.log(`[page error] ${e.message}`));
  const qs = new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)])).toString();
  await page.goto(`${base}/render.html?${qs}`);
  await page.waitForFunction(() => document.title === 'ready' || document.title.startsWith('error'), null, { timeout: 120000 });
  const title = await page.title();
  if (title !== 'ready') throw new Error(title);
  return {
    vite,
    browser,
    page,
    base,
    async close() {
      await browser.close();
      await vite.close();
    },
  };
}

export function fmtTime(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, '0')}`;
}
