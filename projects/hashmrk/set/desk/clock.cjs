/**
 * The desk set's server clock (CommonJS: `next dev` and its workers load it through NODE_OPTIONS=--require).
 *
 * The desk pages compute "today" on the server (the week, what is due, what is late), where Playwright's clock does not
 * reach. This shifts the server's Date to the set's moment (FILM_SERVER_NOW, ms since the epoch): `new Date()` and
 * `Date.now()` answer that moment plus the real time elapsed since the process started, so timers and the dev server's
 * own bookkeeping keep flowing while every page sees the same day. Dates built from a value are untouched.
 */
const target = Number(process.env.FILM_SERVER_NOW);
if (Number.isFinite(target) && target > 0 && !globalThis.__filmClock) {
  const Real = Date;
  const offset = target - Real.now();
  class FilmDate extends Real {
    constructor(...args) {
      if (args.length === 0) super(Real.now() + offset);
      else super(...args);
    }
    static now() {
      return Real.now() + offset;
    }
  }
  // Own statics: Next's proxy runs in a sandbox that copies the global's own properties (inherited ones are lost).
  for (const k of ['parse', 'UTC']) Object.defineProperty(FilmDate, k, { value: Real[k], writable: true, configurable: true });
  globalThis.Date = FilmDate;
  globalThis.__filmClock = { target, offset };
}
