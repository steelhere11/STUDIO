import type { FormatKey, ShotSpec } from './edits';
import type { Score } from './score';

/**
 * A film is plain data plus pure functions of time. Nothing in here touches
 * the DOM, WebGL or audio, so the same definition drives the studio's live
 * preview, the headless render, the UI capture and the score.
 */

/** The phone screen the UI is filmed on, in points (1 world unit = 1 pt). */
export interface ScreenSpec {
  width: number;
  height: number;
  /** Device pixels per point: the captured UI is width*scale × height*scale. */
  scale: number;
  /** Screen corner radius, pt. */
  radius: number;
  /** Bezel around the glass, pt. */
  bezel: number;
  /** Body thickness under the glass, pt. */
  thickness: number;
}

/** Everything the camera does at one instant. */
export interface Shot {
  /** What the lens points at, in screen points (0,0 = the screen's top-left). */
  target: { x: number; y: number };
  /** Lens to target, pt. */
  distance: number;
  /** Degrees around the screen normal; 0 = from below the phone, looking up it. */
  azimuth: number;
  /** Degrees above the screen plane; 90 = straight down on it. */
  elevation: number;
  /** Degrees around the view axis. */
  roll: number;
  /** Lens focal length, mm, on a film back whose short side is 20.25 mm (36 mm wide at 16:9). */
  focalLength: number;
  /** Focus distance, pt from the lens. Defaults to `distance`. */
  focus?: number;
  /** Blur strength: circle of confusion as a fraction of frame height per unit of relative defocus. */
  blur: number;
}

/** The film stock and lighting at one instant. */
export interface Look {
  exposure: number;
  /** How strongly the display's subpixels show when the camera is close enough (0–1). */
  pixelMask: number;
  /** Screen brightness multiplier (linear). */
  screenGain: number;
  bloom: number;
  vignette: number;
  grain: number;
  /** Lateral chromatic aberration at the frame's corners, fraction of frame width. */
  aberration: number;
  /** Tone curve shoulder knee (0–1): where highlights start to roll off. */
  shoulder: number;
  /** Key light: a Gaussian pool on the stage, in screen points; sigma in pt. */
  light: { x: number; y: number; sigma: number; gain: number };
  /** Ambient fill (linear). */
  ambient: number;
  /** 0 = picture, 1 = black. */
  fade: number;
  /**
   * Brightness of the set (the surface and the phone's body) against its lit
   * value, 0–1. Low values sink everything that isn't the display into black,
   * so a frame's edge that passes the screen reads as darkness, not a table.
   */
  set?: number;
  /**
   * The studio's softbox, seen in the cover glass and the device's polished edge (round 5, the owner's «lighting
   * effects»): a long strip light above the device. x, y: a point on its long axis, screen points; height: pt above the
   * glass; angle: its long axis, degrees from the screen's x axis (y down); width: the strip's half-width (Gaussian
   * its face is full to half of it, its soft edge gone by 1.5×; its broad glow is four times wider); gain: the strip's brightness (linear; 0 = none); env: its glow's.
   * Reflections, so they slide over the glass as the camera moves. Absent = no softbox (films before round 5).
   */
  sheen?: { x: number; y: number; height: number; angle: number; width: number; gain: number; env: number };
  /** The softbox in the device's metal edge, against the glass (1 = as bright as the glass would see it at F0 0.55). */
  rim?: number;
  /**
   * The studio (round 6, `engine/studio-env.ts`): a room of softboxes the glass and the metal frame reflect, physically
   * (prefiltered by roughness, Fresnel by angle), so reflections have a shape, fall off, and slide as the camera moves.
   * gain: the room's brightness; glass: how much of it the cover glass shows over the display (1 = physical; less
   * keeps the UI readable); metal: the frame's (1 = physical); turn: degrees the room turns about the vertical (a film
   * animates it to move the lights); frame: the metal's colour (F0, linear); glassRough, metalRough: microfacet
   * roughness; edge: pt over which the cover glass curves down into the frame. Absent = no studio.
   */
  studio?: { gain: number; glass: number; metal: number; turn: number; frame?: [number, number, number]; glassRough?: number; metalRough?: number; edge?: number };
  /** Max circle of confusion, fraction of frame height. */
  maxBlur: number;
  /** Depth band kept sharp around the focus, fraction of distance. */
  inFocus: number;
}

export interface Marker {
  t: number;
  label: string;
}

/**
 * A cue is a timed event in the film's single timeline. The set performs the
 * UI cues (taps, keys) on the real app while it is captured; the score plays
 * sounds on the same cues. One list, so picture and sound cannot drift.
 */
export interface Cue {
  t: number;
  /** `tap` presses a UI element; `key` types one key; `sound` is score-only. */
  kind: 'tap' | 'key' | 'sound' | 'mark';
  /** For tap: a data-testid (or text=...) selector. For key: the key. */
  target?: string;
  /** Free label shown on the timeline. */
  label?: string;
  /** Which score voice answers it, if any. */
  voice?: string;
}

/** A card composited over the picture (title, end card). */
export interface Overlay {
  /** Image path under out/ or the project, served by the studio. */
  src: string;
  opacity: number;
}

export interface Film {
  id: string;
  title: string;
  fps: number;
  duration: number;
  screen: ScreenSpec;
  markers: Marker[];
  cues: Cue[];
  /** Where the captured UI frames are (relative to the repo root). */
  uiDir: string;
  /** The camera at t. `aspect` (width / height) lets a film reframe for 9:16 or 1:1. */
  shotAt(t: number, aspect?: number): Shot;
  lookAt(t: number): Look;
  /**
   * During a dissolve: the outgoing shot (still moving) and how far the dissolve has come (0 = all outgoing, 1 = all
   * incoming, `shotAt`). Null when no dissolve plays at t.
   */
  shotUnder?(t: number, aspect?: number): { shot: Shot; k: number } | null;
  /** UI time shown at film time t (identity unless the film holds or retimes the UI). */
  uiAt?(t: number): number;
  overlayAt?(t: number): Overlay | null;
  /** The sound, built from the same cues and curves. */
  score?: Score;
  /** The camera as a shot list, when the film's camera is one (`engine/shots.ts`): the studio's Shots panel edits it. */
  camera?: CameraModel;
  /** The end card: an HTML page rendered to one PNG per format (`npm run card -- --film <id>`). */
  card?: CardSpec;
  /**
   * Keep the film's noise (grain, dither, the blur's tap rotation) the same in every frame: a look choice for web loops
   * (the grain stays a fine still texture instead of boiling, then being smeared by the encoder). It does NOT save
   * bits: measured round 4, a still pattern under a breathing camera costs x264 ~20–25% more at the same CRF.
   */
  stillNoise?: boolean;
  /** The film loops: its last frame flows into its first (the camera's breath is periodic in `duration`). */
  loop?: boolean;
  /**
   * This film's own motion targets over the studio's calm ones (`TARGETS` in engine/motion.ts). Round 4b (owner,
   * 2026-12-07): the landing loops were too still («flat and sudden»): they glide between their frames and drift as
   * they hold, so they may move most of the time, still slower than round 2.
   */
  motion?: Partial<{ mean: number; max: number; moving: number; macro: number }>;
  /** The film's cuts, seconds, for a film whose camera is not a shot list it can edit (a retimed loop). */
  cutsAt?(format: FormatName): number[];
  /** The formats the film is made for (npm run check gates these; default 16:9 and 9:16). */
  formats?: FormatName[];
}

/** What the studio needs to know of a shot-list camera (implemented by `engine/shots.ts`). */
export interface CameraModel {
  shots(format: FormatKey): ShotSpec[];
  poseNames(format: FormatKey): string[];
  /** A named pose for an aspect, edits applied. */
  pose(name: string, aspect: number): Omit<Shot, 'focus'>;
  /** The same pose as the film's code has it (no edits). */
  basePose(name: string, aspect: number): Omit<Shot, 'focus'>;
  shotIndexAt(t: number, aspect: number): number;
}

export interface CardSpec {
  /** The card's page, from the repo root. */
  html: string;
  /** Output PNG; `{aspect}` becomes 16x9, 9x16, 1x1 or 4x5. */
  out: string;
  /** Passed to the page as its query string (the slogan, the URL). */
  query?: Record<string, string>;
  /** The code's own words (what "reset" goes back to). */
  defaults?: Record<string, string>;
  /** Wordings to pick from (drafts waiting for the owner's ruling). */
  drafts?: string[];
  /** Draws the card live on a canvas (the hosted studio, which can't run `npm run card`). Browser only. */
  draw?: (width: number, height: number, query: Record<string, string>, asset: (path: string) => string) => Promise<HTMLCanvasElement>;
}

export const frameCount = (film: Pick<Film, 'fps' | 'duration'>) => Math.round(film.fps * film.duration);
export const timeOfFrame = (film: Pick<Film, 'fps'>, frame: number) => frame / film.fps;
export const frameAt = (film: Pick<Film, 'fps'>, t: number) => Math.floor(t * film.fps + 1e-6);

export const defaultLook: Look = {
  exposure: 1.6,
  pixelMask: 1,
  screenGain: 1,
  bloom: 0.5,
  vignette: 0.55,
  grain: 0.05,
  aberration: 0.0012,
  shoulder: 0.7,
  light: { x: 196, y: 300, sigma: 620, gain: 1 },
  ambient: 0.02,
  fade: 0,
  maxBlur: 0.045,
  inFocus: 0.012,
};

/** Size presets: one film, every format. */
export const formats = {
  '16:9': { width: 1920, height: 1080 },
  '16:9-4k': { width: 3840, height: 2160 },
  '9:16': { width: 1080, height: 1920 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '21:9': { width: 2240, height: 960 },
  preview: { width: 960, height: 540 },
} as const;
export type FormatName = keyof typeof formats;
