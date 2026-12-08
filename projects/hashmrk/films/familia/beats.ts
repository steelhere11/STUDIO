/**
 * «La familia»: the beat sheet (film seconds) and the testIDs the set taps (projects/hashmrk/set/family.ts: the app
 * signed in as Laura Ramírez, Sofía's mother, after the coach film's payment R-0113).
 *
 * Round 7 (owner, 2026-12-08: «let's make the phone film focus on the family side»). The family's problem: they find
 * out late and ask the coach by chat (what time, where, how much, did my payment arrive). The proof, in about 10 s:
 * their Inicio shows Saturday's game still unanswered → one tap on «Asistirá» («✓ Enviada · hoy 18:30») → their
 * Balance: what is next («Pendiente $850.00 · Cuota de octubre · vence 20 oct») and the payment made, R-0113 → its
 * receipt: «$850.00 · Cuota de septiembre».
 */
import layoutJson from './layout.json';

export const beats = {
  /** Inicio, settled: «Partido vs Pumas · sáb 17 oct · 10:00 · sin confirmar». Tap the game. */
  game: 1.5,
  /** The game's page: tap «Asistirá» under «Confirmar asistencia · Sofía». */
  yes: 3.3,
  /** The Balance tab. */
  balance: 5.0,
  /** Tap R-0113 in «Historial de pagos»: its receipt rises. */
  receipt: 7.2,
  end: 10.7,
};

/** The phone screen (shared by the HASHMRK films). */
export const SCREEN = { width: 393, height: 852, scale: 3, radius: 54, bezel: 9, thickness: 44 };
/** Where `npm run capture -- --film hashmrk/familia` writes the UI frames (in git, as pago's). */
export const UI_DIR = 'projects/hashmrk/films/familia/ui';

/** Sofía Ramírez (DEMO.players[0]) and her R-0113 (family.ts), literal so the film stays browser-safe. */
const SOFIA = '91a40000-0000-4000-8000-000000000001';

export const targets = {
  game: 'home-next-game@0.4',
  yes: `rsvp-${SOFIA}-yes`,
  balance: 'family-tab-balance',
  /** R-0113's row in «Historial de pagos» (the set mints its id; it is the newest, so the first). */
  receipt: '^balance-pay-@0.4',
};

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  t: number;
}

/** Element boxes on the screen (points), written by `npm run capture`. */
export const layout = layoutJson as Record<string, Box>;
