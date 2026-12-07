/**
 * «Registrar un pago», the landing page's loop: the film's picture without its fade in, its black, its card or its
 * sound (a muted loop on a web page), ending on the answer («Pendiente $3,425 · ✓ Nadie atrasado») and wrapping on a
 * cut to the question («Atrasado $850»): the two macros are one framing by design, so the wrap reads as the film's
 * own rhyme. Same capture and same shots as pago (pago's edits.json edits them).
 *
 * Round 5 (owner, 2026-12-07, after Revolut's product renders: the phone and desk films «too slow … out of pace» with
 * the page): the loop plays pago's 14.8 s in about 9.3. Not a faster film: the app's own motion (the «+» bloom, the
 * keys rolling, the tick, the receipt rising, the sheet dropping) plays at its real speed or close to it, and the time
 * between them (the holds, the camera's slow reads) is shortened. The rate changes softly (over 0.15 s), so a drift
 * or a glide that crosses a change speeds up without a jolt. A softbox hangs over the phone (the glass and the edge).
 */
import type { FilmEdits } from '../../../../core/edits';
import type { Film, Look } from '../../../../core/film';
import pago from '../pago/film';
import { beats as B } from '../pago/beats';

/** Where pago starts its fade to black: the loop's end, in pago's time. */
const END = B.black - 0.6;

/**
 * How fast the loop runs through pago's time: [from (pago seconds), rate]. 1 = the app's real speed. The app moves at
 * the «+» (0.43 s bloom), the keys (0.27 s rolls), the tick (0.27 s), Transferencia (0.21 s), the receipt (0.75 s rise,
 * with the camera riding it) and «Listo» (0.63 s drop): those run at or near 1; the holds run faster.
 */
const RATES: [number, number][] = [
  [0, 2.35], // «Atrasado $850», held: the opening macro
  [B.plus, 1], // the «+» bloom
  [B.plus + 0.45, 2], // the menu, held
  [B.menuPay, 1.8], // the player list
  [B.row, 2], // her form, before the keys
  [B.keys[0] - 0.05, 1.25], // 8, 5, 0
  [B.keys[2] + 0.4, 2],
  [B.september - 0.02, 1], // the tick
  [B.september + 0.35, 2],
  [B.transfer - 0.02, 1], // Transferencia
  [B.transfer + 0.25, 1.9], // the press shot, waiting
  [B.submit - 0.02, 1], // the press, the receipt rising, the camera riding it up
  [B.submit + 1.05, 1.8], // reading the receipt (the camera's slow read, quicker)
  [B.done - 0.02, 1], // «Listo»: the sheet drops onto Finanzas
  [B.done + 0.75, 1.6],
  [B.done + 1.2, 1.45], // the answer, held
];
const SOFT = 0.15;
const H = 1 / 480;

/** The loop's clock: loop seconds → pago seconds, from the rates (integrated once, then looked up). */
function clock() {
  const rate = (t: number) => {
    // The rate at t, eased between neighbours over SOFT seconds around each change.
    let r = RATES[0][1];
    for (let i = 1; i < RATES.length; i++) {
      const [at, v] = RATES[i];
      const k = Math.min(1, Math.max(0, (t - (at - SOFT / 2)) / SOFT));
      r = r + (v - r) * (k * k * (3 - 2 * k));
    }
    return r;
  };
  const tau: number[] = [0];
  for (let t = H; t <= END + 1e-9; t += H) tau.push(tau[tau.length - 1] + H / rate(t - H / 2));
  const total = tau[tau.length - 1];
  /** Pago time at loop time u. */
  const at = (u: number) => {
    if (u <= 0) return 0;
    if (u >= total) return END;
    let lo = 0;
    let hi = tau.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (tau[m] <= u) lo = m;
      else hi = m;
    }
    return (lo + (u - tau[lo]) / (tau[hi] - tau[lo])) * H;
  };
  /** Loop time of pago time t (for markers). */
  const of = (t: number) => tau[Math.max(0, Math.min(tau.length - 1, Math.round(t / H)))];
  return { at, of, total };
}

/**
 * 21:9 (round 4b, the landing page's wide stage): pago's poses were framed for 16:9; in a wider frame the press shot
 * («Registrar pago», framed with a 5 % set budget) sees the phone's edge at its sides. Its 21:9 default comes a little
 * closer. An owner's own 21:9 edit of that pose wins.
 */
function wideDefaults(edits: FilmEdits): FilmEdits {
  const own = edits.camera?.['21:9']?.poses?.press;
  if (own?.distance !== undefined) return edits;
  const press = pago({}).camera!.basePose('press', 7 / 3);
  const wide = edits.camera?.['21:9'] ?? {};
  return {
    ...edits,
    camera: { ...edits.camera, '21:9': { ...wide, poses: { ...wide.poses, press: { ...own, distance: press.distance * 0.93 } } } },
  };
}

export default function pagoLoop(edits: FilmEdits = {}): Film {
  const base = pago(wideDefaults(edits));
  const c = clock();
  const duration = Math.round(c.total * base.fps) / base.fps;
  const lookAt = (u: number): Look => ({
    ...base.lookAt(c.at(u)),
    fade: 0,
    grain: 0.03,
    // The softbox: a strip light over the phone at a slant, drifting across once per loop; its line runs along the
    // phone's polished edge too.
    sheen: { x: 196 + 150 * Math.sin((2 * Math.PI * u) / duration), y: 420, height: 700, angle: -32, width: 34, gain: 0.5, env: 0.04 },
    rim: 1.3,
  });
  return {
    ...base,
    id: 'hashmrk/pago-loop',
    title: 'Registrar un pago (landing loop)',
    duration,
    markers: base.markers.filter((m) => m.t < END).map((m) => ({ ...m, t: c.of(m.t) })),
    cues: base.cues.filter((q) => q.t < END).map((q) => ({ ...q, t: c.of(q.t) })),
    shotAt: (u, aspect) => base.shotAt(c.at(u), aspect),
    uiAt: (u) => c.at(u),
    lookAt,
    overlayAt: () => null,
    score: undefined,
    card: undefined,
    // The shots are pago's, on pago's clock: edit them in pago (the studio's Shots panel shows them there).
    camera: undefined,
    cutsAt: (format) =>
      base
        .camera!.shots(format === '16:9-4k' || format === 'preview' ? '16:9' : format)
        .filter((s) => s.at > 0 && s.at < END && !((s.glide ?? 0) > 0))
        .map((s) => c.of(s.at)),
    loop: true,
    stillNoise: true,
    // Round 5: the same moves as pago, run up to twice as fast where nothing in the app moves.
    motion: { moving: 0.6, max: 2.4, mean: 0.3 },
    formats: ['16:9', '21:9', '4:5'],
  };
}
