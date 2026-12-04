/**
 * How «Registrar un pago» is filmed on the HASHMRK set: open Finanzas with the
 * demo team, then let tools/capture.ts step the clock and perform the film's
 * cues. A cue's target is a testID, optionally `@x` (where across the element
 * to tap, 0–1).
 */
import type { Browser } from 'playwright';

import type { Cue, Film } from '../../../../core/film';
import type { CaptureScript, CaptureSession, Rect } from '../../../../tools/capture';
import { DEMO } from '../../set/fixtures';
import { DEFAULT_ROOT, newSetContext, openSet, startSetServer } from '../../set/open';

const her = DEMO.players[0];

/** Elements whose boxes the film aims at (screen points). */
const PROBES: Record<string, (page: import('playwright').Page) => import('playwright').Locator> = {
  late: (p) => p.getByText(/^Atrasado/).first(),
  hero: (p) => p.getByTestId('finance-hero-amount').first(),
  plus: (p) => p.getByTestId('finance-plus').first(),
  menuPay: (p) => p.getByTestId('nuevo-record-payment').first(),
  row: (p) => p.getByTestId(`pick-player-${her.id}`).first(),
  amount: (p) => p.getByTestId('record-payment-amount').first(),
  september: (p) => p.getByTestId(/^apply-/).first(),
  transfer: (p) => p.getByTestId('record-payment-method-transfer').first(),
  submit: (p) => p.getByTestId('record-payment-submit').first(),
  receipt: (p) => p.getByTestId('finance-recorded').first(),
  /** The receipt's body (from «Sofía Ramírez» to «Listo»). */
  rcpt: (p) => p.getByTestId('recorded-sheet').first(),
  done: (p) => p.getByTestId('recorded-done').first(),
  /** After the payment: «✓ Nadie atrasado» under the hero, the cells, her payment on top of «Pagos recientes». */
  clear: (p) => p.getByTestId('finance-hero-clear').first(),
  heroCard: (p) => p.getByTestId('finance-hero').first(),
  cells: (p) => p.getByTestId('finance-hero-cells').first(),
  recent: (p) => p.getByTestId(/^recent-payment-/).first(),
  chart: (p) => p.getByTestId('finance-week-chart').first(),
};

const script: CaptureScript = {
  async open(browser: Browser, film: Film): Promise<CaptureSession> {
    const server = await startSetServer(DEFAULT_ROOT);
    const context = await newSetContext(browser, { deviceScaleFactor: film.screen.scale });
    const page = await context.newPage();
    const set = await openSet(page, { stopAt: 'finance' });

    return {
      page,
      advance: (ms) => set.run(ms, 16),
      async perform(cue: Cue) {
        if (cue.kind === 'key' && cue.target) {
          await page.keyboard.press(cue.target);
          return;
        }
        if (cue.kind === 'tap' && cue.target) {
          const [id, x] = cue.target.split('@');
          await set.tap(id, x ? { x: Number(x) } : undefined);
        }
      },
      async probe() {
        const out: Record<string, Rect | null> = {};
        for (const [k, loc] of Object.entries(PROBES)) {
          const l = loc(page);
          const box = (await l.isVisible().catch(() => false)) ? await l.boundingBox().catch(() => null) : null;
          out[k] = box ? { x: box.x, y: box.y, w: box.width, h: box.height } : null;
        }
        return out;
      },
      shoot: () => page.screenshot({ caret: 'hide' }),
      async close() {
        if (set.unanswered.length) console.warn(`  unanswered: ${set.unanswered.map((u) => `${u.method} ${u.url}`).join(' | ')}`);
        if (set.errors.length) console.warn(`  page errors: ${set.errors.join(' | ')}`);
        await context.close();
        server.close();
      },
    };
  },
};

export default script;
