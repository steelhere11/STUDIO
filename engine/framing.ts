import * as THREE from 'three';

import type { ScreenSpec, Shot } from '../core/film';
import { placeCamera } from './stage';

/**
 * What the frame sees, and framing by content. Pure three.js math (no WebGL),
 * so films, the studio and Node tools can all use it.
 *
 * The owner's ruling (2026-12-04): the screen is the picture; the set (the
 * surface the phone lies on, the phone's edge) is glimpsed at most. `coverage`
 * measures that per frame; `fit` builds a pose from "what must be in frame"
 * within a budget for the set.
 */

export interface Coverage {
  /** Shares of the frame, 0–1: display, bezel (glass border), the phone's side, the surface. */
  screen: number;
  bezel: number;
  side: number;
  surface: number;
}

export interface Roi {
  x: number;
  y: number;
  w: number;
  h: number;
}

const sdRoundRect = (px: number, py: number, hx: number, hy: number, r: number) => {
  const qx = Math.abs(px) - hx + r;
  const qy = Math.abs(py) - hy + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
};

const cam = new THREE.PerspectiveCamera();
const ray = new THREE.Ray();
const hit = new THREE.Vector3();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const v = new THREE.Vector3();

function castFrom(nx: number, ny: number) {
  ray.origin.setFromMatrixPosition(cam.matrixWorld);
  ray.direction.set(nx, ny, 0.5).unproject(cam).sub(ray.origin).normalize();
}
function onPlane(z: number) {
  plane.constant = -z;
  return ray.intersectPlane(plane, hit);
}

/** Share of the frame per class for a shot, sampled on a grid × grid·aspect lattice. */
export function coverage(spec: ScreenSpec, shot: Shot, aspect: number, grid = 40): Coverage {
  const { width: W, height: H, radius: R, bezel: B, thickness: T } = spec;
  placeCamera(cam, spec, shot, aspect);
  const rows = grid;
  const cols = Math.max(1, Math.round(grid * aspect));
  const out = { screen: 0, bezel: 0, side: 0, surface: 0 };
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      castFrom(((i + 0.5) / cols) * 2 - 1, 1 - ((j + 0.5) / rows) * 2);
      // The camera is always above the phone: a ray meets the glass, then the body's top; having missed the top,
      // landing inside the body's footprint at its bottom means it entered through the side.
      if (onPlane(0.6) && sdRoundRect(hit.x, hit.y, W / 2, H / 2, R) <= 0) out.screen++;
      else if (onPlane(0) && sdRoundRect(hit.x, hit.y, W / 2 + B, H / 2 + B, R + B) <= 0) out.bezel++;
      else if (onPlane(-T) && sdRoundRect(hit.x, hit.y, W / 2 + B, H / 2 + B, R + B) <= 0) out.side++;
      else out.surface++;
    }
  }
  const n = rows * cols;
  return { screen: out.screen / n, bezel: out.bezel / n, side: out.side / n, surface: out.surface / n };
}

/** The set's share (everything but the display). */
export const setShare = (spec: ScreenSpec, shot: Shot, aspect: number, grid = 32) => 1 - coverage(spec, shot, aspect, grid).screen;

/** The farthest the camera can stand on this pose (all else kept) with the set under `maxSet` of the frame. */
export function maxDistance(spec: ScreenSpec, shot: Shot, aspect: number, maxSet = 0.01): number {
  let lo = 10;
  let hi = 4000;
  for (let i = 0; i < 22; i++) {
    const mid = Math.sqrt(lo * hi);
    if (setShare(spec, { ...shot, distance: mid }, aspect) <= maxSet) lo = mid;
    else hi = mid;
  }
  return lo;
}

export interface FitOptions {
  azimuth: number;
  elevation: number;
  roll: number;
  focalLength: number;
  blur: number;
  /** Output aspect (width / height). */
  aspect: number;
  /** Free space kept around the box, fraction of the frame's half size (0.08 = 8%). */
  margin?: number;
  /** The most of the frame the set may take (0 = screen only). Default 0.04. */
  maxSet?: number;
  /** Where the box's centre sits in the frame, NDC (−1…1); default the centre. */
  at?: { x: number; y: number };
}

/**
 * The pose that fills the frame with a box on the screen (points), seen from
 * the given angles. If that would show more set than `maxSet`, the camera
 * stops where the budget allows and the box is cropped around its centre
 * (`cropped: true`). Call it when building poses, not per frame.
 */
export function fit(spec: ScreenSpec, roi: Roi, o: FitOptions): Shot & { cropped: boolean } {
  const margin = o.margin ?? 0.08;
  const maxSet = o.maxSet ?? 0.04;
  const at = o.at ?? { x: 0, y: 0 };
  const pts: [number, number][] = [];
  for (let i = 0; i <= 4; i++) {
    pts.push([roi.x + (roi.w * i) / 4, roi.y], [roi.x + (roi.w * i) / 4, roi.y + roi.h]);
    pts.push([roi.x, roi.y + (roi.h * i) / 4], [roi.x + roi.w, roi.y + (roi.h * i) / 4]);
  }
  const shot: Shot = {
    target: { x: roi.x + roi.w / 2, y: roi.y + roi.h / 2 },
    distance: 400,
    azimuth: o.azimuth,
    elevation: o.elevation,
    roll: o.roll,
    focalLength: o.focalLength,
    blur: o.blur,
  };
  const box = () => {
    placeCamera(cam, spec, shot, o.aspect);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of pts) {
      v.set(x - spec.width / 2, spec.height / 2 - y, 0.6).project(cam);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ex: (x1 - x0) / 2, ey: (y1 - y0) / 2 };
  };
  for (let it = 0; it < 24; it++) {
    const b = box();
    // Aim at the point now seen where the box's centre should go, then scale the distance so the box fills 1 − margin.
    castFrom(b.cx - at.x, b.cy - at.y);
    if (onPlane(0.6)) shot.target = { x: hit.x + spec.width / 2, y: spec.height / 2 - hit.y };
    shot.distance *= Math.pow(Math.max(b.ex, b.ey) / (1 - margin), 0.8);
  }
  if (setShare(spec, shot, o.aspect) <= maxSet) return { ...shot, cropped: false };

  // Over budget. Slide the aim from the box's centre toward the screen's middle (where the camera can stand
  // farther back) and keep the slide that shows the most of the box: a full-width row in a portrait frame
  // then sits high in a frame that holds the screen's width, rather than losing both its ends.
  const from = { ...shot.target };
  const mid = { x: spec.width / 2, y: spec.height / 2 };
  let best = { shot: { ...shot }, seen: -1 };
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    const s: Shot = { ...shot, target: { x: from.x + (mid.x - from.x) * k, y: from.y + (mid.y - from.y) * k } };
    s.distance = Math.min(shot.distance, maxDistance(spec, s, o.aspect, maxSet));
    if (setShare(spec, s, o.aspect) > maxSet) continue;
    placeCamera(cam, spec, s, o.aspect);
    // How much of the box's area the frame holds (a 9 × 7 lattice over it, not just its edges).
    let inFrame = 0;
    for (let j = 0; j < 7; j++) {
      for (let i = 0; i < 9; i++) {
        v.set(roi.x + (roi.w * (i + 0.5)) / 9 - spec.width / 2, spec.height / 2 - (roi.y + (roi.h * (j + 0.5)) / 7), 0.6).project(cam);
        if (Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1) inFrame++;
      }
    }
    // Most of the box first; then the larger view of it.
    const seen = inFrame / 63 + s.distance * 1e-6;
    if (seen > best.seen + 1e-9) best = { shot: s, seen };
  }
  return { ...best.shot, cropped: true };
}
