/**
 * How much the camera moves the picture, measured without rendering: for each
 * frame, nine points of the screen seen at the frame's lattice are projected
 * one frame later, and their mean travel is reported as a share of the
 * frame's width per second. The owner found round 2's 16:9 cut "too much
 * motion" (2026-12-06): this is the number to bring down.
 *
 *   npm run motion -- --film hashmrk/pago [--format 16:9] [--every 0.5]
 *
 * Prints a row per sample (with a bar), then: mean and 90th percentile speed,
 * the share of picture time the camera is visibly moving (> 4% of the frame
 * width per second) and the number of separate moves.
 */
import * as THREE from 'three';

import { formats, frameCount, type Film, type FormatName } from '../core/film';
import { placeCamera } from '../engine/stage';
import { loadFilmNode } from './lib/films';
import { args } from './lib/session';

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

if (process.argv[1]?.endsWith('motion.ts')) {
  const a = args();
  if (!a.film) {
    console.error('usage: npm run motion -- --film <project/film> [--format 16:9] [--every 0.5]');
    process.exit(1);
  }
  const film = await loadFilmNode(a.film);
  const format = (a.format ?? '16:9') as FormatName;
  const fmt = formats[format];
  const aspect = fmt.width / fmt.height;
  const every = Number(a.every ?? 0.5);
  const markers = [...film.markers].sort((x, y) => x.t - y.t);
  const visible = (t: number) => film.lookAt(t).fade < 0.98 && (film.overlayAt?.(t)?.opacity ?? 0) < 0.98;
  console.log(`${film.id} · ${format} · image speed (frame widths per second)`);
  for (let t = 0; t < film.duration - 1e-6; t += every) {
    if (!visible(t)) continue;
    const s = imageSpeed(film, t, aspect);
    const m = markers.filter((x) => x.t <= t + 1e-6).pop();
    console.log(`${t.toFixed(2).padStart(6)}s  ${'█'.repeat(Math.min(40, Math.round(s * 40))).padEnd(40, '·')} ${s.toFixed(3)}  ${m?.label ?? ''}`);
  }
  const speeds: number[] = [];
  let moves = 0;
  let moving = false;
  for (let f = 0; f < frameCount(film) - 1; f++) {
    const t = f / film.fps;
    if (!visible(t)) continue;
    const s = imageSpeed(film, t, aspect);
    speeds.push(s);
    const now = s > 0.04;
    if (now && !moving) moves++;
    moving = now;
  }
  const sorted = [...speeds].sort((x, y) => x - y);
  const mean = speeds.reduce((x, y) => x + y, 0) / speeds.length;
  const p90 = sorted[Math.floor(sorted.length * 0.9)];
  const share = speeds.filter((s) => s > 0.04).length / speeds.length;
  console.log(
    `\n${speeds.length} picture frames · mean ${mean.toFixed(3)} · p90 ${p90.toFixed(3)} · max ${sorted[sorted.length - 1].toFixed(3)} frame widths/s · moving ${(share * 100).toFixed(0)}% of the time · ${moves} moves`,
  );
}
