/**
 * «Registrar un pago»: the score, in D (the app's pay accent is D5). Built on
 * the film's own cues and curves: the ticks sit on the taps and keys, the bed's
 * filter rides the camera, the swell turns major as the money lands.
 *
 * Round 3 (owner, 2026-12-06: "too high-pitched and dramatic"): every track's
 * first take is now `calm`: clicks with low bodies (560–820 Hz) and a soft
 * edge, the bed and the swell an octave down with little build, no riser, no
 * shimmer, low soft whooshes, one low bell note (D4) on the answer, a short
 * room (2.6 s) and small sends. Round 2's voices stay as takes; its whole mix
 * (takes, faders, sends, room) is `mix-round2.json` beside this file, for the
 * A/B: `npm run score -- --film hashmrk/pago --mix projects/hashmrk/films/pago/mix-round2.json --dir audio-r2`.
 */
import { clamp, ramp, smooth } from '../../../../core/curves';
import type { Cue } from '../../../../core/film';
import type { Score, ScoreKit } from '../../../../core/score';
import { bell, click, hz, pad, play, riser, room, shimmer, thump, tick, warmPad, whoosh } from '../../../../engine/audio/voices';
import { beats as B, layout, targets } from './beats';

export interface ScoreInputs {
  cues: Cue[];
  duration: number;
  /** |d log(distance) / dt| of the camera at t. */
  cameraSpeed: (t: number) => number;
  /** When the macro on «✓ Nadie atrasado» is on screen. */
  answered: number;
}

const box = (name: string, fb: { x: number; y: number; w: number; h: number }) => layout[name] ?? fb;
const menuPay = box('menuPay', { x: 210, y: 642, w: 163, h: 48 });
const row = box('row', { x: 16, y: 197, w: 361, h: 64 });
const amount = box('amount', { x: 16, y: 201, w: 361, h: 61 });
const transfer = box('transfer', { x: 196, y: 311, w: 178, h: 34 });
const sept = box('september', { x: 16, y: 394, w: 361, h: 58 });
const submit = box('submit', { x: 16, y: 780, w: 361, h: 48 });

/** Where each tapped thing sits across the screen (0 = left edge, 1 = right): the tick is panned there. */
const across: Record<string, number> = {
  [targets.plus]: (layout.plus?.x ?? 325) + (layout.plus?.w ?? 48) / 2,
  [targets.menuPay]: menuPay.x + menuPay.w * 0.6,
  [targets.row.split('@')[0]]: row.x + row.w * 0.3,
  [targets.amount]: amount.x + 60,
  [targets.september.split('@')[0]]: sept.x + sept.w * 0.25,
  [targets.transfer]: transfer.x + transfer.w / 2,
  [targets.submit]: submit.x + submit.w / 2,
  [targets.done]: 196,
};
const panOf = (c: Cue) => {
  const id = (c.target ?? '').split('@')[0];
  const x = c.kind === 'key' ? across[targets.amount] + 18 * B.amount.indexOf(c.label ?? '') : (across[id] ?? 196);
  return (x / 393 - 0.5) * 0.7;
};

/** A 12 dB/oct high-pass in front of a track (a voice connects to what this returns). */
function highpass(kit: ScoreKit, dest: AudioNode, hz0: number): AudioNode {
  const f = kit.ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hz0;
  f.Q.value = 0.6;
  f.connect(dest);
  return f;
}

export function makeScore({ cues, duration, cameraSpeed, answered }: ScoreInputs): Score {
  const landed = B.submit + B.payLatency;
  /** The sheet drops after «Listo»; the hero shows the payment's answer. */
  const dropped = B.done + 0.63;

  return {
    tracks: [
      { id: 'ticks', label: 'Ticks', color: '#EDEDED', gain: -7, send: 0.08, note: 'soft clicks · low bodies, a dull edge, panned to the finger', takes: ['calm', 'modal', 'noise'] },
      { id: 'pull', label: 'Bed', color: '#E55B00', gain: -18, send: 0.14, note: 'low D, warm and still · opens a little when the camera moves', takes: ['calm', 'warm', 'saw'] },
      { id: 'swell', label: 'Swell', color: '#E1B900', gain: -17, send: 0.24, note: 'D minor → D major as the money lands, low and level', takes: ['calm', 'warm', 'saw'] },
      { id: 'air', label: 'Air', color: '#9AD0EC', gain: -10, send: 0.2, note: 'low breaths: the bloom, the receipt rising, the sheet dropping', takes: ['calm', 'on', 'off'] },
      { id: 'room', label: 'Room tone', color: '#4BA88A', gain: -30, note: 'noise under 320 Hz' },
      { id: 'accent', label: 'Accent', color: '#397BE9', gain: -5, send: 0.2, note: "the app's own sounds: D5 «pago registrado», A5 on «Listo»", takes: ['calm', 'r2'] },
      { id: 'bell', label: 'Bell', color: '#C9A8F0', gain: -6, send: 0.3, note: 'one low soft D4 on «✓ Nadie atrasado»', takes: ['calm', 'on', 'off'] },
      { id: 'hit', label: 'Card', color: '#B9B9C0', gain: -12, send: 0.24, note: 'low thump and a soft D under the card' },
    ],
    // A short, dark room (round 2: 5.5 s): space without drama.
    reverb: { seconds: 2.6, decay: 1.4, damp: 2400, predelay: 0.015, gain: -6 },
    master: { loudness: -16, truePeak: -1.5 },
    async build(kit) {
      const T = (id: string) => kit.track(id);
      const end = duration;

      room(kit, T('room'), { t0: 0, t1: end, cutoff: 320, level: (t) => ramp(0, 1.2, t) * (1 - ramp(B.black + 0.5, end, t)) });

      // Ticks: every tap and key, where the finger is. Keys are lighter and higher; the tick of a charge is a check.
      const ticks = kit.take('ticks');
      const modal = ticks === 'modal';
      for (const c of cues) {
        const pan = panOf(c);
        if (ticks === 'calm') {
          // Low bodies (~560–820 Hz), a dull short edge, a little knock: a soft finger on glass, not a tick.
          const soft = { edge: 0.32, edgeFreq: 2600, pan: pan * 0.8 };
          if (c.voice === 'key') click(kit, T('ticks'), c.t, { ...soft, gain: 0.75, pitch: 760, body: 1, knock: 0.6 });
          else if (c.voice === 'check') click(kit, T('ticks'), c.t, { ...soft, gain: 0.8, pitch: 820, body: 1.05, knock: 0.6, decay: 1.3 });
          else if (c.voice === 'pay') click(kit, T('ticks'), c.t, { ...soft, gain: 0.95, pitch: 560, body: 1.1, knock: 1.1 });
          else if (c.voice) click(kit, T('ticks'), c.t, { ...soft, gain: 0.8, pitch: 640, body: 1, knock: 0.9 });
          continue;
        }
        if (!modal) {
          if (c.voice === 'key') tick(kit, T('ticks'), c.t, { gain: 0.8 });
          else if (c.voice === 'check') tick(kit, T('ticks'), c.t, { gain: 0.75, tone: 1.25, knock: 0.8 });
          else if (c.voice) tick(kit, T('ticks'), c.t, { gain: 0.62, tone: 0.72, knock: 1.6 });
          continue;
        }
        if (c.voice === 'key') click(kit, T('ticks'), c.t, { gain: 0.85, pitch: 1500, body: 0.9, edge: 1.1, knock: 0.5, pan });
        else if (c.voice === 'check') click(kit, T('ticks'), c.t, { gain: 0.9, pitch: 1850, body: 1.1, edge: 0.8, knock: 0.6, pan, decay: 1.4 });
        else if (c.voice === 'pay') click(kit, T('ticks'), c.t, { gain: 1, pitch: 980, body: 1, edge: 0.9, knock: 1.4, pan });
        else if (c.voice) click(kit, T('ticks'), c.t, { gain: 0.85, pitch: 1050, body: 0.9, edge: 0.9, knock: 1.1, pan });
      }
      // The app's accents ship quiet (peaks at −28 dBFS): set their level here, not by the file's. They are the
      // product's own sounds, so their pitch stays; round 3 sets them lower so they sit in the mix, not over it.
      const calmAccent = kit.take('accent') === 'calm';
      play(kit, T('accent'), await kit.sample('projects/hashmrk/sounds/accent-pay.wav'), landed, { peak: calmAccent ? -9 : -6 });
      // «Listo»: the app's own closing note (A5, the fifth of D) as the sheet goes.
      play(kit, T('accent'), await kit.sample('projects/hashmrk/sounds/accent-close.wav'), B.done + 0.05, { peak: calmAccent ? -12 : -8 });

      // Bed: low D, warm and wide; its filter opens with the camera's speed.
      const bedOut = (t: number) => 1 - ramp(B.black - 0.2, B.black + 1.6, t);
      const bedCut = (t: number) => 170 + 900 * clamp(cameraSpeed(t) / 2.2) + 90 * ramp(B.submit - 1, B.submit, t);
      const bed = kit.take('pull');
      if (bed === 'calm') {
        // D2 to A3: the harmonics of a soft wave carry it on phones (150–800 Hz) without a bright top; a faint D1
        // under it. The filter breathes open a little when the camera moves (the receipt ride, the read).
        const calmCut = (t: number) => 1300 + 500 * clamp(cameraSpeed(t) / 1.5) + 100 * ramp(B.submit - 1, B.submit, t);
        const calmBed = { t0: 0, t1: end, voices: 3, detune: 7, width: 0.45, tilt: 1.0, q: 0.7, cutoff: calmCut };
        // A gentle high-pass under the chord: its fundamentals (110–220 Hz) thin out, its harmonics (where phones
        // play) stay, and the ear still hears the low notes (the missing fundamental).
        const thin = highpass(kit, T('pull'), 210);
        warmPad(kit, thin, { ...calmBed, notes: [hz('A2'), hz('D3'), hz('A3')], level: (t) => 0.85 * ramp(0.2, 2.4, t) * bedOut(t) });
        // The root an octave down, quieter: weight on good speakers, little mud on small ones.
        warmPad(kit, T('pull'), { ...calmBed, notes: [hz('D2')], level: (t) => 0.11 * ramp(0.2, 2.4, t) * bedOut(t) });
        pad(kit, T('pull'), { notes: [hz('D1')], t0: 0, t1: end, type: 'sine', voices: 1, cutoff: () => 200, level: (t) => 0.04 * ramp(0.5, 2.5, t) * bedOut(t) });
      } else if (bed === 'saw') {
        pad(kit, T('pull'), { notes: [hz('D1'), hz('D2'), hz('A1')], t0: 0, t1: end, detune: 7, voices: 2, q: 2.2, cutoff: bedCut, level: (t) => 0.9 * ramp(0.2, 2.0, t) * bedOut(t) });
        pad(kit, T('pull'), { notes: [hz('D1')], t0: 0, t1: end, type: 'sine', voices: 1, cutoff: () => 200, level: (t) => 0.28 * ramp(0.5, 2.5, t) * bedOut(t) });
      } else {
        // D2 and A2 carry the bed on small speakers; D1 is only a floor under them.
        warmPad(kit, T('pull'), { notes: [hz('D2'), hz('A2'), hz('D3'), hz('A3')], t0: 0, t1: end, voices: 3, detune: 9, width: 0.5, tilt: 1.25, q: 1.2, cutoff: (t) => 140 + bedCut(t) * 1.8, level: (t) => 0.8 * ramp(0.2, 2.0, t) * bedOut(t) });
        pad(kit, T('pull'), { notes: [hz('D1')], t0: 0, t1: end, type: 'sine', voices: 1, cutoff: () => 200, level: (t) => 0.16 * ramp(0.5, 2.5, t) * bedOut(t) });
      }

      // Swell: D minor building through the form; the F becomes F# as the money lands; E joins on the answer (Dmaj9).
      const swellOut = (t: number) => 1 - ramp(B.black, B.black + 2.2, t);
      const swellLevel = (t: number) => 0.8 * smooth(ramp(B.row, B.submit, t)) * (1 - 0.35 * smooth(ramp(landed + 0.8, B.done, t)) + 0.35 * smooth(ramp(B.done, answered, t))) * swellOut(t);
      const swellCut = (t: number) =>
        300 + 2400 * smooth(ramp(B.row, landed + 0.4, t)) - 1200 * ramp(landed + 0.6, B.done, t) + 1400 * smooth(ramp(dropped, answered, t)) - 1800 * ramp(answered + 0.4, B.black + 1.5, t);
      const t0 = B.row - 0.5;
      const minor = (t: number) => 1 - ramp(landed - 0.05, landed + 0.15, t);
      const major = (t: number) => ramp(landed - 0.05, landed + 0.25, t);
      const ninth = (t: number) => smooth(ramp(dropped, answered, t));
      const swell = kit.take('swell');
      if (swell === 'calm') {
        // Round 1's register (D3–D4), level and low: it arrives with Sofía and stays, the F becomes F# as the money
        // lands, and nothing builds toward the end. No riser.
        const calmLevel = (t: number) => 0.62 * smooth(ramp(B.row - 0.3, B.september + 0.6, t)) * swellOut(t);
        const calmCut = (t: number) => 1700 + 700 * smooth(ramp(B.row, landed + 0.4, t)) - 500 * ramp(answered + 0.6, B.black + 1.5, t);
        const w = { voices: 3, detune: 6, width: 0.55, tilt: 1.05, q: 0.6, cutoff: calmCut };
        const sw = highpass(kit, T('swell'), 220);
        warmPad(kit, sw, { ...w, notes: [hz('D3'), hz('A3'), hz('D4')], t0, t1: end, level: calmLevel });
        warmPad(kit, sw, { ...w, notes: [hz('F3')], t0, t1: end, level: (t) => calmLevel(t) * minor(t) });
        warmPad(kit, sw, { ...w, notes: [hz('F#3'), hz('A4')], t0: B.submit - 0.2, t1: end, level: (t) => 0.9 * calmLevel(t) * major(t) });
        warmPad(kit, sw, { ...w, notes: [hz('E4')], t0: B.done, t1: end, level: (t) => 0.45 * calmLevel(t) * ninth(t) });
      } else if (swell === 'saw') {
        pad(kit, T('swell'), { notes: [hz('D3'), hz('A3'), hz('D4')], t0, t1: end, detune: 9, voices: 3, q: 0.8, cutoff: swellCut, level: swellLevel });
        pad(kit, T('swell'), { notes: [hz('F3')], t0, t1: end, detune: 9, voices: 3, q: 0.8, cutoff: swellCut, level: (t) => swellLevel(t) * minor(t) });
        pad(kit, T('swell'), { notes: [hz('F#3'), hz('A4')], t0: B.submit - 0.2, t1: end, detune: 9, voices: 3, q: 0.8, cutoff: swellCut, level: (t) => swellLevel(t) * major(t) });
      } else {
        // An octave above the old voicing: the swell lives in the mids, where phones play it.
        const w = { voices: 3, detune: 7, width: 0.6, tilt: 1.45, q: 0.7, cutoff: (t: number) => swellCut(t) * 1.6 };
        warmPad(kit, T('swell'), { ...w, notes: [hz('D4'), hz('A4'), hz('D5')], t0, t1: end, level: swellLevel });
        warmPad(kit, T('swell'), { ...w, notes: [hz('F4')], t0, t1: end, level: (t) => swellLevel(t) * minor(t) });
        warmPad(kit, T('swell'), { ...w, notes: [hz('F#4'), hz('A5')], t0: B.submit - 0.2, t1: end, level: (t) => swellLevel(t) * major(t) });
        warmPad(kit, T('swell'), { ...w, notes: [hz('E5'), hz('F#5')], t0: B.done, t1: end, level: (t) => 0.8 * swellLevel(t) * ninth(t) });
      }
      if (swell !== 'calm') riser(kit, T('swell'), { t0: B.submit - 1.4, t1: landed, from: 250, to: 5000, gain: 0.16 });

      // Air: the «+» bloom opens (up, toward the «+» on the right), the receipt rises, the sheet drops (down).
      const air = kit.take('air');
      if (air === 'calm') {
        // Low, soft breaths (round 2's swept up to 4.2 kHz): the bloom, the receipt rising, the sheet dropping.
        whoosh(kit, T('air'), { t0: B.plus - 0.02, t1: B.plus + 0.55, from: 380, to: 1300, gain: 0.5, q: 0.7, pan: [0.25, 0.1], peak: 0.45 });
        whoosh(kit, T('air'), { t0: B.submit + 0.02, t1: B.submit + 0.85, from: 300, to: 1000, gain: 0.42, q: 0.7, pan: [0, 0], peak: 0.5 });
        whoosh(kit, T('air'), { t0: B.done + 0.02, t1: dropped + 0.1, from: 1000, to: 240, gain: 0.38, q: 0.7, pan: [0, 0], peak: 0.35 });
      } else if (air === 'on') {
        whoosh(kit, T('air'), { t0: B.plus - 0.02, t1: B.plus + 0.5, from: 700, to: 4200, gain: 0.9, pan: [0.35, 0.1], peak: 0.45 });
        whoosh(kit, T('air'), { t0: B.submit + 0.02, t1: B.submit + 0.8, from: 500, to: 2600, gain: 0.7, pan: [0, 0], peak: 0.5 });
        whoosh(kit, T('air'), { t0: B.done + 0.02, t1: dropped + 0.05, from: 2400, to: 380, gain: 0.7, pan: [0, 0], peak: 0.35 });
        // Shimmer: a breath of high air that follows the swell (the score's top octave).
        shimmer(kit, T('air'), { t0, t1: end, level: (t) => 0.06 * swellLevel(t), centre: 6500 });
      }

      // Bell: the answer. D major spread over a beat as the macro lands on «✓ Nadie atrasado».
      const bells = kit.take('bell');
      if (bells === 'calm') {
        // One low soft note as the answer comes up: D4, a mellow (2:1) strike that dies into the bed.
        bell(kit, T('bell'), answered + 0.08, { note: hz('D4'), gain: 0.3, ratio: 2, index: 0.8, decay: 2.2, pan: -0.05 });
      } else if (bells === 'on') {
        const notes: [string, number, number][] = [
          ['D5', 0, -0.25],
          ['A5', 0.14, 0.2],
          ['F#5', 0.29, -0.1],
          ['D6', 0.46, 0.3],
        ];
        for (const [n, dt, pan] of notes) bell(kit, T('bell'), answered - 0.15 + dt, { note: hz(n), gain: 0.32, ratio: 3.5, index: 1.1, decay: 2.4, pan });
      }

      // The card lands: a low thump (round 3: softer, so the end is a full stop, not a hit) over a soft D.
      thump(kit, T('hit'), B.card, { from: 95, to: 42, decay: 1.4, gain: kit.take('bell') === 'calm' ? 0.55 : 0.9 });
      // A soft D2 under the thump so the card is heard on phones too.
      pad(kit, T('hit'), { notes: [hz('D2'), hz('A2')], t0: B.card - 0.05, t1: end, type: 'triangle', voices: 2, detune: 5, cutoff: () => 900, level: (t) => 0.35 * Math.exp(-Math.max(0, t - B.card) / 0.9) * ramp(B.card - 0.05, B.card + 0.02, t) });
    },
  };
}
