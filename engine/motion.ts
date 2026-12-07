/**
 * How much the camera moves the picture (pure three.js math, no WebGL): the
 * studio shows it live as you edit shots, `npm run motion` prints it, and
 * `npm run check` gates every film on `TARGETS` (the owner's round-2 note,
 * 2026-12-06: "too much motion").
 *
 * For each frame, nine points of the screen seen at the frame's lattice are
 * projected one frame later; their mean travel is reported as a share of the
 * frame's width per second. A cut is not motion: frames across a cut are
 * counted apart.
 */
import * as THREE from 'three';

import { formatOf } from '../core/edits';
import { frameCount, type Film } from '../core/film';
import { placeCamera } from './stage';

const cam = new THREE.PerspectiveCamera();
const ray = new THREE.Ray();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.6);
const v = new THREE.Vector3();

/** Mean image speed at t, in frame widths per second (0.1 = a tenth of the frame per second). */
export function imageSpeed(film: Film, t: number, aspect: number): number {
  const dt = 1 / film.fps;
  placeCamera(cam, film.screen, film.shotAt(t, aspect), aspect);
  const pts: THREE.Vector3[] = [];
  for (const nx of [-0.6, 0, 0.6]) {
    for (const ny of [-0.6, 0, 0.6]) {
      ray.origin.setFromMatrixPosition(cam.matrixWorld);
      ray.direction.set(nx, ny, 0.5).unproject(cam).sub(ray.origin).normalize();
      const hit = ray.intersectPlane(plane, new THREE.Vector3());
      if (hit) pts.push(hit);
    }
  }
  placeCamera(cam, film.screen, film.shotAt(t + dt, aspect), aspect);
  let sum = 0;
  const lattice = [-0.6, 0, 0.6].flatMap((nx) => [-0.6, 0, 0.6].map((ny) => [nx, ny]));
  pts.forEach((p, i) => {
    v.copy(p).project(cam);
    const [nx, ny] = lattice[i];
    // NDC spans 2 across the width; height in width units scales by 1/aspect.
    sum += Math.hypot((v.x - nx) / 2, (v.y - ny) / 2 / aspect);
  });
  return sum / Math.max(1, pts.length) / dt;
}

/** Faster than this between two frames is a cut, not a move. */
export const CUT = 6;
/** Visibly moving above this. */
export const MOVING = 0.04;
/** A frame narrower than this many screen points is a macro (a word or two fill it). */
export const MACRO_WIDTH = 150;
/** How many screen points the frame spans across at its target (the film back's short side is 20.25 mm). */
export const frameWidthPt = (shot: { distance: number; focalLength: number }, aspect: number) => (shot.distance * 20.25 * Math.max(1, aspect)) / shot.focalLength;

/** Round 3's motion targets (docs/next-session.md, owner's note "too much motion", 2026-12-06). */
export const TARGETS = {
  /** Mean image speed over the picture, frame widths per second (round 2: 0.83). */
  mean: 0.3,
  /** Fastest re-framing that is not a cut (round 2: 3.7). */
  max: 1.5,
  /** Share of picture time the camera visibly moves (round 2: 77%). */
  moving: 0.4,
  /** Fastest drift while a macro holds (round 2: 0.45 opening, 1.1 ending). */
  macro: 0.15,
};

/** A film's targets: the calm ones, with the film's own overrides (Film.motion). */
export function targetsOf(film?: Pick<Film, 'motion'>): typeof TARGETS {
  return { ...TARGETS, ...(film?.motion ?? {}) };
}

export interface MotionStats {
  frames: number;
  mean: number;
  p90: number;
  max: number;
  maxAt: number;
  moving: number;
  moves: number;
  cuts: number;
  /** Fastest image speed while the frame is a macro (narrower than MACRO_WIDTH), cuts excluded. */
  macroMax: number;
}

/**
 * Is the step from t to the next frame a cut? A film with a shot list says so
 * itself (a shot that starts with no glide); otherwise a jump of more than CUT.
 */
export function isCut(film: Film, t: number, aspect: number, speed: number): boolean {
  if (film.camera) {
    const fmt = formatOf(aspect);
    const a = film.camera.shotIndexAt(t, aspect);
    const b = film.camera.shotIndexAt(t + 1 / film.fps, aspect);
    if (a === b) return false;
    return !((film.camera.shots(fmt)[b]?.glide ?? 0) > 0);
  }
  return speed > CUT;
}

/** Speeds over every picture frame (not faded to black, not under a full card). */
export function motionStats(film: Film, aspect: number): MotionStats {
  const visible = (t: number) => film.lookAt(t).fade < 0.98 && (film.overlayAt?.(t)?.opacity ?? 0) < 0.98;
  const speeds: number[] = [];
  let moves = 0;
  let cuts = 0;
  let moving = false;
  let max = 0;
  let maxAt = 0;
  let macroMax = 0;
  for (let f = 0; f < frameCount(film) - 1; f++) {
    const t = f / film.fps;
    if (!visible(t)) continue;
    const s = imageSpeed(film, t, aspect);
    if (isCut(film, t, aspect, s)) {
      cuts++;
      moving = false;
      continue;
    }
    speeds.push(s);
    if (s > max) {
      max = s;
      maxAt = t;
    }
    if (frameWidthPt(film.shotAt(t, aspect), aspect) < MACRO_WIDTH && frameWidthPt(film.shotAt(t + 1 / film.fps, aspect), aspect) < MACRO_WIDTH) macroMax = Math.max(macroMax, s);
    const now = s > MOVING;
    if (now && !moving) moves++;
    moving = now;
  }
  const sorted = [...speeds].sort((x, y) => x - y);
  return {
    frames: speeds.length + cuts,
    mean: speeds.reduce((x, y) => x + y, 0) / Math.max(1, speeds.length),
    p90: sorted[Math.floor(sorted.length * 0.9)] ?? 0,
    max,
    maxAt,
    moving: speeds.filter((s) => s > MOVING).length / Math.max(1, speeds.length + cuts),
    moves,
    cuts,
    macroMax,
  };
}

/** The targets a film misses, as lines ("mean 0.41 > 0.3"); empty when it meets them all. */
export function missedTargets(m: MotionStats, film?: Pick<Film, 'motion'>): string[] {
  const TARGETS = targetsOf(film);
  const out: string[] = [];
  if (m.mean > TARGETS.mean) out.push(`mean ${m.mean.toFixed(2)} > ${TARGETS.mean}`);
  if (m.max > TARGETS.max) out.push(`max ${m.max.toFixed(2)} > ${TARGETS.max} (at ${m.maxAt.toFixed(2)} s)`);
  if (m.moving > TARGETS.moving) out.push(`moving ${(m.moving * 100).toFixed(0)}% > ${TARGETS.moving * 100}%`);
  if (m.macroMax > TARGETS.macro) out.push(`macro drift ${m.macroMax.toFixed(2)} > ${TARGETS.macro}`);
  return out;
}

