/**
 * Render a film's frames to a PNG sequence, deterministically.
 *
 *   npm run render -- --film hashmrk/pago [--format 16:9] [--quality final|preview|draft]
 *                     [--from 0] [--to 99] [--frames 0,48,120] [--scale 0.5] [--draft]
 *
 * Frames land in out/<film>/<format>/frames/00000.png. Re-rendering a range
 * replaces only those files, so a long render can be resumed or patched.
 * --draft writes to out/<film>/<format>-draft/frames (a quick look that never
 * overwrites the finals; `npm run encode -- --preset draft` makes its MP4).
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { formats, type FormatName } from '../core/film';
import { args, FFMPEG, fmtTime, openRenderPage } from './lib/session';

interface Info {
  id: string;
  fps: number;
  frames: number;
  width: number;
  height: number;
  renderer: string;
}

export async function renderFrames(opts: { film: string; format?: string; quality?: string; from?: number; to?: number; frames?: number[]; scale?: number; out?: string; draft?: boolean }) {
  const formatName = (opts.format ?? '16:9') as FormatName;
  const fmt = formats[formatName];
  if (!fmt) throw new Error(`Unknown format ${formatName}: ${Object.keys(formats).join(', ')}`);
  const scale = opts.scale ?? 1;
  const width = Math.round((fmt.width * scale) / 2) * 2;
  const height = Math.round((fmt.height * scale) / 2) * 2;
  const quality = opts.quality ?? 'final';
  const session = await openRenderPage({ film: opts.film, w: width, h: height, quality }, { width, height });
  try {
    const info = (await session.page.evaluate('window.__render.info()')) as Info;
    const list = opts.frames ?? range(opts.from ?? 0, Math.min(opts.to ?? info.frames - 1, info.frames - 1));
    const dir = opts.out ?? join('out', opts.film, `${formatName.replace(':', 'x')}${opts.draft ? '-draft' : ''}`, 'frames');
    mkdirSync(dir, { recursive: true });
    console.log(`${info.id} · ${width}×${height} · ${quality} · ${list.length} frames · ${info.renderer}`);
    const t0 = Date.now();
    for (let n = 0; n < list.length; n++) {
      const i = list[n];
      const b64 = (await session.page.evaluate(`window.__render.frame(${i})`)) as string;
      await writePng(Buffer.from(b64, 'base64'), width, height, join(dir, `${String(i).padStart(5, '0')}.png`));
      const el = (Date.now() - t0) / 1000;
      const eta = (el / (n + 1)) * (list.length - n - 1);
      const msg = `frame ${i} (${n + 1}/${list.length}) · ${(el / (n + 1)).toFixed(2)} s/frame · eta ${fmtTime(eta)}`;
      if (process.stdout.isTTY) process.stdout.write(`\r  ${msg}   `);
      else if ((n + 1) % 24 === 0 || n === list.length - 1) console.log(`  ${msg}`);
    }
    process.stdout.write('\n');
    return { dir, width, height, fps: info.fps, frames: info.frames };
  } finally {
    await session.close();
  }
}

function range(a: number, b: number) {
  return Array.from({ length: b - a + 1 }, (_, k) => a + k);
}

function writePng(rgba: Buffer, w: number, h: number, file: string): Promise<void> {
  return new Promise((ok, fail) => {
    const p = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', '-', '-frames:v', '1', '-pix_fmt', 'rgb24', '-compression_level', '2', file], {
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (c) => (c === 0 ? ok() : fail(new Error(err))));
    p.stdin.end(rgba);
  });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('render.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run render -- --film <project/film> [--format 16:9] [--quality final] [--from N --to M | --frames a,b,c] [--scale 0.5]');
    process.exit(1);
  }
  renderFrames({
    film: a.film,
    format: a.format,
    quality: a.quality,
    from: a.from ? Number(a.from) : undefined,
    to: a.to ? Number(a.to) : undefined,
    frames: a.frames ? a.frames.split(',').map(Number) : undefined,
    scale: a.scale ? Number(a.scale) : undefined,
    out: a.out,
    draft: a.draft === 'true',
  }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
