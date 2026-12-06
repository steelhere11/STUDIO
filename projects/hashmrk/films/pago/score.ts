/**
 * «Registrar un pago»: the score, in D (the app's pay accent is D5). Built on
 * the film's own cues and curves: the ticks sit on the taps and keys, the bed's
 * filter rides the camera, the swell turns major as the money lands.
 */
import { clamp, ramp, smooth } from '../../../../core/curves';
import type { Cue } from '../../../../core/film';
import type { Score } from '../../../../core/score';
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

export function makeScore({ cues, duration, cameraSpeed, answered }: ScoreInputs): Score {
  const landed = B.submit + B.payLatency;
  /** The sheet drops after «Listo»; the hero shows the payment's answer. */
  const dropped = B.done + 0.63;

  return {
    tracks: [
      { id: 'ticks', label: 'Ticks', color: '#EDEDED', gain: -6, send: 0.16, note: 'designed clicks · edge + modal body + knock, panned to the finger', takes: ['modal', 'noise'] },
      { id: 'pull', label: 'Bed', color: '#E55B00', gain: -14, send: 0.25, note: 'D, warm and wide · its filter rides the camera', takes: ['warm', 'saw'] },
      { id: 'swell', label: 'Swell', color: '#E1B900', gain: -15, send: 0.55, note: 'D minor → D major as the money lands → Dmaj9 on «Nadie atrasado»', takes: ['warm', 'saw'] },
      { id: 'air', label: 'Air', color: '#9AD0EC', gain: -9, send: 0.4, note: 'the bloom opening, the receipt rising, the sheet dropping', takes: ['on', 'off'] },
      { id: 'room', label: 'Room tone', color: '#4BA88A', gain: -30, note: 'noise under 320 Hz' },
      { id: 'accent', label: 'Accent', color: '#397BE9', gain: -5, send: 0.45, note: "the app's own sounds: D5 «pago registrado», A5 on «Listo»" },
      { id: 'bell', label: 'Bell', color: '#C9A8F0', gain: -10, send: 0.7, note: 'FM bells: D major on «✓ Nadie atrasado»', takes: ['on', 'off'] },
      { id: 'hit', label: 'Card', color: '#B9B9C0', gain: -11, send: 0.5, note: 'low thump and a soft D under the card' },
    ],
    reverb: { seconds: 5.5, decay: 1.1, damp: 3200, predelay: 0.02, gain: -6 },
    master: { loudness: -16, truePeak: -1.5 },
    async build(kit) {
      const T = (id: string) => kit.track(id);
      const end = duration;

      room(kit, T('room'), { t0: 0, t1: end, cutoff: 320, level: (t) => ramp(0, 1.2, t) * (1 - ramp(B.black + 0.5, end, t)) });

      // Ticks: every tap and key, where the finger is. Keys are lighter and higher; the tick of a charge is a check.
      const modal = kit.take('ticks') === 'modal';
      for (const c of cues) {
        const pan = panOf(c);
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
      // The app's accents ship quiet (peaks at −28 dBFS): set their level here, not by the file's.
      play(kit, T('accent'), await kit.sample('projects/hashmrk/sounds/accent-pay.wav'), landed, { peak: -6 });
      // «Listo»: the app's own closing note (A5, the fifth of D) as the sheet goes.
      play(kit, T('accent'), await kit.sample('projects/hashmrk/sounds/accent-close.wav'), B.done + 0.05, { peak: -8 });

      // Bed: low D, warm and wide; its filter opens with the camera's speed.
      const bedOut = (t: number) => 1 - ramp(B.black - 0.2, B.black + 1.6, t);
      const bedCut = (t: number) => 170 + 900 * clamp(cameraSpeed(t) / 2.2) + 90 * ramp(B.submit - 1, B.submit, t);
      if (kit.take('pull') === 'saw') {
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
      if (kit.take('swell') === 'saw') {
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
      riser(kit, T('swell'), { t0: B.submit - 1.4, t1: landed, from: 250, to: 5000, gain: 0.16 });

      // Air: the «+» bloom opens (up, toward the «+» on the right), the receipt rises, the sheet drops (down).
      if (kit.take('air') === 'on') {
        whoosh(kit, T('air'), { t0: B.plus - 0.02, t1: B.plus + 0.5, from: 700, to: 4200, gain: 0.9, pan: [0.35, 0.1], peak: 0.45 });
        whoosh(kit, T('air'), { t0: B.submit + 0.02, t1: B.submit + 0.8, from: 500, to: 2600, gain: 0.7, pan: [0, 0], peak: 0.5 });
        whoosh(kit, T('air'), { t0: B.done + 0.02, t1: dropped + 0.05, from: 2400, to: 380, gain: 0.7, pan: [0, 0], peak: 0.35 });
        // Shimmer: a breath of high air that follows the swell (the score's top octave).
        shimmer(kit, T('air'), { t0, t1: end, level: (t) => 0.06 * swellLevel(t), centre: 6500 });
      }

      // Bell: the answer. D major spread over a beat as the macro lands on «✓ Nadie atrasado».
      if (kit.take('bell') === 'on') {
        const notes: [string, number, number][] = [
          ['D5', 0, -0.25],
          ['A5', 0.14, 0.2],
          ['F#5', 0.29, -0.1],
          ['D6', 0.46, 0.3],
        ];
        for (const [n, dt, pan] of notes) bell(kit, T('bell'), answered - 0.15 + dt, { note: hz(n), gain: 0.32, ratio: 3.5, index: 1.1, decay: 2.4, pan });
      }

      thump(kit, T('hit'), B.card, { from: 95, to: 38, decay: 1.6, gain: 0.9 });
      // A soft D2 under the thump so the card is heard on phones too.
      pad(kit, T('hit'), { notes: [hz('D2'), hz('A2')], t0: B.card - 0.05, t1: end, type: 'triangle', voices: 2, detune: 5, cutoff: () => 900, level: (t) => 0.35 * Math.exp(-Math.max(0, t - B.card) / 0.9) * ramp(B.card - 0.05, B.card + 0.02, t) });
    },
  };
}
