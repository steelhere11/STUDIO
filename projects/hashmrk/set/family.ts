/**
 * The family side of the film set: the same made-up team, seen from a parent's phone.
 *
 * Laura Ramírez (DEMO.parent) is a parent seat of «Halcones Flag», linked to her daughter Sofía Ramírez
 * (DEMO.players[0], Sub-10, #7). `answerFamily(request)` is the fake Supabase for HER session: the team gate says
 * «parent», the link says Sofía, and the family screens (Inicio, Agenda, the event page, Saldo, Historial de pagos,
 * the receipt) read the calendar in DEMO.calendar and Sofía's money from fixtures.ts' live books. The coach set is
 * untouched: fixtures.answer still answers the coach, and nothing here runs unless `openFamilySet` opens the set.
 *
 * The money is AFTER the coach film's payment: `openFamilySet` records R-0113 (Sofía, $850.00 by Transferencia on
 * September, today) through the coach set's own RPC, so September is paid and October ($850.00, due 2026-10-20) is
 * «Próximo». One write is live: an RSVP (`event_rsvps` upsert) lands in the state and every later read shows it.
 *
 *   const set = await openFamilySet(page);                  // settled on the family's Inicio
 *   await set.tap('home-next-game');                         // the next game's page
 *   await set.tap(`rsvp-${DEMO.players[0].id}-yes`);         // «Sí»
 */
import type { Page } from 'playwright';

import { answer, answerSite, booksOf, DEMO, type Charge, type FixtureAnswer, type FixtureRequest, type Payment } from './fixtures.ts';
import { DEFAULT_PORT, fontsReady, isOnScreen, prepareSet, type OpenedSet, type PrepareSetOptions } from './open.ts';
import * as sessionModule from './session.ts';

// =============================================================================
// Who, and the rows the family reads (derived from DEMO)
// =============================================================================

const id = (block: string, n: number) => `${block}-0000-4000-8000-${String(n).padStart(12, '0')}`;

const PARENT = DEMO.parent;
const CHILD = DEMO.players[DEMO.parent.child];
const ZONE_OFFSET = '-06:00'; // Mexico City, no DST since 2022.

/** The coach film's payment, as the receipt set records it (receipt/fixtures.ts RECORDED): same key, same folio. */
const COACH_PAYMENT = {
  amountCents: 85_000,
  method: 'transfer' as const,
  clientUuid: 'f11a0000-0000-4000-8000-000000000113',
};

/** A team day + time («2026-10-17», «10:00») as PostgREST prints a timestamptz (UTC, «+00:00»). */
function instant(day: string, time: string, plusMinutes = 0): string {
  const at = new Date(Date.parse(`${day}T${time}:00${ZONE_OFFSET}`) + plusMinutes * 60_000);
  return at.toISOString().replace('.000Z', '+00:00');
}

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

type Row = Record<string, unknown>;

function eventRow(e: {
  id: string;
  type: 'practice' | 'game';
  title: string;
  day: string;
  time: string;
  minutes: number;
  cat: number;
  location: string;
  opponent?: string;
  us?: number;
  them?: number;
  notes?: string;
  finalized?: boolean;
}): Row {
  const start = instant(e.day, e.time);
  const played = e.us !== undefined && e.them !== undefined;
  return {
    id: e.id,
    team_id: DEMO.team.id,
    title: e.title,
    type: e.type,
    scope: 'category',
    start_time: start,
    end_time: instant(e.day, e.time, e.minutes),
    location: e.location,
    location_address: null,
    location_lat: null,
    location_lng: null,
    location_url: null,
    opponent: e.opponent ?? null,
    description: e.notes ?? null,
    cancelled_at: null,
    cancellation_reason: null,
    season_id: DEMO.season.id,
    season_category_id: DEMO.categories[e.cat].id,
    practice_group_id: null,
    result_outcome: played ? (e.us! > e.them! ? 'win' : e.us! < e.them! ? 'loss' : 'tie') : null,
    result_score_us: played ? e.us : null,
    result_score_them: played ? e.them : null,
    result_forfeit: false,
    stats_finalized_at: e.finalized ? instant(addDays(e.day, 2), '20:00') : null,
    uniform_id: null,
    approval_status: 'approved',
    is_generated: e.type === 'practice',
    attendance_closed_at: null,
    created_at: `${DEMO.season.startDate}T15:00:00+00:00`,
    updated_at: `${DEMO.season.startDate}T15:00:00+00:00`,
  };
}

/** The team calendar: every practice of the season (each category's weekdays) and every game, by start. */
function buildEvents(): Row[] {
  const rows: Row[] = [];
  let n = 0;
  for (const p of DEMO.calendar.practices) {
    for (let day = DEMO.season.startDate; day <= DEMO.season.endDate; day = addDays(day, 1)) {
      if (!p.days.includes(weekday(day))) continue;
      rows.push(eventRow({ id: id('e7e00000', ++n), type: 'practice', title: p.title, day, time: p.time, minutes: p.minutes, cat: p.cat, location: p.location }));
    }
  }
  DEMO.calendar.games.forEach((g, i) =>
    rows.push(
      eventRow({
        id: id('6a3e0000', i + 1),
        type: 'game',
        title: `Partido vs ${g.opponent}`,
        day: g.date,
        time: g.time,
        minutes: g.minutes,
        cat: g.cat,
        location: g.location,
        opponent: g.opponent,
        us: g.us,
        them: g.them,
        notes: g.notes,
        finalized: !!g.line,
      }),
    ),
  );
  return rows.sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)) || String(a.id).localeCompare(String(b.id)));
}

export const EVENTS = buildEvents();

/** The team day of an event row. */
const teamDayOf = (e: Row) => new Date(Date.parse(String(e.start_time)) - 6 * 3_600_000).toISOString().slice(0, 10);
const childCat = DEMO.categories[CHILD.cat].id;
const childEvents = () => EVENTS.filter((e) => e.season_category_id === childCat);

/** game_stat_lines (mig 245): the child's own line of each game whose box score is closed. */
function statLines(): Row[] {
  return DEMO.calendar.games.flatMap((g, i) => {
    if (!g.line) return [];
    const l = g.line;
    return [
      {
        id: id('57a70000', i + 1),
        event_id: id('6a3e0000', i + 1),
        team_member_id: CHILD.id,
        pass_completions: 0,
        pass_attempts: 0,
        pass_yards: 0,
        pass_tds: 0,
        rush_carries: l.rushCarries ?? 0,
        rush_yards: l.rushYards ?? 0,
        rush_tds: l.rushTds ?? 0,
        receptions: l.receptions ?? 0,
        rec_yards: l.recYards ?? 0,
        rec_tds: l.recTds ?? 0,
        tackles: l.tackles ?? 0,
        sacks: l.sacks ?? 0,
        def_interceptions: l.defInterceptions ?? 0,
        def_tds: 0,
      },
    ];
  });
}

/** The child's next game (the first one still to come): the one the film answers. */
export function nextGame(): { id: string; day: string; opponent: string } {
  const e = childEvents().find((x) => x.type === 'game' && teamDayOf(x) >= DEMO.today);
  if (!e) throw new Error('family: no game to come in DEMO.calendar');
  return { id: String(e.id), day: teamDayOf(e), opponent: String(e.opponent) };
}

/** The child's last played game. */
export function lastGame(): { id: string; day: string; opponent: string } {
  const e = [...childEvents()].reverse().find((x) => x.type === 'game' && x.result_score_us !== null && teamDayOf(x) < DEMO.today);
  if (!e) throw new Error('family: no played game in DEMO.calendar');
  return { id: String(e.id), day: teamDayOf(e), opponent: String(e.opponent) };
}

/**
 * get_family_attendance_matrix (mig 299/504): every counted event of the child's (her category, not cancelled,
 * started before today's team day) with her mark. Practices: present unless DEMO.calendar.absences says otherwise;
 * played games: present.
 */
function attendanceMatrix(startAfter: string | null): Row[] {
  const cutoff = `${DEMO.today}T00:00:00${ZONE_OFFSET}`;
  return childEvents()
    .filter((e) => Date.parse(String(e.start_time)) < Date.parse(cutoff))
    .filter((e) => !startAfter || Date.parse(String(e.start_time)) >= Date.parse(startAfter))
    .filter((e) => Date.parse(String(e.start_time)) >= Date.parse(`${CHILD.joined}T15:00:00Z`))
    .map((e) => ({
      event_id: e.id,
      event_type: e.type,
      start_time: e.start_time,
      event_recorded: true,
      team_member_id: CHILD.id,
      status: e.type === 'practice' ? (DEMO.calendar.absences[teamDayOf(e)] ?? 'present') : 'present',
      arrival: null,
    }));
}

// ---- the family's own rows

const parentSeat = {
  id: PARENT.memberId,
  team_id: DEMO.team.id,
  user_id: PARENT.userId,
  display_name: PARENT.name,
  nickname: null,
  role: 'parent',
  status: 'active',
  gender: 'female',
  birth_date: null,
  avatar_url: null,
  invite_email: null,
  member_id: null,
  joined_on: PARENT.since.slice(0, 10),
  joined_at: PARENT.since,
  participation_status: 'participating',
  removed_at: null,
  users: { full_name: PARENT.name, avatar_url: null },
};

const childSeat = {
  id: CHILD.id,
  team_id: DEMO.team.id,
  user_id: null,
  display_name: CHILD.name,
  nickname: null,
  role: 'player',
  status: 'active',
  gender: CHILD.gender,
  birth_date: CHILD.birth,
  avatar_url: null,
  invite_email: null,
  member_id: null,
  joined_on: CHILD.joined,
  joined_at: `${CHILD.joined}T15:00:00Z`,
  participation_status: 'participating',
  removed_at: null,
  users: null,
};

const link = {
  id: id('11e40000', 1),
  parent_member_id: PARENT.memberId,
  player_member_id: CHILD.id,
  created_at: PARENT.since,
  created_by: DEMO.coach.userId,
};

function seasonRows(): Row[] {
  const cats = DEMO.categories.map((c) => ({
    id: c.id,
    name: c.name,
    is_active: true,
    sort_order: c.sortOrder,
    sport_type: 'flag_football',
    gender: null,
    min_age: null,
    max_age: null,
  }));
  return [
    {
      id: DEMO.season.id,
      team_id: DEMO.team.id,
      name: DEMO.season.name,
      kind: 'season',
      start_date: DEMO.season.startDate,
      end_date: DEMO.season.endDate,
      age_date: null,
      is_active: true,
      archived_at: null,
      season_categories: cats,
    },
    {
      id: DEMO.generalSeasonId,
      team_id: DEMO.team.id,
      name: 'Operaciones del equipo',
      kind: 'general',
      start_date: null,
      end_date: null,
      age_date: null,
      is_active: true,
      archived_at: null,
      season_categories: [],
    },
  ];
}

const childEnrollment = (() => {
  const cat = DEMO.categories[CHILD.cat];
  return {
    id: id('e9a00000', DEMO.parent.child + 1),
    team_member_id: CHILD.id,
    season_id: DEMO.season.id,
    season_category_id: cat.id,
    jersey_number: CHILD.number,
    position: null,
    is_active: true,
    created_at: `${CHILD.joined}T15:00:00Z`,
    season_categories: { id: cat.id, name: cat.name, team_id: DEMO.team.id, is_active: true, sort_order: cat.sortOrder, season_id: DEMO.season.id },
    seasons: { id: DEMO.season.id, name: DEMO.season.name, is_active: true, archived_at: null, start_date: DEMO.season.startDate },
  };
})();

// =============================================================================
// The live state: the family's RSVPs (the books are fixtures.ts')
// =============================================================================

type Rsvp = { id: string; event_id: string; team_member_id: string; team_id: string; user_id: string; answer: 'yes' | 'no' | 'maybe'; created_at: string; updated_at: string };

let rsvps: Rsvp[] = [];
let nextRsvp = 1;
/** Clock ms since DEMO.now on the page (openFamilySet hands in the set's clock): the trigger's updated_at. */
let clockMs: () => number = () => 0;
const nowIso = () => new Date(Date.parse(DEMO.now) + clockMs()).toISOString();

/** The family's answers as the set starts: «Sí» to every game already played (sent two days before each). */
export function resetFamily(clock: () => number = () => 0): void {
  clockMs = clock;
  nextRsvp = 1;
  rsvps = childEvents()
    .filter((e) => e.type === 'game' && teamDayOf(e) < DEMO.today)
    .map((e) => {
      const sent = instant(addDays(teamDayOf(e), -2), '20:15');
      return {
        id: id('25e90000', nextRsvp++),
        event_id: String(e.id),
        team_member_id: CHILD.id,
        team_id: DEMO.team.id,
        user_id: PARENT.userId,
        answer: 'yes' as const,
        created_at: sent,
        updated_at: sent,
      };
    });
}

/** For a walk's checks: the family's answer to an event. */
export function rsvpOf(eventId: string, memberId = CHILD.id): string | null {
  return rsvps.find((r) => r.event_id === eventId && r.team_member_id === memberId)?.answer ?? null;
}

/** POST event_rsvps (upsert on event_id, team_member_id; mig 245's trigger stamps team_id, user_id, updated_at). */
function upsertRsvp(body: unknown): FixtureAnswer {
  const list = (Array.isArray(body) ? body : [body]) as Array<{ event_id?: string; team_member_id?: string; answer?: string }>;
  for (const b of list) {
    const event = EVENTS.find((e) => e.id === b.event_id);
    if (!event || b.team_member_id !== CHILD.id || !['yes', 'no', 'maybe'].includes(String(b.answer))) {
      return { status: 403, json: { code: '42501', message: 'new row violates row-level security policy for table "event_rsvps"', details: null, hint: null } };
    }
    if (Date.parse(String(event.start_time)) <= Date.parse(nowIso())) {
      return { status: 403, json: { code: '42501', message: 'new row violates row-level security policy for table "event_rsvps"', details: null, hint: null } };
    }
    const at = nowIso();
    const old = rsvps.find((r) => r.event_id === b.event_id && r.team_member_id === b.team_member_id);
    if (old) {
      old.answer = b.answer as Rsvp['answer'];
      old.updated_at = at;
    } else {
      rsvps.push({
        id: id('25e90000', nextRsvp++),
        event_id: String(b.event_id),
        team_member_id: CHILD.id,
        team_id: DEMO.team.id,
        user_id: PARENT.userId,
        answer: b.answer as Rsvp['answer'],
        created_at: at,
        updated_at: at,
      });
    }
  }
  return { status: 201, json: null };
}

// =============================================================================
// Money: the member money readers (mig 420/446/466) over fixtures.ts' books
// =============================================================================

const SEASON_FACTS = {
  seasonId: DEMO.season.id,
  seasonName: DEMO.season.name,
  seasonKind: 'season',
  seasonActive: true,
  seasonArchived: false,
  labelSeasonName: null,
};

const chargeWords = (c: Charge) => ({
  description: c.description,
  systemKind: null,
  itemName: c.itemName,
  recurringFeeId: null,
  recurringFeeName: null,
  recurringFeeFrequency: null,
  periodStart: c.periodStart,
  quantity: 1,
});

/** One charge as _member_money_charges builds it (a lump: no parts). */
function moneyCharge(c: Charge, payments: Payment[]) {
  const open = c.amountCents - c.paidCents;
  const started = c.periodStart === null || c.periodStart <= DEMO.today;
  const paidOn = open === 0 ? (payments.filter((p) => p.allocations.some((a) => a.chargeId === c.id)).map((p) => p.date).sort().pop() ?? null) : null;
  return {
    id: c.id,
    memberId: c.memberId,
    ...SEASON_FACTS,
    categoryId: null,
    categoryName: null,
    categoryColor: null,
    ...chargeWords(c),
    unitAmountCents: null,
    dueDate: c.dueDate,
    createdAt: c.createdAt,
    date: c.periodStart ?? c.createdAt.slice(0, 10),
    sourceSeasonId: null,
    sourceSeasonName: null,
    amountCents: c.amountCents,
    paidCents: c.paidCents,
    forgivenCents: 0,
    settledCents: c.paidCents,
    openCents: open,
    started,
    overdueCents: open > 0 && c.dueDate < DEMO.today ? open : 0,
    dueTodayCents: open > 0 && c.dueDate === DEMO.today ? open : 0,
    upcomingCents: open > 0 && c.dueDate > DEMO.today ? open : 0,
    nextDue: open > 0 ? c.dueDate : null,
    partsTotal: 1,
    partsCovered: open === 0 ? 1 : 0,
    paidOn,
    parts: [] as unknown[],
  };
}

function memberMoney(memberId: string) {
  const { charges, payments } = booksOf(memberId);
  const all = charges.map((c) => moneyCharge(c, payments));
  const started = all.filter((c) => c.started);
  const sum = (f: (c: (typeof all)[number]) => number, list = started) => list.reduce((s, c) => s + f(c), 0);
  const open = started.filter((c) => c.openCents > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt));
  const first = open[0];
  return {
    memberId,
    pendingCents: sum((c) => c.openCents),
    overdueCents: sum((c) => c.overdueCents),
    dueTodayCents: sum((c) => c.dueTodayCents),
    upcomingCents: sum((c) => c.upcomingCents),
    notStartedCents: sum((c) => c.openCents, all.filter((c) => !c.started)),
    chargedCents: sum((c) => c.amountCents),
    paidCents: sum((c) => c.paidCents),
    forgivenCents: 0,
    settledCents: sum((c) => c.settledCents),
    openCount: open.length,
    creditFreeCents: 0,
    creditReservedCents: 0,
    next: first ? { obligationId: first.id, partIndex: null, dueDate: first.dueDate, amountCents: first.openCents } : null,
    byCategory: started.length
      ? [{ categoryId: null, name: null, color: null, chargedCents: sum((c) => c.amountCents), settledCents: sum((c) => c.settledCents), openCents: sum((c) => c.openCents) }]
      : [],
    open,
  };
}

/** get_member_money(p_team_id, p_member_ids): each seat, and the family = the same totals over its seats. */
function getMemberMoney(ids: string[]) {
  const members = ids.map(memberMoney);
  const total = (k: keyof ReturnType<typeof memberMoney>) => members.reduce((s, m) => s + (m[k] as number), 0);
  const next = members
    .filter((m) => m.next)
    .sort((a, b) => String(a.next!.dueDate).localeCompare(String(b.next!.dueDate)))[0];
  return {
    asOf: DEMO.today,
    members,
    family: {
      pendingCents: total('pendingCents'),
      overdueCents: total('overdueCents'),
      dueTodayCents: total('dueTodayCents'),
      upcomingCents: total('upcomingCents'),
      notStartedCents: total('notStartedCents'),
      chargedCents: total('chargedCents'),
      paidCents: total('paidCents'),
      forgivenCents: total('forgivenCents'),
      settledCents: total('settledCents'),
      openCount: total('openCount'),
      next: next ? { ...next.next!, memberId: next.memberId } : null,
    },
  };
}

/** A live payment as the ledger prints it (mig 466: every payment has its receipt, status «confirmed»). */
function ledgerPayment(p: Payment, charges: Charge[]) {
  return {
    kind: 'payment',
    id: p.id,
    memberId: p.memberId,
    type: 'payment',
    date: p.date,
    at: p.createdAt,
    amountCents: p.amountCents,
    method: p.method,
    referenceNumber: null,
    voidedOn: null,
    note: null,
    forgivenessReason: null,
    balanceAfterCents: p.balanceAfterCents,
    creditCents: 0,
    setAsideCents: 0,
    setAsideSnapshot: null,
    allocations: p.allocations.map((a) => {
      const c = charges.find((x) => x.id === a.chargeId);
      return { obligationId: a.chargeId, amountCents: a.cents, ...(c ? chargeWords(c) : {}), labelSeasonName: null };
    }),
    receipt: { id: p.receiptId, referenceNumber: p.folio, status: 'confirmed', shareToken: p.shareToken },
  };
}

function receiptsSummary(payments: Payment[]) {
  const months = new Map<string, number>();
  for (const p of payments) months.set(p.date.slice(0, 7), (months.get(p.date.slice(0, 7)) ?? 0) + p.amountCents);
  return {
    receivedCents: payments.reduce((s, p) => s + p.amountCents, 0),
    receiptCount: payments.length,
    latestReceiptDate: payments.map((p) => p.date).sort().pop() ?? null,
    months: [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, receivedCents]) => ({ month, receivedCents })),
  };
}

/** get_member_money_history (mig 466): started charges and payments, newest first (date DESC, payment first, at DESC). */
function getMemberMoneyHistory(ids: string[], kind: string) {
  type Ranked = { d: string; rank: number; at: string; id: string; row: Row };
  const all: Ranked[] = [];
  const byMember: Record<string, ReturnType<typeof receiptsSummary>> = {};
  const everyPayment: Payment[] = [];
  for (const memberId of ids) {
    const { charges, payments } = booksOf(memberId);
    if (kind === 'all' || kind === 'charges') {
      for (const c of charges.map((x) => moneyCharge(x, payments)).filter((x) => x.started)) {
        all.push({ d: c.date, rank: 1, at: c.createdAt, id: c.id, row: { ...c, kind: 'charge' } });
      }
    }
    if (kind !== 'charges') {
      for (const p of payments) all.push({ d: p.date, rank: 0, at: p.createdAt, id: p.id, row: ledgerPayment(p, charges) });
    }
    byMember[memberId] = receiptsSummary(payments);
    everyPayment.push(...payments);
  }
  all.sort((a, b) => b.d.localeCompare(a.d) || a.rank - b.rank || b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  return {
    asOf: DEMO.today,
    kind,
    rows: all.map((r) => r.row),
    nextCursor: null,
    summary: kind === 'all' || kind === 'receipts' ? { family: receiptsSummary(everyPayment), byMember } : null,
  };
}

// =============================================================================
// A small PostgREST over in-memory rows (filters with nested or/and, order, offset/limit)
// =============================================================================

/** Split on the commas at the top level (not inside parentheses or quotes). */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quoted = false;
  let cur = '';
  for (const ch of s) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && ch === '(') depth++;
    if (!quoted && ch === ')') depth--;
    if (ch === ',' && depth === 0 && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

const unwrap = (s: string) => s.replace(/^\(/, '').replace(/\)$/, '');
const isInstant = (v: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v);

function compare(a: unknown, b: string): number {
  if (typeof a === 'number') return a - Number(b);
  const sa = String(a);
  if (isInstant(sa) && isInstant(b)) return Date.parse(sa) - Date.parse(b);
  return sa < b ? -1 : sa > b ? 1 : 0;
}

/** One `op.value` on a value; null when the operator is not known here. */
function test(value: unknown, expr: string): boolean | null {
  if (expr.startsWith('not.')) {
    const r = test(value, expr.slice(4));
    return r === null ? null : !r;
  }
  const dot = expr.indexOf('.');
  const op = expr.slice(0, dot);
  const arg = expr.slice(dot + 1);
  const has = value !== null && value !== undefined;
  switch (op) {
    case 'eq':
      return has && String(value) === arg;
    case 'neq':
      return has && String(value) !== arg;
    case 'in':
      return has && splitTop(unwrap(arg)).map((x) => x.replace(/^"|"$/g, '')).includes(String(value));
    case 'is':
      return arg === 'null' ? !has : arg === 'true' ? value === true : arg === 'false' ? value === false : null;
    case 'gt':
      return has && compare(value, arg) > 0;
    case 'gte':
      return has && compare(value, arg) >= 0;
    case 'lt':
      return has && compare(value, arg) < 0;
    case 'lte':
      return has && compare(value, arg) <= 0;
    default:
      return null;
  }
}

/** A logic tree `or=(…)` / `and(…)` over one row. */
function logic(row: Row, kind: 'or' | 'and', inner: string): boolean | null {
  const results = splitTop(inner).map((term): boolean | null => {
    const m = term.match(/^(not\.)?(and|or)\((.*)\)$/);
    if (m) {
      const r = logic(row, m[2] as 'or' | 'and', m[3]);
      return r === null ? null : m[1] ? !r : r;
    }
    const dot = term.indexOf('.');
    return test(row[term.slice(0, dot)], term.slice(dot + 1));
  });
  if (results.some((r) => r === null)) return null;
  return kind === 'or' ? results.some(Boolean) : results.every(Boolean);
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

/** The rows a read asks for; null when a filter is not understood (the read is then left unanswered). */
function query(url: URL, rows: Row[]): Row[] | null {
  let out = rows;
  for (const [key, value] of url.searchParams) {
    if (RESERVED.has(key)) continue;
    if (key === 'or' || key === 'and') {
      const kept: Row[] = [];
      for (const r of out) {
        const ok = logic(r, key, unwrap(value));
        if (ok === null) return null;
        if (ok) kept.push(r);
      }
      out = kept;
      continue;
    }
    if (key.includes('.')) return null;
    const kept: Row[] = [];
    for (const r of out) {
      const ok = test(r[key], value);
      if (ok === null) return null;
      if (ok) kept.push(r);
    }
    out = kept;
  }
  const order = url.searchParams.get('order');
  if (order) {
    const keys = order.split(',').map((o) => {
      const [col, dir = 'asc'] = o.split('.');
      return { col, desc: dir === 'desc' };
    });
    out = [...out].sort((a, b) => {
      for (const k of keys) {
        const x = a[k.col];
        const y = b[k.col];
        if (x === y) continue;
        if (x === null || x === undefined) return k.desc ? -1 : 1;
        if (y === null || y === undefined) return k.desc ? 1 : -1;
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : compare(x, String(y));
        if (c !== 0) return k.desc ? -c : c;
      }
      return 0;
    });
  }
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = url.searchParams.get('limit');
  return out.slice(offset, limit ? offset + Number(limit) : undefined);
}

/** `.single()` gets one object (406 unless exactly one row), a count its Content-Range, anything else the rows. */
function respond(req: FixtureRequest, list: Row[]): FixtureAnswer {
  const accept = req.headers?.accept ?? '';
  const prefer = req.headers?.prefer ?? '';
  const headers: Record<string, string> = {};
  if (prefer.includes('count=') || req.method === 'HEAD') headers['content-range'] = list.length ? `0-${list.length - 1}/${list.length}` : '*/0';
  if (accept.includes('vnd.pgrst.object')) {
    if (list.length !== 1) return { status: 406, json: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null }, headers };
    return { status: 200, json: list[0], headers };
  }
  return { status: 200, json: list, headers };
}

// =============================================================================
// The fake Supabase for the parent's session
// =============================================================================

/** The tables the family reads, as rows. Empty: nothing of the kind on the set (no polls, notices, documents…). */
function tableRows(table: string, url: URL): Row[] | null {
  const select = (url.searchParams.get('select') ?? '').replace(/\s+/g, '');
  switch (table) {
    case 'teams': {
      const team: Row = {
        id: DEMO.team.id,
        name: DEMO.team.name,
        timezone: DEMO.timeZone,
        primary_color: DEMO.team.primaryColor,
        logo_url: null,
        is_archived: false,
        required_document_types: [],
        payment_instructions: 'Efectivo o transferencia. Entrega el pago al coach Andrés en el entrenamiento o pídele los datos de la cuenta.',
      };
      // The one-column reads return that column alone.
      if (/^[a-z_]+$/.test(select) && select in team) return [{ [select]: team[select] }].map((r) => ({ ...r, id: team.id }));
      return [team];
    }
    case 'team_members':
      return [childSeat, parentSeat];
    case 'parent_player_links':
      return [link];
    case 'seasons':
      return seasonRows();
    case 'season_roster':
      return [childEnrollment];
    case 'events':
      return EVENTS;
    case 'event_rsvps':
      return rsvps;
    case 'users':
      return [{ id: PARENT.userId, full_name: PARENT.name, name_changed_at: null, avatar_url: null, email: PARENT.email, locale: 'es' }];
    case 'parent_link_requests':
    case 'practice_group_members':
    case 'practice_groups':
    case 'polls':
    case 'poll_votes':
    case 'game_stat_lines':
      return statLines();
    case 'announcements':
    case 'team_uniforms':
    case 'team_document_types':
    case 'member_documents':
    case 'member_permission_grants':
    case 'emergency_contacts':
      return [];
    default:
      return null;
  }
}

function rpcFamily(fn: string, args: Record<string, unknown>): FixtureAnswer | null {
  const ids = (Array.isArray(args.p_member_ids) ? (args.p_member_ids as string[]) : []).filter((x) => x === CHILD.id);
  switch (fn) {
    case 'get_layout_page_data_v2':
      return {
        status: 200,
        json: {
          activeTeam: { id: DEMO.team.id, name: DEMO.team.name, primary_color: DEMO.team.primaryColor, logo_url: null, is_archived: false },
          activeTeamMembership: { member_id: PARENT.memberId, role: 'parent' },
          managerPermissions: {},
        },
      };
    case 'my_join_request':
      return { status: 200, json: { request: null } };
    case 'get_family_attendance_matrix':
      return { status: 200, json: ids.length ? attendanceMatrix(typeof args.p_start_after === 'string' ? args.p_start_after : null) : [] };
    case 'get_member_money':
      return { status: 200, json: getMemberMoney(ids) };
    case 'get_member_money_history':
      return { status: 200, json: getMemberMoneyHistory(ids, typeof args.p_kind === 'string' ? args.p_kind : 'all') };
    case 'get_member_credit':
      return { status: 200, json: { free_cents: 0, since: null, set_asides: [], pay_ahead: [] } };
    case 'list_family_notices':
      return { status: 200, json: [] };
    default:
      return null;
  }
}

/** Every request the app makes to Supabase in the parent's session. null: not known here (open.ts lists it). */
export function answerFamily(req: FixtureRequest): FixtureAnswer | null {
  const { url, method } = req;
  const path = url.pathname;
  if (path.startsWith('/auth/v1/')) {
    if (path === '/auth/v1/user') return { status: 200, json: sessionModule.authUser(sessionModule.parentUser()) };
    if (path === '/auth/v1/token') return { status: 200, json: sessionModule.session(sessionModule.parentUser()) };
    if (path === '/auth/v1/logout') return { status: 204, json: null };
    return null;
  }
  if (path.startsWith('/rest/v1/rpc/')) {
    return rpcFamily(path.slice('/rest/v1/rpc/'.length), (req.body ?? {}) as Record<string, unknown>);
  }
  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length);
    if (table === 'event_rsvps' && method === 'POST') return upsertRsvp(req.body);
    if (method !== 'GET' && method !== 'HEAD') return null;
    const all = tableRows(table, url);
    if (!all) return null;
    const list = query(url, all);
    return list ? respond(req, list) : null;
  }
  return null;
}

// =============================================================================
// Opening the family set
// =============================================================================

export type OpenFamilySetOptions = Pick<PrepareSetOptions, 'baseURL' | 'unknown' | 'onUnanswered' | 'onBlocked' | 'trace'> & {
  /** The money as the family sees it: 'after' (default) the coach film's R-0113, 'before' it (September late). */
  money?: 'after' | 'before';
};

/** Records the coach film's payment on the books (Sofía, her oldest open charge, $850.00 by Transferencia, today). */
function recordCoachPayment(): void {
  const open = booksOf(CHILD.id).charges.filter((c) => c.paidCents < c.amountCents).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const sep = open[0];
  const a = answer({
    method: 'POST',
    url: new URL('/rest/v1/rpc/record_payment_with_allocations', 'https://filmset.supabase.co'),
    body: {
      p_player_member_id: CHILD.id,
      p_amount_cents: COACH_PAYMENT.amountCents,
      p_payment_date: DEMO.today,
      p_payment_method: COACH_PAYMENT.method,
      p_allocations: [{ obligation_id: sep.id, amount_cents: sep.amountCents - sep.paidCents }],
      p_client_uuid: COACH_PAYMENT.clientUuid,
    },
    headers: { accept: 'application/json' },
  });
  if (!a || a.status >= 400) throw new Error('family: the coach set did not record R-0113');
}

/**
 * Wires the page as the parent (DEMO.parent, linked to Sofía) and opens the family's Inicio, settled: the hero card
 * with her attendance, «Próximos» (the next practice and the next game), «Último partido», «Por hacer». Call on a
 * fresh page of a context made by `newSetContext`, with the static server up (`startSetServer`).
 */
export async function openFamilySet(page: Page, opts: OpenFamilySetOptions = {}): Promise<OpenedSet> {
  const baseURL = opts.baseURL ?? `http://127.0.0.1:${DEFAULT_PORT}`;
  const set = await prepareSet(page, { ...opts, user: sessionModule.parentUser(), answer: answerFamily, answerSite });
  if ((opts.money ?? 'after') === 'after') recordCoachPayment();
  resetFamily(() => set.clockMs());
  await page.goto(new URL('/', baseURL).toString(), { waitUntil: 'domcontentloaded' });
  const on = (testId: string) => isOnScreen(page, testId);
  await set.runUntil(
    async () => (await on('family-home')) && (await on('home-player-card')) && (await on('home-rate')) && (await on('home-upcoming')) && (await fontsReady(page)),
    { label: 'the family Inicio' },
  );
  await set.settle({ label: 'the family Inicio' });
  return set;
}
