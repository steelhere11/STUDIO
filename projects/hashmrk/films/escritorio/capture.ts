/**
 * How «Escritorio» is filmed: the desk set (../../set/desk) opens Inicio as the demo team's head coach on a laptop
 * screen, clock frozen; tools/capture.ts then steps the clock and performs the film's cues. A cue's target is a CSS
 * selector (`tap` clicks its centre; `hover` moves the pointer there).
 */
import type { Browser, Page } from 'playwright';

import type { Cue, Film } from '../../../../core/film';
import type { CaptureScript, CaptureSession, Rect } from '../../../../tools/capture';
import { HOME_PATH, newDeskContext, openDesk, startDesk } from '../../set/desk/open';

/** Elements whose boxes the film aims at (screen points). */
const PROBES: Record<string, (p: Page) => ReturnType<Page['locator']>> = {
  head: (p) => p.locator('main h1').first(),
  cobranza: (p) => p.locator('[data-part="cobranza"]').first(),
  semana: (p) => p.locator('[data-part="semana"]').first(),
  categorias: (p) => p.locator('[data-part="categorias"]').first(),
  asistencia: (p) => p.locator('[data-part="asistencia"]').first(),
  sidebar: (p) => p.locator('[data-sidebar="sidebar"]').first(),
  rate: (p) => p.locator('[data-part="cobranza"]').getByText('%', { exact: false }).first(),
};

const script: CaptureScript = {
  async open(browser: Browser, film: Film): Promise<CaptureSession> {
    const servers = await startDesk({ warm: [HOME_PATH] });
    const context = await newDeskContext(browser, { deviceScaleFactor: film.screen.scale });
    const page = await context.newPage();
    const set = await openDesk(page, { webOrigin: servers.web.origin, stubOrigin: servers.stub.origin, path: HOME_PATH });
    await page.mouse.move(film.screen.width - 4, film.screen.height - 4);

    return {
      page,
      advance: (ms) => set.run(ms, 16),
      async perform(cue: Cue) {
        if (cue.kind === 'key' && cue.target) return void (await page.keyboard.press(cue.target));
        if (cue.kind === 'tap' && cue.target) {
          const box = await page.locator(cue.target).first().boundingBox();
          if (!box) throw new Error(`cue ${cue.label ?? cue.target}: nothing at ${cue.target}`);
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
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
        const refused = servers.stub.refused();
        if (refused.length) console.warn(`  refused: ${refused.map((r) => `${r.method} ${r.path}`).join(' | ')}`);
        if (set.blocked.length) console.warn(`  blocked: ${set.blocked.join(' | ')}`);
        if (set.errors.length) console.warn(`  page errors: ${set.errors.join(' | ')}`);
        await context.close();
        await servers.close();
      },
    };
  },
};

export default script;
