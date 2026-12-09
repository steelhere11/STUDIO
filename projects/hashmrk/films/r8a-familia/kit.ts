/**
 * Round 8 concepts: what the three sketches of the family film share (the capture, its boxes, a clock over it, the
 * night grade). The capture is round 7's `familia` (projects/hashmrk/films/familia/ui): the same four taps on the real
 * app, signed in as Sofía's mother. Nothing here changes that film.
 */
import { defaultLook, type Look, type Shot } from '../../../../core/film';
import type { Roi } from '../../../../engine/framing';
import type { Framed } from '../../../../engine/shots';
import { beats as B, layout } from '../familia/beats';

export const fps = 24;
export const CUT = 0.08;
export const UI = 'projects/hashmrk/films/familia/ui';

/**
 * A clock over the capture: [film from, capture from, rate] pieces (rate 1 = the app's own speed). Where nothing on the
 * screen changes the capture can jump; where the app moves it plays at its speed. A new route's first frame is empty
 * (the game's page, the Balance tab): until the camera's cut, the frame before the tap stays.
 */
export function clock(seg: [number, number, number][]) {
  const uiAt = (t: number) => {
    let s = seg[0];
    for (const x of seg) if (t + 1e-9 >= x[0]) s = x;
    const u = s[1] + (t - s[0]) * s[2];
    for (const at of [B.game, B.balance]) if (u >= at - 0.5 / fps && u < at + CUT - 0.5 / fps) return at - 1 / fps;
    return u;
  };
  return { uiAt };
}

export const framed = (roi: Roi, azimuth: number, elevation: number, roll: number, focalLength: number, blur: number, o: Partial<Framed> = {}): Framed => ({
  roi,
  azimuth,
  elevation,
  roll,
  focalLength,
  blur,
  ...o,
});
export const grow = (r: Roi, l: number, t: number, rr = l, b = t): Roi => ({ x: r.x - l, y: r.y - t, w: r.w + l + rr, h: r.h + t + b });
/** The same box, k narrower and shorter (a push in as a shot holds). */
export const tighter = (r: Roi, k = 0.08): Roi => grow(r, (-r.w * k) / 2, (-r.h * k) / 2);
/** The same box moved along its line (a slide, for a macro). */
export const slid = (r: Roi, dx: number, dy = 0): Roi => ({ ...r, x: r.x + dx, y: r.y + dy });
const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;

/** The capture's boxes (layout.json), and lines measured on its frames (points; the screen is 393 × 852). */
export const R = {
  game: box('game', { x: 16, y: 423, w: 361, h: 71 }),
  facts: box('facts', { x: 16, y: 103, w: 361, h: 62 }),
  rsvp: box('rsvp', { x: 16, y: 440, w: 361, h: 141 }),
  hero: box('hero', { x: 16, y: 72, w: 361, h: 212 }),
  history: box('history', { x: 16, y: 480, w: 361, h: 70 }),
  sheet: box('sheet.rest', { x: 24, y: 509, w: 345, h: 299 }),
  amount: box('amount.rest', { x: 24, y: 538, w: 345, h: 49 }),
  /** Inicio: «Partido vs Pumas / sáb 17 oct · 10:00 · sin confirmar». */
  gameText: { x: 66, y: 428, w: 150, h: 54 },
  sinConfirmar: { x: 66, y: 450, w: 150, h: 34 },
  /** The game's page: «FECHA sáb 17 oct», «FALTAN 3 días». */
  fecha: { x: 34, y: 114, w: 92, h: 36 },
  faltan: { x: 286, y: 114, w: 66, h: 36 },
  /** «Asistirá», and «✓ Enviada · hoy 18:30» on Sofía's line. */
  yes: { x: 19, y: 505, w: 118, h: 34 },
  enviada: { x: 250, y: 473, w: 130, h: 22 },
  /** Balance: «Pendiente $850.00», «Cuota de octubre · vence 20 oct», R-0113's row. */
  pendiente: { x: 32, y: 90, w: 132, h: 76 },
  vence: { x: 34, y: 175, w: 196, h: 20 },
  r0113: { x: 34, y: 499, w: 326, h: 32 },
  /** The receipt at rest: «Recibo #R-0113 de Halcones Flag», the amount with «transferencia · Sofía Ramírez». */
  reciboTitle: { x: 30, y: 462, w: 236, h: 22 },
  amountLine: { x: 18, y: 508, w: 220, h: 107 },
};

export const macro = (roi: Roi, o: Partial<Framed> = {}) => framed(roi, -22, 57, -4, 50, 0.07, { margin: 0.06, ...o });

/** The whole phone as an object (concept B): poses in points, the screen's centre at (196, 426). */
export const objectPose = (o: Partial<Shot>): Omit<Shot, 'focus'> => ({
  target: { x: 196, y: 430 },
  distance: 1500,
  azimuth: -30,
  elevation: 28,
  roll: -5,
  focalLength: 50,
  blur: 0.04,
  ...o,
});

/**
 * The night grade (all three sketches): the room is seen in the glass only as a faint highlight (round 7's 0.1 read as
 * a grey veil: the night's black at 52/255), the titanium edge still catches it, less bloom, no fill: the app's black
 * is black (≈ 16/255), its white is white.
 */
export function nightLook(t: number, duration: number, p: Omit<Shot, 'focus'>, o: Partial<Look> = {}): Look {
  const close = 1 - Math.min(1, Math.max(0, (p.distance - 70) / 330));
  return {
    ...defaultLook,
    exposure: 1.5,
    light: { x: 196 + (p.target.x - 196) * 0.6 + 50, y: 426 + (p.target.y - 426) * 0.6 - 80, sigma: 420, gain: 0.6 },
    ambient: 0,
    set: 0.1,
    bloom: 0.15 + 0.15 * close,
    grain: 0.03,
    vignette: 0.7,
    aberration: 0.0007,
    studio: { gain: 1, glass: 0.012, metal: 1.1, turn: -14 + (28 * t) / duration, frame: [0.56, 0.55, 0.53], glassRough: 0.05, metalRough: 0.2, edge: 4 },
    ...o,
  };
}
