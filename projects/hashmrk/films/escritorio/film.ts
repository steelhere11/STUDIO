/**
 * «Escritorio» — the web app on a computer (DRAFT, round 4: the landing page's desktop slot).
 *
 * Inicio as the demo team's head coach sees it on a Wednesday evening: Cobranza (70 %, Recibido $9,775.00 de
 * $14,050.00, Pendiente $4,275.00), Esta semana (today's practice, «Pasar lista»), Categorías and Asistencia (88 %,
 * 8 weeks). A calm loop: it holds, cuts between the desk's parts, and comes back to where it began.
 */
import type { FilmEdits } from '../../../../core/edits';
import { defaultLook, type Film, type Look } from '../../../../core/film';
import type { Roi } from '../../../../engine/framing';
import { shotList, type Framed, type Framing } from '../../../../engine/shots';
import { SCREEN, UI_DIR, layout } from './beats';

const fps = 24;
/** Five holds; the loop wraps on a cut, like the cuts inside it. */
const duration = 14;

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
  deskB: framed(grow(desk, -24, -16), -10, 64, -2, 35, 0.045),
  // Cobranza: 70 %, «Recibido $9,775.00 de $14,050.00», the season's line, Pendiente $4,275.00.
  cobranza: framed(grow(cobranza, 4, 4), -8, 60, -2, 42, 0.05),
  // The macro: «Recibido $9,775.00», close enough that the display's pixels show (owner, 2026-12-04: keep the subpixels).
  received: framed(received, -18, 57, -4, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  receivedB: framed(grow(received, -3, -1, 1, -1), -18, 57, -4, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  // Asistencia: 88 % over eight weeks, the two categories' rows of weeks.
  asistencia: framed(grow(asistencia, 6, 6), 6, 61, 2, 42, 0.05),
  // Esta semana: the week's days, today's practice and «Pasar lista», what comes next.
  semana: framed(grow(semana, 4, 4), 8, 60, 2, 42, 0.05),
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
  // «Recibido $9,775.00» alone (the narrow frame cannot hold «70%» beside it whole).
  received: framed({ x: rate.x + rate.w + 10, y: rate.y + 6, w: 130, h: 120 }, -6, 63, -2, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  receivedB: framed({ x: rate.x + rate.w + 12, y: rate.y + 7, w: 126, h: 118 }, -6, 63, -2, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  asistencia: framed({ x: asistencia.x - 6, y: semana.y + semana.h * 0.45, w: asistencia.w + 12, h: asistencia.y + asistencia.h - semana.y - semana.h * 0.45 + 6 }, 0, 66, 0, 42, 0.05, { maxSet: 0.04 }),
  semana: framed({ x: semana.x - 6, y: semana.y - 4, w: semana.w + 12, h: semana.h + 130 }, 0, 64, 0, 42, 0.05, { maxSet: 0.04 }),
};

export default function escritorio(edits: FilmEdits = {}): Film {
  const camera = shotList({
    screen: SCREEN,
    land: LAND,
    portrait: PORTRAIT,
    shots: [
      { id: 'desk', at: 0, pose: 'desk', drift: 'deskB' },
      { id: 'cobranza', at: 3.5, pose: 'cobranza' },
      { id: 'received', at: 6, pose: 'received', drift: 'receivedB' },
      { id: 'asistencia', at: 8, pose: 'asistencia' },
      { id: 'semana', at: 11, pose: 'semana' },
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
      { t: 3.5, label: 'Cobranza' },
      { t: 6, label: 'Recibido' },
      { t: 8, label: 'Asistencia' },
      { t: 11, label: 'Esta semana' },
    ],
    cues: [],
    camera,
    shotAt: camera.shotAt,
    lookAt,
    loop: true,
    stillNoise: true,
  };
}
