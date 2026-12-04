/**
 * Walks the whole «Registrar pago» sequence on the film set and saves each step
 * at deviceScaleFactor 3 to scratch/walk/NN-step.png.
 *
 *   npx tsx projects/hashmrk/set/walk.ts
 *
 * Prints, per step, the clock ms its transition moved for (settle), then any
 * Supabase request the fixtures did not answer, any external request blocked,
 * and any console error. Exit code 1 if any of those happened or a check failed.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';

import { DEMO, owedNow } from './fixtures.ts';
import { newSetContext, openSet, startSetServer, type OpenedSet } from './open.ts';

const OUT = 'scratch/walk';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const server = await startSetServer();
const browser = await chromium.launch();
const context = await newSetContext(browser, { deviceScaleFactor: 3 });
const page = await context.newPage();

const her = DEMO.players[0]; // Sofía Ramírez: September late, October open
const problems: string[] = [];
let n = 0;

async function shot(set: OpenedSet, name: string, moved?: number) {
  const file = `${OUT}/${String(n++).padStart(2, '0')}-${name}.png`;
  await page.screenshot({ path: file, caret: 'hide' });
  console.log(`${file.padEnd(52)} clock +${String(set.clockMs()).padStart(5)} ms${moved !== undefined ? `   moved ${moved} ms` : ''}`);
}

async function step(set: OpenedSet, name: string, act: () => Promise<void>) {
  await act();
  const { movingMs } = await set.settle({ step: 16, quietMs: 400, label: name });
  await shot(set, name, movingMs);
}

const expect = (ok: boolean, what: string) => {
  if (!ok) problems.push(what);
};
const text = (testId: string) => page.getByTestId(testId).first().innerText();

const set = await openSet(page, {
  onStage: async (stage, s) => shot(s, stage === 'finance' ? 'finanzas' : 'plus-open'),
});

// 1. The player step: «Con adeudo» (she is first, «Atrasado»), then «Al corriente».
await shot(set, 'player-step');
expect((await text(`pick-player-${her.id}`)).includes('Atrasado'), 'her row says «Atrasado»');

// 2. Her payment form: the ficha, the amount, her open charges.
await step(set, 'payment-form', () => set.tap(`pick-player-${her.id}`, { x: 0.3 }));
expect(await page.getByTestId('record-payment-ficha').isVisible(), 'the ficha shows');

// 3. The amount, typed: focus the field, then one key at a time.
await set.tap('record-payment-amount');
await set.run(160);
for (const key of '850') {
  await page.keyboard.type(key);
  await set.run(120);
}
const { movingMs: typedMs } = await set.settle({ step: 16, quietMs: 400, label: 'amount' });
await shot(set, 'amount-typed', typedMs);

// 4. Tick the charge it pays: her oldest open charge (September, late). Tapping the row's left part ticks it
//    (the share figure on the right, once ticked, opens its editor instead).
const charges = await page.getByTestId(/^apply-/).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid') ?? ''));
await step(set, 'charge-ticked', () => set.tap(charges[0], { x: 0.25 }));

// 5. The method: Transferencia (the date stays «Hoy»).
await step(set, 'method-transfer', () => set.tap('record-payment-method-transfer'));

// 6. «Registrar pago»: the RPC answers with the new payment, the app goes back to Finanzas, which refetches and
//    raises «Pago registrado» (the receipt).
const before = owedNow(her.id);
await step(set, 'payment-recorded', () => set.tap('record-payment-submit'));
const after = owedNow(her.id);
expect(await page.getByTestId('recorded-sheet').isVisible(), 'the receipt sheet is up');
expect(before.openCents - after.openCents === 85_000 && after.overdueCents === 0, 'her debt went down by $850 and is no longer late');

// 7. «Listo»: Finanzas, her payment on top of «Pagos recientes».
await step(set, 'finanzas-after', () => set.tap('recorded-done'));

console.log(`\nher balance: before ${before.openCents / 100} (late ${before.overdueCents / 100}) -> after ${after.openCents / 100} (late ${after.overdueCents / 100})`);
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
