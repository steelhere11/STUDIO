/**
 * «Registrar un pago» — HASHMRK, film 1.
 *
 * Finanzas, in macro: the red «Atrasado $850». The coach taps «+», «Registrar
 * pago», Sofía (the late one), types 850, ticks September, Transferencia,
 * presses «Registrar pago»; the camera rides the receipt up as it rises (the
 * app's own D5 accent): «Pago registrado», $850.00, the lines. «Listo»: the
 * sheet drops and uncovers her payment on top of «Pagos recientes»; the hero
 * (Pendiente $3,425, Atrasados 0); the macro on «✓ Nadie atrasado», the
 * opening's answer. Black. The HASHMRK card.
 *
 * Round 3 (owner, 2026-12-06: "too much motion"): the camera is a shot list
 * (`engine/shots.ts`). It holds still and cuts where the app cuts; it moves
 * only to ride the receipt up and to read it, and creeps a hair in macro.
 * The screen still fills every frame (owner, 2026-12-04).
 *
 * The film is a factory of its edits (`edits.json` beside it, written by the
 * studio): poses, shot times and glides per format, the look, the mix, the
 * card's words. Everything is a function of t (seconds). Screen points from
 * the top-left of the 393 × 852 screen; positions come from layout.json
 * (written by capture).
 */
import { lerp, ramp, smooth } from '../../../../core/curves';
import type { FilmEdits, ShotSpec } from '../../../../core/edits';
import { defaultLook, type Cue, type Film, type Look } from '../../../../core/film';
import type { Roi } from '../../../../engine/framing';
import { shotList, type Framed, type Framing } from '../../../../engine/shots';
import { SCREEN, UI_DIR, beats as B, layout, targets } from './beats';
import { drawEndCard } from '../../cards/end-canvas';
import { makeScore } from './score';

const fps = 24;
const duration = B.end;

/** One list: the set performs the taps and keys on the real app; the score answers the same cues. */
export const cues: Cue[] = [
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

// ---------------------------------------------------------------- the poses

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

const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;
/** «Atrasado» on the hero card, and the line it sits on: the red square, «Atrasado $850». */
const late = box('late', { x: 50, y: 237, w: 55, h: 18 });
const lateLine: Roi = { x: late.x - 16, y: late.y - 3, w: late.w + 52, h: late.h + 6 };
const menuPay = box('menuPay', { x: 210, y: 642, w: 163, h: 48 });
const row = box('row', { x: 16, y: 197, w: 361, h: 64 });
const amount = box('amount', { x: 16, y: 201, w: 361, h: 61 });
const transfer = box('transfer', { x: 196, y: 311, w: 178, h: 34 });
const sept = box('september', { x: 16, y: 394, w: 361, h: 58 });
const submit = box('submit', { x: 16, y: 780, w: 361, h: 48 });
/** The receipt at rest, just before «Listo»: the sheet (from «Recibo R-0113») and its body (from «Sofía Ramírez» to «Listo»). */
const sheet = box('receipt@recorded-done', { x: 0, y: 368, w: 393, h: 484 });
const rcpt = box('rcpt@recorded-done', { x: 24, y: 465, w: 345, h: 343 });
/** After «Listo»: the hero card, and «✓ Nadie atrasado» in it (the row is full width; the words sit at its left). */
const heroCard = box('heroCard.rest', { x: 16, y: 115, w: 361, h: 226 });
const clear = box('clear.rest', { x: 36, y: 221, w: 321, h: 18 });
const clearLine: Roi = { x: clear.x - 6, y: clear.y - 4, w: 118, h: clear.h + 8 };
/** The hero's amount sits right above «✓ Nadie atrasado»: a 16:9 macro holds both whole (Pendiente $3,425, nobody late) rather than half a figure. */
const heroAmount = box('hero.rest', { x: 36, y: 159, w: 117, h: 46 });
const answerLand: Roi = span(grow(heroAmount, 8, 6, 8, 0), clearLine);

/** The opening and the answer are the same macro: «Atrasado $850» there, «✓ Nadie atrasado» here. */
const MACRO = { azimuth: -22, elevation: 57, roll: -4, focalLength: 50, blur: 0.07, margin: 0.06 };
const macro = (roi: Roi, o: Partial<Framed> = {}) => framed(roi, MACRO.azimuth, MACRO.elevation, MACRO.roll, MACRO.focalLength, MACRO.blur, { margin: MACRO.margin, ...o });

/** 16:9 (and any landscape frame). */
const LAND: Record<string, Framing> = {
  // The opening: the red «Atrasado $850», close enough that the display's subpixels read (owner, 2026-12-04).
  open: macro(lateLine),
  // Where the opening creeps to by the «+» (a few points, a little closer).
  openB: macro(grow(lateLine, -3, -1, 1, -1)),
  // The bloom: «Cargo rápido» and «Registrar pago» with their squares.
  plus: framed(grow(menuPay, 8, 66, 0, 4), -10, 62, -6, 42, 0.055, { margin: 0.04 }),
  // «Con adeudo · 4», Sofía (red «Atrasado»), her $1,700.00.
  pick: framed(grow(row, 0, 30, 0, 4), -6, 61, -2, 42, 0.05, { margin: 0.05 }),
  // «Monto» and the figure as it is typed.
  amount: framed({ x: amount.x, y: amount.y - 18, w: 200, h: amount.h + 20 }, 14, 55, 3, 50, 0.06, { margin: 0.1 }),
  // Método (Efectivo | Transferencia) and «Aplicar a»: the September charge.
  form: framed(grow(span(transfer, sept), 196 - transfer.x + sept.x, 8, 4, 6), 8, 58, 2, 42, 0.05, { margin: 0.05 }),
  // «Registrar pago», the total over it.
  press: framed(grow(submit, 0, 70, 0, 4), 2, 60, 0, 42, 0.05, { margin: 0.04, maxSet: 0.05 }),
  // The receipt: «Pago registrado», Sofía, $850.00 …
  rcptTop: framed({ x: sheet.x + 24, y: sheet.y + 26, w: sheet.w - 48, h: rcpt.y - sheet.y + 112 }, -8, 60, -3, 40, 0.05, { margin: 0.05 }),
  // … then its lines; «Listo» drops the sheet and uncovers her payment in this frame.
  rcptLow: framed({ x: rcpt.x, y: rcpt.y + 52, w: rcpt.w, h: 160 }, -6, 61, -2, 40, 0.05, { margin: 0.05 }),
  // The hero after the payment: Pendiente $3,425, «✓ Nadie atrasado», Atrasados 0.
  hero: framed(heroCard, -10, 60, -3, 42, 0.05, { margin: 0.04 }),
  answer: macro(answerLand),
  answerB: macro(grow(answerLand, -4, -2, 2, -2)),
};

/**
 * Portrait (9:16, 4:5): the frame is narrow and tall, so a box the screen's
 * width holds ~700 pt of its height: whole menus, the whole form, the whole
 * receipt. Only what differs from LAND.
 */
const PORTRAIT: Partial<Record<string, Framing>> = {
  open: macro(lateLine, { azimuth: -18 }),
  openB: macro(grow(lateLine, -3, -1, 1, -1), { azimuth: -18 }),
  // Medium shots stand nearly square to the screen (azimuth and roll near 0): a diagonal costs a narrow frame its
  // rows' ends. A little more top-down (64°) narrows the far side's taper.
  plus: framed(grow(menuPay, 8, 250, 0, 70), -6, 63, -3, 42, 0.055, { margin: 0.04 }),
  pick: framed(grow(row, 0, 80, 0, 70), 0, 65, 0, 42, 0.05, { margin: 0.03 }),
  // Closer than the screen's width: «Sofía Ramírez», «Monto» and the figure as it is typed, big; the form below.
  amount: framed({ x: amount.x - 6, y: amount.y - 130, w: 240, h: 250 }, 4, 62, 1, 50, 0.06, { margin: 0.04 }),
  // The whole form, from «Monto» to «Registrar pago»: the press and the receipt's rise play in this frame.
  formAll: framed({ x: 16, y: amount.y - 26, w: 361, h: submit.y + submit.h - amount.y + 30 }, 1, 66, 0.5, 55, 0.045, { margin: 0.03 }),
  rcptLow: framed({ x: sheet.x + 8, y: sheet.y + 20, w: sheet.w - 16, h: sheet.h - 30 }, -2, 64, -0.5, 40, 0.05, { margin: 0.03 }),
  hero: framed(grow(heroCard, 0, 60, 0, 110), -4, 63, -1.5, 42, 0.05, { margin: 0.03 }),
  answer: macro(clearLine, { azimuth: -18 }),
  answerB: macro(grow(clearLine, -3, -1, 1, -1), { azimuth: -18 }),
};

// ---------------------------------------------------------------- the shots

/** «Listo» drops the sheet in 0.63 s; her row is uncovered at the frame's centre about half a second in. */
const uncovered = B.done + 0.5;

/**
 * 16:9: cuts where the app cuts (the bloom, the player step, the form) and on
 * the September tick; one ride with the receipt as it rises; one slow read
 * down it, where «Listo» uncovers her payment; a cut to the answer, held. (The
 * hero's medium shot is a pose the studio can cut back in; on its own it was
 * under a second and said what the answer says.)
 */
const LAND_SHOTS: ShotSpec[] = [
  { id: 'open', label: 'Atrasado', at: 0, pose: 'open', drift: 'openB' },
  { id: 'menu', label: '«+»', at: B.plus, pose: 'plus' },
  { id: 'pick', label: 'Sofía', at: B.menuPay, pose: 'pick' },
  { id: 'amount', label: 'Monto', at: B.row, pose: 'amount' },
  { id: 'form', label: 'Aplicar a', at: B.september, pose: 'form' },
  { id: 'press', label: 'Registrar pago', at: B.submit - 0.6, pose: 'press' },
  { id: 'receipt', label: 'Recibo', at: B.submit + 0.05, pose: 'rcptTop', glide: 1.0, ease: 'smoother' },
  { id: 'read', label: 'Líneas', at: B.submit + 1.65, pose: 'rcptLow', glide: 1.1, ease: 'smoother' },
  { id: 'answer', label: 'Nadie atrasado', at: uncovered + 0.7, pose: 'answer', drift: 'answerB' },
];

/** 9:16: the form ends in one frame (the press and the receipt's rise play in it); the camera settles onto the receipt. */
const PORTRAIT_SHOTS: ShotSpec[] = [
  { id: 'open', label: 'Atrasado', at: 0, pose: 'open', drift: 'openB' },
  { id: 'menu', label: '«+»', at: B.plus, pose: 'plus' },
  { id: 'pick', label: 'Sofía', at: B.menuPay, pose: 'pick' },
  // «Monto» as it is typed, then a slow pull back to the whole form (no jump cut between two near framings).
  { id: 'amount', label: 'Monto', at: B.row, pose: 'amount' },
  { id: 'form', label: 'Aplicar a', at: B.keys[2] + 0.35, pose: 'formAll', glide: 1.4, ease: 'smoother' },
  { id: 'read', label: 'Recibo', at: B.submit + 0.35, pose: 'rcptLow', glide: 1.2, ease: 'smoother' },
  { id: 'answer', label: 'Nadie atrasado', at: uncovered + 0.7, pose: 'answer', drift: 'answerB' },
];

/** The slogan and URL on the end card, until the owner rules (drafts in docs/lessons.md). */
export const CARD = { line: 'Tú entrena. Las cuotas, al día.', url: 'klubu.app' };
/** The drafts in docs/lessons.md (none promises a feature the app may not have). */
const DRAFTS = ['Tú entrena. Las cuotas, al día.', 'Cobrar ya no es perseguir.', 'Menos perseguir, más jugar.', 'Nadie atrasado.', 'Cobra tranquilo.'];

/** A short stable hash (card text → overlay file version, so the studio reloads a re-rendered card). */
const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};

export default function pago(edits: FilmEdits = {}): Film {
  const camera = shotList({ screen: SCREEN, land: LAND, portrait: PORTRAIT, shots: LAND_SHOTS, portraitShots: PORTRAIT_SHOTS, edits: edits.camera });

  // ---------------------------------------------------------------- the look

  function lookAt(t: number): Look {
    const p = camera.poseAt(t);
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

  const card = { line: edits.card?.line ?? CARD.line, url: edits.card?.url ?? CARD.url };
  const version = hash(`${card.line}|${card.url}`);
  function overlayAt(t: number) {
    const a = ramp(B.card, B.card + 0.5, t) * (1 - ramp(B.end - 0.7, B.end - 0.05, t));
    return a > 0 ? { src: `out/hashmrk/pago/cards/end-{aspect}.png?v=${version}`, opacity: smooth(a) } : null;
  }

  // The score reads the camera (the bed's filter rides its speed) and the answer's time from the shots.
  const answered = camera.shots('16:9').find((s) => s.id === 'answer')?.at ?? uncovered + 0.7;
  const score = makeScore({
    cues,
    duration,
    cameraSpeed: (t) => {
      const h = 1 / 48;
      return Math.abs(Math.log(camera.poseAt(t + h).distance) - Math.log(camera.poseAt(t - h).distance)) / (2 * h);
    },
    answered,
  });

  return {
    id: 'hashmrk/pago',
    title: 'Registrar un pago',
    fps,
    duration,
    screen: SCREEN,
    uiDir: UI_DIR,
    markers: [
      { t: 0, label: 'Atrasado' },
      { t: B.plus, label: '«+»' },
      { t: B.row, label: 'Sofía' },
      { t: B.keys[0], label: '850' },
      { t: B.september, label: 'Septiembre' },
      { t: B.submit, label: 'Registrar' },
      { t: B.submit + 0.9, label: 'Recibo' },
      { t: B.done, label: 'Listo' },
      { t: answered, label: 'Nadie atrasado' },
      { t: B.black, label: 'Negro' },
      { t: B.card, label: 'HASHMRK' },
    ],
    cues,
    shotAt: camera.shotAt,
    lookAt,
    overlayAt,
    score,
    camera,
    card: { html: 'projects/hashmrk/cards/end.html', out: 'out/hashmrk/pago/cards/end-{aspect}.png', query: card, defaults: CARD, drafts: DRAFTS, draw: drawEndCard },
  };
}
