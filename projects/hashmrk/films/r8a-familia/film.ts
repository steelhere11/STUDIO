/**
 * Round 8 concept A, «Ritmo» — the family film (round 7's `familia`) cut to the page's pace, in deep night.
 *
 * The owner on round 7 (2026-12-09): «I honestly did not like the changes made» — not premium, slow or static.
 * Measured on round 7: the app moves for 1.5 s of the film's 10.7 (the game page appears, the Balance fades in, the
 * receipt rises); the rest is held, three setups for 1.5–3.5 s; and the black of the screen reads as grey (median
 * 52/255: the studio's room was seen in the glass as a veil; pago, round 3, the one they liked: 25).
 *
 * Same capture (the same four taps on the real app); two things change:
 * - Pace: the film runs on its own clock over the capture. Where the app moves it plays at its real speed; where
 *   nothing on the screen changes, the time is cut. No setup holds still: each pushes in as it holds, every cut lands
 *   on a tap. 10.7 s → 7.25 s.
 * - Light: the night grade (kit.ts): the app's black is black again.
 */
import type { FilmEdits } from '../../../../core/edits';
import type { Film } from '../../../../core/film';
import { shotList, type Framing } from '../../../../engine/shots';
import { SCREEN, beats as B } from '../familia/beats';
import { CUT, R, UI, clock, fps, framed, grow, macro, nightLook, tighter } from './kit';

const DURATION = 7.25;
const { uiAt } = clock([
  [0, 0.5, 1], // Inicio: «Partido vs Pumas · sin confirmar»; the tap at film 1.0
  [1.0, B.game, 1], // the game's page (taps sit on frames: a route's empty first frame stays hidden until the cut)
  [2.0, B.yes - 0.25, 1], // «Asistirá» at film 2.25: «✓ Enviada · hoy 18:30»
  [68 / 24, B.balance, 1], // the Balance tab: its page fades in at its own speed
  [4.0, B.receipt - 0.2, 1], // R-0113 at film 4.2: the receipt rises (0.75 s)
  [5.15, B.receipt + 0.95, 1], // the receipt at rest
]);

const LAND: Record<string, Framing> = {
  open: macro(grow(R.gameText, 14, 10)),
  openIn: macro(tighter(R.gameText, 0.02)),
  event: framed({ x: 16, y: 40, w: 361, h: R.facts.y + R.facts.h - 32 }, -10, 60, -2, 42, 0.05, { margin: 0.04 }),
  ask: framed(grow(R.rsvp, 0, 6, 0, 2), 10, 58, 3, 46, 0.055, { margin: 0.05 }),
  askIn: framed(tighter(grow(R.rsvp, 0, 6, 0, 2), 0.1), 13, 58, 3, 46, 0.055, { margin: 0.05 }),
  balance: framed(grow(R.hero, 0, 4), -12, 60, -3, 42, 0.05, { margin: 0.04 }),
  balanceIn: framed(tighter(grow(R.hero, 0, 4), 0.06), -14, 60, -3, 42, 0.05, { margin: 0.04 }),
  paid: framed(grow(R.history, 0, 40, 0, 6), 6, 60, 2, 44, 0.05, { margin: 0.05 }),
  receipt: framed({ x: R.sheet.x, y: R.sheet.y - 44, w: R.sheet.w, h: 215 }, -8, 60, -3, 40, 0.05, { margin: 0.05 }),
  answer: macro(grow(R.amountLine, 10, 6)),
  answerIn: macro(tighter(R.amountLine, 0.08)),
};

export default function r8aFamilia(edits: FilmEdits = {}): Film {
  const camera = shotList({
    screen: SCREEN,
    land: LAND,
    shots: [
      { id: 'open', label: 'Sin confirmar', at: 0, pose: 'open', drift: 'openIn' },
      { id: 'event', label: 'El partido', at: 1.0 + CUT, pose: 'event' },
      { id: 'ask', label: 'Asistirá', at: 1.55, pose: 'ask', glide: 0.45, ease: 'snap', drift: 'askIn' },
      { id: 'balance', label: 'Balance', at: 68 / 24 + CUT, pose: 'balance', drift: 'balanceIn' },
      { id: 'paid', label: 'R-0113', at: 3.55, pose: 'paid', glide: 0.45, ease: 'snap' },
      { id: 'receipt', label: 'Recibo', at: 4.25, pose: 'receipt', glide: 0.75, ease: 'smoother' },
      { id: 'answer', label: '$850.00', at: 5.15, pose: 'answer', glide: 0.6, ease: 'snap', drift: 'answerIn' },
    ],
    loop: DURATION,
    edits: edits.camera,
  });
  return {
    id: 'hashmrk/r8a-familia',
    title: 'R8 · A «Ritmo» (sketch)',
    fps,
    duration: DURATION,
    screen: SCREEN,
    uiDir: UI,
    markers: [
      { t: 0, label: 'Sin confirmar' },
      { t: 1.0, label: 'El partido' },
      { t: 2.25, label: 'Asistirá' },
      { t: 68 / 24, label: 'Balance' },
      { t: 4.2, label: 'Recibo' },
    ],
    cues: [],
    camera,
    shotAt: camera.shotAt,
    uiAt,
    lookAt: (t) => nightLook(t, DURATION, camera.poseAt(t)),
    loop: true,
    stillNoise: true,
    motion: { moving: 0.9, max: 2.4, mean: 0.45 },
    formats: ['16:9'],
  };
}
