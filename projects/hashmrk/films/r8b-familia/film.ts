/**
 * Round 8 concept B, «Objeto» — the phone as the product, the way Revolut films a card: a lit object in a dark studio,
 * turning so the room slides over its glass and titanium; then the camera dives into the screen for the proof.
 *
 * Same capture as round 7's `familia` (the same four taps). Two object shots (the question, then the Balance arriving)
 * and three dives (the game, «Asistirá», the receipt's amount). The object shots show the phone whole, so they break
 * the round 2 ruling «the set under ~5 % of a frame» on purpose: this sketch asks whether the device may be the
 * picture for a second at a time. 8 s.
 */
import type { FilmEdits } from '../../../../core/edits';
import type { Film } from '../../../../core/film';
import { shotList, type Framing } from '../../../../engine/shots';
import { SCREEN, beats as B } from '../familia/beats';
import { CUT, R, UI, clock, fps, framed, grow, macro, nightLook, objectPose, tighter } from '../r8a-familia/kit';

const DURATION = 8;
const { uiAt } = clock([
  [0, 0.2, 0.55], // Inicio (held), the game still «sin confirmar»; the tap at film 2.29 (taps sit on frames)
  [55 / 24, B.game, 1],
  [2.9, B.yes - 0.3, 1], // «Asistirá» at film 3.2
  [94 / 24, B.balance, 1], // the Balance tab fades in at its own speed, under the second object shot
  [5.2, B.receipt - 0.1, 1], // R-0113 at film 5.3: the receipt rises as the camera dives
  [6.3, B.receipt + 1.0, 1],
]);

const LAND: Record<string, Framing> = {
  // The question, on the object: low and long, the phone whole, turning a little to the right.
  objA: objectPose({ distance: 1380, azimuth: -36, elevation: 26, roll: -6, target: { x: 196, y: 455 } }),
  objA2: objectPose({ distance: 1250, azimuth: -24, elevation: 30, roll: -4, target: { x: 196, y: 455 } }),
  open: macro(grow(R.gameText, 14, 10)),
  event: framed({ x: 16, y: 40, w: 361, h: R.facts.y + R.facts.h - 32 }, -10, 60, -2, 42, 0.05, { margin: 0.04 }),
  ask: framed(grow(R.rsvp, 0, 6, 0, 2), 10, 58, 3, 46, 0.055, { margin: 0.05 }),
  askIn: framed(tighter(grow(R.rsvp, 0, 6, 0, 2), 0.1), 13, 58, 3, 46, 0.055, { margin: 0.05 }),
  // The Balance arriving, on the object from the other side, higher.
  objB: objectPose({ distance: 1300, azimuth: 26, elevation: 40, roll: 5, target: { x: 196, y: 400 } }),
  objB2: objectPose({ distance: 1150, azimuth: 16, elevation: 44, roll: 3, target: { x: 196, y: 420 } }),
  receipt: framed({ x: R.sheet.x, y: R.sheet.y - 44, w: R.sheet.w, h: 215 }, -8, 60, -3, 40, 0.05, { margin: 0.05 }),
  answer: macro(grow(R.amountLine, 10, 6)),
  answerIn: macro(tighter(R.amountLine, 0.08)),
};

export default function r8bFamilia(edits: FilmEdits = {}): Film {
  const camera = shotList({
    screen: SCREEN,
    land: LAND,
    shots: [
      { id: 'objA', label: 'Objeto · la pregunta', at: 0, pose: 'objA', drift: 'objA2' },
      { id: 'dive', label: 'Sin confirmar', at: 1.55, pose: 'open', glide: 0.7, ease: 'snap' },
      { id: 'event', label: 'El partido', at: 55 / 24 + CUT, pose: 'event' },
      { id: 'ask', label: 'Asistirá', at: 2.7, pose: 'ask', glide: 0.4, ease: 'snap', drift: 'askIn' },
      { id: 'objB', label: 'Objeto · Balance', at: 94 / 24 + CUT, pose: 'objB', drift: 'objB2' },
      { id: 'receipt', label: 'Recibo', at: 5.25, pose: 'receipt', glide: 0.9, ease: 'snap' },
      { id: 'answer', label: '$850.00', at: 6.3, pose: 'answer', glide: 0.5, ease: 'snap', drift: 'answerIn' },
    ],
    loop: DURATION,
    edits: edits.camera,
  });
  return {
    id: 'hashmrk/r8b-familia',
    title: 'R8 · B «Objeto» (sketch)',
    fps,
    duration: DURATION,
    screen: SCREEN,
    uiDir: UI,
    markers: [
      { t: 0, label: 'Objeto' },
      { t: 55 / 24, label: 'El partido' },
      { t: 3.2, label: 'Asistirá' },
      { t: 94 / 24, label: 'Balance' },
      { t: 5.3, label: 'Recibo' },
    ],
    cues: [],
    camera,
    shotAt: camera.shotAt,
    uiAt,
    // The object shots: the set lifts out of black just enough to give the phone a floor (a faint pool under it).
    lookAt: (t) => {
      const p = camera.poseAt(t);
      const far = Math.min(1, Math.max(0, (p.distance - 500) / 700));
      return nightLook(t, DURATION, p, { set: 0.1 + 0.25 * far, bloom: 0.15 + 0.1 * far });
    },
    loop: true,
    stillNoise: true,
    motion: { moving: 0.9, max: 3, mean: 0.6 },
    formats: ['16:9'],
  };
}
