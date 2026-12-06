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

/** A buffer's sample peak, dBFS. */
export function peakDb(buf: AudioBuffer): number {
  let p = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) for (const v of buf.getChannelData(c)) p = Math.max(p, Math.abs(v));
  return 20 * Math.log10(p + 1e-12);
}

/**
 * Play a decoded sample at t. `peak` (dBFS) first brings the sample's own peak
 * there: product sounds often ship quiet (HASHMRK's accents peak at −28 dBFS),
 * so a film sets the level it wants, not the level the file happens to have.
 */
export function play(kit: ScoreKit, dest: AudioNode, buf: AudioBuffer, t: number, o: { gain?: number; rate?: number; offset?: number; peak?: number } = {}) {
  const src = kit.ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = o.rate ?? 1;
  const amp = kit.ctx.createGain();
  amp.gain.value = (o.gain ?? 1) * (o.peak === undefined ? 1 : Math.pow(10, (o.peak - peakDb(buf)) / 20));
  src.connect(amp).connect(dest);
  src.start(t, o.offset ?? 0);
}

// ---------------------------------------------------------------- round 2: designed voices

/** Exponential decay from `peak` with time constant `tau` (s), after a linear attack. */
function expEnv(param: AudioParam, t: number, peak: number, attack: number, tau: number) {
  param.setValueAtTime(0, t);
  param.linearRampToValueAtTime(peak, t + attack);
  param.setTargetAtTime(0, t + attack, tau);
}

/**
 * A designed UI click: an edge (2 ms of band-passed noise), a small inharmonic
 * body (three modal partials, like a light plastic or glass tap) and a faint
 * low knock for weight on good speakers. Each hit varies a hair in pitch and
 * level (seeded), so repeated keys never machine-gun. `pan` places it where
 * the finger is on screen.
 */
export function click(
  kit: ScoreKit,
  dest: AudioNode,
  t: number,
  o: { gain?: number; pitch?: number; body?: number; edge?: number; edgeFreq?: number; knock?: number; pan?: number; decay?: number } = {},
) {
  const { ctx } = kit;
  const g = (o.gain ?? 1) * (1 + (kit.random() - 0.5) * 0.18);
  const f0 = (o.pitch ?? 1150) * (1 + (kit.random() - 0.5) * 0.035);
  const out = ctx.createStereoPanner();
  out.pan.value = Math.max(-1, Math.min(1, o.pan ?? 0));
  out.connect(dest);

  // Edge.
  const n = ctx.createBufferSource();
  n.buffer = noise(kit);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  // The edge's colour: 5.2 kHz is a crisp plastic tick; ~2.5–3 kHz is a soft one (round 3: "too high-pitched").
  bp.frequency.value = o.edgeFreq ?? 5200;
  bp.Q.value = 1.1;
  const ea = ctx.createGain();
  expEnv(ea.gain, t, 0.55 * g * (o.edge ?? 1), 0.0004, 0.0009);
  n.connect(bp).connect(ea).connect(out);
  n.start(t, kit.random() * 3, 0.03);

  // Body: inharmonic modes of a small stiff plate.
  const modes: [number, number, number][] = [
    [1, 0.5, 0.016],
    [2.32, 0.28, 0.009],
    [4.13, 0.14, 0.005],
  ];
  const decay = o.decay ?? 1;
  for (const [ratio, amp, tau] of modes) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f0 * ratio;
    const a = ctx.createGain();
    expEnv(a.gain, t, amp * g * (o.body ?? 1), 0.0006, tau * decay);
    osc.connect(a).connect(out);
    osc.start(t);
    osc.stop(t + tau * decay * 8 + 0.02);
  }

  // Knock.
  const k = ctx.createOscillator();
  k.type = 'sine';
  k.frequency.setValueAtTime(190, t);
  k.frequency.exponentialRampToValueAtTime(95, t + 0.03);
  const ka = ctx.createGain();
  expEnv(ka.gain, t, 0.22 * g * (o.knock ?? 1), 0.001, 0.014);
  k.connect(ka).connect(out);
  k.start(t);
  k.stop(t + 0.12);
}

const waveCache = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();
/** A band-limited wave with harmonics falling as 1/n^tilt (saw = 1, softer above): a warm, steady timbre. */
export function warmWave(kit: ScoreKit, tilt = 1.7, harmonics = 32, odd = 1): PeriodicWave {
  let m = waveCache.get(kit.ctx);
  if (!m) waveCache.set(kit.ctx, (m = new Map()));
  const key = `${tilt}:${harmonics}:${odd}`;
  let w = m.get(key);
  if (!w) {
    const real = new Float32Array(harmonics + 1);
    const imag = new Float32Array(harmonics + 1);
    for (let n = 1; n <= harmonics; n++) imag[n] = (n % 2 ? odd : 1) / Math.pow(n, tilt);
    w = kit.ctx.createPeriodicWave(real, imag);
    m.set(key, w);
  }
  return w;
}

/**
 * A wide, warm pad: per note, detuned voices of a soft wave spread across the
 * stereo field, each drifting slowly (a deterministic LFO on its detune), all
 * through one low-pass and one level, both curves of film time.
 */
export function warmPad(
  kit: ScoreKit,
  dest: AudioNode,
  o: {
    notes: number[];
    t0: number;
    t1: number;
    cutoff: (t: number) => number;
    level: (t: number) => number;
    voices?: number;
    detune?: number;
    width?: number;
    tilt?: number;
    q?: number;
  },
) {
  const { ctx } = kit;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = o.q ?? 0.6;
  kit.automate(lp.frequency, o.cutoff, o.t0, o.t1);
  const amp = ctx.createGain();
  kit.automate(amp.gain, o.level, o.t0, o.t1);
  lp.connect(amp).connect(dest);
  const voices = o.voices ?? 3;
  const wave = warmWave(kit, o.tilt ?? 1.7);
  o.notes.forEach((f, ni) => {
    for (let v = 0; v < voices; v++) {
      const spread = voices > 1 ? (v / (voices - 1)) * 2 - 1 : 0;
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(wave);
      osc.frequency.value = f;
      osc.detune.value = spread * (o.detune ?? 8);
      // Slow drift: each voice breathes at its own rate.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11 + 0.07 * ((v * 7 + ni * 3) % 5);
      const depth = ctx.createGain();
      depth.gain.value = 3.5;
      lfo.connect(depth).connect(osc.detune);
      const pan = ctx.createStereoPanner();
      // Alternate sides per note so the chord is wide but each pitch is not one-sided.
      pan.pan.value = spread * (o.width ?? 0.7) * (ni % 2 ? -1 : 1);
      const g = ctx.createGain();
      g.gain.value = 1 / (voices * o.notes.length);
      osc.connect(g).connect(pan).connect(lp);
      const start = Math.max(0, o.t0 - kit.random() * 0.01);
      osc.start(start);
      lfo.start(start);
      osc.stop(o.t1 + 0.05);
      lfo.stop(o.t1 + 0.05);
    }
  });
}

/**
 * An FM bell: a sine carrier modulated at `ratio` × its pitch, the modulation
 * index falling faster than the level (bright strike, pure tail).
 */
export function bell(kit: ScoreKit, dest: AudioNode, t: number, o: { note: number; gain?: number; ratio?: number; index?: number; decay?: number; pan?: number }) {
  const { ctx } = kit;
  const f = o.note;
  const car = ctx.createOscillator();
  car.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.frequency.value = f * (o.ratio ?? 3.5);
  const idx = ctx.createGain();
  const decay = o.decay ?? 1.6;
  expEnv(idx.gain, t, f * (o.index ?? 1.4), 0.002, decay * 0.18);
  mod.connect(idx).connect(car.frequency);
  const amp = ctx.createGain();
  expEnv(amp.gain, t, o.gain ?? 0.3, 0.003, decay / 3);
  const pan = ctx.createStereoPanner();
  pan.pan.value = o.pan ?? 0;
  car.connect(amp).connect(pan).connect(dest);
  car.start(t);
  mod.start(t);
  car.stop(t + decay * 2.5);
  mod.stop(t + decay * 2.5);
}

/**
 * Air moving: stereo noise through a band-pass that sweeps from → to
 * (exponentially) while the level swells and falls; the image travels from
 * pan[0] to pan[1]. Up for things that rise or open, down for things that drop.
 */
export function whoosh(
  kit: ScoreKit,
  dest: AudioNode,
  o: { t0: number; t1: number; from: number; to: number; gain?: number; q?: number; pan?: [number, number]; peak?: number },
) {
  const { ctx } = kit;
  const src = ctx.createBufferSource();
  src.buffer = noise(kit);
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = o.q ?? 0.9;
  const tail = 0.25;
  const k = (t: number) => Math.min(1, Math.max(0, (t - o.t0) / (o.t1 - o.t0)));
  kit.automate(bp.frequency, (t) => o.from * Math.pow(o.to / o.from, k(t)), o.t0, o.t1 + tail);
  const amp = ctx.createGain();
  const peak = o.peak ?? 0.6;
  kit.automate(
    amp.gain,
    (t) => {
      const x = k(t);
      const shape = x < peak ? Math.pow(x / peak, 2) : Math.pow((1 - x) / (1 - peak), 1.5);
      return (o.gain ?? 0.2) * (t > o.t1 ? 0 : shape);
    },
    o.t0,
    o.t1 + tail,
  );
  const pan = ctx.createStereoPanner();
  const [p0, p1] = o.pan ?? [0, 0];
  kit.automate(pan.pan, (t) => p0 + (p1 - p0) * k(t), o.t0, o.t1 + tail);
  src.connect(bp).connect(amp).connect(pan).connect(dest);
  src.start(o.t0, kit.random() * 2);
  src.stop(o.t1 + tail);
}

/** High, wide, quiet air: stereo noise in a band around `centre` Hz, its level a curve (sparkle over a pad). */
export function shimmer(kit: ScoreKit, dest: AudioNode, o: { t0: number; t1: number; level: (t: number) => number; centre?: number; q?: number }) {
  const { ctx } = kit;
  const src = ctx.createBufferSource();
  src.buffer = noise(kit);
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = o.centre ?? 6000;
  bp.Q.value = o.q ?? 0.8;
  const amp = ctx.createGain();
  kit.automate(amp.gain, o.level, o.t0, o.t1);
  src.connect(bp).connect(amp).connect(dest);
  src.start(o.t0, kit.random() * 2);
  src.stop(o.t1);
}
