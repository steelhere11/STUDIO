/**
 * «Finanzas» — HASHMRK landing-page hero loop.
 *
 * Eight seconds, muted, seamless: every camera value is periodic in the
 * film's length, so the last frame flows into the first. The UI holds on
 * Finanzas at rest (frame 0 of the pago capture): Pendiente, the red
 * «Atrasado $850», the week chart. Visitors who reduce motion get the poster.
 */
import { lerp } from '../../../../core/curves';
import { defaultLook, type Film, type Look, type Shot } from '../../../../core/film';
import pago from '../pago/film';
import { at } from '../pago/beats';

const duration = 8;
const TAU = Math.PI * 2;
const ph = (t: number) => (TAU * t) / duration;

const hero = at('hero', 0.6, 1.2, { x: 120, y: 200 });

function shotAt(t: number): Shot {
  const a = ph(t);
  return {
    target: { x: lerp(196, hero.x, 0.45) + 14 * Math.sin(a), y: lerp(426, hero.y, 0.45) + 18 * Math.cos(a + 0.6) },
    distance: 1040 + 70 * Math.sin(a + 1.1),
    azimuth: -18 + 7 * Math.sin(a),
    elevation: 58 + 2.2 * Math.cos(a),
    roll: -3 + 0.8 * Math.sin(a + 0.4),
    focalLength: 35,
    blur: 0.055,
    focus: 1000 + 60 * Math.sin(a + 1.4),
  };
}

function lookAt(t: number): Look {
  const a = ph(t);
  return {
    ...defaultLook,
    exposure: 1.5,
    light: { x: 236 + 60 * Math.sin(a + 2), y: 260 + 40 * Math.cos(a), sigma: 520, gain: 1.15 },
    ambient: 0.016,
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
