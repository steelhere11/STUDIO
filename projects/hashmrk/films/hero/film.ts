/**
 * «Finanzas» — HASHMRK landing-page hero loop.
 *
 * Eight seconds, muted, seamless: every camera value is periodic in the
 * film's length, so the last frame flows into the first. The UI holds on
 * Finanzas at rest (frame 0 of the pago capture): Pendiente, the red
 * «Atrasado $850», the week chart. Visitors who reduce motion get the poster.
 */
import { defaultLook, type Film, type Look, type Shot } from '../../../../core/film';
import { fit } from '../../../../engine/framing';
import { SCREEN, UI_DIR, layout } from '../pago/beats';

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
// Round 4: «Pendiente» (the card's first line) sat on the frame's top edge; the box now starts above it and stops at
// the card's foot, so the whole card reads, label to cells.
const roi = { x: card.x - 10, y: card.y - 18, w: card.w - 10, h: card.h + 44 };
const bases = new Map<number, Shot>();
const base = (aspect: number) => {
  let b = bases.get(aspect);
  if (!b) {
    const portrait = aspect < 1;
    // Portrait: the card and «Pagos recientes» with its weeks, inset so the loop's sway never cuts a figure.
    const { cropped: _c, ...shot } = fit(SCREEN, portrait ? { x: 16, y: card.y - 18, w: 361, h: 440 } : roi, {
      // Portrait stands nearly square and a little more top-down: a diagonal costs a narrow frame its rows' ends.
      azimuth: portrait ? -1 : -10,
      elevation: portrait ? 67 : 58,
      roll: portrait ? 0 : -3,
      focalLength: 40,
      blur: 0.055,
      aspect,
      margin: portrait ? 0.04 : 0.06,
      maxSet: portrait ? 0.03 : 0.02,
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
    // Round 4b (owner: «a little bit more motion»): a slow orbit around the card, wider than round 2's breath.
    target: { x: b.target.x + 12 * Math.sin(a), y: b.target.y + 12 * Math.cos(a + 0.6) },
    distance: b.distance * (0.955 + 0.04 * Math.sin(a + 1.1)),
    azimuth: b.azimuth + 5 * Math.sin(a),
    elevation: b.elevation + 2.2 * Math.cos(a),
    roll: b.roll + 0.9 * Math.sin(a + 0.4),
    focus: b.distance * (0.955 + 0.045 * Math.sin(a + 1.4)),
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
    grain: 0.03,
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
  screen: SCREEN,
  uiDir: UI_DIR,
  uiAt: () => 0,
  markers: [{ t: 0, label: 'Loop' }],
  cues: [],
  shotAt,
  lookAt,
  loop: true,
  formats: ['16:9', '4:5'],
};

export default film;
