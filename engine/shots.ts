import { clamp, easeIn, easeInOut, easeOut, lerp, smooth, smoother, wander, wanderLoop } from '../core/curves';
import { formatOf, type EaseName, type FormatCameraEdits, type FormatKey, type ShotSpec, type CameraEdits, type PoseEdit } from '../core/edits';
import type { ScreenSpec, Shot } from '../core/film';
import { fit, type Roi } from './framing';

/**
 * A camera as a shot list: named poses and the shots that hold them, in
 * order. Each shot starts at `at` and either cuts in (the default) or glides
 * in from where the previous shot left the camera; it may creep toward a
 * second pose over its hold. Between shots nothing moves but the breath.
 *
 * Round 3 (owner, 2026-12-06: "too much motion"): a film says what it frames
 * and when, and the camera stays still unless a move earns its place. The
 * studio edits the same data (poses, start times, glides) per format, saved
 * in the film's edits.json (`core/edits.ts`).
 */

export type Pose = Omit<Shot, 'focus'>;

/** A pose framed by content: a box on the screen that must fill the frame (`engine/framing.ts`). */
export interface Framed {
  roi: Roi;
  azimuth: number;
  elevation: number;
  roll: number;
  focalLength: number;
  blur: number;
  margin?: number;
  maxSet?: number;
}
export type Framing = Pose | Framed;

export const EASES: Record<EaseName, (k: number) => number> = {
  linear: (k) => clamp(k),
  smooth: (k) => smooth(clamp(k)),
  smoother: (k) => smoother(clamp(k)),
  inOut: (k) => easeInOut(clamp(k), 2.4),
  out: (k) => easeOut(clamp(k), 2.4),
  in: (k) => easeIn(clamp(k), 2.4),
  // Round 5 (owner: the films «too slow … out of pace»; Revolut's moves): quick off the mark, a long settle. Time is
  // bent so the move peaks in its first quarter, then smootherstep keeps both ends soft (no jolt at the start).
  snap: (k) => smoother(1 - Math.pow(1 - clamp(k), 2.2)),
};

export function blendPose(a: Pose, b: Pose, k: number): Pose {
  // Distance blends in log space so a push in reads as one steady dolly.
  return {
    target: { x: lerp(a.target.x, b.target.x, k), y: lerp(a.target.y, b.target.y, k) },
    distance: Math.exp(lerp(Math.log(a.distance), Math.log(b.distance), k)),
    azimuth: lerp(a.azimuth, b.azimuth, k),
    elevation: lerp(a.elevation, b.elevation, k),
    roll: lerp(a.roll, b.roll, k),
    focalLength: lerp(a.focalLength, b.focalLength, k),
    blur: lerp(a.blur, b.blur, k),
  };
}

export interface ShotListSpec {
  screen: ScreenSpec;
  /** Landscape poses (16:9, 1:1). */
  land: Record<string, Framing>;
  /** Portrait poses that differ (9:16, 4:5); the rest fall back to `land`. */
  portrait?: Partial<Record<string, Framing>>;
  /** The shots, landscape. */
  shots: ShotSpec[];
  /** The shots, portrait (defaults to `shots`). */
  portraitShots?: ShotSpec[];
  /** Hand-held breath scale (1 = a hair in macro, a little more wide). */
  breath?: number;
  /** A loop's length, seconds: the breath becomes periodic in it, so the last frame flows into the first. */
  loop?: number;
  edits?: CameraEdits;
}

const portraitOf = (f: FormatKey) => f === '9:16' || f === '4:5';

export interface ShotList {
  readonly spec: ShotListSpec;
  /** The shots in force for a format (edits applied), in time order. */
  shots(format: FormatKey): ShotSpec[];
  /** Every pose name a format can use (the film's and any the edits add). */
  poseNames(format: FormatKey): string[];
  /** A named pose solved for an aspect, edits applied. */
  pose(name: string, aspect: number): Pose;
  /** The same pose before the edits (for "reset"). */
  basePose(name: string, aspect: number): Pose;
  /** The shot on screen at t. */
  shotIndexAt(t: number, aspect: number): number;
  poseAt(t: number, aspect?: number): Pose;
  shotAt(t: number, aspect?: number): Shot;
  /** During a shot's dissolve: the outgoing shot, still moving, and the dissolve's progress (0 → 1). */
  shotUnder(t: number, aspect?: number): { shot: Shot; k: number } | null;
}

export function shotList(spec: ShotListSpec): ShotList {
  const edits = spec.edits ?? {};
  const solved = new Map<string, Pose>();
  const lists = new Map<FormatKey, ShotSpec[]>();
  const fe = (f: FormatKey): FormatCameraEdits => edits[f] ?? {};

  function framingOf(name: string, f: FormatKey): Framing | undefined {
    return (portraitOf(f) ? spec.portrait?.[name] : undefined) ?? spec.land[name];
  }

  function basePose(name: string, aspect: number): Pose {
    const f = formatOf(aspect);
    const key = `base:${name}@${aspect.toFixed(4)}`;
    let p = solved.get(key);
    if (!p) {
      const fr = framingOf(name, f);
      const added = fe(f).poses?.[name];
      if (!fr) {
        // A pose the studio added: every value comes from the edit.
        const a = added ?? {};
        p = {
          target: { x: a.x ?? spec.screen.width / 2, y: a.y ?? spec.screen.height / 2 },
          distance: a.distance ?? 400,
          azimuth: a.azimuth ?? 0,
          elevation: a.elevation ?? 60,
          roll: a.roll ?? 0,
          focalLength: a.focalLength ?? 42,
          blur: a.blur ?? 0.05,
        };
      } else if ('roi' in fr) {
        const { roi, ...o } = fr;
        const { cropped: _c, focus: _f, ...shot } = fit(spec.screen, roi, { ...o, aspect });
        p = shot;
      } else p = fr;
      solved.set(key, p);
    }
    return p;
  }

  function pose(name: string, aspect: number): Pose {
    const f = formatOf(aspect);
    const key = `${name}@${aspect.toFixed(4)}`;
    let p = solved.get(key);
    if (!p) {
      const b = basePose(name, aspect);
      const e: PoseEdit = fe(f).poses?.[name] ?? {};
      p = {
        target: { x: e.x ?? b.target.x, y: e.y ?? b.target.y },
        distance: e.distance ?? b.distance,
        azimuth: e.azimuth ?? b.azimuth,
        elevation: e.elevation ?? b.elevation,
        roll: e.roll ?? b.roll,
        focalLength: e.focalLength ?? b.focalLength,
        blur: e.blur ?? b.blur,
      };
      solved.set(key, p);
    }
    return p;
  }

  function shots(f: FormatKey): ShotSpec[] {
    let l = lists.get(f);
    if (!l) {
      const base = portraitOf(f) ? (spec.portraitShots ?? spec.shots) : spec.shots;
      const e = fe(f);
      l = [...base, ...(e.added ?? [])]
        .map((s) => {
          const { removed, ...o } = e.shots?.[s.id] ?? {};
          return removed ? null : { ...s, ...o };
        })
        .filter((s): s is ShotSpec => !!s)
        .sort((a, b) => a.at - b.at);
      lists.set(f, l);
    }
    return l;
  }

  function poseNames(f: FormatKey): string[] {
    const names = new Set([...Object.keys(spec.land), ...(portraitOf(f) ? Object.keys(spec.portrait ?? {}) : []), ...Object.keys(fe(f).poses ?? {})]);
    return [...names];
  }

  function shotIndexAt(t: number, aspect: number): number {
    const l = shots(formatOf(aspect));
    let i = 0;
    while (i + 1 < l.length && l[i + 1].at <= t + 1e-9) i++;
    return i;
  }

  /** The pose of shot i at t (t within or after its start; past its end only under a dissolve, `over` > 1). */
  function poseOfShot(i: number, t: number, aspect: number, depth = 0, over = 1): Pose {
    const l = shots(formatOf(aspect));
    const s = l[i];
    const start = pose(s.pose, aspect);
    const glide = Math.max(0, s.glide ?? 0);
    const holdStart = s.at + glide;
    if (glide > 0 && i > 0 && t < holdStart && depth < 8) {
      const from = poseOfShot(i - 1, s.at, aspect, depth + 1);
      return blendPose(from, start, EASES[s.ease ?? 'smoother']((t - s.at) / glide));
    }
    if (!s.drift) return start;
    const end = l[i + 1]?.at ?? Infinity;
    if (!Number.isFinite(end) || end <= holdStart) return start;
    return blendPose(start, pose(s.drift, aspect), clamp((t - holdStart) / (end - holdStart), 0, over));
  }

  function poseAt(t: number, aspect = 16 / 9): Pose {
    return poseOfShot(shotIndexAt(t, aspect), t, aspect);
  }

  function shotAt(t: number, aspect = 16 / 9): Shot {
    return withBreath(poseAt(t, aspect), t, aspect);
  }

  function shotUnder(t: number, aspect = 16 / 9): { shot: Shot; k: number } | null {
    const i = shotIndexAt(t, aspect);
    const s = shots(formatOf(aspect))[i];
    const d = s.dissolve ?? 0;
    if (i === 0 || d <= 0 || (s.glide ?? 0) > 0 || t >= s.at + d) return null;
    // The outgoing shot drifts on past its end for the length of the dissolve, at the speed it had.
    return { shot: withBreath(poseOfShot(i - 1, t, aspect, 0, 4), t, aspect), k: smooth(clamp((t - s.at) / d)) };
  }

  function withBreath(p: Pose, t: number, aspect: number): Shot {
    const breath = (spec.breath ?? 1) * (fe(formatOf(aspect)).breath ?? 1);
    // A hand-held breath scaled to distance: the macro drifts a hair, the wide a little more.
    const s = (p.distance / 220) * breath;
    const w = spec.loop ? (u: number, seed: number, rate: number) => wanderLoop(u, spec.loop!, seed, rate) : wander;
    return {
      ...p,
      target: { x: p.target.x + w(t, 1, 0.6) * 0.9 * s, y: p.target.y + w(t, 2, 0.5) * 0.9 * s },
      azimuth: p.azimuth + w(t, 3, 0.4) * 0.6 * breath,
      elevation: p.elevation + w(t, 4, 0.35) * 0.4 * breath,
      focus: p.distance,
    };
  }

  return { spec, shots, poseNames, pose, basePose, shotIndexAt, poseAt, shotAt, shotUnder };
}
