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
    formats: ['16:9', '21:9', '4:5'],
  };
}
