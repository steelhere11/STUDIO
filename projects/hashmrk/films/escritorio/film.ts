/**
 * «Escritorio» — the web app on a computer (round 4: the landing page's desktop film).
 *
 * Inicio as the demo team's head coach sees it on a Wednesday evening: Cobranza (70 %, Recibido $9,775.00 de
 * $14,050.00, Pendiente $4,275.00), Esta semana (today's practice, «Pasar lista»), Categorías and Asistencia (88 %,
 * 8 weeks).
 *
 * Round 4b (owner, 2026-12-07: «I like the frames … I just don't like how flat and sudden the transitions are … a
 * little bit more motion»): the camera travels. It glides from part to part of the desk instead of cutting, drifts
 * as it holds (a slow push, a slow turn around the screen, a pan along the line), and glides back to the whole desk at
 * the end, so the loop has no cut at all: the last frame flows into the first.
 */
import type { FilmEdits } from '../../../../core/edits';
import { defaultLook, type Film, type Look } from '../../../../core/film';
import type { Roi } from '../../../../engine/framing';
import { shotList, type Framed, type Framing } from '../../../../engine/shots';
import { SCREEN, UI_DIR, layout } from './beats';

const fps = 24;
/** Five parts, five glides (the last one back to the start, so the loop wraps without a cut). */
const duration = 17;

const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;
const grow = (r: Roi, l: number, t: number, rr = l, b = t): Roi => ({ x: r.x - l, y: r.y - t, w: r.w + l + rr, h: r.h + t + b });
const head = box('head', { x: 284, y: 94, w: 192, h: 36 });
const cobranza = box('cobranza', { x: 284, y: 152, w: 651, h: 378 });
const semana = box('semana', { x: 951, y: 152, w: 453, h: 378 });
const categorias = box('categorias', { x: 284, y: 546, w: 651, h: 212 });
const asistencia = box('asistencia', { x: 951, y: 546, w: 453, h: 212 });
/** «70%» and «Recibido $9,775.00» at the top of Cobranza (the line goes on «de $14,050.00»). */
const rate = box('rate', { x: 300, y: 197, w: 58, h: 32 });
const received: Roi = { x: rate.x - 4, y: rate.y - 2, w: 232, h: rate.h + 4 };

const framed = (roi: Roi, azimuth: number, elevation: number, roll: number, focalLength: number, blur: number, o: Partial<Framed> = {}): Framed => ({
  roi,
  azimuth,
  elevation,
  roll,
  focalLength,
  blur,
  margin: 0.03,
  maxSet: 0.03,
  ...o,
});

/** The desk: the team's name and its four parts (Cobranza, Esta semana, Categorías, Asistencia). */
const desk: Roi = { x: head.x - 12, y: head.y - 14, w: semana.x + semana.w - head.x + 24, h: asistencia.y + asistencia.h - head.y + 26 };

/** 16:9 (and any landscape frame). */
const LAND: Record<string, Framing> = {
  // The whole desk, from a little below and left: the picture of «everything in one place».
  desk: framed(desk, -10, 64, -2, 35, 0.045),
  // … as it holds, a slow push in and a turn around the screen (the near corner swings: the desk reads as an object).
  deskB: framed(grow(desk, -70, -46, -40, -30), -4, 62, -1, 35, 0.045),
  // Cobranza: 70 %, «Recibido $9,775.00 de $14,050.00», the season's line, Pendiente $4,275.00 …
  cobranza: framed(grow(cobranza, 4, 4), -8, 60, -2, 42, 0.05),
  // … then along the line toward today's figures (Cargos, Pendiente, Recibido).
  cobranzaB: framed({ x: cobranza.x + 90, y: cobranza.y + 8, w: cobranza.w - 100, h: cobranza.h - 30 }, -3, 60, -1, 42, 0.05),
  // The macro: «Recibido $9,775.00», close enough that the display's pixels show (owner, 2026-12-04: keep the subpixels).
  received: framed(received, -18, 57, -4, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  receivedB: framed(grow(received, -3, -1, 1, -1), -18, 57, -4, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  // Out of the macro, straight back (the same spot, three times farther), before the camera travels on: leaving a
  // macro sideways moves its narrow frame many widths a second.
  receivedOut: framed(grow(received, 150, 90, 330, 150), -12, 59, -2, 44, 0.055, { margin: 0.04 }),
  // Asistencia: 88 % over eight weeks, the two categories' rows of weeks.
  asistencia: framed(grow(asistencia, 6, 6), 6, 61, 2, 42, 0.05),
  asistenciaB: framed(grow(asistencia, -20, -12, -4, -10), 10, 60, 3, 42, 0.05),
  // Esta semana: the week's days, today's practice and «Pasar lista», what comes next …
  semana: framed(grow(semana, 4, 4), 8, 60, 2, 42, 0.05),
  // … down the list to «Próximos».
  semanaB: framed({ x: semana.x + 10, y: semana.y + 50, w: semana.w - 20, h: semana.h - 40 }, 5, 61, 1, 42, 0.05),
};

/**
 * Portrait (4:5, 9:16): a narrow, tall frame holds one column. Its boxes reach UP into the tile above rather than down,
 * because the desk's lower tiles sit near the screen's bottom edge: a frame centred on them would see past it.
 */
const column = { x: cobranza.x - 6, y: cobranza.y - 4, w: cobranza.w + 12, h: categorias.y + categorias.h - cobranza.y + 8 };
const PORTRAIT: Partial<Record<string, Framing>> = {
  desk: framed(column, 0, 68, 0, 35, 0.045, { maxSet: 0.03 }),
  deskB: framed(grow(column, -14, -12), 0, 68, 0, 35, 0.045, { maxSet: 0.03 }),
  // The tile's left: 70 %, «Recibido $9,775.00 de $14,050.00», the line rising, «Pendiente $4,275.00 · 4 jugadores
  // sin pagar». (The whole tile is the opening's; centred on it, a tall frame would see past the screen's top.)
  cobranza: framed({ x: cobranza.x - 4, y: cobranza.y - 4, w: 440, h: 300 }, 2, 64, 0, 42, 0.05, { maxSet: 0.04 }),
  cobranzaB: framed({ x: cobranza.x + 150, y: cobranza.y + 10, w: 440, h: 290 }, 4, 64, 0, 42, 0.05, { maxSet: 0.04 }),
  // «Recibido $9,775.00» alone (the narrow frame cannot hold «70%» beside it whole).
  received: framed({ x: rate.x + rate.w + 10, y: rate.y + 6, w: 130, h: 120 }, -6, 63, -2, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  receivedB: framed({ x: rate.x + rate.w + 12, y: rate.y + 7, w: 126, h: 118 }, -6, 63, -2, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  receivedOut: framed({ x: rate.x - 10, y: rate.y - 4, w: 380, h: 330 }, -3, 63, -1, 46, 0.06, { margin: 0.04, maxSet: 0.04 }),
  asistencia: framed({ x: asistencia.x - 6, y: semana.y + semana.h * 0.45, w: asistencia.w + 12, h: asistencia.y + asistencia.h - semana.y - semana.h * 0.45 + 6 }, 0, 66, 0, 42, 0.05, { maxSet: 0.04 }),
  asistenciaB: framed({ x: asistencia.x + 10, y: semana.y + semana.h * 0.55, w: asistencia.w - 20, h: asistencia.y + asistencia.h - semana.y - semana.h * 0.55 - 4 }, 3, 66, 0.5, 42, 0.05, { maxSet: 0.04 }),
  semana: framed({ x: semana.x - 6, y: semana.y - 4, w: semana.w + 12, h: semana.h + 130 }, 0, 64, 0, 42, 0.05, { maxSet: 0.04 }),
  semanaB: framed({ x: semana.x + 6, y: semana.y + 20, w: semana.w - 12, h: semana.h + 120 }, -2, 65, 0, 42, 0.05, { maxSet: 0.04 }),
};

export default function escritorio(edits: FilmEdits = {}): Film {
  const camera = shotList({
    screen: SCREEN,
    land: LAND,
    portrait: PORTRAIT,
    shots: [
      { id: 'desk', at: 0, pose: 'desk', drift: 'deskB' },
      { id: 'cobranza', at: 2.8, pose: 'cobranza', glide: 1.3, ease: 'smoother', drift: 'cobranzaB' },
      { id: 'received', at: 6, pose: 'received', glide: 1.2, ease: 'out', drift: 'receivedB' },
      { id: 'out', at: 8.3, pose: 'receivedOut', glide: 1.0, ease: 'smoother' },
      { id: 'asistencia', at: 9.3, pose: 'asistencia', glide: 2.0, ease: 'smoother', drift: 'asistenciaB' },
      { id: 'semana', at: 12.4, pose: 'semana', glide: 1.2, ease: 'smoother', drift: 'semanaB' },
      // Back to the whole desk, arriving on the loop's first frame.
      { id: 'back', at: 15.4, pose: 'desk', glide: 1.6, ease: 'smoother' },
    ],
    // Portrait: the same path, the long travel (the macro's corner to Asistencia, across the desk) slower, since a
    // narrow frame crosses more of its own width per point travelled.
    portraitShots: [
      { id: 'desk', at: 0, pose: 'desk', drift: 'deskB' },
      { id: 'cobranza', at: 2.8, pose: 'cobranza', glide: 1.3, ease: 'smoother', drift: 'cobranzaB' },
      { id: 'received', at: 6, pose: 'received', glide: 1.7, ease: 'out', drift: 'receivedB' },
      { id: 'out', at: 8.3, pose: 'receivedOut', glide: 1.0, ease: 'smoother' },
      { id: 'asistencia', at: 9.3, pose: 'asistencia', glide: 2.6, ease: 'smoother', drift: 'asistenciaB' },
      { id: 'semana', at: 12.7, pose: 'semana', glide: 1.2, ease: 'smoother', drift: 'semanaB' },
      { id: 'back', at: 14.9, pose: 'desk', glide: 2.1, ease: 'smoother' },
    ],
    loop: duration,
    edits: edits.camera,
  });
  const lookAt = (): Look => ({
    ...defaultLook,
    exposure: 1.55,
    light: { x: 700, y: 360, sigma: 1400, gain: 1.1 },
    ambient: 0.016,
    set: 0.15,
    bloom: 0.45,
    grain: 0.025,
    vignette: 0.55,
  });
  return {
    id: 'hashmrk/escritorio',
    title: 'Escritorio (landing loop)',
    fps,
    duration,
    screen: SCREEN,
    uiDir: UI_DIR,
    markers: [
      { t: 0, label: 'Inicio' },
      { t: 2.8, label: 'Cobranza' },
      { t: 6, label: 'Recibido' },
      { t: 9.3, label: 'Asistencia' },
      { t: 12.4, label: 'Esta semana' },
      { t: 15.4, label: 'Inicio' },
    ],
    cues: [],
    camera,
    shotAt: camera.shotAt,
    lookAt,
    loop: true,
    // The camera moves all the time now: per-frame grain reads as film over moving glass (a still pattern over a
    // moving picture reads as a dirty lens) and costs the encoder less (measured, docs/lessons.md).
    stillNoise: false,
    motion: { moving: 1, max: 1.2, mean: 0.35 },
    formats: ['16:9', '21:9', '4:5'],
  };
}
