/**
 * Encode rendered frames (+ the mastered score) into deliverables.
 *
 *   npm run encode -- --film hashmrk/pago [--format 16:9] [--preset master|social|hero|review|draft]
 *                     [--lufs -14] [--from 0 --to 6.5] [--audio audio-r2 --tag sound-r2]
 *
 * master: H.264 High, CRF 16, AAC 320k, the score's own loudness (−16 LUFS).
 * social: same picture, audio re-mastered to −14 LUFS (where the feeds normalise).
 * hero:   muted, a time range, small H.264 + VP9 WebM and a poster JPEG, for a
 *         landing-page loop (show the poster to visitors who reduce motion).
 * review: a light copy for the owner's phone (long side 1280, CRF 21, AAC 192k at
 *         −14 LUFS, ~6 MB for 18 s): what gets sent for notes.
 * draft:  the review settings on the draft frames (`npm run render -- --draft`):
 *         a quick look from the studio, never mistaken for a final.
 */
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { loadFilmNode } from './lib/films';
import { master as masterAudio } from './score';
import { args, ffmpeg } from './lib/session';

const color = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const scaleTo709 = 'scale=out_color_matrix=bt709:out_range=tv';

export async function encode(opts: { film: string; format?: string; preset?: string; lufs?: number; from?: number; to?: number; fps?: number; audio?: string; tag?: string }) {
  const format = (opts.format ?? '16:9').replace(':', 'x');
  const base = join('out', opts.film);
  const preset0 = opts.preset ?? 'master';
  const frames = join(base, preset0 === 'draft' ? `${format}-draft` : format, 'frames', '%05d.png');
  const fps = String(opts.fps ?? (await loadFilmNode(opts.film)).fps);
  const preset = opts.preset ?? 'master';
  const name = opts.film.replace('/', '-');
  const dir = join(base, 'deliver');
  mkdirSync(dir, { recursive: true });

  if (preset === 'hero') {
    const ss = opts.from ?? 0;
    const dur = (opts.to ?? ss + 6) - ss;
    const range = ['-ss', String(ss), '-t', String(dur)];
    const mp4 = join(dir, `${name}-${format}-hero.mp4`);
    const webm = join(dir, `${name}-${format}-hero.webm`);
    const poster = join(dir, `${name}-${format}-hero.jpg`);
    await ffmpeg(['-y', '-framerate', fps, '-i', frames, ...range, '-an', '-vf', `scale=1600:-2:flags=lanczos,${scaleTo709}`, '-c:v', 'libx264', '-profile:v', 'high', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', ...color, '-movflags', '+faststart', mp4]);
    await ffmpeg(['-y', '-framerate', fps, '-i', frames, ...range, '-an', '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-row-mt', '1', '-pix_fmt', 'yuv420p', webm]);
    await ffmpeg(['-y', '-framerate', fps, '-i', frames, '-ss', String(ss), '-frames:v', '1', '-vf', 'scale=1600:-2:flags=lanczos', '-q:v', '3', poster]);
    for (const f of [mp4, webm, poster]) console.log(`  ${f} · ${(statSync(f).size / 1024).toFixed(0)} KB`);
    return [mp4, webm, poster];
  }

  // --audio audio-r2 takes another score render (an A/B: the same picture with another sound).
  const audioDir = join(base, opts.audio ?? 'audio');
  let audio = join(audioDir, 'master.wav');
  if (preset === 'social' || preset === 'review' || preset === 'draft' || opts.lufs) {
    const target = opts.lufs ?? -14;
    const out = join(audioDir, `master${target}.wav`);
    const m = await masterAudio(join(audioDir, 'mix.wav'), out, target, -1);
    console.log(`  audio re-mastered: ${m.integrated.toFixed(1)} LUFS · ${m.truePeak.toFixed(1)} dBTP`);
    audio = out;
  }
  const hasAudio = existsSync(audio);
  const review = preset === 'review' || preset === 'draft';
  const out = join(dir, `${name}-${format}${preset === 'social' || review ? `-${preset}` : ''}${opts.tag ? `-${opts.tag}` : ''}.mp4`);
  const fit = format.startsWith('9x') || format === '4x5' ? 'scale=-2:1280:flags=lanczos,' : 'scale=1280:-2:flags=lanczos,';
  await ffmpeg([
    '-y',
    '-framerate', fps,
    '-i', frames,
    ...(hasAudio ? ['-i', audio] : []),
    '-vf', `${review ? fit : ''}${scaleTo709}`,
    '-c:v', 'libx264', '-profile:v', 'high', '-crf', review ? '21' : preset === 'social' ? '18' : '16', '-preset', 'slow', '-tune', 'film', '-pix_fmt', 'yuv420p', ...color,
    ...(hasAudio ? ['-c:a', 'aac', '-b:a', review ? '192k' : '320k', '-ar', '48000', '-shortest'] : []),
    '-movflags', '+faststart',
    out,
  ]);
  console.log(`  ${out} · ${(statSync(out).size / 1024 / 1024).toFixed(1)} MB${hasAudio ? '' : ' (no audio: run npm run score first)'}`);
  return [out];
}

if (process.argv[1]?.endsWith('encode.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run encode -- --film <project/film> [--format 16:9] [--preset master|social|hero|review|draft] [--lufs -14] [--from s --to s]');
    process.exit(1);
  }
  encode({ film: a.film, format: a.format, preset: a.preset, lufs: a.lufs ? Number(a.lufs) : undefined, from: a.from ? Number(a.from) : undefined, to: a.to ? Number(a.to) : undefined, audio: a.audio, tag: a.tag }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
