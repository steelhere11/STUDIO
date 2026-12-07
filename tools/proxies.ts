/**
 * Playback proxies of a film's UI capture: each unique frame at half size as
 * WebP (~40 KB against ~230 KB of PNG, a quarter of the pixels to decode and
 * upload), in `<uiDir>/proxy/`. The studio plays from them and shows the full
 * capture when paused; renders always use the full capture. Like an editor's
 * proxies: playback stays smooth on any machine and over the network.
 *
 *   npm run proxies -- --film hashmrk/pago     (capture makes them too)
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { filmIdsNode, loadFilmNode } from './lib/films';
import { args, FFMPEG } from './lib/session';

export async function makeProxies(uiDir: string): Promise<number> {
  const manifest = JSON.parse(readFileSync(join(uiDir, 'manifest.json'), 'utf8')) as { width: number; height: number; scale: number; frames: string[] };
  const w = Math.round((manifest.width * manifest.scale) / 2);
  const h = Math.round((manifest.height * manifest.scale) / 2);
  const out = join(uiDir, 'proxy');
  mkdirSync(out, { recursive: true });
  const todo = [...new Set(manifest.frames)].filter((f) => {
    const p = join(out, f.replace(/\.png$/, '.webp'));
    return !existsSync(p) || statSync(p).mtimeMs < statSync(join(uiDir, f)).mtimeMs;
  });
  const one = (f: string) =>
    new Promise<void>((ok, fail) => {
      const p = spawn(FFMPEG, ['-v', 'error', '-y', '-i', join(uiDir, f), '-vf', `scale=${w}:${h}:flags=lanczos`, '-c:v', 'libwebp', '-quality', '88', join(out, f.replace(/\.png$/, '.webp'))], {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let err = '';
      p.stderr.on('data', (d) => (err += d));
      p.on('close', (c) => (c === 0 ? ok() : fail(new Error(`${f}: ${err}`))));
    });
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
  return todo.length;
}

if (process.argv[1]?.endsWith('proxies.ts')) {
  const a = args();
  const ids = a.film ? [a.film] : filmIdsNode();
  const dirs = new Set<string>();
  for (const id of ids) dirs.add((await loadFilmNode(id)).uiDir);
  for (const d of dirs) {
    if (!existsSync(join(d, 'manifest.json'))) continue;
    const n = await makeProxies(d);
    console.log(`proxies ${d}: ${n} made`);
  }
}
