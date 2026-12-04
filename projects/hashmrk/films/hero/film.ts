/**
 * «Finanzas» — HASHMRK landing-page hero loop.
 *
 * Eight seconds, muted, seamless: every camera value is periodic in the
 * film's length, so the last frame flows into the first. The UI holds on
 * Finanzas at rest (frame 0 of the pago capture): Pendiente, the red
 * «Atrasado $850», the week chart. Visitors who reduce motion get the poster.
 */
import { defaultLook, type Film, type Look, type Shot } from '../../../../core/film';
import pago from '../pago/film';
import { fit } from '../../../../engine/framing';
import { layout } from '../pago/beats';

const duration = 8;
const TAU = Math.PI * 2;
const ph = (t: number) => (TAU * t) / duration;

/**
 * The base pose is framed by content (`engine/framing.ts`): the hero card
 * («Pendiente $4,275», the red «Atrasado $850», Atrasados 1) and «Pagos
 * recientes» under it, inside the screen with at most 4% of set (owner's
 * ruling, 2026-12-04: the screen is the picture). The loop breathes around it.
 */
const card = layout['heroCard'] ?? { x: 16, y: 115, w: 361, h: 242 };
const roi = { x: card.x - 14, y: card.y - 4, w: card.w - 16, h: card.h + 40 };
const bases = new Map<number, Shot>();
const base = (aspect: number) => {
  let b = bases.get(aspect);
  if (!b) {
    const portrait = aspect < 1;
    const { cropped: _c, ...shot } = fit(pago.screen, portrait ? { x: 16, y: 40, w: 361, h: 600 } : roi, {
      azimuth: portrait ? -4 : -10,
      elevation: portrait ? 63 : 58,
      roll: portrait ? -1 : -3,
      focalLength: 40,
      blur: 0.055,
      aspect,
      margin: 0.06,
      maxSet: 0.02,
    });
    b = shot;
    bases.set(aspect, b);
  }
  return b;
};

function shotAt(t: number, aspect = 16 / 9): Shot {
  const a = ph(t);
  const b = base(aspect);
  return {
    ...b,
    target: { x: b.target.x + 6 * Math.sin(a), y: b.target.y + 8 * Math.cos(a + 0.6) },
    distance: b.distance * (0.97 + 0.025 * Math.sin(a + 1.1)),
    azimuth: b.azimuth + 2.2 * Math.sin(a),
    elevation: b.elevation + 1.2 * Math.cos(a),
    roll: b.roll + 0.5 * Math.sin(a + 0.4),
    focus: b.distance * (0.97 + 0.03 * Math.sin(a + 1.4)),
  };
}

function lookAt(t: number): Look {
  const a = ph(t);
  return {
    ...defaultLook,
    exposure: 1.5,
    light: { x: 236 + 60 * Math.sin(a + 2), y: 260 + 40 * Math.cos(a), sigma: 520, gain: 1.15 },
    ambient: 0.016,
    set: 0.15,
    bloom: 0.55,
    grain: 0.04,
    vignette: 0.62,
    aberration: 0.0012,
    fade: 0,
  };
}

const film: Film = {
  id: 'hashmrk/hero',
  title: 'Finanzas (hero loop)',
  fps: 24,
  duration,
  screen: pago.screen,
  uiDir: pago.uiDir,
  uiAt: () => 0,
  markers: [{ t: 0, label: 'Loop' }],
  cues: [],
  shotAt,
  lookAt,
};

export default film;
