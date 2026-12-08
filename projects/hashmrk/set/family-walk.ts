/**
 * Walks the family side of the film set (a parent's phone) and saves each step, settled, at deviceScaleFactor 3 to
 * scratch/family-walk/NN-step.png.
 *
 *   npx tsx projects/hashmrk/set/family-walk.ts            # SET_TRACE=1: log every request and its answer
 *
 * Laura Ramírez (DEMO.parent), Sofía's mother, after the coach film's payment (R-0113): Inicio, the next game's page,
 * «Asistirá» to «Confirmar asistencia» (sent), back on Inicio with the answer, Agenda, Saldo (the Balance tab),
 * «Historial de pagos» and R-0113's receipt. Prints, per step, the clock ms its transition moved for, then any Supabase / site
 * request the fixtures did not answer, any external request blocked and any console error. Exit code 1 if any of
 * those happened or a check failed.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';

import { booksOf, DEMO, owedNow } from './fixtures.ts';
import { lastGame, nextGame, openFamilySet, rsvpOf } from './family.ts';
import { newSetContext, startSetServer, type OpenedSet } from './open.ts';

const OUT = 'scratch/family-walk';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const server = await startSetServer();
const browser = await chromium.launch();
const context = await newSetContext(browser, { deviceScaleFactor: 3 });
const page = await context.newPage();

const her = DEMO.players[DEMO.parent.child]; // Sofía Ramírez
const game = nextGame(); // sáb 17 oct, vs Pumas
const problems: string[] = [];
let n = 0;

async function shot(set: OpenedSet, name: string, moved?: number) {
  const file = `${OUT}/${String(n++).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: file, caret: 'hide' });
  console.log(`${file.padEnd(52)} clock +${String(set.clockMs()).padStart(5)} ms${moved !== undefined ? `   moved ${moved} ms` : ''}`);
}

/** Act, wait for the screen's own testID (its data, not a skeleton), settle, shoot. */
async function step(set: OpenedSet, name: string, act: () => Promise<void>, ready?: string) {
  await act();
  if (ready) await set.waitFor(ready);
  const { movingMs } = await set.settle({ step: 16, quietMs: 400, label: name });
  await shot(set, name, movingMs);
}

const expect = (ok: boolean, what: string) => {
  if (!ok) problems.push(what);
};
const text = (testId: string) => page.getByTestId(testId).first().innerText();
const has = (testId: string) => page.getByTestId(testId).first().isVisible().catch(() => false);

// SET_TRACE=1 logs every Supabase / site request and its answer.
const set = await openFamilySet(page, { trace: process.env.SET_TRACE === '1' });

// 0. Inicio: her card (rate, the ten cells), «Próximos» (Thursday's practice, Saturday's game asking), «Último
//    partido» (28–14 vs Toros, temporada 3–1), «Por hacer» (the RSVP first, October's fee).
await shot(set, 'inicio');
expect((await text('home-rate')).includes('%'), 'the attendance rate shows');
expect((await text('home-next-game')).includes(game.opponent), `the next game row is vs ${game.opponent}`);
expect((await text('home-last-game')).includes(lastGame().opponent), `the last game is vs ${lastGame().opponent}`);
expect(await has('home-todo'), '«Por hacer» has rows');

// 1. The next game's page: Fecha · Hora · Faltan, Detalles (Dónde, Rival, the coach's notes), «Confirmar asistencia»
//    («sin respuesta», the chips Asistirá | No asistirá | Pendiente).
await step(set, 'partido', () => set.tap('home-next-game'), 'event-rsvp');
expect((await text(`rsvp-state-${her.id}`)).length > 0, 'her answer line shows');

// 2. «Asistirá» (the «Sí» of «Confirmar asistencia»): the chip turns on and the line says «✓ Enviada · hoy 18:30» at
//    once (the app's optimistic write: a cut, ≤16 ms; holding the chip down draws no press state), the upsert lands in
//    the fixtures and the refetch agrees.
await step(set, 'rsvp-confirmada', () => set.tap(`rsvp-${her.id}-yes`), `rsvp-state-${her.id}`);
expect(rsvpOf(game.id) === 'yes', 'the RSVP landed in the fixtures');
expect(/enviad/i.test(await text(`rsvp-state-${her.id}`)), 'her answer line says it was sent');

// 3. Back on Inicio: the game row carries her answer, «Por hacer» lost the RSVP.
await step(set, 'inicio-confirmada', () => set.tap('hm-back'), 'home-next-game');
expect(!/sin confirmar/i.test(await text('home-next-game')), 'the game row no longer asks');

// 4. Agenda: her attendance, the days to come, «Resultados».
await step(set, 'agenda', () => set.tap('family-tab-agenda'), 'agenda-next');

// 5. Saldo: «Pendiente $850.00», October «Próximo» (vence 20 oct), «Historial de pagos» with R-0113 on top.
await step(set, 'saldo', () => set.tap('family-tab-balance'), 'balance-hero-amount');
expect((await text('balance-hero-amount')).replace(/\s/g, '').includes('850'), 'Pendiente is $850.00');
expect(!(await has('balance-hero-chip')), 'nothing «Atrasado»');

// 6. «Historial de pagos ›»: the receipts list, by month.
const r0113 = booksOf(her.id).payments.find((p) => p.folio === 'R-0113');
if (!r0113) throw new Error('R-0113 is not on her books');
await step(set, 'historial', () => set.tap('balance-history-title'), `receipt-row-${r0113.id}`);

// 7. One receipt: R-0113.
await step(set, 'recibo', () => set.tap(`receipt-row-${r0113.id}`), 'receipt-sheet');
expect((await text('receipt-amount')).replace(/\s/g, '').includes('850'), 'the receipt is $850.00');

const owed = owedNow(her.id);
console.log(`\nher balance: ${owed.openCents / 100} open, ${owed.overdueCents / 100} late; RSVP ${game.id}: ${rsvpOf(game.id)}`);
console.log(`unanswered requests: ${set.unanswered.length}`);
for (const u of set.unanswered) console.log(`  ${u.method} ${u.url}${u.body ? ` ${u.body.slice(0, 200)}` : ''}`);
console.log(`blocked external requests: ${set.blocked.length}`);
for (const b of set.blocked) console.log(`  ${b}`);
console.log(`console errors: ${set.errors.length}`);
for (const e of set.errors) console.log(`  ${e}`);
if (problems.length) console.log(`checks failed:\n  ${problems.join('\n  ')}`);

await browser.close();
server.close();
process.exit(set.unanswered.length || set.blocked.length || set.errors.length || problems.length ? 1 : 0);
