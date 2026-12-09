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
 *
 * Round 5 (owner, 2026-12-07, after Revolut's product renders: «too slow … out of pace … the page and we as a company
 * are faster … make the product feel more premium: the ideal pace … as well as some lighting effects»): the same path
 * in 10 s instead of 17. Each move is quick off the mark and settles long (`snap`), each hold is shorter and keeps
 * drifting, so something always travels. A softbox hangs over the desk: a long strip light seen in the glass and the
 * screen's polished edge, sliding over them as the camera moves (and drifting itself, once per loop).
 */
import type { FilmEdits } from '../../../../core/edits';
import { defaultLook, type Film, type Look } from '../../../../core/film';
import type { Roi } from '../../../../engine/framing';
import { shotList, type Framed, type Framing } from '../../../../engine/shots';
import { SCREEN, UI_DIR, layout } from './beats';

const fps = 24;
/** Five parts, five glides (the last one back to the start, so the loop wraps without a cut). Round 4b: 17 s. */
const duration = 10;

const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;
const grow = (r: Roi, l: number, t: number, rr = l, b = t): Roi => ({ x: r.x - l, y: r.y - t, w: r.w + l + rr, h: r.h + t + b });
const head = box('head', { x: 284, y: 94, w: 192, h: 36 });
const cobranza = box('cobranza', { x: 284, y: 152, w: 651, h: 378 });
const semana = box('semana', { x: 951, y: 152, w: 453, h: 378 });
const categorias = box('categorias', { x: 284, y: 546, w: 651, h: 212 });
const asistencia = box('asistencia', { x: 951, y: 546, w: 453, h: 212 });
/** «70%» and «Recibido $9,775.00» at the top of Cobranza (the line goes on «de $14,050.00»). */
const rate = box('rate', { x: 300, y: 197, w: 58, h: 32 });
/**
 * Round 6 (the owner: «why are we showcasing this? what problem are we solving?»): the macro is the question the desk
 * answers first, what is missing: «Pendiente $4,275.00 · 4 jugadores sin pagar» (measured on the capture, f00000 at
 * 2×: x 300–567, y 406–420), not the good news. The pose keeps its name.
 */
const received: Roi = { x: 296, y: 400, w: 276, h: 26 };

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
  // The macro: «Pendiente $4,275.00 · 4 jugadores sin pagar», close enough that the display's pixels show (owner,
  // 2026-12-04: keep the subpixels).
  received: framed(received, -18, 57, -4, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  receivedB: framed(grow(received, -3, -1, 1, -1), -18, 57, -4, 50, 0.07, { margin: 0.06, maxSet: 0.01 }),
  // Out of the macro, straight back (the same spot, three times farther), before the camera travels on: leaving a
  // macro sideways moves its narrow frame many widths a second.
  receivedOut: framed(grow(received, 150, 90, 330, 150), -12, 59, -2, 44, 0.055, { margin: 0.04 }),
  // Asistencia: 88 % over eight weeks, the two categories' rows of weeks.
  asistencia: framed(grow(asistencia, 6, 6), 6, 61, 2, 42, 0.05),
  asistenciaB: framed(grow(asistencia, -44, -26, -12, -22), 12, 59, 3.5, 42, 0.05),
  // Esta semana: the week's days, today's practice and «Pasar lista», what comes next …
  semana: framed(grow(semana, 4, 4), 8, 60, 2, 42, 0.05),
  // … down the list to «Próximos».
  semanaB: framed({ x: semana.x + 24, y: semana.y + 80, w: semana.w - 48, h: semana.h - 90 }, 3, 61, 0.5, 42, 0.05),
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
  // The whole line, «Pendiente $4,275.00 · 4 jugadores sin pagar» (a word cut at the frame's edge reads as a mistake).
  received: framed({ x: 292, y: 372, w: 284, h: 80 }, -6, 63, -2, 50, 0.07, { margin: 0.05, maxSet: 0.01 }),
  receivedB: framed({ x: 295, y: 374, w: 278, h: 78 }, -6, 63, -2, 50, 0.07, { margin: 0.05, maxSet: 0.01 }),
  receivedOut: framed({ x: 290, y: 300, w: 380, h: 300 }, -3, 63, -1, 46, 0.06, { margin: 0.04, maxSet: 0.04 }),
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
      { id: 'cobranza', at: 1.4, pose: 'cobranza', glide: 0.8, ease: 'snap', drift: 'cobranzaB' },
      { id: 'received', at: 3.0, pose: 'received', glide: 0.9, ease: 'snap', drift: 'receivedB' },
      // Round 7 (the owner: the dissolve put one picture «over the film»): out of the macro straight back, then across
      // to Asistencia on a gentle ease (no layered pictures, no whip).
      { id: 'out', at: 4.8, pose: 'receivedOut', glide: 0.6, ease: 'snap' },
      { id: 'asistencia', at: 5.4, pose: 'asistencia', glide: 1.2, ease: 'smoother', drift: 'asistenciaB' },
      { id: 'semana', at: 7.4, pose: 'semana', glide: 0.8, ease: 'snap', drift: 'semanaB' },
      // Back to the whole desk, arriving on the loop's first frame.
      { id: 'back', at: 8.8, pose: 'desk', glide: 1.2, ease: 'snap' },
    ],
    // Portrait: the same path, the glides a little longer (a narrow frame crosses more of its own width per point).
    portraitShots: [
      { id: 'desk', at: 0, pose: 'desk', drift: 'deskB' },
      { id: 'cobranza', at: 1.4, pose: 'cobranza', glide: 0.9, ease: 'snap', drift: 'cobranzaB' },
      { id: 'received', at: 3.0, pose: 'received', glide: 1.1, ease: 'snap', drift: 'receivedB' },
      { id: 'out', at: 4.8, pose: 'receivedOut', glide: 0.6, ease: 'snap' },
      { id: 'asistencia', at: 5.4, pose: 'asistencia', glide: 1.5, ease: 'smoother', drift: 'asistenciaB' },
      { id: 'semana', at: 7.5, pose: 'semana', glide: 0.9, ease: 'snap', drift: 'semanaB' },
      { id: 'back', at: 8.6, pose: 'desk', glide: 1.4, ease: 'snap' },
    ],
    loop: duration,
    edits: edits.camera,
  });
  const lookAt = (t: number): Look => ({
    ...defaultLook,
    exposure: 1.55,
    light: { x: 700, y: 360, sigma: 1400, gain: 1.1 },
    ambient: 0.016,
    set: 0.15,
    bloom: 0.5,
    grain: 0.025,
    vignette: 0.55,
    // The lens's colour fringe, lower: the frame's bright metal edge sits at the picture's border, where it shows most.
    aberration: 0.0007,
    // Round 6: the studio (engine/studio-env.ts) in the glass and the aluminium frame; the room turns a little and
    // back once per loop (periodic, so the wrap stays seamless).
    // Round 10 (owner, 2026-12-09: «a shadow in the desktop video … when the asistencia and esta semana cards are shown
    // … distracting»): it was the room's edge in the glass. Glossy glass (roughness 0.05) mirrored one softbox's edge as
    // a dark diagonal wedge over Asistencia and Esta semana. Rougher glass (0.6, an anti-glare screen) blurs the room into
    // an even sheen: no edge, the metal frame still catches the light.
    studio: { gain: 1, glass: 0.1, metal: 1, turn: 14 * Math.sin((2 * Math.PI * t) / duration), frame: [0.91, 0.92, 0.92], glassRough: 0.6, metalRough: 0.18, edge: 3 },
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
      { t: 1.4, label: 'Cobranza' },
      { t: 3.0, label: 'Pendiente' },
      { t: 5.4, label: 'Asistencia' },
      { t: 7.4, label: 'Esta semana' },
      { t: 8.8, label: 'Inicio' },
    ],
    cues: [],
    camera,
    shotAt: camera.shotAt,
    shotUnder: camera.shotUnder,
    lookAt,
    loop: true,
    // The camera moves all the time now: per-frame grain reads as film over moving glass (a still pattern over a
    // moving picture reads as a dirty lens) and costs the encoder less (measured, docs/lessons.md).
    stillNoise: false,
    // Round 5: quicker moves (snap), shorter holds: faster than round 4b, still under round 2's (0.83 / 3.7).
    motion: { moving: 1, max: 2.4, mean: 0.55 },
    formats: ['16:9', '21:9', '4:5'],
  };
}
