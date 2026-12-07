/**
 * Pure curves. Every moving value in a film is a function of time built from
 * these: no keyframe tracks, no state. The same t always gives the same frame,
 * so a frame can be rendered alone, out of order, or on another machine.
 */

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const invLerp = (a: number, b: number, x: number) => (b === a ? 0 : (x - a) / (b - a));

/** 0 → 1 across [a, b], clamped. */
export const ramp = (a: number, b: number, t: number) => clamp(invLerp(a, b, t));

/** Hermite smoothstep (C1). */
export const smooth = (k: number) => {
  const x = clamp(k);
  return x * x * (3 - 2 * x);
};

/** Ken Perlin's smootherstep (C2): no visible start or stop in camera moves. */
export const smoother = (k: number) => {
  const x = clamp(k);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

/** Ease in/out with adjustable steepness (p = 2 is quadratic). */
export const easeInOut = (k: number, p = 3) => {
  const x = clamp(k);
  return x < 0.5 ? 0.5 * Math.pow(2 * x, p) : 1 - 0.5 * Math.pow(2 * (1 - x), p);
};

export const easeOut = (k: number, p = 3) => 1 - Math.pow(1 - clamp(k), p);
export const easeIn = (k: number, p = 3) => Math.pow(clamp(k), p);

/** Exponential approach: how a real camera operator settles. */
export const expoOut = (k: number, rate = 6) => {
  const x = clamp(k);
  return (1 - Math.exp(-rate * x)) / (1 - Math.exp(-rate));
};

/** Critically damped spring response to a step at t = 0 (0 → 1, no overshoot). */
export const springStep = (t: number, omega = 12) => (t <= 0 ? 0 : 1 - (1 + omega * t) * Math.exp(-omega * t));

/** Under-damped spring response to a step (overshoots, then rings out). */
export const springBounce = (t: number, omega = 14, zeta = 0.45) => {
  if (t <= 0) return 0;
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
};

/** A hold-and-move schedule: value from `stops` ([t, value]), each move eased by `ease`. */
export function schedule(stops: readonly (readonly [number, number])[], t: number, ease: (k: number) => number = smoother): number {
  if (stops.length === 0) return 0;
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [t1, v1] = stops[i];
    if (t <= t1) {
      const [t0, v0] = stops[i - 1];
      return lerp(v0, v1, ease(invLerp(t0, t1, t)));
    }
  }
  return stops[stops.length - 1][1];
}

/** Smooth, deterministic wander (sum of incommensurate sines): handheld drift without noise state. */
export function wander(t: number, seed = 0, rate = 1): number {
  const s = seed * 12.9898;
  return (
    0.5 * Math.sin(t * 0.73 * rate + s) +
    0.3 * Math.sin(t * 1.37 * rate + s * 1.7 + 1.3) +
    0.2 * Math.sin(t * 2.11 * rate + s * 2.3 + 2.1)
  );
}

/**
 * `wander` made periodic in `period` seconds (a loop's length): each sine runs a whole number of cycles per period,
 * each at least one more than the last, as close to wander's own rates as whole cycles allow. wanderLoop(0) ===
 * wanderLoop(period), with the same slope, so a loop's last frame flows into its first.
 */
export function wanderLoop(t: number, period: number, seed = 0, rate = 1): number {
  const s = seed * 12.9898;
  const w = (2 * Math.PI) / period;
  const n1 = Math.max(1, Math.round((0.73 * rate) / w));
  const n2 = Math.max(n1 + 1, Math.round((1.37 * rate) / w));
  const n3 = Math.max(n2 + 1, Math.round((2.11 * rate) / w));
  return 0.5 * Math.sin(t * n1 * w + s) + 0.3 * Math.sin(t * n2 * w + s * 1.7 + 1.3) + 0.2 * Math.sin(t * n3 * w + s * 2.3 + 2.1);
}

/** Numeric derivative of any curve, for "the camera's speed" and other cues. */
export const speedOf = (f: (t: number) => number, t: number, h = 1 / 240) => (f(t + h) - f(t - h)) / (2 * h);
