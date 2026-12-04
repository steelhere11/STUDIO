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
  black: 15.2,
  card: 15.8,
  end: 18.5,
};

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
