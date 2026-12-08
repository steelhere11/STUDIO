# HASHMRK film set: «Registrar pago»

The real app (the Expo web export of `apps/native`, react-native-web) running in headless Chromium, signed in as the
head coach of a made-up team, with every Supabase request answered by `fixtures.ts`. Nothing reaches a real backend.

```
npx tsx projects/hashmrk/set/walk.ts     # the whole sequence -> scratch/walk/NN-step.png
```

```ts
const server = await startSetServer();                       // the export on http://127.0.0.1:8790
const context = await newSetContext(browser);                // 393x852, DPR 3, es-MX, America/Mexico_City, dark, touch
const page = await context.newPage();
const set = await openSet(page);                             // settled on the player step
await set.tap('pick-player-91a40000-0000-4000-8000-000000000001', { x: 0.3 });
await set.settle();                                          // or set.run(16) + screenshot per frame
```

`openSet` returns helpers: `run(ms, step=16)` (advance the frozen clock, waiting for the page to go idle after each
slice), `settle()` (advance until 400 ms of clock pass with no pixel change; returns how long it moved), `tap(testId,
{x, y})` (mouse click at a fraction of the element's box), `waitFor(testId)`, plus `unanswered`, `blocked`, `errors`.

## The set

- Clock: `2026-10-14T18:30:00-06:00` (a Wednesday). Installed **and paused** before navigation; only `run` moves it.
- Team «Halcones Flag», competition «Otoño 2026», categories Sub-10 / Sub-12. Coach «Andrés Vega» (head coach, finance
  access, no finance PIN). Monthly fee $850.00 due on the 20th («Cuota de septiembre», «Cuota de octubre»), one
  «Uniforme 2026» $450.00.
- Con adeudo (4): **Sofía Ramírez $1,700.00 «Atrasado»** (September late + October), Mateo Hernández $1,300.00
  (October + uniform), Diego Morales $850.00, Regina Flores $425.00 (half of October paid).
  Al corriente (4): Camila Gutiérrez, Emiliano Torres, Leonardo Jiménez, Valentina Cruz.
- 12 payments already on the books (R-0101..R-0112). The recorded one becomes **R-0113**.
- Edit names, amounts, dates in the `DEMO` block at the top of `fixtures.ts`; every read derives from it.

## Selectors (RN `testID` = `data-testid`; `page.getByTestId(...)`)

| Step | Action | Selector |
|---|---|---|
| Finanzas | the «+» | `finance-plus` |
| «+» open | «Registrar pago» | `nuevo-record-payment` (bloom layer `finance-plus-bloom`, close `finance-plus-close`) |
| Player step | screen | `record-payment-pick`; search `record-payment-search` |
| | a player row | `pick-player-<memberId>`; Sofía = `pick-player-91a40000-0000-4000-8000-000000000001` (rows `…0002`..`…0008` in DATA order) |
| | back | `hm-back` |
| Form | screen / her ficha | `record-payment-form` / `record-payment-ficha` |
| | amount (the `<input>` itself) | `record-payment-amount` |
| | method | `record-payment-method-cash`, `record-payment-method-transfer` |
| | a charge row | `apply-<obligationId>`; Sofía's September = `apply-0b110001-0000-4000-8000-000000000001`, October = `apply-0b110001-0000-4000-8000-000000000002` (or `getByTestId(/^apply-/)` in order: September first) |
| | summary / proof row | `record-payment-summary` / `record-payment-proof` |
| | submit | `record-payment-submit` |
| Receipt | the sheet | `finance-recorded` (body `recorded-sheet`), «Listo» `recorded-done` |

Text selectors work too (`getByText('Sofía Ramírez')`, `getByText('Transferencia')`), but the ids are stable.

## The sequence (what each step looks like; clock ms the transition moves for, at 16 ms frames)

0. **Finanzas** (`openSet` on the way in; `onStage('finance')`): hero «Pendiente $4,275», red bar «Atrasado $850 ·
   Próximo $3,425», Con adeudo 4 / Al corriente 4 / Atrasados 1, «Pagos recientes» with the week chart. Cold load to
   settled: ~1,110 ms of clock.
1. **«+»** (`onStage('bloom')`): page blurs and dims, five squares bloom up from the «+» (Conceptos, Cuotas
   recurrentes, Nuevo gasto, Cargo rápido, Registrar pago), «+» turns into ×. **16–432 ms.**
2. **Player step** (tap `nuevo-record-payment`): «Registrar pago / Elige al jugador», search, «CON ADEUDO · 4» with
   Sofía first (red «Atrasado · Sub-10 · #7», $1,700.00), «AL CORRIENTE · 4». **A cut: 0 ms** (the web stack has no
   push animation). `openSet` returns here at clock +2,526 ms.
3. **Her form** (tap her row at x 0.3): ficha «SOFÍA RAMÍREZ · Sub-10 · #7 · debe $1,700.00», MONTO $0.00, Método
   Efectivo|Transferencia, APLICAR A: «Cuota de septiembre — venció dom 20 sep · Atrasado $850.00», «Cuota de octubre —
   vence mar 20 oct $850.00», Fecha «Hoy, mié 14 oct», grey «Registrar pago». **≤16 ms (a cut).**
4. **Amount**: tap `record-payment-amount` (no visible change: only the caret, hidden in screenshots), then
   `page.keyboard.type` one key at a time. Key 1 draws at once; from key 2 on, a row «Guardar $X como saldo a favor»,
   «Aplicado a cargos $0.00», «Total recibido» and the line «Sobran $X…» appear and their figures roll: **~272 ms per
   key**. While focused the field shows the raw «850»; it shows «$850.00» once blurred. The walk types with 120 ms
   between keys and settles 160 ms after the last.
5. **Tick September** (tap `apply-…0001` at **x 0.25**): check mark, its share «$850.00» underlined, the saldo-a-favor
   row and «Sobran» line go, «Aplicado a cargos» rolls to $850.00, the field blurs to «$850.00», button turns white.
   **256–272 ms.**
6. **Transferencia** (tap `record-payment-method-transfer`): the segment thumb slides, a «Comprobante + Agregar» row
   appears above Fecha (left empty). **208 ms.**
7. **Registrar pago** (tap `record-payment-submit`): the RPC answers, the app goes back to Finanzas and refetches; the
   hero rolls $4,275 → $3,425 («Nadie atrasado», Atrasados 0) while the sheet rises: «RECIBO R-0113 · MIÉ 14 OCT /
   ✓ PAGO REGISTRADO / Sofía Ramírez · Transferencia / $850.00 / Cuota de septiembre $850.00 / Saldo después del pago
   $850.00 / Compartir PDF · Copiar enlace / Listo». **736–752 ms.**
8. **Listo** (tap `recorded-done`): the sheet drops; Finanzas with «$1,275 recibido esta semana» and «Sofía Ramírez —
   hoy · transferencia · R-0113 $850.00» on top of «Pagos recientes». **624–640 ms.**

Other measured: back from the player step to Finanzas 640 ms (the bloom's veil fades out); the search field's focus
and typing in it draw at once.

## Quirks (and what was done)

- **`page.clock.install()` alone lets the fake clock flow with real time** (Date.now drifts ~1 ms per ms). `openSet`
  calls `clock.pauseAt(start)` right after `install`, so time moves only with `runFor`. Without it nothing is
  reproducible.
- **Network lands in real time, between clock slices.** After every slice `run` waits until no request is in flight
  (twice), then round-trips the main thread through `document.fonts.ready`, then checks again. With that, three runs
  gave identical pixels for every step and identical clock stamps. A frame capturer should advance with `set.run(16)`
  (not raw `clock.runFor`) for the same reason.
- **First launch asks `POST /api/auth/clear-cache` on the app's own origin** (the account reset, lib/site-data.web.ts,
  never awaited). The static server answers it with index.html, which the page never reads, so the request never
  finishes and blocks any network-idle wait. `open.ts` routes `/api/*` on the app origin and on the build's
  `EXPO_PUBLIC_WEB_URL` (`http://localhost:8790`) to `fixtures.answerSite` (`clear-cache`, `native/revalidate` → 200).
  Blocking `revalidate` instead logs `ERR_BLOCKED_BY_CLIENT` as a console error.
- **Cold link vs. «Hoja al volver».** Opening `/finance/record-payment` directly puts Inicio under it, so after the
  payment the app goes back to Inicio and no receipt shows (only Finanzas and her charges page host «Pago
  registrado»). Default `via: 'finance'` opens Finanzas and taps «+» → «Registrar pago». `via: 'url'` still works (same
  player-step pixels; ends on Inicio) and its Inicio reads are answered too.
- **Money first.** Ticking a charge with no amount is refused; type the amount, then tick. In between the app shows
  «Guardar $850.00 como saldo a favor» and «Sobran $850.00…» (that is the app, not the set).
- **Tap the left part of a charge row** (x ≈ 0.25). Once ticked, the figure on the right opens the share editor.
- **Caret**: blinks in real time. `page.screenshot` hides it by default (`caret: 'hide'`); keep that for frames.
- **Busy spinner**: the RPC is answered within the same idle wait, so the button's spinner is never on a captured
  frame. To film it, hold the `record_payment_with_allocations` route for a few slices.
- **Night look**: `colorScheme: 'dark'` alone is enough (the kit follows the system when Ajustes says «Automático»);
  `installSession` also pins `flagmanager:app-appearance = night` in localStorage. `installSession(page, {appearance:
  'auto'})` leaves it to `colorScheme`.
- **iPhone chrome**: the kit reads the user agent (Android → Android chrome, anything else → iPhone); the context sets
  an iPhone Safari UA (Chromium's own UA would also read as iPhone).
- **Finance gate**: `finance_pin_flag` must answer `{allowed: true, pinSetAt: null}`, else the gate stays on its
  «could not verify / Reintentar» screen.
- **Selects** arrive without spaces (`select=id,avatar_url,…`): `fixtures.ts` strips spaces before matching.
- **Counts** (`HEAD … Prefer: count=exact`) are answered `content-range: */0`.
- **The hero roll**: for the first frames after «Registrar pago» the Pendiente figure still reads $4,275 while the
  cells already show the new state; it rolls to $3,425 under the rising sheet. That is the app's own animation.
- Unknown Supabase requests are answered `[]` and listed in `set.unanswered` (`unknown: 'fail'` answers 500).
  `walk.ts` exits 1 if any request is unanswered or blocked, or any console error appears. Last run: none.

## Requests the flow makes (all answered by fixtures.ts)

RPCs: `get_layout_page_data_v2`, `finance_pin_flag`, `get_balances_summary` (also scoped: season / category /
concept), `get_member_open_obligations`, `get_finance_week_series`, `get_finance_recent_payments`,
`list_charge_notices`, `get_member_credit`, `get_team_credit`, `record_payment_with_allocations` (idempotent by
`p_client_uuid`; pays the allocations, so every later read shows her $850.00 left and nothing late).
Tables: `teams` (timezone), `team_members` (active players, roster detail, photos, former), `season_roster`,
`practice_group_members`, `emergency_contacts`, `seasons`, `obligation_payments` (recent, by id, by player),
`budget_entries`, `recurring_fees`. Inicio (via `url` only): `events`, `announcements`, `team_document_types`,
`member_documents`, `parent_link_requests`, `parent_invites` (HEAD), `season_fee_config`, `teams`
(required_document_types), `get_setup_checklist_state`, `list_join_requests`, `list_family_notices`.
Site: `POST /api/auth/clear-cache`, `POST /api/native/revalidate`.

## Cost

`openSet` ≈ 9 s of real time; the walk ≈ 30 s. A DPR-3 screenshot (1179×2556) takes ~0.1–0.2 s.

## Family mode (a parent's phone)

```
npx tsx projects/hashmrk/set/family-walk.ts   # -> scratch/family-walk/NN-step.png (SET_TRACE=1 logs every request)
```

```ts
const set = await openFamilySet(page);         // family.ts: settled on the family's Inicio (~616 ms of clock)
await set.tap('home-next-game');               // then rsvp-<memberId>-yes, family-tab-balance, …
```

- Signed in as **Laura Ramírez** (`DEMO.parent`, role `parent`), linked (`parent_player_links`) to **Sofía Ramírez**.
  `session.ts parentUser()`; the coach stays the default everywhere. `prepareSet` (open.ts) is the shared wiring;
  `openSet` and `openFamilySet` navigate on it. family.ts' `answerFamily` answers her session; fixtures.answer is not
  asked for her requests.
- Money: AFTER the coach film — `openFamilySet` records R-0113 through the coach set's RPC (September paid by
  transferencia on 14 oct, saldo después $850.00); October $850.00 vence 20 oct. `{ money: 'before' }`: $1,700.00
  «Atrasado». She has no other payment in DATA, so «Historial de pagos» holds R-0113 alone.
- Calendar (`DEMO.calendar`): Sub-10 «Entrenamiento» mar/jue 17:00 at «Campo 3, Deportivo Norte» all season; games
  vs Lobos 21–14, Águilas 14–20, Coyotes 27–7 (box scores closed, her lines), Toros 28–14 (sáb 10 oct, «estadísticas
  por cerrar», so Inicio shows «temporada 3–1»), **Pumas sáb 17 oct 10:00, Unidad Deportiva Sur, Campo 1** (asks for
  attendance), Lobos sáb 24 oct. Attendance 15 of 17 practices (one «justificada» 22 sep, one «ausente» 1 oct).
- Live: the RSVP upsert (`POST event_rsvps`) lands in the state (`rsvpOf`), stamped at the page's clock.

| Where | Selector |
|---|---|
| Tab bar | `family-tab-home`, `family-tab-agenda`, `family-tab-balance` («Balance» = Saldo), `family-tab-team`, `family-tab-settings`; «+» `family-plus` |
| Inicio | `family-home`; her card `home-player-card` (`home-rate`); next practice `home-next-practice`; next game `home-next-game`; last game `home-last-game`; «Por hacer» `home-todo` |
| Game page | `family-event`; `event-rsvp`; chips `rsvp-<memberId>-yes` / `-no` / `-maybe` (Asistirá / No asistirá / Pendiente); line `rsvp-state-<memberId>`; back `hm-back` |
| Agenda | `family-agenda`; `agenda-next`; `agenda-event-<eventId>`; `agenda-results` |
| Saldo | `family-balance`; hero `balance-hero` (`-amount`, `-fact`, `-how-to-pay`); `balance-topay`; «Historial de pagos ›» `balance-history-title`; row `balance-pay-<paymentId>` |
| Historial de pagos | `family-receipts`; month `receipts-month-2026-10`; row `receipt-row-<paymentId>` (R-0113 = `9a700013-0000-4000-8000-000000000013`) |
| Receipt | sheet `finance-sheet`, body `receipt-sheet`, `receipt-amount`, `receipt-balance-after`, `receipt-share-pdf`, `receipt-link` |

The RSVP is a cut (≤16 ms; holding a chip down draws no press state). Inicio, game page, Agenda, Saldo, Historial,
the receipt, Calendario, Asistencia, Equipo, Ajustes, Tu cuenta, Estado de cuenta, «Cómo pagar», «Por hacer» and the
«+» all open with every request answered; two runs gave identical pixels.
