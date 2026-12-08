/**
 * «La familia» — HASHMRK, the family's side (round 7, the landing page's phone film).
 *
 * The owner, 2026-12-08: «let's make the phone film focus on the family side». Nothing else on the page shows what a
 * family gets. Their problem: they find out late and ask the coach by chat (what time, where, how much, did my
 * payment arrive). The film is the app signed in as Sofía's mother (projects/hashmrk/set/family.ts), after the coach
 * film's payment R-0113:
 *   Inicio, the macro on Saturday's game still unanswered («Partido vs Pumas · sáb 17 oct · 10:00 · sin confirmar»)
 *   → the game's page (date, time, place, the coach's note) → «Asistirá»: «✓ Enviada · hoy 18:30»
 *   → Balance: what is next («Pendiente $850.00 · Cuota de octubre · vence 20 oct») and what was paid (R-0113)
 *   → its receipt rises: «$850.00 · Cuota de septiembre», the macro on the amount. The loop cuts back to the question.
 * A loop for the page: no fade, no card, no sound; the studio's light in the glass and the titanium frame.
 */
import type { FilmEdits } from '../../../../core/edits';
import { defaultLook, type Cue, type Film, type Look } from '../../../../core/film';
import type { Roi } from '../../../../engine/framing';
import { shotList, type Framed, type Framing } from '../../../../engine/shots';
import { SCREEN, UI_DIR, beats as B, layout, targets } from './beats';

const fps = 24;
const duration = B.end;

export const cues: Cue[] = [
  { t: B.game, kind: 'tap', target: targets.game, label: 'Partido vs Pumas', voice: 'tap' },
  { t: B.yes, kind: 'tap', target: targets.yes, label: 'Asistirá', voice: 'check' },
  { t: B.balance, kind: 'tap', target: targets.balance, label: 'Balance', voice: 'tap' },
  { t: B.receipt, kind: 'tap', target: targets.receipt, label: 'R-0113', voice: 'tap' },
];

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
const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;

/** Inicio: the game's row in «Próximos» (title, «sáb 17 oct · 10:00 · sin confirmar», «en 3 días»). */
const game = box('game', { x: 16, y: 423, w: 361, h: 71 });
/** The game's page: «Fecha · Hora · Faltan» under the title, and «Confirmar asistencia» with Sofía's row and the chips. */
const facts = box('facts', { x: 16, y: 103, w: 361, h: 62 });
const rsvp = box('rsvp', { x: 16, y: 440, w: 361, h: 141 });
/** Balance: the hero («Pendiente $850.00 · Cuota de octubre · vence 20 oct · Cómo pagar»), then R-0113 in «Historial de pagos». */
const hero = box('hero', { x: 16, y: 72, w: 361, h: 212 });
const history = box('history', { x: 16, y: 480, w: 361, h: 70 });
/** The receipt at rest: its body (from «Emitido el …» to the buttons), and the amount's row. */
const sheet = box('sheet.rest', { x: 24, y: 509, w: 345, h: 299 });
const amount = box('amount.rest', { x: 24, y: 538, w: 345, h: 49 });

const MACRO = { azimuth: -22, elevation: 57, roll: -4, focalLength: 50, blur: 0.07, margin: 0.06 };
const macro = (roi: Roi, o: Partial<Framed> = {}) => framed(roi, MACRO.azimuth, MACRO.elevation, MACRO.roll, MACRO.focalLength, MACRO.blur, { margin: MACRO.margin, ...o });

/** The question: the game's row, «sin confirmar». The answer, at the end: the receipt's amount («Emitido …», $850.00, «transferencia · Sofía Ramírez»). */
const gameLine: Roi = grow(game, -4, -6, -4, -6);
const amountLine: Roi = { x: amount.x - 6, y: amount.y - 30, w: 220, h: amount.h + 58 };

/** 16:9 (and 21:9): each part is a band the screen's width fills (≤ ~220 pt tall). */
const LAND: Record<string, Framing> = {
  open: macro(gameLine),
  openB: macro(grow(gameLine, -4, -2, 2, -2)),
  // The game's page: the title, then when (FECHA · HORA · FALTAN).
  event: framed({ x: 16, y: 40, w: 361, h: facts.y + facts.h - 40 + 8 }, -8, 60, -2, 42, 0.05, { margin: 0.04 }),
  // «Confirmar asistencia · Sofía · sin respuesta» and the chips; «Asistirá» lands in this frame.
  ask: framed(grow(rsvp, 0, 6, 0, 2), 10, 58, 3, 46, 0.055, { margin: 0.05 }),
  askB: framed(grow(rsvp, -4, 2, -4, 0), 12, 58, 3, 46, 0.055, { margin: 0.05 }),
  // Balance: what is next.
  balance: framed(grow(hero, 0, 4), -10, 60, -3, 42, 0.05, { margin: 0.04 }),
  // «Historial de pagos ›» and R-0113.
  paid: framed(grow(history, 0, 40, 0, 6), 6, 60, 2, 44, 0.05, { margin: 0.05 }),
  // The receipt: «Recibo #R-0113 de Halcones Flag», the amount, «Cuota de septiembre», «Saldo después del pago».
  receipt: framed({ x: sheet.x, y: sheet.y - 44, w: sheet.w, h: 215 }, -8, 60, -3, 40, 0.05, { margin: 0.05 }),
  answer: macro(amountLine),
  answerB: macro(grow(amountLine, -4, -2, 2, -2)),
};

/** 4:5: a narrow frame holds ~490 pt of the screen's height: whole blocks. Only what differs from LAND. */
const PORTRAIT: Partial<Record<string, Framing>> = {
  open: macro(gameLine, { azimuth: -18 }),
  openB: macro(grow(gameLine, -3, -1, 1, -1), { azimuth: -18 }),
  event: framed({ x: 16, y: 40, w: 361, h: 330 }, -2, 64, -0.5, 42, 0.05, { margin: 0.03 }),
  ask: framed(grow(rsvp, 0, 120, 0, 30), 2, 63, 1, 46, 0.055, { margin: 0.04 }),
  askB: framed(grow(rsvp, -2, 114, -2, 26), 3, 63, 1, 46, 0.055, { margin: 0.04 }),
  balance: framed({ x: 16, y: hero.y - 6, w: 361, h: history.y + history.h - hero.y + 14 }, -3, 64, -1, 42, 0.05, { margin: 0.03 }),
  receipt: framed({ x: 16, y: sheet.y - 50, w: 361, h: sheet.h + 56 }, -2, 64, -0.5, 40, 0.05, { margin: 0.03 }),
  answer: macro(amountLine, { azimuth: -18 }),
  answerB: macro(grow(amountLine, -3, -1, 1, -1), { azimuth: -18 }),
};

/**
 * A new route's first frame is empty (the game's page shows only its back button; the Balance tab shows nothing, then
 * fades its page in: the app's «nothing for 120 ms» before a read, shortened by the set's instant answers). One empty
 * frame reads as a flicker in a film. The camera cuts 0.08 s after each tap, so until the cut the screen keeps the
 * frame before the tap, and the new screen appears on the cut, drawn.
 */
const CUT = 0.08;
const HELD = [B.game, B.balance];
const uiAt = (t: number) => {
  for (const at of HELD) if (t >= at - 0.5 / fps && t < at + CUT - 0.5 / fps) return at - 1 / fps;
  return t;
};

export default function familia(edits: FilmEdits = {}): Film {
  const camera = shotList({
    screen: SCREEN,
    land: LAND,
    portrait: PORTRAIT,
    shots: [
      { id: 'open', label: 'Sin confirmar', at: 0, pose: 'open', drift: 'openB' },
      { id: 'event', label: 'El partido', at: B.game + CUT, pose: 'event' },
      { id: 'ask', label: 'Asistirá', at: B.yes - 1.15, pose: 'ask', glide: 1.0, ease: 'smoother', drift: 'askB' },
      { id: 'balance', label: 'Balance', at: B.balance + CUT, pose: 'balance' },
      { id: 'paid', label: 'R-0113', at: B.receipt - 1.25, pose: 'paid', glide: 1.0, ease: 'smoother' },
      { id: 'receipt', label: 'Recibo', at: B.receipt + 0.1, pose: 'receipt', glide: 0.8, ease: 'smoother' },
      { id: 'answer', label: '$850.00', at: B.receipt + 1.5, pose: 'answer', glide: 0.9, ease: 'snap', drift: 'answerB' },
    ],
    portraitShots: [
      { id: 'open', label: 'Sin confirmar', at: 0, pose: 'open', drift: 'openB' },
      { id: 'event', label: 'El partido', at: B.game + CUT, pose: 'event' },
      { id: 'ask', label: 'Asistirá', at: B.yes - 0.75, pose: 'ask', glide: 0.6, ease: 'snap', drift: 'askB' },
      { id: 'balance', label: 'Balance', at: B.balance + CUT, pose: 'balance' },
      { id: 'receipt', label: 'Recibo', at: B.receipt + 0.1, pose: 'receipt', glide: 0.9, ease: 'smoother' },
      { id: 'answer', label: '$850.00', at: B.receipt + 1.6, pose: 'answer', glide: 1.0, ease: 'snap', drift: 'answerB' },
    ],
    edits: edits.camera,
  });

  const lookAt = (t: number): Look => {
    const p = camera.poseAt(t);
    const close = 1 - Math.min(1, Math.max(0, (p.distance - 70) / 330));
    return {
      ...defaultLook,
      exposure: 1.5,
      light: { x: 196 + (p.target.x - 196) * 0.6 + 50, y: 426 + (p.target.y - 426) * 0.6 - 80, sigma: 420, gain: 1.15 },
      ambient: 0.016,
      set: 0.15,
      bloom: 0.5 + 0.3 * close,
      grain: 0.03,
      vignette: 0.6,
      aberration: 0.0007,
      // The studio (engine/studio-env.ts) in the glass and the titanium frame, the room turning slowly (as pago-loop).
      studio: { gain: 1, glass: 0.1, metal: 1, turn: -10 + (20 * t) / duration, frame: [0.56, 0.55, 0.53], glassRough: 0.05, metalRough: 0.2, edge: 4 },
    };
  };

  return {
    id: 'hashmrk/familia',
    title: 'La familia (landing loop)',
    fps,
    duration,
    screen: SCREEN,
    uiDir: UI_DIR,
    markers: [
      { t: 0, label: 'Sin confirmar' },
      { t: B.game, label: 'El partido' },
      { t: B.yes, label: 'Asistirá' },
      { t: B.balance, label: 'Balance' },
      { t: B.receipt, label: 'Recibo' },
    ],
    cues,
    camera,
    shotAt: camera.shotAt,
    uiAt,
    lookAt,
    loop: true,
    stillNoise: true,
    motion: { moving: 0.6, max: 2.4, mean: 0.3 },
    formats: ['16:9', '21:9', '4:5'],
  };
}
