/**
 * «Registrar un pago», the landing page's loop: the film's picture without its fade in, its black, its card or its
 * sound (a muted loop on a web page), ending on the answer («Pendiente $3,425 · ✓ Nadie atrasado») and wrapping on a
 * cut to the question («Atrasado $850»): the two macros are one framing by design, so the wrap reads as the film's
 * own rhyme. Same capture, same shots, same times as pago (its edits.json beside this file edits them).
 */
import type { FilmEdits } from '../../../../core/edits';
import type { Film } from '../../../../core/film';
import pago from '../pago/film';
import { beats as B } from '../pago/beats';

/** Where pago starts its fade to black: the loop's end. */
const END = B.black - 0.6;

export default function pagoLoop(edits: FilmEdits = {}): Film {
  const base = pago(edits);
  return {
    ...base,
    id: 'hashmrk/pago-loop',
    title: 'Registrar un pago (landing loop)',
    duration: END,
    markers: base.markers.filter((m) => m.t < END),
    lookAt: (t) => ({ ...base.lookAt(t), fade: 0, grain: 0.03 }),
    overlayAt: () => null,
    score: undefined,
    card: undefined,
    loop: true,
    stillNoise: true,
  };
}
