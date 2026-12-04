/**
 * «Registrar un pago» — HASHMRK, film 1.
 *
 * Finanzas, in macro: the red «Atrasado $850». The coach taps «+», «Registrar
 * pago», Sofía (the late one), types 850 (a tick per key), ticks September,
 * Transferencia. Pull back to the whole phone as «Registrar pago» lands: the
 * app's own D5 accent, the receipt rises, Pendiente rolls down and nobody is
 * late. Push in on the receipt. Black. The HASHMRK card.
 *
 * Everything is a function of t (seconds). Screen points from the top-left of
 * the 393 × 852 screen; positions come from layout.json (written by capture).
 */
import { clamp, easeInOut, expoOut, lerp, ramp, smooth, smoother, wander } from '../../../../core/curves';
import { defaultLook, type Cue, type Film, type Look, type Shot } from '../../../../core/film';
import type { Score } from '../../../../core/score';
import { hz, pad, play, riser, room, thump, tick } from '../../../../engine/audio/voices';
import { at, beats as B, targets } from './beats';

const fps = 24;
const duration = B.end;

/** One list: the set performs the taps and keys on the real app; the score answers the same cues. */
const cues: Cue[] = [
  { t: B.plus, kind: 'tap', target: targets.plus, label: '«+»', voice: 'tap' },
  { t: B.menuPay, kind: 'tap', target: targets.menuPay, label: 'Registrar pago', voice: 'tap' },
  { t: B.row, kind: 'tap', target: targets.row, label: 'Sofía', voice: 'tap' },
  { t: B.focus, kind: 'tap', target: targets.amount, label: 'Monto' },
  ...B.keys.map((t, i) => ({ t, kind: 'key' as const, target: B.amount[i], label: B.amount[i], voice: 'key' })),
  { t: B.september, kind: 'tap', target: targets.september, label: 'Septiembre', voice: 'check' },
  { t: B.transfer, kind: 'tap', target: targets.transfer, label: 'Transferencia', voice: 'tap' },
  { t: B.submit, kind: 'tap', target: targets.submit, label: 'Registrar pago', voice: 'pay' },
];

// ---------------------------------------------------------------- the camera

type Pose = Omit<Shot, 'focus'>;

const pose = (target: { x: number; y: number }, distance: number, azimuth: number, elevation: number, roll: number, focalLength: number, blur: number): Pose => ({
  target,
  distance,
  azimuth,
  elevation,
  roll,
  focalLength,
  blur,
});

const late = at('late', 0.3, 0.5, { x: 60, y: 210 });
const plus = at('plus', 0.5, 0.5, { x: 350, y: 790 });
const row = at('row', 0.32, 0.5, { x: 120, y: 190 });
const amount = at('amount', 0.18, 0.5, { x: 70, y: 200 });
const sept = at('september', 0.5, 0.5, { x: 196, y: 360 });
const transfer = at('transfer', 0.5, 0.5, { x: 290, y: 277 });
const receipt = at('receipt.rest', 0.5, 0.3, { x: 196, y: 520 });

/** Named poses; the film blends between them. */
const P: Record<string, Pose> = {
  macroA: pose({ x: late.x - 10, y: late.y }, 54, -24, 56, -5, 50, 0.07),
  macroB: pose({ x: late.x + 34, y: late.y + 1 }, 60, -20, 58, -4, 50, 0.07),
  plus: pose({ x: plus.x - 90, y: plus.y - 130 }, 520, -12, 60, -3, 42, 0.05),
  pick: pose({ x: row.x + 40, y: row.y + 24 }, 400, -9, 61, -2, 42, 0.05),
  amountA: pose({ x: 58, y: amount.y + 2 }, 270, 14, 55, 3, 50, 0.06),
  amountB: pose({ x: 74, y: amount.y + 4 }, 250, 16, 56, 3, 50, 0.06),
  form: pose({ x: (sept.x + transfer.x) / 2 - 20, y: (sept.y + transfer.y) / 2 }, 560, 8, 58, 2, 42, 0.05),
  wide: pose({ x: 196, y: 486 }, 1420, -16, 57, -3, 33, 0.045),
  receipt: pose({ x: receipt.x + 8, y: receipt.y + 6 }, 820, -10, 61, -2, 36, 0.05),
  receiptEnd: pose({ x: receipt.x + 10, y: receipt.y + 14 }, 700, -8, 62, -2, 36, 0.05),
};

/**
 * Portrait (9:16, 4:5) reframes: the frame is narrow, so medium shots centre
 * on the screen's width and step back; the wide comes closer because the
 * phone is tall like the frame. Only what differs from P.
 */
const PORTRAIT: Record<string, Partial<Pose>> = {
  macroA: { target: { x: late.x + 4, y: late.y }, distance: 64 },
  macroB: { target: { x: late.x + 40, y: late.y + 1 }, distance: 70 },
  plus: { target: { x: plus.x - 110, y: plus.y - 150 }, distance: 560 },
  pick: { target: { x: 150, y: row.y + 40 }, distance: 620 },
  amountA: { target: { x: 46, y: amount.y + 2 }, distance: 390 },
  amountB: { target: { x: 60, y: amount.y + 4 }, distance: 370 },
  form: { target: { x: 168, y: (sept.y + transfer.y) / 2 + 10 }, distance: 820 },
  wide: { target: { x: 196, y: 460 }, distance: 1040 },
  receipt: { target: { x: 196, y: receipt.y + 30 }, distance: 900 },
  receiptEnd: { target: { x: 196, y: receipt.y + 40 }, distance: 800 },
};

const poseFor = (name: string, aspect: number): Pose => (aspect < 1 ? { ...P[name], ...PORTRAIT[name] } : P[name]);

function blendPose(a: Pose, b: Pose, k: number): Pose {
  // Distance blends in log space so a pull back reads as one steady dolly.
  return {
    target: { x: lerp(a.target.x, b.target.x, k), y: lerp(a.target.y, b.target.y, k) },
    distance: Math.exp(lerp(Math.log(a.distance), Math.log(b.distance), k)),
    azimuth: lerp(a.azimuth, b.azimuth, k),
    elevation: lerp(a.elevation, b.elevation, k),
    roll: lerp(a.roll, b.roll, k),
    focalLength: lerp(a.focalLength, b.focalLength, k),
    blur: lerp(a.blur, b.blur, k),
  };
}

const lin = (k: number) => k;
/** [start, end, from, to, ease]; between moves the last pose holds. */
const moves: [number, number, string, string, (k: number) => number][] = [
  [0, B.plus - 0.4, 'macroA', 'macroB', lin],
  [B.plus - 0.4, B.plus + 0.35, 'macroB', 'plus', (k) => easeInOut(k, 3)],
  [B.menuPay - 0.15, B.row - 0.25, 'plus', 'pick', smoother],
  [B.row - 0.2, B.focus + 0.15, 'pick', 'amountA', smoother],
  [B.focus + 0.15, B.keys[2] + 0.45, 'amountA', 'amountB', lin],
  [B.keys[2] + 0.45, B.september - 0.05, 'amountB', 'form', smoother],
  [B.submit - 1.0, B.submit + 0.45, 'form', 'wide', (k) => expoOut(easeInOut(k, 2), 3)],
  [B.submit + 0.45, B.submit + 2.0, 'wide', 'receipt', smoother],
  [B.submit + 2.0, B.black, 'receipt', 'receiptEnd', lin],
];

function poseAt(t: number, aspect = 16 / 9): Pose {
  let last = moves[0][2];
  for (const [t0, t1, a, b, ease] of moves) {
    if (t < t0) return poseFor(last, aspect);
    if (t < t1) return blendPose(poseFor(a, aspect), poseFor(b, aspect), ease(clamp((t - t0) / (t1 - t0))));
    last = b;
  }
  return poseFor(last, aspect);
}

function shotAt(t: number, aspect = 16 / 9): Shot {
  const p = poseAt(t, aspect);
  // A hand-held breath scaled to distance: the macro drifts a hair, the wide a little more.
  const s = p.distance / 220;
  return {
    ...p,
    target: { x: p.target.x + wander(t, 1, 0.6) * 0.9 * s, y: p.target.y + wander(t, 2, 0.5) * 0.9 * s },
    azimuth: p.azimuth + wander(t, 3, 0.4) * 0.6,
    elevation: p.elevation + wander(t, 4, 0.35) * 0.4,
    focus: p.distance,
  };
}

// ---------------------------------------------------------------- the look

function lookAt(t: number): Look {
  const p = poseAt(t);
  const close = 1 - ramp(70, 400, p.distance);
  return {
    ...defaultLook,
    exposure: 1.5,
    // The key light follows the subject loosely, so its pool always sits under it.
    light: { x: lerp(196, p.target.x, 0.6) + 50, y: lerp(426, p.target.y, 0.6) - 80, sigma: lerp(220, 640, ramp(80, 1500, p.distance)), gain: 1.15 },
    ambient: 0.016,
    bloom: 0.5 + 0.3 * close,
    grain: 0.045,
    vignette: 0.6,
    aberration: 0.0012,
    fade: Math.max(1 - ramp(0, 0.7, t), ramp(B.black - 0.6, B.black, t)),
  };
}

function overlayAt(t: number) {
  const a = ramp(B.card, B.card + 0.5, t) * (1 - ramp(B.end - 0.7, B.end - 0.05, t));
  return a > 0 ? { src: 'out/hashmrk/pago/cards/end-{aspect}.png', opacity: smooth(a) } : null;
}

// ---------------------------------------------------------------- the score (in D: the app's pay accent is D5)

const cameraSpeed = (t: number) => {
  const h = 1 / 48;
  return Math.abs(Math.log(poseAt(t + h).distance) - Math.log(poseAt(t - h).distance)) / (2 * h);
};

const landed = B.submit + B.payLatency;

const score: Score = {
  tracks: [
    { id: 'ticks', label: 'Ticks', color: '#EDEDED', gain: -8, send: 0.22, note: 'noise burst + knock · every tap and key' },
    { id: 'pull', label: 'Pull', color: '#E55B00', gain: -15, send: 0.3, note: 'D saws + sub · the filter rides the camera' },
    { id: 'swell', label: 'Swell', color: '#E1B900', gain: -16, send: 0.6, note: 'D minor, F→F# when the payment lands' },
    { id: 'room', label: 'Room tone', color: '#4BA88A', gain: -30, note: 'noise under 320 Hz' },
    { id: 'accent', label: 'Accent', color: '#397BE9', gain: -5, send: 0.45, note: "the app's own D5 «pago registrado»" },
    { id: 'hit', label: 'Card', color: '#B9B9C0', gain: -11, send: 0.5, note: 'low thump under the card' },
  ],
  reverb: { seconds: 5.5, decay: 1.1, damp: 1800, predelay: 0.02, gain: -6 },
  master: { loudness: -16, truePeak: -1.5 },
  async build(kit) {
    const T = (id: string) => kit.track(id);
    const end = duration;

    room(kit, T('room'), { t0: 0, t1: end, cutoff: 320, level: (t) => ramp(0, 1.2, t) * (1 - ramp(B.black + 0.5, end, t)) });

    for (const c of cues) {
      if (c.voice === 'key') tick(kit, T('ticks'), c.t, { gain: 0.8 });
      if (c.voice === 'tap') tick(kit, T('ticks'), c.t, { gain: 0.62, tone: 0.72, knock: 1.6 });
      if (c.voice === 'check') tick(kit, T('ticks'), c.t, { gain: 0.75, tone: 1.25, knock: 0.8 });
      if (c.voice === 'pay') tick(kit, T('ticks'), c.t, { gain: 0.62, tone: 0.72, knock: 1.6 });
    }
    play(kit, T('accent'), await kit.sample('projects/hashmrk/sounds/accent-pay.wav'), landed, { gain: 1 });

    // Pull: a low D bed; its filter opens with the camera's speed.
    const bedOut = (t: number) => 1 - ramp(B.black - 0.2, B.black + 1.6, t);
    pad(kit, T('pull'), {
      notes: [hz('D1'), hz('D2'), hz('A1')],
      t0: 0,
      t1: end,
      detune: 7,
      voices: 2,
      q: 2.2,
      cutoff: (t) => 150 + 900 * clamp(cameraSpeed(t) / 2.2) + 80 * ramp(B.submit - 1, B.submit, t),
      level: (t) => 0.9 * ramp(0.2, 2.0, t) * bedOut(t),
    });
    pad(kit, T('pull'), { notes: [hz('D1')], t0: 0, t1: end, type: 'sine', voices: 1, cutoff: () => 200, level: (t) => 0.28 * ramp(0.5, 2.5, t) * bedOut(t) });

    // Swell: D minor building through the form; the F becomes F# as the money lands.
    const swellLevel = (t: number) => 0.8 * smooth(ramp(B.row, B.submit, t)) * (1 - ramp(B.black, B.black + 2.2, t));
    const swellCut = (t: number) => 300 + 2400 * smooth(ramp(B.row, landed + 0.4, t)) - 1500 * ramp(landed + 0.6, B.black + 1.5, t);
    const t0 = B.row - 0.5;
    pad(kit, T('swell'), { notes: [hz('D3'), hz('A3'), hz('D4')], t0, t1: end, detune: 9, voices: 3, q: 0.8, cutoff: swellCut, level: swellLevel });
    pad(kit, T('swell'), { notes: [hz('F3')], t0, t1: end, detune: 9, voices: 3, q: 0.8, cutoff: swellCut, level: (t) => swellLevel(t) * (1 - ramp(landed - 0.05, landed + 0.15, t)) });
    pad(kit, T('swell'), { notes: [hz('F#3'), hz('A4')], t0: B.submit - 0.2, t1: end, detune: 9, voices: 3, q: 0.8, cutoff: swellCut, level: (t) => swellLevel(t) * ramp(landed - 0.05, landed + 0.25, t) });
    riser(kit, T('swell'), { t0: B.submit - 1.4, t1: landed, from: 250, to: 5000, gain: 0.16 });

    thump(kit, T('hit'), B.card, { from: 95, to: 38, decay: 1.6, gain: 0.9 });
  },
};

const film: Film = {
  id: 'hashmrk/pago',
  title: 'Registrar un pago',
  fps,
  duration,
  screen: { width: 393, height: 852, scale: 3, radius: 54, bezel: 9, thickness: 44 },
  uiDir: 'out/hashmrk/pago/ui',
  markers: [
    { t: 0, label: 'Atrasado' },
    { t: B.plus, label: '«+»' },
    { t: B.row, label: 'Sofía' },
    { t: B.keys[0], label: '850' },
    { t: B.september, label: 'Septiembre' },
    { t: B.submit - 1.0, label: 'Pull back' },
    { t: B.submit, label: 'Registrar' },
    { t: B.submit + 2.0, label: 'Recibo' },
    { t: B.black, label: 'Negro' },
    { t: B.card, label: 'HASHMRK' },
  ],
  cues,
  shotAt,
  lookAt,
  overlayAt,
  score,
};

export default film;
