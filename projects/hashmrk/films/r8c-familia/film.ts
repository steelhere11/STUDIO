/**
 * Round 8 concept C, «Titulares» — the answer is the shot. Only macros of the app's own words and figures as they
 * change, each 0.5–0.9 s, cut on the beat, sliding along their line (the display's subpixels in every frame, as the
 * owner liked in round 2; the Rex trailer's way). The story reads as headlines: «sin confirmar» → «sáb 17 oct» →
 * «Faltan 3 días» → «Asistirá» → «✓ Enviada · hoy 18:30» → «Pendiente $850.00» → «vence 20 oct» → R-0113 →
 * «$850.00 · transferencia · Sofía Ramírez». Same capture as round 7's `familia`. 7 s.
 */
import type { FilmEdits } from '../../../../core/edits';
import type { Film } from '../../../../core/film';
import { shotList, type Framing } from '../../../../engine/shots';
import { SCREEN, beats as B } from '../familia/beats';
import { CUT, R, UI, clock, fps, grow, macro, nightLook, slid } from '../r8a-familia/kit';

const DURATION = 7;
const { uiAt } = clock([
  [0, 0.42, 1], // Inicio; the tap at film 1.08 (taps sit on frames)
  [26 / 24, B.game, 1], // the game's page
  [2.1, B.yes - 0.3, 1], // «Asistirá» at film 2.4
  [75 / 24, B.balance, 1], // the Balance tab (its fade plays under a macro of the figure)
  [4.45, B.receipt - 0.15, 1], // R-0113 at film 4.6, the receipt rising
  [5.4, B.receipt + 0.95, 1],
]);

/** Macros at alternating angles; each «→» pose is the same line slid a few points (the slide as it holds). */
const m = (r: Parameters<typeof macro>[0], az: number, roll: number) => macro(r, { azimuth: az, roll, margin: 0.04 });
const LAND: Record<string, Framing> = {
  c1: m(R.sinConfirmar, -24, -5),
  c1b: m(slid(R.sinConfirmar, 10, 1), -24, -5),
  c2: m(grow(R.gameText, 0, 0, 0, -26), 18, 4),
  c2b: m(slid(grow(R.gameText, 0, 0, 0, -26), -8), 18, 4),
  c3: m(R.fecha, -18, -4),
  c3b: m(slid(R.fecha, 8), -18, -4),
  c4: m(R.faltan, 20, 5),
  c4b: m(slid(R.faltan, -6), 20, 5),
  c5: m(grow(R.yes, 4, 6), -16, -3),
  c5b: m(slid(grow(R.yes, 4, 6), 6), -16, -3),
  c6: m(R.enviada, 22, 4),
  c6b: m(slid(R.enviada, -8), 22, 4),
  c7: m(R.pendiente, -20, -4),
  c7b: m(slid(R.pendiente, 8, 2), -20, -4),
  c8: m(R.vence, 16, 3),
  c8b: m(slid(R.vence, -10), 16, 3),
  c9: m(R.r0113, -14, -3),
  c10: m(grow(R.reciboTitle, 4, 30, 4, 30), 10, 2),
  c11: macro(grow(R.amountLine, -4, -6, -40, -10), { azimuth: -22, roll: -4 }),
  c11b: macro(grow(R.amountLine, -10, -12, -48, -16), { azimuth: -22, roll: -4 }),
};

export default function r8cFamilia(edits: FilmEdits = {}): Film {
  const camera = shotList({
    screen: SCREEN,
    land: LAND,
    shots: [
      { id: 'c1', label: 'sin confirmar', at: 0, pose: 'c1', drift: 'c1b' },
      { id: 'c2', label: 'Partido vs Pumas', at: 0.6, pose: 'c2', drift: 'c2b' },
      { id: 'c3', label: 'sáb 17 oct', at: 26 / 24 + CUT, pose: 'c3', drift: 'c3b' },
      { id: 'c4', label: 'Faltan 3 días', at: 1.65, pose: 'c4', drift: 'c4b' },
      { id: 'c5', label: 'Asistirá', at: 2.1, pose: 'c5', drift: 'c5b' },
      { id: 'c6', label: 'Enviada', at: 2.75, pose: 'c6', drift: 'c6b' },
      { id: 'c7', label: 'Pendiente $850', at: 75 / 24 + CUT, pose: 'c7', drift: 'c7b' },
      { id: 'c8', label: 'vence 20 oct', at: 3.8, pose: 'c8', drift: 'c8b' },
      { id: 'c9', label: 'R-0113', at: 4.35, pose: 'c9' },
      { id: 'c10', label: 'Recibo', at: 4.8, pose: 'c10' },
      { id: 'c11', label: '$850.00', at: 5.4, pose: 'c11', drift: 'c11b' },
    ],
    loop: DURATION,
    edits: edits.camera,
  });
  return {
    id: 'hashmrk/r8c-familia',
    title: 'R8 · C «Titulares» (sketch)',
    fps,
    duration: DURATION,
    screen: SCREEN,
    uiDir: UI,
    markers: [
      { t: 0, label: 'sin confirmar' },
      { t: 26 / 24, label: 'El partido' },
      { t: 2.4, label: 'Asistirá' },
      { t: 75 / 24, label: 'Balance' },
      { t: 4.6, label: 'Recibo' },
    ],
    cues: [],
    camera,
    shotAt: camera.shotAt,
    uiAt,
    lookAt: (t) => nightLook(t, DURATION, camera.poseAt(t)),
    loop: true,
    stillNoise: true,
    motion: { moving: 1, max: 3, mean: 0.6 },
    formats: ['16:9'],
  };
}
