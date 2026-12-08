/**
 * How «La familia» is filmed on the HASHMRK set: open the family's Inicio (projects/hashmrk/set/family.ts, signed in
 * as Sofía's mother after the coach film's R-0113), then let tools/capture.ts step the clock and perform the cues. A
 * cue's target is a testID, optionally `@x` (where across the element to tap, 0–1).
 */
import type { Browser, Locator, Page } from 'playwright';

import type { Cue, Film } from '../../../../core/film';
import type { CaptureScript, CaptureSession, Rect } from '../../../../tools/capture';
import { openFamilySet } from '../../set/family';
import { DEFAULT_ROOT, newSetContext, startSetServer } from '../../set/open';
import { targets } from './beats';

/** A target's testID: `^prefix` means the first element whose testID starts with it (an id the set mints). */
const id = (t: string): string | RegExp => {
  const raw = t.split('@')[0];
  return raw.startsWith('^') ? new RegExp(raw) : raw;
};

/** Elements whose boxes the film aims at (screen points). */
const PROBES: Record<string, (page: Page) => Locator> = {
  card: (p) => p.getByTestId('home-player-card').first(),
  upcoming: (p) => p.getByTestId('home-upcoming').first(),
  game: (p) => p.getByTestId(id(targets.game)).first(),
  rsvp: (p) => p.getByTestId('event-rsvp').first(),
  yes: (p) => p.getByTestId(id(targets.yes)).first(),
  facts: (p) => p.getByTestId('event-strip').first(),
  balance: (p) => p.getByTestId('family-balance').first(),
  hero: (p) => p.getByTestId('balance-hero').first(),
  topay: (p) => p.getByTestId('balance-topay').first(),
  history: (p) => p.getByTestId('balance-history').first(),
  pay: (p) => p.getByTestId(id(targets.receipt)).first(),
  sheet: (p) => p.getByTestId('receipt-sheet').first(),
  amount: (p) => p.getByTestId('receipt-amount').first(),
  after: (p) => p.getByTestId('receipt-balance-after').first(),
};

const script: CaptureScript = {
  async open(browser: Browser, film: Film): Promise<CaptureSession> {
    const server = await startSetServer(DEFAULT_ROOT);
    const context = await newSetContext(browser, { deviceScaleFactor: film.screen.scale });
    const page = await context.newPage();
    const set = await openFamilySet(page);

    return {
      page,
      advance: (ms) => set.run(ms, 16),
      async perform(cue: Cue) {
        if (cue.kind === 'key' && cue.target) {
          await page.keyboard.press(cue.target);
          return;
        }
        if (cue.kind === 'tap' && cue.target) {
          const x = cue.target.split('@')[1];
          await set.tap(id(cue.target) as string, x ? { x: Number(x) } : undefined);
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
