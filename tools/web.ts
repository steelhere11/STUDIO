/**
 * Landing-page media from rendered frames: a muted H.264 MP4 and a VP9 WebM, each brought under a byte budget, a
 * poster (JPEG, WebP and AVIF) from a chosen frame, and a report of how the loop closes.
 *
 *   npm run web -- --film hashmrk/escritorio [--format 16:9] --name desk-loop --width 1600
 *                  [--budget 1200] [--webm-budget 900] [--poster 0] [--out dir] [--from 0 --to 8] [--draft]
 *
 * --budget is KB per file (the MP4; the WebM takes --webm-budget or the same). The encoder starts at a high quality and
 * steps the CRF up until the file fits; the report prints each file's size, its CRF and its bitrate. The video gets a
 * keyframe on its first frame and every 2 s, no audio track, BT.709 tags, faststart (the MP4 plays while it loads).
 *
 * The loop report compares the last frame with the first (mean absolute difference, 0–255) against the film's own
 * frame-to-frame changes: a seam no bigger than an ordinary step is invisible when the video wraps.
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { loadFilmNode } from './lib/films';
import { args, ffmpeg } from './lib/session';

const color = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const to709 = 'scale=out_color_matrix=bt709:out_range=tv';
const kb = (f: string) => statSync(f).size / 1024;

export type WebOptions = {
  film: string;
  format?: string;
  name?: string;
  width?: number;
  budgetKb?: number;
  webmBudgetKb?: number;
  poster?: number;
  out?: string;
  from?: number;
  to?: number;
  draft?: boolean;
};

async function fit(label: string, start: number, stop: number, step: number, budget: number | undefined, halving: number, run: (crf: number) => Promise<string>) {
  let crf = start;
  let file = await run(crf);
  while (budget && kb(file) > budget && crf + step <= stop) {
    // Jump most of the way at once, then single steps. `halving` is how many CRF steps halve the size, measured on these
    // films (round 4b, the desk at 1600 px): x264 ~3.9 (20 → 26: 7672 → 2614 KB), VP9 ~10 (30 → 32: 3359 → 2936 KB).
    // A 6-CRF guess for x264 jumped 20 → 29 and landed at 73 % of the budget. The jump is rounded down, so it stops
    // short of the CRF that fits rather than past it: 2–4 encodes a file instead of 5–8.
    console.log(`  ${label} CRF ${crf}: ${kb(file).toFixed(0)} KB, over ${budget} KB`);
    const jump = Math.max(step, Math.floor((halving * Math.log2(kb(file) / budget)) / step) * step);
    crf = Math.min(stop, crf + jump);
    file = await run(crf);
  }
  const over = budget && kb(file) > budget;
  console.log(`  ${label} ${file} · ${kb(file).toFixed(0)} KB · CRF ${crf}${over ? `  OVER the ${budget} KB budget at the lowest quality tried` : ''}`);
  return { file, crf, kb: kb(file), over: !!over };
}

/** Mean absolute difference (0–255) between two images, through ffmpeg (both scaled to `w` wide, gray). */
async function diff(a: string, b: string, w = 480): Promise<number> {
  const log = await ffmpeg(
    ['-i', a, '-i', b, '-filter_complex', `[0]scale=${w}:-2,format=gray[x];[1]scale=${w}:-2,format=gray[y];[x][y]blend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG`, '-f', 'null', '-'],
    { quiet: true },
  );
  const m = /YAVG=([\d.]+)/.exec(log);
  return m ? Number(m[1]) : NaN;
}

export async function webMedia(o: WebOptions) {
  const film = await loadFilmNode(o.film);
  const format = (o.format ?? '16:9').replace(':', 'x');
  const framesDir = join('out', o.film, o.draft ? `${format}-draft` : format, 'frames');
  if (!existsSync(framesDir)) throw new Error(`No frames in ${framesDir}: npm run render -- --film ${o.film} --format ${o.format ?? '16:9'} first.`);
  const pngs = readdirSync(framesDir).filter((f) => f.endsWith('.png')).sort();
  const first = Math.round((o.from ?? 0) * film.fps);
  const last = o.to !== undefined ? Math.round(o.to * film.fps) - 1 : Number(pngs.at(-1)!.slice(0, 5));
  const count = last - first + 1;
  const fps = String(film.fps);
  const name = o.name ?? `${o.film.replace('/', '-')}-${format}`;
  const dir = o.out ?? join('out', o.film, 'deliver', 'web');
  mkdirSync(dir, { recursive: true });
  const width = o.width ?? 1600;
  // The range by a trim filter, not -frames:v: ffmpeg 6.1 stops a -frames:v encode without flushing libvpx, so its
  // first pass lacks the end-of-stream stats and the second pass refuses to start.
  const input = ['-framerate', fps, '-start_number', String(first), '-i', join(framesDir, '%05d.png'), '-an'];
  const trim = `trim=end_frame=${count},setpts=PTS-STARTPTS,`;
  const gop = String(film.fps * 2);
  console.log(`web ${o.film} ${format}: frames ${first}–${last} (${(count / film.fps).toFixed(2)} s) → ${dir}/${name}.* at ${width} px`);

  const mp4 = await fit('mp4 ', 20, 34, 1, o.budgetKb, 4, async (crf) => {
    const f = join(dir, `${name}.mp4`);
    await ffmpeg(['-y', ...input, '-vf', `${trim}scale=${width}:-2:flags=lanczos,${to709}`, '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-crf', String(crf), '-preset', 'veryslow', '-tune', 'film', '-g', gop, '-keyint_min', gop, '-sc_threshold', '0', '-pix_fmt', 'yuv420p', ...color, '-tag:v', 'avc1', '-movflags', '+faststart', f]);
    return f;
  });
  const webm = await fit('webm', 30, 50, 2, o.webmBudgetKb ?? o.budgetKb, 9, async (crf) => {
    const f = join(dir, `${name}.webm`);
    const common = ['-vf', `${trim}scale=${width}:-2:flags=lanczos`, '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', String(crf), '-row-mt', '1', '-g', gop, '-pix_fmt', 'yuv420p', ...color];
    // Two passes with the same settings (libvpx refuses a second pass whose lookahead differs from the first's).
    const two = ['-deadline', 'good', '-auto-alt-ref', '1', '-lag-in-frames', '25', '-passlogfile', join(dir, `${name}-vp9`)];
    await ffmpeg(['-y', ...input, ...common, ...two, '-cpu-used', '4', '-pass', '1', '-f', 'null', '-']);
    await ffmpeg(['-y', ...input, ...common, ...two, '-cpu-used', '1', '-pass', '2', f]);
    return f;
  });

  // The poster: the frame the reduced-motion visitor sees, and what shows while the video loads.
  const posterFrame = join(framesDir, `${String(first + Math.round((o.poster ?? 0) * film.fps)).padStart(5, '0')}.png`);
  const poster = { jpg: join(dir, `${name}-poster.jpg`), webp: join(dir, `${name}-poster.webp`), avif: join(dir, `${name}-poster.avif`) };
  await ffmpeg(['-y', '-i', posterFrame, '-vf', `scale=${width}:-2:flags=lanczos`, '-q:v', '3', poster.jpg]);
  await ffmpeg(['-y', '-i', posterFrame, '-vf', `scale=${width}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '82', poster.webp]);
  await ffmpeg(['-y', '-i', posterFrame, '-vf', `scale=${width}:-2:flags=lanczos,format=yuv420p`, '-c:v', 'libaom-av1', '-still-picture', '1', '-crf', '30', '-cpu-used', '4', poster.avif]);
  for (const [k, f] of Object.entries(poster)) console.log(`  poster.${k} ${f} · ${kb(f).toFixed(0)} KB`);
  for (const f of readdirSync(dir).filter((n) => n.startsWith(`${name}-vp9`) && n.endsWith('.log'))) rmSync(join(dir, f));

  // The seam: last → first against the film's ordinary steps (sampled through the whole range).
  const frameFile = (i: number) => join(framesDir, `${String(i).padStart(5, '0')}.png`);
  const seam = await diff(frameFile(last), frameFile(first));
  const steps: number[] = [];
  for (let i = first; i < last; i += Math.max(1, Math.floor(count / 24))) steps.push(await diff(frameFile(i), frameFile(i + 1)));
  steps.sort((a, b) => a - b);
  const median = steps[Math.floor(steps.length / 2)];
  const p90 = steps[Math.floor(steps.length * 0.9)];
  // A film that wraps on a cut (a shot list starting with a cut at 0) is judged against its own cuts.
  const fmt = (o.format ?? '16:9') as '16:9';
  const cutTimes = film.camera
    ? film.camera.shots(fmt).filter((x) => x.at > 0 && !(x.glide && x.glide > 0) && !(x.dissolve && x.dissolve > 0)).map((x) => x.at)
    : (film.cutsAt?.(fmt) ?? []);
  const cutFrames = cutTimes
    .map((x) => Math.round(x * film.fps))
    .filter((i) => i > first && i <= last);
  const cuts: number[] = [];
  for (const i of cutFrames) cuts.push(await diff(frameFile(i - 1), frameFile(i)));
  const cutMax = cuts.length ? Math.max(...cuts) : 0;
  const smooth = seam <= p90 * 1.5 + 0.5;
  const verdict = smooth ? 'seamless (no bigger than an ordinary step)' : cuts.length && seam <= cutMax * 1.25 ? `a cut, like the film's own (its cuts: ${cuts.map((c) => c.toFixed(1)).join(', ')})` : '← the wrap shows: a jump the film does not make elsewhere';
  console.log(`  loop seam ${seam.toFixed(2)} (0–255 mean) · ordinary steps: median ${median.toFixed(2)}, p90 ${p90.toFixed(2)} · ${verdict}`);
  const wrap = smooth ? 'seamless' : cuts.length && seam <= cutMax * 1.25 ? "a cut, like the film's own cuts" : 'a visible jump';
  return { mp4, webm, poster, seam, median, p90, cuts, wrap };
}

if (process.argv[1]?.endsWith('web.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run web -- --film <project/film> [--format 16:9] [--name n] [--width 1600] [--budget KB] [--webm-budget KB] [--poster s] [--out dir] [--from s --to s] [--draft]');
    process.exit(1);
  }
  const n = (k: string) => (a[k] !== undefined ? Number(a[k]) : undefined);
  webMedia({
    film: a.film,
    format: a.format,
    name: a.name,
    width: n('width'),
    budgetKb: n('budget'),
    webmBudgetKb: n('webm-budget'),
    poster: n('poster'),
    out: a.out,
    from: n('from'),
    to: n('to'),
    draft: a.draft !== undefined,
  }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
