/**
 * «Registrar un pago»: the beat sheet (film seconds) and the testIDs the set
 * taps. Transition lengths measured on the set (projects/hashmrk/set/script.md):
 * «+» bloom 0.43 s, player step and form are cuts, each key after the first
 * rolls 0.27 s, the tick 0.27 s, Transferencia 0.21 s, the receipt rises in
 * 0.75 s.
 */
import layoutJson from './layout.json';

export const beats = {
  /** Tap «+» on Finanzas. */
  plus: 2.8,
  /** Tap «Registrar pago» in the bloom: the player step (cut). */
  menuPay: 3.6,
  /** Tap Sofía: her form (cut). */
  row: 4.7,
  /** Tap the amount field (caret only). */
  focus: 5.3,
  /** One per typed key of `amount`. */
  keys: [5.6, 5.9, 6.2],
  amount: ['8', '5', '0'],
  /** Tick «Cuota de septiembre». */
  september: 7.0,
  /** Pick «Transferencia». */
  transfer: 7.65,
  /** «Registrar pago»: back to Finanzas, the receipt rises. */
  submit: 8.9,
  /** From the press to the app's own success accent (the app plays it as the RPC answers). */
  payLatency: 0.06,
  /** «Listo» on the receipt: the sheet drops (0.63 s) onto Finanzas, «Nadie atrasado», her payment on top. */
  done: 11.7,
  /** Round 3: the answer's macro holds a little longer before black (was 15.2 / 15.8). */
  black: 15.4,
  card: 15.95,
  end: 18.5,
};

/** The phone screen the film is shot on (iPhone-sized, 393 × 852 pt at 3×), shared by the HASHMRK films. */
export const SCREEN = { width: 393, height: 852, scale: 3, radius: 54, bezel: 9, thickness: 44 };
/**
 * Where `npm run capture -- --film hashmrk/pago` writes the UI frames. In git
 * (17 MB), beside the layout it writes: a fresh clone can preview, edit and
 * render the film without building the product (owner's ask, 2026-12-06: edit
 * the films in the studio on their own machine). Only a new capture needs
 * flag-manager.
 */
export const UI_DIR = 'projects/hashmrk/films/pago/ui';

/** Sofía Ramírez on the set (projects/hashmrk/set/fixtures.ts DEMO.players[0]); kept literal so the film stays browser-safe. */
const SOFIA = '91a40000-0000-4000-8000-000000000001';

export const targets = {
  plus: 'finance-plus',
  menuPay: 'nuevo-record-payment',
  row: `pick-player-${SOFIA}@0.3`,
  amount: 'record-payment-amount',
  september: 'apply-0b110001-0000-4000-8000-000000000001@0.25',
  transfer: 'record-payment-method-transfer',
  submit: 'record-payment-submit',
  done: 'recorded-done',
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

/** A point inside a box: fx, fy are fractions of its width and height. */
export function at(name: string, fx = 0.5, fy = 0.5, fallback = { x: 196, y: 426 }): { x: number; y: number } {
  const b = layout[name];
  return b ? { x: b.x + b.w * fx, y: b.y + b.h * fy } : fallback;
}
