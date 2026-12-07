/**
 * «Escritorio», the landing page's hero loop: the desk (Inicio) held in one shot, breathing. Eight seconds, muted,
 * seamless: every camera value is periodic in the film's length, so the last frame flows into the first. Same capture
 * as «Escritorio» (the desk set's Inicio at rest). Visitors who reduce motion get the poster.
 */
import { defaultLook, type Film, type Look, type Shot } from '../../../../core/film';
import { fit, type Roi } from '../../../../engine/framing';
import { SCREEN, UI_DIR, layout } from '../escritorio/beats';

const duration = 8;
const TAU = Math.PI * 2;
const ph = (t: number) => (TAU * t) / duration;

const box = (name: string, fallback: Roi): Roi => layout[name] ?? fallback;
const head = box('head', { x: 284, y: 94, w: 192, h: 36 });
const cobranza = box('cobranza', { x: 284, y: 152, w: 651, h: 378 });
const semana = box('semana', { x: 951, y: 152, w: 453, h: 378 });
const categorias = box('categorias', { x: 284, y: 546, w: 651, h: 212 });
const asistencia = box('asistencia', { x: 951, y: 546, w: 453, h: 212 });

/** Landscape: the team's name and the four parts. Portrait: one column (Cobranza over Categorías). */
const desk: Roi = { x: head.x - 12, y: head.y - 14, w: semana.x + semana.w - head.x + 24, h: asistencia.y + asistencia.h - head.y + 26 };
const column: Roi = { x: cobranza.x - 6, y: cobranza.y - 4, w: cobranza.w + 12, h: categorias.y + categorias.h - cobranza.y + 8 };

const bases = new Map<number, Shot>();
function base(aspect: number): Shot {
  let b = bases.get(aspect);
  if (!b) {
    const portrait = aspect < 1;
    const { cropped: _c, ...shot } = fit(SCREEN, portrait ? column : desk, {
      azimuth: portrait ? 0 : -10,
      elevation: portrait ? 68 : 64,
      roll: portrait ? 0 : -2,
      focalLength: 35,
      blur: 0.045,
      aspect,
      margin: portrait ? 0.1 : 0.04,
      maxSet: 0.02,
    });
    b = shot;
    bases.set(aspect, b);
  }
  return b;
}

function shotAt(t: number, aspect = 16 / 9): Shot {
  const a = ph(t);
  const b = base(aspect);
  return {
    ...b,
    // Round 4b (owner: «a little bit more motion»): a slow orbit around the desk, the near corner swinging.
    target: { x: b.target.x + (aspect < 1 ? 10 : 26) * Math.sin(a), y: b.target.y + 14 * Math.cos(a + 0.6) },
    distance: b.distance * (0.95 + 0.04 * Math.sin(a + 1.1)),
    azimuth: b.azimuth + (aspect < 1 ? 2 : 5) * Math.sin(a),
    elevation: b.elevation + 2 * Math.cos(a),
    roll: b.roll + 0.8 * Math.sin(a + 0.4),
    focus: b.distance * (0.95 + 0.045 * Math.sin(a + 1.4)),
  };
}

function lookAt(t: number): Look {
  const a = ph(t);
  return {
    ...defaultLook,
    exposure: 1.55,
    light: { x: 700 + 160 * Math.sin(a + 2), y: 360 + 80 * Math.cos(a), sigma: 1400, gain: 1.1 },
    ambient: 0.016,
    set: 0.15,
    bloom: 0.45,
    grain: 0.025,
    vignette: 0.55,
  };
}

const film: Film = {
  id: 'hashmrk/escritorio-hero',
  title: 'Escritorio (hero loop)',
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
  formats: ['16:9', '21:9', '4:5'],
};

export default film;
