/**
 * The receipt the family gets, and the fake Supabase that answers the web app's server for it.
 *
 * The public receipt page (flag-manager apps/web/src/app/receipts/[token]/page.tsx) reads its data on the SERVER,
 * on a service-role client (lib/queries/receipts.ts): Playwright cannot route those requests, so stub.ts answers them
 * over HTTP with `answerReceipt` below. Nothing here is real: the receipt is the one «Registrar un pago» records on
 * the native set, derived from ../fixtures.ts (DEMO): resetFixtures(), then the same record_payment RPC the coach's tap
 * sends (Sofía Ramírez, $850.00 by Transferencia on her oldest charge, «Cuota de septiembre», today = DEMO.today), so
 * the folio (R-0113), the share token, the ids, the amounts and the balance are the ones the film shows.
 *
 * Shapes:
 * - get_public_receipt: the jsonb of mig 479 (allocation_reversals.sql, «the 393 body plus the filter»), allocations'
 *   `label` = obligation_payment_allocations.label_snapshot (mig 300, receipt_line_label).
 * - receipts.header_snapshot: mig 476 (the trigger's jsonb_build_object).
 * - The balance figures: mig 226/230 (before/after, split overdue / due today / upcoming against balance_as_of).
 */
import { answer, DEMO, resetFixtures } from '../fixtures.ts';

// =============================================================================
// The receipt (derived from the native set's DATA)
// =============================================================================

type Obligation = { id: string; memberId: string; description: string; itemName: string; outstandingCents: number; dueDate: string };
type PaymentRow = {
  id: string;
  amount_cents: number;
  payment_date: string;
  payment_method: string;
  created_at: string;
  balance_after_cents: number;
  receipts: { id: string; reference_number: string; share_token: string; status: string }[];
  obligation_payment_allocations: {
    obligation_id: string;
    amount_cents: number;
    player_obligations: {
      description: string;
      amount_cents: number;
      paid_cents: number;
      period_start: string | null;
      due_date: string;
      obligation_items: { name: string; system_kind: string | null; recurring_fee_id: string | null };
    } | null;
  }[];
};

/** The native set's fake Supabase, asked in-process (the same answers the phone gets). */
function ask<T>(method: string, path: string, body?: unknown): T {
  const a = answer({ method, url: new URL(path, 'https://filmset.supabase.co'), body: body ?? null, headers: { accept: 'application/json' } });
  if (!a || a.status >= 400) throw new Error(`receipt fixtures: the native set did not answer ${method} ${path}`);
  return a.json as T;
}

/** Her open charges split by due status against `today` (mig 230's buckets). */
function buckets(memberId: string) {
  const open = ask<{ obligations: Obligation[] }>('POST', '/rest/v1/rpc/get_member_open_obligations', { p_member_id: memberId })
    .obligations.filter((o) => o.memberId === memberId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const sum = (f: (o: Obligation) => boolean) => open.filter(f).reduce((s, o) => s + o.outstandingCents, 0);
  return {
    open,
    total: sum(() => true),
    overdue: sum((o) => o.dueDate < DEMO.today),
    dueToday: sum((o) => o.dueDate === DEMO.today),
    upcoming: sum((o) => o.dueDate > DEMO.today),
  };
}

/** What the film records: who, how much, how, on which charges. Edit here (or DEMO in ../fixtures.ts). */
export const RECORDED = {
  /** Index into DEMO.players: Sofía Ramírez (Sub-10, #7). */
  player: 0,
  amountCents: 85_000,
  method: 'transfer' as const,
  /** How many of her open charges, oldest first, the payment covers in full: September («Atrasado»). */
  charges: 1,
};

export type ReceiptScene = ReturnType<typeof buildScene>;

function buildScene() {
  resetFixtures();
  const player = DEMO.players[RECORDED.player];
  const before = buckets(player.id);
  const paid = before.open.slice(0, RECORDED.charges);
  const paymentId = ask<string>('POST', '/rest/v1/rpc/record_payment_with_allocations', {
    p_player_member_id: player.id,
    p_amount_cents: RECORDED.amountCents,
    p_payment_date: DEMO.today,
    p_payment_method: RECORDED.method,
    p_allocations: paid.map((o) => ({ obligation_id: o.id, amount_cents: o.outstandingCents })),
    p_client_uuid: 'f11a0000-0000-4000-8000-000000000113',
  });
  const after = buckets(player.id);
  const row = ask<PaymentRow[]>('GET', `/rest/v1/obligation_payments?select=*&player_member_id=eq.${player.id}`).find((p) => p.id === paymentId);
  if (!row) throw new Error('receipt fixtures: the recorded payment is not on the native set');
  const receipt = row.receipts[0];
  // Put the native set back as it starts: this module only reads it.
  resetFixtures();

  const team = { id: DEMO.team.id, name: DEMO.team.name, logo_url: null as string | null, currency: 'MXN' as const, default_locale: 'es' as const };
  // The receipt row is inserted in the same transaction, right after the payment.
  const createdAt = row.created_at;
  // A share link lives a year (receipts.share_token_expires_at).
  const expiresAt = new Date(Date.parse(createdAt) + 365 * 86_400_000).toISOString();

  /** get_public_receipt(p_token), mig 479. */
  const publicReceipt = {
    team,
    receipt: {
      id: receipt.id,
      reference_number: receipt.reference_number,
      status: 'confirmed',
      created_at: createdAt,
      share_token_expires_at: expiresAt,
    },
    payment: {
      amount_cents: row.amount_cents,
      payment_date: row.payment_date,
      payment_method: row.payment_method,
      type: 'payment',
      voided_at: null,
      recorded_by_name: DEMO.coach.name,
      balance_before_cents: before.total,
      balance_after_cents: after.total,
      overdue_before_cents: before.overdue,
      overdue_after_cents: after.overdue,
      due_today_before_cents: before.dueToday,
      due_today_after_cents: after.dueToday,
      upcoming_before_cents: before.upcoming,
      upcoming_after_cents: after.upcoming,
      balance_as_of: DEMO.today,
    },
    player: { display_name: player.name },
    allocations: row.obligation_payment_allocations.map((a) => ({
      obligation_id: a.obligation_id,
      description: a.player_obligations?.description ?? null,
      amount_cents: a.amount_cents,
      // mig 300: receipt_line_label(obligation) frozen on the line.
      label: {
        system_kind: a.player_obligations?.obligation_items.system_kind ?? null,
        recurring_fee_id: a.player_obligations?.obligation_items.recurring_fee_id ?? null,
        fee_name: null,
        fee_frequency: null,
        period_start: a.player_obligations?.period_start ?? null,
        description: a.player_obligations?.description ?? null,
        item_name: a.player_obligations?.obligation_items.name ?? null,
        quantity: 1,
        unit_amount_cents: null,
      },
    })),
  };

  /** receipts.header_snapshot, mig 476 (the trigger at issue). */
  const headerSnapshot = {
    team_name: team.name,
    logo_url: team.logo_url,
    contact_name: DEMO.coach.name,
    contact_email: DEMO.coach.email,
    contact_whatsapp: null,
    footer_note: null,
    source: 'issue',
    frozen_at: createdAt,
  };

  /** mig 327's columns of the payment (withCreditColumns): nothing kept as credit or set aside. */
  const creditColumns = { credit_cents: 0, set_aside_cents: 0, set_aside_snapshot: null, credit_after_cents: null };

  return {
    token: receipt.share_token,
    receiptId: receipt.id,
    paymentId: row.id,
    teamId: team.id,
    timeZone: DEMO.timeZone,
    player,
    category: DEMO.categories[player.cat].name,
    publicReceipt,
    headerSnapshot,
    creditColumns,
  };
}

export const SCENE = buildScene();

// =============================================================================
// The fake Supabase (PostgREST, as the web server's supabase-js asks it)
// =============================================================================

export type StubRequest = { method: string; url: URL; body: unknown; headers: Record<string, string | string[] | undefined> };
export type StubAnswer = { status: number; json: unknown; headers?: Record<string, string> };

const ok = (json: unknown): StubAnswer => ({ status: 200, json });
const eq = (url: URL, col: string) => url.searchParams.get(col)?.replace(/^eq\./, '') ?? null;

/** `.single()` asks for one object (Accept: application/vnd.pgrst.object+json); `.maybeSingle()` on a GET asks rows. */
function rows(req: StubRequest, list: unknown[]): StubAnswer {
  const accept = String(req.headers.accept ?? '');
  if (accept.includes('vnd.pgrst.object')) {
    return list.length === 1
      ? ok(list[0])
      : { status: 406, json: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${list.length} rows`, hint: null } };
  }
  return ok(list);
}

/**
 * One request to the fake Supabase. null: not on the set (stub.ts logs it and refuses it).
 * Every request the page makes (measured, see stub.ts's log) is listed here; nothing else is answered.
 */
export function answerReceipt(req: StubRequest): StubAnswer | null {
  const { url, method } = req;
  const path = url.pathname;
  const select = (url.searchParams.get('select') ?? '').replace(/\s+/g, '');

  if (path.startsWith('/rest/v1/rpc/') && method === 'POST') {
    const fn = path.slice('/rest/v1/rpc/'.length);
    const args = (req.body ?? {}) as Record<string, unknown>;
    switch (fn) {
      // An unknown, expired or superseded token: the RPC returns NULL (the page then shows its dead-link scene).
      case 'get_public_receipt':
        return ok(args.p_token === SCENE.token ? SCENE.publicReceipt : null);
      // The page's after() audit log of the view (fire-and-forget).
      case 'log_receipt_view':
        return { status: 204, json: null };
      default:
        return null;
    }
  }

  if (path.startsWith('/rest/v1/') && (method === 'GET' || method === 'HEAD')) {
    const table = path.slice('/rest/v1/'.length);
    switch (table) {
      case 'receipts': {
        if (eq(url, 'id') !== SCENE.receiptId) return rows(req, []);
        // withFrozenHeader (mig 476)
        if (select === 'header_snapshot') return rows(req, [{ header_snapshot: SCENE.headerSnapshot }]);
        // withCreditColumns (mig 327): payment:obligation_payments!payment_id(credit_cents,set_aside_cents,...)
        if (select.startsWith('payment:obligation_payments')) return rows(req, [{ payment: SCENE.creditColumns }]);
        return null;
      }
      // getTeamTimezone (teams.timezone, mig 223)
      case 'teams':
        if (select === 'timezone' && eq(url, 'id') === SCENE.teamId) return rows(req, [{ timezone: SCENE.timeZone }]);
        return null;
      default:
        return null;
    }
  }
  return null;
}
