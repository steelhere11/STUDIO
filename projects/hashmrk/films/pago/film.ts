/**
 * «Registrar un pago» — HASHMRK, film 1.
 *
 * Finanzas, in macro: the red «Atrasado $850». The coach taps «+», «Registrar
 * pago», Sofía (the late one), types 850 (a tick per key), ticks September,
 * Transferencia. The camera drops to «Registrar pago» and rides the receipt
 * up as it rises (the app's own D5 accent): «Pago registrado», $850.00, the
 * lines. «Listo»: the sheet drops and uncovers her payment on top of «Pagos
 * recientes»; up to the hero and into macro on «✓ Nadie atrasado», the
 * opening's answer. Black. The HASHMRK card. The camera never leaves the
 * screen (owner's ruling, 2026-12-04).
 *
 * Everything is a function of t (seconds). Screen points from the top-left of
 * the 393 × 852 screen; positions come from layout.json (written by capture).
 */
import { clamp, easeInOut, expoOut, lerp, ramp, smooth, smoother, wander } from '../../../../core/curves';
import { defaultLook, type Cue, type Film, type Look, type Shot } from '../../../../core/film';
import type { Score } from '../../../../core/score';
import { bell, click, hz, pad, play, riser, room, shimmer, thump, tick, warmPad, whoosh } from '../../../../engine/audio/voices';
import { fit, type Roi } from '../../../../engine/framing';
import { at, beats as B, layout, targets } from './beats';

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
  { t: B.done, kind: 'tap', target: targets.done, label: 'Listo', voice: 'done' },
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
const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;
const menuPay = box('menuPay', { x: 210, y: 642, w: 163, h: 48 });
const row = box('row', { x: 16, y: 197, w: 361, h: 64 });
const amount = box('amount', { x: 16, y: 201, w: 361, h: 61 });
const transfer = box('transfer', { x: 196, y: 311, w: 178, h: 34 });
const sept = box('september', { x: 16, y: 394, w: 361, h: 58 });
const submit = box('submit', { x: 16, y: 780, w: 361, h: 48 });
/** The receipt at rest, just before «Listo»: the sheet (from «Recibo R-0113») and its body (from «Sofía Ramírez» to «Listo»). */
const sheet = box('receipt@recorded-done', { x: 0, y: 368, w: 393, h: 484 });
const rcpt = box('rcpt@recorded-done', { x: 24, y: 465, w: 345, h: 343 });
/** After «Listo»: the hero card, and «✓ Nadie atrasado» in it. */
const heroCard = box('heroCard.rest', { x: 16, y: 115, w: 361, h: 226 });
const clear = box('clear.rest', { x: 36, y: 221, w: 321, h: 18 });

/**
 * A pose is either given outright (the macros) or framed by content: a box on
 * the screen that must fill the frame, the angles, and a budget for the set
 * (`engine/framing.ts`). The owner's ruling (2026-12-04): the screen is the
 * picture, the set is glimpsed at most; boxes get cropped before the frame
 * shows more than `maxSet` of it (and `look.set` sinks that sliver to black).
 */
interface Framed {
  roi: Roi;
  azimuth: number;
  elevation: number;
  roll: number;
  focalLength: number;
  blur: number;
  margin?: number;
  maxSet?: number;
  at?: { x: number; y: number };
}
type Framing = Pose | Framed;

const framed = (roi: Roi, azimuth: number, elevation: number, roll: number, focalLength: number, blur: number, o: Partial<Framed> = {}): Framed => ({
  roi,
  azimuth,
  elevation,
  roll,
  focalLength,
  blur,
  ...o,
});
const grow = (r: Roi, l: number, t: number, rr = l, b = t): Roi => ({ x: r.x - l, y: r.y - t, w: r.w + l + rr, h: r.h + t + b });
const span = (a: Roi, b: Roi): Roi => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

/** 16:9 (and any landscape frame). */
const LAND: Record<string, Framing> = {
  macroA: pose({ x: late.x - 10, y: late.y }, 54, -24, 56, -5, 50, 0.07),
  macroB: pose({ x: late.x + 34, y: late.y + 1 }, 60, -20, 58, -4, 50, 0.07),
  // The bloom: «Cargo rápido» and «Registrar pago» with their squares.
  plus: framed(grow(menuPay, 8, 66, 0, 4), -10, 62, -6, 42, 0.055, { margin: 0.04 }),
  // «Con adeudo · 4», Sofía (red «Atrasado»), her $1,700.00.
  pick: framed(grow(row, 0, 30, 0, 4), -6, 61, -2, 42, 0.05, { margin: 0.05 }),
  pickB: framed(grow(row, -8, 24, 0, 0), -8, 61, -3, 42, 0.05, { margin: 0.05 }),
  // «Monto» and the figure as it is typed.
  amountA: framed({ x: amount.x, y: amount.y - 18, w: 200, h: amount.h + 20 }, 14, 55, 3, 50, 0.06, { margin: 0.1 }),
  amountB: framed({ x: amount.x + 14, y: amount.y - 12, w: 170, h: amount.h + 12 }, 16, 56, 3, 50, 0.06, { margin: 0.06 }),
  // Método (Efectivo | Transferencia) and «Aplicar a»: the September charge.
  form: framed(grow(span(transfer, sept), 196 - transfer.x + sept.x, 8, 4, 6), 8, 58, 2, 42, 0.05, { margin: 0.05 }),
  // «Registrar pago»: the camera drops to the button, then rides the receipt up as it rises.
  press: framed(grow(submit, 0, 70, 0, 4), 2, 60, 0, 42, 0.05, { margin: 0.04, maxSet: 0.05 }),
  rcptTop: framed({ x: sheet.x + 24, y: sheet.y + 26, w: sheet.w - 48, h: rcpt.y - sheet.y + 112 }, -8, 60, -3, 40, 0.05, { margin: 0.05 }),
  rcptLow: framed({ x: rcpt.x, y: rcpt.y + 52, w: rcpt.w, h: 160 }, -6, 61, -2, 40, 0.05, { margin: 0.05 }),
  // «Listo»: the sheet drops and uncovers her payment on top of «Pagos recientes» in this frame; then up to the
  // hero (Pendiente $3,425, «✓ Nadie atrasado», Atrasados 0) and into macro on «✓ Nadie atrasado», the opening's answer.
  hero: framed(heroCard, -10, 60, -3, 42, 0.05, { margin: 0.04 }),
  heroB: framed(grow(heroCard, -10, -6, -40, -24), -14, 59, -4, 44, 0.055, { margin: 0.04 }),
  clearA: pose({ x: clear.x + 14, y: clear.y + clear.h / 2 }, 56, -22, 56, -5, 50, 0.07),
  clearB: pose({ x: clear.x + 62, y: clear.y + clear.h / 2 + 1 }, 62, -18, 58, -4, 50, 0.07),
};

/**
 * Portrait (9:16, 4:5): the frame is narrow and tall, so a box the screen's
 * width holds ~700 pt of its height: whole menus, forms and the whole receipt.
 * Only what differs from LAND.
 */
const PORTRAIT: Partial<Record<string, Framing>> = {
  macroA: pose({ x: late.x + 4, y: late.y }, 64, -24, 56, -5, 50, 0.07),
  macroB: pose({ x: late.x + 40, y: late.y + 1 }, 70, -20, 58, -4, 50, 0.07),
  // Medium shots stand nearly square to the screen (azimuth and roll near 0): a diagonal costs a narrow frame its
  // rows' ends. A little more top-down (64°) narrows the far side's taper.
  plus: framed(grow(menuPay, 8, 250, 0, 70), -6, 63, -3, 42, 0.055, { margin: 0.04 }),
  pick: framed(grow(row, 0, 80, 0, 70), 0, 65, 0, 42, 0.05, { margin: 0.03 }),
  pickB: framed(grow(row, 0, 70, 0, 50), -1, 65, -0.5, 42, 0.05, { margin: 0.03 }),
  amountA: framed({ x: 16, y: amount.y - 120, w: 361, h: amount.h + 124 }, 6, 60, 1.5, 50, 0.06, { margin: 0.04 }),
  amountB: framed({ x: 16, y: amount.y - 100, w: 330, h: amount.h + 100 }, 7, 61, 1.5, 50, 0.06, { margin: 0.03 }),
  form: framed(grow(span(transfer, sept), 196 - transfer.x + sept.x, 110, 4, 70), 3, 63, 1, 42, 0.05, { margin: 0.03 }),
  press: framed(grow(submit, 0, 200, 0, 4), 1, 63, 0, 42, 0.05, { margin: 0.03, maxSet: 0.03 }),
  rcptTop: framed({ x: sheet.x + 8, y: sheet.y + 20, w: sheet.w - 16, h: 250 }, -3, 64, -1, 40, 0.05, { margin: 0.03 }),
  rcptLow: framed({ x: sheet.x + 8, y: sheet.y + 20, w: sheet.w - 16, h: sheet.h - 30 }, -2, 64, -0.5, 40, 0.05, { margin: 0.03 }),
  hero: framed(grow(heroCard, 0, 60, 0, 110), -4, 63, -1.5, 42, 0.05, { margin: 0.03 }),
  heroB: framed(grow(heroCard, 0, 30, 0, 60), -6, 62, -2, 44, 0.055, { margin: 0.03 }),
  clearA: pose({ x: clear.x + 8, y: clear.y + clear.h / 2 }, 64, -22, 56, -5, 50, 0.07),
  clearB: pose({ x: clear.x + 52, y: clear.y + clear.h / 2 + 1 }, 70, -18, 58, -4, 50, 0.07),
};

const SCREEN = { width: 393, height: 852, scale: 3, radius: 54, bezel: 9, thickness: 44 };
const solved = new Map<string, Pose>();
/** A named pose at an aspect (framed poses are solved once per aspect and kept). */
function poseFor(name: string, aspect: number): Pose {
  const key = `${name}@${aspect.toFixed(4)}`;
  let p = solved.get(key);
  if (!p) {
    const f = (aspect < 1 ? PORTRAIT[name] : undefined) ?? LAND[name];
    if ('roi' in f) {
      const { roi, ...o } = f;
      const { cropped: _cropped, focus: _focus, ...shot } = fit(SCREEN, roi, { ...o, aspect });
      p = shot;
    } else p = f;
    solved.set(key, p);
  }
  return p;
}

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
/** The sheet drops 0.63 s after «Listo»; her row is uncovered at the frame's centre by about this much later. */
const uncovered = B.done + 0.5;
/**
 * [start, end, from, to, ease]; between moves the last pose holds. A move of
 * no length is a cut: the camera cuts with the app where the app cuts (the
 * player step), so no frame whips across the screen.
 */
const moves: [number, number, string, string, (k: number) => number][] = [
  [0, B.plus - 0.4, 'macroA', 'macroB', lin],
  [B.plus - 0.4, B.plus + 0.35, 'macroB', 'plus', (k) => easeInOut(k, 3)],
  [B.menuPay + 0.01, B.menuPay + 0.01, 'plus', 'pick', lin],
  [B.menuPay + 0.01, B.row - 0.2, 'pick', 'pickB', lin],
  [B.row - 0.2, B.focus + 0.15, 'pickB', 'amountA', smoother],
  [B.focus + 0.15, B.keys[2] + 0.45, 'amountA', 'amountB', lin],
  [B.keys[2] + 0.45, B.september - 0.05, 'amountB', 'form', smoother],
  [B.submit - 0.75, B.submit + 0.05, 'form', 'press', (k) => easeInOut(k, 2.4)],
  [B.submit + 0.05, B.submit + 0.85, 'press', 'rcptTop', (k) => expoOut(smoother(k), 2)],
  [B.submit + 0.85, uncovered, 'rcptTop', 'rcptLow', smoother],
  [uncovered, uncovered + 0.7, 'rcptLow', 'hero', (k) => easeInOut(k, 2.4)],
  [uncovered + 0.7, uncovered + 1.3, 'hero', 'heroB', lin],
  [uncovered + 1.3, uncovered + 2.0, 'heroB', 'clearA', (k) => easeInOut(k, 2.4)],
  [uncovered + 2.0, B.black, 'clearA', 'clearB', lin],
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
    // What little set a frame sees (≤ 5%, at its edges) sinks to black: no table, no lit phone edge.
    set: 0.15,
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
/** The sheet drops after «Listo»; the hero shows the payment's answer. */
const dropped = B.done + 0.63;
/** The macro on «✓ Nadie atrasado» is reached (see `moves`). */
const answered = uncovered + 2.0;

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

const score: Score = {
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

const film: Film = {
  id: 'hashmrk/pago',
  title: 'Registrar un pago',
  fps,
  duration,
  screen: SCREEN,
  uiDir: 'out/hashmrk/pago/ui',
  markers: [
    { t: 0, label: 'Atrasado' },
    { t: B.plus, label: '«+»' },
    { t: B.row, label: 'Sofía' },
    { t: B.keys[0], label: '850' },
    { t: B.september, label: 'Septiembre' },
    { t: B.submit, label: 'Registrar' },
    { t: B.submit + 0.9, label: 'Recibo' },
    { t: B.done, label: 'Listo' },
    { t: B.done + 1.2, label: 'Pendiente' },
    { t: B.done + 2.4, label: 'Nadie atrasado' },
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
