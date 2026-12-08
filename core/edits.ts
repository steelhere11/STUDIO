import type { Film, Look } from './film';
import type { MixOverrides } from './score';

/**
 * A film's edits: the changes a person makes in the studio, saved as data
 * next to the film (`projects/<project>/films/<film>/edits.json`) and read by
 * everything that loads the film (the studio, the renders, the score, the
 * checks). The film's code holds its defaults; edits.json holds what the
 * owner changed on top of them, so their changes survive a new round of code
 * and are versioned in git with it (owner's ask, 2026-12-06: "use the studio
 * to make my own changes to the videos").
 *
 * Pure data, no DOM: Node tools and the browser read the same file.
 */

/** Formats a camera edit belongs to (a 16:9 framing is not a 9:16 one). */
export type FormatKey = '16:9' | '9:16' | '1:1' | '4:5' | '21:9';
export const FORMAT_KEYS: FormatKey[] = ['16:9', '9:16', '1:1', '4:5', '21:9'];
/** 21:9 (round 4b): a wide cut for short, wide windows (a laptop browser is ~2.5:1), where 16:9 cannot fill the screen. */
const RATIOS: Record<FormatKey, number> = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1, '4:5': 4 / 5, '21:9': 7 / 3 };

/** The format nearest an aspect ratio (width / height). */
export function formatOf(aspect: number): FormatKey {
  let best: FormatKey = '16:9';
  for (const k of FORMAT_KEYS) if (Math.abs(Math.log(RATIOS[k] / aspect)) < Math.abs(Math.log(RATIOS[best] / aspect))) best = k;
  return best;
}

/** A pose's values as the camera uses them (absolute, not offsets): what the person set in the studio. */
export interface PoseEdit {
  x?: number;
  y?: number;
  distance?: number;
  azimuth?: number;
  elevation?: number;
  roll?: number;
  focalLength?: number;
  blur?: number;
}

export type EaseName = 'linear' | 'smooth' | 'smoother' | 'inOut' | 'out' | 'in' | 'snap';
export const EASE_NAMES: EaseName[] = ['smoother', 'snap', 'smooth', 'inOut', 'out', 'in', 'linear'];

/** One shot of a shot list: from `at` until the next shot starts. */
export interface ShotSpec {
  id: string;
  label?: string;
  /** Start, film seconds. */
  at: number;
  /** The pose (framing) it holds. */
  pose: string;
  /** Seconds to glide from where the previous shot left the camera; 0 or absent: a cut. */
  glide?: number;
  ease?: EaseName;
  /** A pose the camera creeps toward over the hold (linear). Keep it tiny: the owner found round 2 too busy. */
  drift?: string | null;
  /**
   * A shot that cuts in (no glide) may dissolve in instead: the outgoing shot keeps moving under it and fades out over
   * this many seconds (round 5, after Revolut's product renders: short shots joined by quick dissolves).
   */
  dissolve?: number;
}

export interface ShotEdit {
  at?: number;
  pose?: string;
  glide?: number;
  ease?: EaseName;
  drift?: string | null;
  dissolve?: number;
  label?: string;
  /** Leave this shot out. */
  removed?: boolean;
}

export interface FormatCameraEdits {
  /** Pose values by pose name; a name the film doesn't have is a new pose (give every value). */
  poses?: Record<string, PoseEdit>;
  /** Shot changes by shot id. */
  shots?: Record<string, ShotEdit>;
  /** Shots the person added. */
  added?: ShotSpec[];
  /** Hand-held breath, × the film's (0 = locked off). */
  breath?: number;
}

export type CameraEdits = Partial<Record<FormatKey, FormatCameraEdits>>;

/** Look multipliers over the film's lookAt (and the shot's blur), 1 = as the film has it. */
export interface LookEdits {
  exposure?: number;
  bloom?: number;
  grain?: number;
  vignette?: number;
  aberration?: number;
  blur?: number;
  pixelMask?: number;
  lightGain?: number;
  /** The studio's lights in the glass over the display (round 6; round 5: the softbox's strip and glow). */
  sheen?: number;
  /** The studio's lights in the device's metal frame. */
  rim?: number;
}

export interface CardEdits {
  /** The slogan line. */
  line?: string;
  /** The URL under it; '' hides it. */
  url?: string;
}

export interface FilmEdits {
  /** Who changed what, free text. */
  note?: string;
  look?: LookEdits;
  camera?: CameraEdits;
  mix?: MixOverrides;
  card?: CardEdits;
}

export const LOOK_KEYS: (keyof LookEdits)[] = ['exposure', 'bloom', 'grain', 'vignette', 'aberration', 'blur', 'pixelMask', 'lightGain', 'sheen', 'rim'];

/** True when the edits change nothing. */
export function isEmpty(e: FilmEdits | undefined): boolean {
  if (!e) return true;
  const { note: _note, ...rest } = e;
  return JSON.stringify(rest, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0 ? undefined : v)) === '{}';
}

/**
 * The generic edits, applied over any film: look multipliers and the mix
 * (faders, mutes, takes, reverb). Camera and card edits need the film's own
 * code (its shot list, its card) and are applied by the film's factory.
 */
export function applyEdits(film: Film, edits: FilmEdits = {}, o: { mix?: boolean } = {}): Film {
  const look = edits.look ?? {};
  const m = (k: keyof LookEdits) => look[k] ?? 1;
  const hasLook = LOOK_KEYS.some((k) => look[k] !== undefined && look[k] !== 1);
  let out: Film = film;
  if (hasLook) {
    out = {
      ...out,
      shotAt: (t, aspect) => {
        const s = film.shotAt(t, aspect);
        return { ...s, blur: s.blur * m('blur') };
      },
      shotUnder: film.shotUnder
        ? (t, aspect) => {
            const u = film.shotUnder!(t, aspect);
            return u && { ...u, shot: { ...u.shot, blur: u.shot.blur * m('blur') } };
          }
        : undefined,
      lookAt: (t) => {
        const l: Look = film.lookAt(t);
        return {
          ...l,
          exposure: l.exposure * m('exposure'),
          bloom: l.bloom * m('bloom'),
          grain: l.grain * m('grain'),
          vignette: Math.min(1, l.vignette * m('vignette')),
          aberration: l.aberration * m('aberration'),
          pixelMask: l.pixelMask * m('pixelMask'),
          light: { ...l.light, gain: l.light.gain * m('lightGain') },
          sheen: l.sheen && { ...l.sheen, gain: l.sheen.gain * m('sheen'), env: l.sheen.env * m('sheen') },
          rim: (l.rim ?? 1) * m('rim'),
          studio: l.studio && { ...l.studio, gain: l.studio.gain * m('lightGain'), glass: l.studio.glass * m('sheen'), metal: l.studio.metal * m('rim') },
        };
      },
    };
  }
  const mix = edits.mix;
  if (o.mix !== false && mix && film.score) {
    const score = film.score;
    out = {
      ...out,
      score: {
        ...score,
        tracks: score.tracks.map((tr) => {
          const t = mix.tracks?.[tr.id] ?? {};
          const take = mix.takes?.[tr.id];
          const takes = take && tr.takes?.includes(take) ? [take, ...tr.takes.filter((k) => k !== take)] : tr.takes;
          return { ...tr, gain: t.gain ?? tr.gain, mute: t.mute ?? tr.mute, send: mix.sends?.[tr.id] ?? tr.send, eq: mix.eq?.[tr.id] ? { ...(tr.eq ?? {}), ...mix.eq[tr.id] } : tr.eq, takes };
        }),
        reverb: { ...score.reverb, ...(mix.room ?? {}), gain: mix.reverb ?? score.reverb.gain },
      },
    };
  }
  return out;
}

/** A film module exports a Film, or a factory that builds one from its edits. */
export type FilmFactory = (edits: FilmEdits) => Film;
export type FilmExport = Film | FilmFactory;

/** Build a film from its module's export and its edits (factory edits + the generic ones). */
export function realize(exp: FilmExport, edits: FilmEdits = {}, o: { mix?: boolean } = {}): Film {
  const film = typeof exp === 'function' ? exp(edits) : exp;
  return applyEdits(film, edits, o);
}
