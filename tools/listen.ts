/**
 * A listening report for a rendered score, for when nobody can listen: what
 * the numbers say about how it will sound, and a picture of it.
 *
 *   npm run listen -- --film hashmrk/pago [--dir audio-b]
 *
 * Reads out/<film>/audio (run `npm run score` first) and prints:
 *   master   loudness, true peak, LRA (EBU R128)
 *   bands    RMS per band (sub / low / mid / high)
 *   phone    loudness through a phone speaker's band (HP 280 Hz, LP 12 kHz):
 *            the loss tells how much of the score a phone throws away
 *   width    side vs mid energy (dB) and the L/R correlation: 0 dB side = very
 *            wide, −20 dB ≈ mono
 *   centroid where the spectrum's weight sits (Hz): dull below ~1 kHz
 *   stems    each stem's RMS and peak, and its share of the mix's energy
 * and writes scratch/<film>-listen.png: the master's spectrogram over the
 * stems' lanes, with the film's cues and markers as lines.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { loadFilmNode } from './lib/films';
import { args, ffmpeg } from './lib/session';
import { bands, measure } from './score';

const a = args();
if (!a.film) {
  console.error('usage: npm run listen -- --film <project/film>');
  process.exit(1);
}
const film = await loadFilmNode(a.film);
const dir = join('out', a.film, a.dir ?? 'audio');
const masterFile = join(dir, 'master.wav');
if (!existsSync(masterFile)) {
  console.error(`No ${masterFile}: run npm run score -- --film ${a.film}`);
  process.exit(1);
}

const vol = async (file: string, filter = 'anull') => {
  const log = await ffmpeg(['-i', file, '-af', `${filter},volumedetect`, '-f', 'null', '-']);
  return { mean: Number(/mean_volume: (-?[\d.]+) dB/.exec(log)?.[1] ?? NaN), max: Number(/max_volume: (-?[\d.]+) dB/.exec(log)?.[1] ?? NaN) };
};

const m = await measure(masterFile);
console.log(`${film.id} · listening report`);
console.log(`  master    ${m.integrated.toFixed(1)} LUFS · ${m.truePeak.toFixed(1)} dBTP · LRA ${m.lra.toFixed(1)} LU`);
const b = await bands(masterFile);
console.log(`  bands     ${Object.entries(b).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(' · ')} dBFS RMS`);

// A phone speaker: almost nothing under ~300 Hz, little over 12 kHz.
const phoneLog = await ffmpeg(['-i', masterFile, '-af', 'highpass=f=280:p=2,highpass=f=280:p=2,lowpass=f=12000,loudnorm=print_format=json', '-f', 'null', '-']);
const phone = Number(JSON.parse(phoneLog.slice(phoneLog.lastIndexOf('{'), phoneLog.lastIndexOf('}') + 1)).input_i);
console.log(`  phone     ${phone.toFixed(1)} LUFS through a phone's band · loss ${(m.integrated - phone).toFixed(1)} LU`);

const mid = await vol(masterFile, 'pan=mono|c0=0.5*c0+0.5*c1');
const side = await vol(masterFile, 'pan=mono|c0=0.5*c0-0.5*c1');
const corrLog = await ffmpeg(['-i', masterFile, '-af', 'aphasemeter=video=0,ametadata=print:key=lavfi.aphasemeter.phase:file=-', '-f', 'null', '-']).catch(() => '');
const phases = [...corrLog.matchAll(/lavfi\.aphasemeter\.phase=(-?[\d.]+)/g)].map((x) => Number(x[1]));
const corr = phases.length ? phases.reduce((s, x) => s + x, 0) / phases.length : NaN;
console.log(`  width     side ${(side.mean - mid.mean).toFixed(1)} dB under mid · L/R correlation ${isFinite(corr) ? corr.toFixed(2) : '—'}`);

const specLog = await ffmpeg(['-i', masterFile, '-af', 'pan=mono|c0=0.5*c0+0.5*c1,aspectralstats=measure=centroid,ametadata=print:key=lavfi.aspectralstats.1.centroid:file=-', '-f', 'null', '-']).catch(() => '');
const cents = [...specLog.matchAll(/centroid=([\d.]+)/g)].map((x) => Number(x[1])).filter((x) => x > 0);
// Weight frames by nothing fancy: the median is robust to silence at the head and tail.
cents.sort((x, y) => x - y);
console.log(`  centroid  ${cents.length ? Math.round(cents[Math.floor(cents.length / 2)]) : '—'} Hz (median over the film)`);

const stems = readdirSync(dir)
  .filter((f) => f.startsWith('stem-') && f.endsWith('.wav'))
  .map((f) => f.slice(5, -4));
const mixVol = await vol(join(dir, 'mix.wav'));
console.log(`  stems     (pre-master; share = the stem's energy against the mix bus's)`);
for (const s of stems) {
  const v = await vol(join(dir, `stem-${s}.wav`));
  const share = Math.pow(10, (v.mean - mixVol.mean) / 10) * 100;
  console.log(`    ${s.padEnd(8)} RMS ${v.mean.toFixed(1).padStart(6)} · peak ${v.max.toFixed(1).padStart(6)} dBFS · ${share.toFixed(1).padStart(5)}% of the mix`);
}

// Moments: at every sounding cue and marker, the stems' RMS over the next 120 ms, loudest first. An event's own stem
// should lead at its moment (a tick on its tap, the accent on the landing); a bed that leads there masks it.
const readWav = (file: string) => {
  const b = readFileSync(file);
  const data = b.indexOf('data', 12);
  const f = new Float32Array(b.buffer.slice(b.byteOffset + data + 8, b.byteOffset + b.length - ((b.length - data - 8) % 8)));
  return f; // interleaved stereo
};
const sr = 48000;
const waves = Object.fromEntries(stems.map((s) => [s, readWav(join(dir, `stem-${s}.wav`))]));
const rmsAt = (w: Float32Array, t: number, len = 0.12) => {
  const a = Math.max(0, Math.floor(t * sr)) * 2;
  const z = Math.min(w.length, Math.floor((t + len) * sr) * 2);
  let acc = 0;
  for (let i = a; i < z; i++) acc += w[i] * w[i];
  return 10 * Math.log10(acc / Math.max(1, z - a) + 1e-12);
};
const moments = [
  ...film.cues.filter((c) => c.voice).map((c) => ({ t: c.t, label: `${c.kind} ${c.label ?? ''}` })),
  ...film.markers.map((mk) => ({ t: mk.t, label: `· ${mk.label}` })),
].sort((x, y) => x.t - y.t);
console.log('  moments   (stem RMS dBFS over 120 ms from each cue and marker, loudest first)');
for (const mo of moments) {
  const lv = stems.map((s) => ({ s, db: rmsAt(waves[s], mo.t) })).sort((x, y) => y.db - x.db).slice(0, 3);
  console.log(`    ${mo.t.toFixed(2).padStart(6)}s ${mo.label.slice(0, 22).padEnd(22)} ${lv.map((x) => `${x.s} ${x.db.toFixed(0)}`).join(' · ')}`);
}

// The picture: spectrogram (log frequency) over the stems' lanes, cues and markers drawn across both.
const W = 1800;
const specH = 360;
const laneH = 70;
const out = resolve('scratch', `${a.film.replace('/', '-')}-${a.dir ?? 'audio'}-listen.png`);
const x = (t: number) => Math.round((t / film.duration) * W);
const lines = [
  ...film.cues.filter((c) => c.kind === 'tap' || c.kind === 'key').map((c) => `drawbox=x=${x(c.t)}:y=0:w=1:h=ih:color=0xff6a2b@0.55:t=fill`),
  ...film.markers.map((mk) => `drawbox=x=${x(mk.t)}:y=0:w=1:h=ih:color=white@0.25:t=fill`),
];
const font = resolve('studio/fonts/JetBrainsMono-Medium.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
const inputs = ['-i', masterFile, ...stems.flatMap((s) => ['-i', join(dir, `stem-${s}.wav`)])];
const graph = [
  `[0:a]showspectrumpic=s=${W}x${specH}:legend=0:fscale=log:scale=log:color=intensity:gain=1.6,format=rgb24,drawtext=fontfile='${font}':text='master · spectrogram (log Hz)':x=8:y=6:fontsize=14:fontcolor=white@0.85[spec]`,
  ...stems.map(
    (s, i) =>
      `[${i + 1}:a]showwavespic=s=${W}x${laneH}:split_channels=0:scale=sqrt:colors=0xd0d0d6,format=rgb24,drawtext=fontfile='${font}':text='${s}':x=8:y=6:fontsize=13:fontcolor=white@0.85[l${i}]`,
  ),
  `[spec]${stems.map((_, i) => `[l${i}]`).join('')}vstack=inputs=${stems.length + 1},${lines.join(',')}`,
];
await ffmpeg(['-y', ...inputs, '-filter_complex', graph.join(';'), '-frames:v', '1', out]);
console.log(`  picture   ${out}`);
