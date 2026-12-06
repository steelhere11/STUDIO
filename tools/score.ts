/**
 * Render a film's score: the mix, one stem per track plus the reverb return
 * (stems are pre-master and sum to the mix bus), then the master normalised
 * to the score's loudness target and true-peak ceiling (two-pass loudnorm).
 *
 *   npm run score -- --film hashmrk/pago [--no-stems] [--takes ticks=noise,pull=saw --dir audio-b]
 *                    [--mix projects/hashmrk/films/pago/mix-round2.json --dir audio-r2]
 *
 * --mix reads a mix (MixOverrides JSON: takes, faders, sends, the room) over
 * the film's own; --takes adds to it.
 *
 * Writes out/<film>/audio/{mix.wav, master.wav, stem-*.wav} and prints the
 * EBU R128 numbers of the master.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import type { MixOverrides } from '../core/score';
import { join } from 'node:path';

import { args, ffmpeg, openRenderPage } from './lib/session';

export interface Loudness {
  integrated: number;
  truePeak: number;
  lra: number;
  threshold: number;
}

export async function measure(file: string): Promise<Loudness> {
  const log = await ffmpeg(['-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-']);
  const json = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1));
  return { integrated: Number(json.input_i), truePeak: Number(json.input_tp), lra: Number(json.input_lra), threshold: Number(json.input_thresh) };
}

/**
 * Master to `target` LUFS with a `tp` dBTP ceiling: one static gain (no
 * dynamic loudnorm, so the mix's dynamics survive), then a true-peak limiter
 * only if that gain would cross the ceiling.
 */
export async function master(input: string, output: string, target: number, tp: number) {
  const m = await measure(input);
  const limit = Math.pow(10, (tp - 0.3) / 20).toFixed(4);
  const pass = async (gain: number) => {
    const needsLimit = m.truePeak + gain > tp;
    const chain = [`volume=${gain.toFixed(2)}dB`, ...(needsLimit ? [`aresample=192000`, `alimiter=limit=${limit}:attack=1:release=60:level=false`, `aresample=48000`] : [])];
    await ffmpeg(['-y', '-i', input, '-af', chain.join(','), '-ar', '48000', '-c:a', 'pcm_s24le', output]);
    return measure(output);
  };
  let gain = target - m.integrated;
  let out = await pass(gain);
  // The limiter shaves the transients' energy: give back what it took (twice at most), so the master lands on target.
  for (let i = 0; i < 2 && out.integrated < target - 0.15; i++) {
    gain += target - out.integrated;
    out = await pass(gain);
  }
  return out;
}

/** RMS per band (dBFS): a listening proxy for reviews (sub-heavy mixes vanish on phone speakers). */
export async function bands(file: string): Promise<Record<string, number>> {
  const defs: Record<string, string> = {
    'sub <60': 'lowpass=f=60:p=2,lowpass=f=60:p=2',
    'low 60-250': 'highpass=f=60:p=2,lowpass=f=250:p=2',
    'mid 250-2k': 'highpass=f=250:p=2,lowpass=f=2000:p=2',
    'high 2k+': 'highpass=f=2000:p=2',
  };
  const out: Record<string, number> = {};
  for (const [k, f] of Object.entries(defs)) {
    const log = await ffmpeg(['-i', file, '-af', `${f},volumedetect`, '-f', 'null', '-']);
    out[k] = Number(/mean_volume: (-?[\d.]+) dB/.exec(log)?.[1] ?? NaN);
  }
  return out;
}

/** `ticks=noise,pull=saw` → { ticks: 'noise', pull: 'saw' } */
export const parseTakes = (s?: string) => Object.fromEntries((s ?? '').split(',').filter(Boolean).map((kv) => kv.split('=') as [string, string]));

export async function renderScoreFiles(film: string, opts: { stems?: boolean; takes?: Record<string, string>; mix?: MixOverrides; dir?: string } = {}) {
  const session = await openRenderPage({ film, w: 64, h: 36, quality: 'draft' }, { width: 64, height: 36 });
  try {
    const dir = join('out', film, opts.dir ?? 'audio');
    mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    const mix = JSON.stringify({ ...(opts.mix ?? {}), takes: { ...(opts.mix?.takes ?? {}), ...(opts.takes ?? {}) } });
    const files = (await session.page.evaluate(`window.__render.score({ stems: ${opts.stems !== false}, mix: ${mix} })`)) as Record<string, string>;
    for (const [name, b64] of Object.entries(files)) writeFileSync(join(dir, `${name}.wav`), Buffer.from(b64, 'base64'));
    const spec = (await session.page.evaluate(`import('/engine/films.ts').then(m => m.loadFilm(${JSON.stringify(film)})).then(f => f.score.master)`)) as {
      loudness: number;
      truePeak: number;
    };
    const mixed = await measure(join(dir, 'mix.wav'));
    const mastered = await master(join(dir, 'mix.wav'), join(dir, 'master.wav'), spec.loudness, spec.truePeak);
    console.log(`score ${film}: ${Object.keys(files).length} files in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    console.log(`  mix     ${mixed.integrated.toFixed(1)} LUFS · ${mixed.truePeak.toFixed(1)} dBTP · LRA ${mixed.lra.toFixed(1)}`);
    console.log(`  master  ${mastered.integrated.toFixed(1)} LUFS · ${mastered.truePeak.toFixed(1)} dBTP (target ${spec.loudness} / ${spec.truePeak})`);
    const b = await bands(join(dir, 'master.wav'));
    console.log(`  bands   ${Object.entries(b).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · ')} dBFS RMS`);
    return { dir, mixed, mastered };
  } finally {
    await session.close();
  }
}

if (process.argv[1]?.endsWith('score.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run score -- --film <project/film> [--no-stems]');
    process.exit(1);
  }
  // --takes ticks=noise,pull=saw renders other takes (A/B) into --dir (default audio).
  const mix = a.mix ? (JSON.parse(readFileSync(a.mix, 'utf8')) as MixOverrides) : undefined;
  renderScoreFiles(a.film, { stems: a['no-stems'] !== 'true', takes: parseTakes(a.takes), mix, dir: a.dir }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
