import type { ScoreKit } from '../../core/score';

/**
 * Small synth voices for scoring UI films. Each schedules itself on an
 * OfflineAudioContext at film time t; nothing reads the wall clock.
 */

export const hz = (note: string): number => {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(note);
  if (!m) throw new Error(`Bad note ${note}`);
  const base = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1] as 'C'];
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const semis = base + acc + (Number(m[3]) - 4) * 12;
  return 440 * Math.pow(2, semis / 12);
};

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
export function noise(kit: ScoreKit): AudioBuffer {
  let b = noiseCache.get(kit.ctx);
  if (!b) {
    const sr = kit.ctx.sampleRate;
    b = kit.ctx.createBuffer(2, sr * 4, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = kit.random() * 2 - 1;
    }
    noiseCache.set(kit.ctx, b);
  }
  return b;
}

function env(param: AudioParam, t: number, peak: number, attack: number, decay: number) {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.setTargetAtTime(0, t + attack, decay / 4);
}

/** A key tick: a short filtered noise burst plus a tiny knock. */
export function tick(kit: ScoreKit, dest: AudioNode, t: number, o: { gain?: number; tone?: number; knock?: number } = {}) {
  const { ctx } = kit;
  const g = o.gain ?? 1;
  const src = ctx.createBufferSource();
  src.buffer = noise(kit);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1400 * (o.tone ?? 1);
  const bp = ctx.createBiquadFilter();
  bp.type = 'peaking';
  bp.frequency.value = 3500 * (o.tone ?? 1);
  bp.Q.value = 9;
  bp.gain.value = 9;
  const amp = ctx.createGain();
  env(amp.gain, t, 0.5 * g, 0.0008, 0.035);
  src.connect(hp).connect(bp).connect(amp).connect(dest);
  src.start(t, kit.random() * 3, 0.12);

  const k = ctx.createOscillator();
  k.type = 'sine';
  k.frequency.setValueAtTime(620 * (o.tone ?? 1), t);
  k.frequency.exponentialRampToValueAtTime(170, t + 0.04);
  const ka = ctx.createGain();
  env(ka.gain, t, 0.35 * g * (o.knock ?? 1), 0.0015, 0.05);
  k.connect(ka).connect(dest);
  k.start(t);
  k.stop(t + 0.2);
}

/** A sustained voice of detuned oscillators through a resonant low-pass, both shaped by curves. */
export function pad(
  kit: ScoreKit,
  dest: AudioNode,
  o: {
    notes: number[];
    t0: number;
    t1: number;
    type?: OscillatorType;
    detune?: number;
    voices?: number;
    cutoff: (t: number) => number;
    q?: number;
    level: (t: number) => number;
  },
) {
  const { ctx } = kit;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = o.q ?? 0.7;
  kit.automate(lp.frequency, o.cutoff, o.t0, o.t1);
  const amp = ctx.createGain();
  kit.automate(amp.gain, o.level, o.t0, o.t1);
  lp.connect(amp).connect(dest);
  const voices = o.voices ?? 2;
  for (const f of o.notes) {
    for (let v = 0; v < voices; v++) {
      const osc = ctx.createOscillator();
      osc.type = o.type ?? 'sawtooth';
      osc.frequency.value = f;
      const spread = voices > 1 ? (v / (voices - 1)) * 2 - 1 : 0;
      osc.detune.value = spread * (o.detune ?? 6);
      const g = ctx.createGain();
      g.gain.value = 1 / (voices * o.notes.length);
      osc.connect(g).connect(lp);
      // Random phase start so stacked saws do not phase-lock into a buzz.
      osc.start(Math.max(0, o.t0 - kit.random() * 0.01));
      osc.stop(o.t1 + 0.05);
    }
  }
}

/** Noise under a low-pass: the room. */
export function room(kit: ScoreKit, dest: AudioNode, o: { t0: number; t1: number; cutoff: number; level: (t: number) => number }) {
  const { ctx } = kit;
  const src = ctx.createBufferSource();
  src.buffer = noise(kit);
  src.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = o.cutoff;
  lp.Q.value = 0.4;
  const amp = ctx.createGain();
  kit.automate(amp.gain, o.level, o.t0, o.t1);
  src.connect(lp).connect(amp).connect(dest);
  src.start(o.t0);
  src.stop(o.t1);
}

/** A low thump: sine with a fast pitch drop. */
export function thump(kit: ScoreKit, dest: AudioNode, t: number, o: { from?: number; to?: number; decay?: number; gain?: number } = {}) {
  const { ctx } = kit;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(o.from ?? 110, t);
  osc.frequency.exponentialRampToValueAtTime(o.to ?? 42, t + 0.12);
  const amp = ctx.createGain();
  env(amp.gain, t, o.gain ?? 0.8, 0.004, o.decay ?? 0.9);
  osc.connect(amp).connect(dest);
  osc.start(t);
  osc.stop(t + (o.decay ?? 0.9) * 2 + 0.1);
}

/** Filtered noise sweeping up into a moment. */
export function riser(kit: ScoreKit, dest: AudioNode, o: { t0: number; t1: number; from?: number; to?: number; gain?: number }) {
  const { ctx } = kit;
  const src = ctx.createBufferSource();
  src.buffer = noise(kit);
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  const from = o.from ?? 300;
  const to = o.to ?? 4000;
  kit.automate(bp.frequency, (t) => from * Math.pow(to / from, Math.min(1, Math.max(0, (t - o.t0) / (o.t1 - o.t0)))), o.t0, o.t1 + 0.3);
  const amp = ctx.createGain();
  kit.automate(amp.gain, (t) => {
    const k = Math.min(1, Math.max(0, (t - o.t0) / (o.t1 - o.t0)));
    return (o.gain ?? 0.25) * k * k * (t > o.t1 ? Math.exp(-(t - o.t1) * 18) : 1);
  }, o.t0, o.t1 + 0.3);
  src.connect(bp).connect(amp).connect(dest);
  src.start(o.t0);
  src.stop(o.t1 + 0.3);
}

/** Play a decoded sample at t. */
export function play(kit: ScoreKit, dest: AudioNode, buf: AudioBuffer, t: number, o: { gain?: number; rate?: number; offset?: number } = {}) {
  const src = kit.ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = o.rate ?? 1;
  const amp = kit.ctx.createGain();
  amp.gain.value = o.gain ?? 1;
  src.connect(amp).connect(dest);
  src.start(t, o.offset ?? 0);
}
