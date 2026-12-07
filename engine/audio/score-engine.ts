import type { Film } from '../../core/film';
import { assetUrl } from '../assets';
import { EQ_HIGH_HZ, EQ_LOW_HZ, type MixOverrides, type ReverbSpec, type Score, type ScoreKit, type TrackSpec } from '../../core/score';

export const SAMPLE_RATE = 48000;

const dbToGain = (db: number) => Math.pow(10, db / 20);

/** mulberry32: small, fast, seeded. */
export function seeded(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stereo room impulse: decaying noise whose highs die first, after a pre-delay. */
function impulse(ctx: BaseAudioContext, spec: ReverbSpec, random: () => number): AudioBuffer {
  const sr = ctx.sampleRate;
  const pre = Math.round(spec.predelay * sr);
  const len = pre + Math.round(spec.seconds * sr);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / (len - pre);
      // One-pole low-pass whose cutoff falls from ~16 kHz to `damp` over the tail.
      const fc = 16000 * Math.pow(spec.damp / 16000, x);
      const a = 1 - Math.exp((-2 * Math.PI * fc) / sr);
      lp += a * (random() * 2 - 1 - lp);
      d[i] = lp * Math.exp(-spec.decay * x * 6);
    }
    // Soft onset so the first reflection does not click.
    for (let i = 0; i < Math.min(len - pre, 240); i++) d[pre + i] *= i / 240;
  }
  return buf;
}

/** One render of the score graph: the mastered mix, or one track's stem (dry on channels 0–1, its reverb on 2–3). */
type Pass = { kind: 'mix' } | { kind: 'stem'; id: string };

async function build(film: Film, score: Score, ctx: OfflineAudioContext, pass: Pass, samples: Map<string, Promise<ArrayBuffer>>, mix: MixOverrides = {}): Promise<void> {
  const random = seeded(0x5eed);
  const master = ctx.createGain();
  const stem = pass.kind === 'stem' ? pass.id : null;

  // Master chain: rumble filter → glue compressor → safety limiter. Loudness is set after, in ffmpeg (two-pass).
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 22;
  hp.Q.value = 0.5;
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -20;
  glue.ratio.value = 1.6;
  glue.knee.value = 8;
  glue.attack.value = 0.02;
  glue.release.value = 0.25;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.ratio.value = 20;
  limiter.knee.value = 0;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.06;

  const reverbIn = ctx.createGain();
  const conv = ctx.createConvolver();
  conv.normalize = true;
  conv.buffer = impulse(ctx, { ...score.reverb, ...(mix.room ?? {}) }, seeded(0x2e7e7b));
  const reverbOut = ctx.createGain();
  reverbOut.gain.value = dbToGain(mix.reverb ?? score.reverb.gain);
  reverbIn.connect(conv).connect(reverbOut);

  if (stem) {
    // A stem pass: pre-master, the track dry on 0–1 and its own reverb return on 2–3, so stems + returns sum to
    // the mix bus and a mixer can ride a track and its tail together.
    ctx.destination.channelCount = 4;
    ctx.destination.channelCountMode = 'explicit';
    ctx.destination.channelInterpretation = 'discrete';
    const merge = ctx.createChannelMerger(4);
    const dry = ctx.createChannelSplitter(2);
    const wet = ctx.createChannelSplitter(2);
    master.connect(dry);
    reverbOut.connect(wet);
    dry.connect(merge, 0, 0);
    dry.connect(merge, 1, 1);
    wet.connect(merge, 0, 2);
    wet.connect(merge, 1, 3);
    merge.connect(ctx.destination);
  } else {
    reverbOut.connect(master);
    master.connect(hp).connect(glue).connect(limiter).connect(ctx.destination);
  }

  const inputs = new Map<string, AudioNode>();
  for (const tr of score.tracks) {
    // In a stem pass the other tracks' voices go to a node that reaches nothing (the graph never pulls them).
    inputs.set(tr.id, stem && stem !== tr.id ? ctx.createGain() : trackStrip(ctx, tr, master, reverbIn, mix));
  }

  const kit: ScoreKit = {
    ctx,
    duration: film.duration,
    track(id) {
      const n = inputs.get(id);
      if (!n) throw new Error(`Score has no track "${id}"`);
      return n;
    },
    take(id) {
      const tr = score.tracks.find((x) => x.id === id);
      return mix.takes?.[id] ?? tr?.takes?.[0] ?? 'main';
    },
    async sample(path) {
      let p = samples.get(path);
      if (!p) {
        p = fetch(assetUrl(path)).then((r) => {
          if (!r.ok) throw new Error(`Sample ${path}: ${r.status}`);
          return r.arrayBuffer();
        });
        samples.set(path, p);
      }
      return ctx.decodeAudioData((await p).slice(0));
    },
    random,
    automate(param, f, t0, t1, rate = 200) {
      const n = Math.max(2, Math.ceil((t1 - t0) * rate));
      const values = new Float32Array(n);
      for (let i = 0; i < n; i++) values[i] = f(t0 + ((t1 - t0) * i) / (n - 1));
      // Hold the curve's first value from time 0 too: a param left at its default (a gain of 1) until t0
      // lets a voice that starts a hair early click.
      param.value = values[0];
      param.setValueAtTime(values[0], t0);
      param.setValueCurveAtTime(values, t0, Math.max(1e-3, t1 - t0));
    },
  };
  await score.build(kit);
}

export function shelf(ctx: BaseAudioContext, type: 'lowshelf' | 'highshelf', hz: number, db: number): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.gain.value = db;
  return f;
}

function trackStrip(ctx: BaseAudioContext, tr: TrackSpec, master: AudioNode, reverbIn: AudioNode, mix: MixOverrides): AudioNode {
  const o = mix.tracks?.[tr.id] ?? {};
  const input = ctx.createGain();
  // Tone: two shelves (flat unless the track or the mix sets them).
  const eq = { ...(tr.eq ?? {}), ...(mix.eq?.[tr.id] ?? {}) };
  let head: AudioNode = input;
  if (eq.low) head = head.connect(shelf(ctx, 'lowshelf', EQ_LOW_HZ, eq.low));
  if (eq.high) head = head.connect(shelf(ctx, 'highshelf', EQ_HIGH_HZ, eq.high));
  const pan = ctx.createStereoPanner();
  pan.pan.value = tr.pan ?? 0;
  const fader = ctx.createGain();
  fader.gain.value = o.mute ?? tr.mute ? 0 : dbToGain(o.gain ?? tr.gain);
  head.connect(pan).connect(fader).connect(master);
  const sendLevel = mix.sends?.[tr.id] ?? tr.send;
  if (sendLevel) {
    // Post-fader send.
    const send = ctx.createGain();
    send.gain.value = sendLevel;
    fader.connect(send).connect(reverbIn);
  }
  return input;
}

/** 32-bit float stereo WAV. */
export function encodeWav(buf: AudioBuffer): Uint8Array {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const dataBytes = n * ch * 4;
  const out = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(out);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 3, true); // IEEE float
  v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true);
  v.setUint32(28, buf.sampleRate * ch * 4, true);
  v.setUint16(32, ch * 4, true);
  v.setUint16(34, 32, true);
  str(36, 'data');
  v.setUint32(40, dataBytes, true);
  const chans = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++, o += 4) v.setFloat32(o, chans[c][i], true);
  return new Uint8Array(out);
}

/**
 * Render the mix and, with `stems`, per track its dry stem (`stem-<id>`) and its own reverb return
 * (`wet-<id>`), plus the summed return (`stem-reverb`). Stems are pre-master: Σ stem + Σ wet = the mix bus.
 * `only` limits the work to the names listed; `mix` renders with a mixer's faders, mutes and takes.
 */
export async function renderScoreBuffers(
  film: Film,
  opts: { sampleRate?: number; stems?: boolean; only?: string[]; mix?: MixOverrides } = {},
): Promise<Record<string, AudioBuffer>> {
  const score = film.score;
  if (!score) throw new Error(`Film ${film.id} has no score`);
  const sr = opts.sampleRate ?? SAMPLE_RATE;
  const length = Math.ceil(film.duration * sr);
  const samples = new Map<string, Promise<ArrayBuffer>>();
  const out: Record<string, AudioBuffer> = {};
  const want = (name: string) => !opts.only || opts.only.includes(name);
  if (want('mix')) {
    const ctx = new OfflineAudioContext(2, length, sr);
    await build(film, score, ctx, { kind: 'mix' }, samples, opts.mix);
    out.mix = await ctx.startRendering();
  }
  if (!opts.stems && !opts.only?.some((n) => n !== 'mix')) return out;
  const needReverb = want('stem-reverb') && (opts.stems || opts.only?.includes('stem-reverb'));
  let reverb: AudioBuffer | null = null;
  for (const tr of score.tracks) {
    if (!(needReverb || want(`stem-${tr.id}`) || want(`wet-${tr.id}`))) continue;
    const ctx = new OfflineAudioContext(4, length, sr);
    await build(film, score, ctx, { kind: 'stem', id: tr.id }, samples, opts.mix);
    const four = await ctx.startRendering();
    const dry = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: sr });
    const wet = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: sr });
    for (let c = 0; c < 2; c++) {
      dry.copyToChannel(four.getChannelData(c), c);
      wet.copyToChannel(four.getChannelData(c + 2), c);
    }
    out[`stem-${tr.id}`] = dry;
    out[`wet-${tr.id}`] = wet;
    if (needReverb) {
      reverb ??= new AudioBuffer({ numberOfChannels: 2, length, sampleRate: sr });
      for (let c = 0; c < 2; c++) {
        const acc = reverb.getChannelData(c);
        const w = wet.getChannelData(c);
        for (let i = 0; i < length; i++) acc[i] += w[i];
      }
    }
  }
  if (reverb) out['stem-reverb'] = reverb;
  return out;
}

/** WAV files of the mix and stems (per-track reverb returns stay in memory; files carry the summed return). */
export async function renderScore(film: Film, opts: { sampleRate?: number; stems?: boolean; mix?: MixOverrides } = {}): Promise<Record<string, Uint8Array>> {
  const bufs = await renderScoreBuffers(film, opts);
  return Object.fromEntries(
    Object.entries(bufs)
      .filter(([k]) => !k.startsWith('wet-'))
      .map(([k, b]) => [k, encodeWav(b)]),
  );
}
