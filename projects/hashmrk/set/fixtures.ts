/**
 * The film set's demo team, and the fake Supabase that answers the app.
 *
 * Everything here is made up: a youth flag football team, its coach, its
 * players, their monthly fees and payments. Edit the DATA block (names,
 * amounts, dates) and every answer follows: the summary, the open charges, the
 * roster, the payments and the receipt are all derived from it, so the same
 * ids, cents and dates show on every screen.
 *
 * `answer(request)` answers one request to https://filmset.supabase.co (REST
 * tables, RPCs, auth) or returns null when it does not know it. The state is
 * live: a recorded payment pays her charges, so the reads after it (the
 * summary the app refetches, the recent payments, the receipt) show it.
 * `resetFixtures()` puts the data back as it starts (open.ts calls it).
 */

// session.ts reads DEMO from here and builds the session lazily, so this cycle is safe.
import * as sessionModule from './session.ts';

// =============================================================================
// DATA -- edit here
// =============================================================================

/** Fixed ids: the same every run (screens are compared pixel for pixel). */
const id = (block: string, n: number) => `${block}-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const DEMO = {
  /** The fake clock: 2026-10-14 18:30 in Mexico City (UTC-6, no DST since 2022). */
  now: '2026-10-14T18:30:00-06:00',
  today: '2026-10-14',
  timeZone: 'America/Mexico_City',
  coach: {
    userId: id('c0ac0000', 1),
    memberId: id('c0ac0000', 2),
    name: 'Andrés Vega',
    email: 'coach@filmset.test',
  },
  team: {
    id: id('7ea30000', 1),
    name: 'Halcones Flag',
    primaryColor: '#E55B00',
    joinCode: 'HALC26',
  },
  season: { id: id('5ea50000', 1), name: 'Otoño 2026', startDate: '2026-08-17', endDate: '2026-12-13' },
  generalSeasonId: id('5ea50000', 9),
  categories: [
    { id: id('ca7e0000', 1), name: 'Sub-10', sortOrder: 0 },
    { id: id('ca7e0000', 2), name: 'Sub-12', sortOrder: 1 },
  ],
  concepts: [
    { id: id('c0c00000', 1), name: 'Cuota mensual' },
    { id: id('c0c00000', 2), name: 'Uniforme' },
  ],
  /** Players: category index into `categories`, jersey number. */
  players: [
    { id: id('91a40000', 1), name: 'Sofía Ramírez', cat: 0, number: 7, gender: 'female', birth: '2017-03-12', joined: '2026-08-17' },
    { id: id('91a40000', 2), name: 'Mateo Hernández', cat: 1, number: 11, gender: 'male', birth: '2015-06-02', joined: '2026-08-17' },
    { id: id('91a40000', 3), name: 'Diego Morales', cat: 1, number: 23, gender: 'male', birth: '2015-11-20', joined: '2026-08-17' },
    { id: id('91a40000', 4), name: 'Regina Flores', cat: 0, number: 4, gender: 'female', birth: '2017-09-08', joined: '2026-08-17' },
    { id: id('91a40000', 5), name: 'Valentina Cruz', cat: 0, number: 9, gender: 'female', birth: '2017-01-25', joined: '2026-08-17' },
    { id: id('91a40000', 6), name: 'Emiliano Torres', cat: 1, number: 15, gender: 'male', birth: '2015-04-17', joined: '2026-08-17' },
    { id: id('91a40000', 7), name: 'Camila Gutiérrez', cat: 0, number: 2, gender: 'female', birth: '2016-12-03', joined: '2026-08-17' },
    { id: id('91a40000', 8), name: 'Leonardo Jiménez', cat: 1, number: 30, gender: 'male', birth: '2015-02-14', joined: '2026-08-17' },
  ],
  /** The monthly fee: every player, one charge a month, due on the 20th. */
  monthlyFeeCents: 85_000,
  months: [
    { key: 'sep', description: 'Cuota de septiembre', due: '2026-09-20', periodStart: '2026-09-01' },
    { key: 'oct', description: 'Cuota de octubre', due: '2026-10-20', periodStart: '2026-10-01' },
  ],
  /** One-off charges. */
  extraCharges: [{ key: 'uni', player: 2, description: 'Uniforme 2026', concept: 1, cents: 45_000, due: '2026-10-31' }],
  /**
   * Payments already on the books, oldest first: player number (1-based, as
   * in `players`), date, method, and the charges they paid (key, cents).
   * Whatever a charge is not paid by these is what the player owes: here
   * Sofía owes September (late) and October, Mateo October and the uniform,
   * Diego October, Regina half of October.
   */
  payments: [
    { player: 2, date: '2026-09-04', method: 'cash', pays: [['sep', 85_000]] },
    { player: 3, date: '2026-09-05', method: 'transfer', pays: [['sep', 85_000]] },
    { player: 4, date: '2026-09-08', method: 'cash', pays: [['sep', 85_000]] },
    { player: 5, date: '2026-09-08', method: 'transfer', pays: [['sep', 85_000]] },
    { player: 6, date: '2026-09-11', method: 'cash', pays: [['sep', 85_000]] },
    { player: 7, date: '2026-09-15', method: 'transfer', pays: [['sep', 85_000]] },
    { player: 8, date: '2026-09-18', method: 'cash', pays: [['sep', 85_000]] },
    { player: 8, date: '2026-10-01', method: 'transfer', pays: [['oct', 85_000]] },
    { player: 5, date: '2026-10-03', method: 'transfer', pays: [['oct', 85_000]] },
    { player: 6, date: '2026-10-06', method: 'cash', pays: [['oct', 85_000]] },
    { player: 7, date: '2026-10-09', method: 'transfer', pays: [['oct', 85_000]] },
    { player: 4, date: '2026-10-12', method: 'cash', pays: [['oct', 42_500]] },
  ] as { player: number; date: string; method: 'cash' | 'transfer'; pays: [string, number][] }[],
  /** The first receipt folio; each payment takes the next. */
  firstFolio: 101,
  /**
   * The family side (family.ts; the family films sign in as her, never the coach films): Sofía's mother, a parent
   * seat of the team linked to her child (parent_player_links). Her session is session.ts parentUser().
   */
  parent: {
    userId: id('fa3a0000', 1),
    memberId: id('fa3a0000', 2),
    name: 'Laura Ramírez',
    email: 'laura@filmset.test',
    since: '2026-08-12T01:00:00Z',
    /** Index into `players`: Sofía Ramírez (Sub-10, #7). */
    child: 0,
  },
  /**
   * The team calendar the family reads (family.ts answers `events`, `event_rsvps` and the attendance matrix from it;
   * the coach set still answers no events). Times are the team's (Mexico City, UTC-6).
   */
  calendar: {
    /** Weekly practices of a category (index into `categories`) from the season's start to its end; days 0 = Sunday. */
    practices: [
      { cat: 0, days: [2, 4], time: '17:00', minutes: 90, title: 'Entrenamiento', location: 'Campo 3, Deportivo Norte' },
      { cat: 1, days: [1, 3], time: '17:30', minutes: 90, title: 'Entrenamiento', location: 'Campo 3, Deportivo Norte' },
    ],
    /**
     * Games of a category: played ones carry the score (us, them); `line` = the child's own stat line, the box score
     * closed two days after the game (none: «estadísticas por cerrar», so Inicio's «Último partido» shows the season
     * record); `notes` = the coach's notes on the game card.
     */
    games: [
      {
        cat: 0,
        date: '2026-09-19',
        time: '10:00',
        minutes: 90,
        opponent: 'Lobos',
        location: 'Deportivo Norte, Campo 1',
        us: 21,
        them: 14,
        line: { receptions: 3, recYards: 42, recTds: 1, tackles: 2 },
      },
      {
        cat: 0,
        date: '2026-09-26',
        time: '11:00',
        minutes: 90,
        opponent: 'Águilas',
        location: 'Parque Tezozómoc, Campo 2',
        us: 14,
        them: 20,
        line: { receptions: 2, recYards: 17, tackles: 4, defInterceptions: 1 },
      },
      {
        cat: 0,
        date: '2026-10-03',
        time: '10:00',
        minutes: 90,
        opponent: 'Coyotes',
        location: 'Deportivo Norte, Campo 1',
        us: 27,
        them: 7,
        line: { receptions: 4, recYards: 51, recTds: 2, rushCarries: 2, rushYards: 12, tackles: 3 },
      },
      { cat: 0, date: '2026-10-10', time: '10:00', minutes: 90, opponent: 'Toros', location: 'Unidad Deportiva Sur, Campo 4', us: 28, them: 14 },
      {
        cat: 0,
        date: '2026-10-17',
        time: '10:00',
        minutes: 90,
        opponent: 'Pumas',
        location: 'Unidad Deportiva Sur, Campo 1',
        notes: 'Llegar a las 9:30 para calentar. Uniforme blanco.',
      },
      { cat: 0, date: '2026-10-24', time: '09:00', minutes: 90, opponent: 'Lobos', location: 'Deportivo Norte, Campo 1' },
      { cat: 1, date: '2026-10-18', time: '11:00', minutes: 90, opponent: 'Venados', location: 'Deportivo Norte, Campo 2' },
    ] as {
      cat: number;
      date: string;
      time: string;
      minutes: number;
      opponent: string;
      location: string;
      us?: number;
      them?: number;
      line?: Partial<Record<'receptions' | 'recYards' | 'recTds' | 'rushCarries' | 'rushYards' | 'rushTds' | 'tackles' | 'sacks' | 'defInterceptions', number>>;
      notes?: string;
    }[],
    /** The child's recorded practices she missed (team day -> mark); every other recorded practice of hers: present. */
    absences: { '2026-09-22': 'absent_excused', '2026-10-01': 'absent_unexcused' } as Record<string, 'absent_excused' | 'absent_unexcused'>,
  },
};

// =============================================================================
// The live state (derived from DATA; mutated by a recorded payment)
// =============================================================================

export type Charge = {
  id: string;
  memberId: string;
  key: string;
  description: string;
  conceptId: string;
  itemName: string;
  amountCents: number;
  paidCents: number;
  dueDate: string;
  periodStart: string | null;
  createdAt: string;
};

export type Payment = {
  id: string;
  memberId: string;
  amountCents: number;
  date: string;
  method: 'cash' | 'transfer';
  createdAt: string;
  folio: string;
  receiptId: string;
  shareToken: string;
  clientUuid: string | null;
  allocations: { chargeId: string; cents: number }[];
  balanceAfterCents: number;
};

type State = { charges: Charge[]; payments: Payment[]; nextPayment: number };

const playerById = new Map(DEMO.players.map((p) => [p.id, p]));
const memberOf = (n: number) => DEMO.players[n - 1].id;

function chargeId(playerIndex: number, key: string) {
  const k = DEMO.months.findIndex((m) => m.key === key);
  const slot = k >= 0 ? k + 1 : 50 + DEMO.extraCharges.findIndex((x) => x.key === key);
  return id('0b11' + String(playerIndex + 1).padStart(4, '0'), slot);
}

function initialState(): State {
  const charges: Charge[] = [];
  DEMO.players.forEach((p, i) => {
    for (const m of DEMO.months) {
      charges.push({
        id: chargeId(i, m.key),
        memberId: p.id,
        key: m.key,
        description: m.description,
        conceptId: DEMO.concepts[0].id,
        itemName: DEMO.concepts[0].name,
        amountCents: DEMO.monthlyFeeCents,
        paidCents: 0,
        dueDate: m.due,
        periodStart: m.periodStart,
        createdAt: `${m.periodStart}T12:00:00Z`,
      });
    }
  });
  for (const x of DEMO.extraCharges) {
    charges.push({
      id: chargeId(x.player - 1, x.key),
      memberId: memberOf(x.player),
      key: x.key,
      description: x.description,
      conceptId: DEMO.concepts[x.concept].id,
      itemName: DEMO.concepts[x.concept].name,
      amountCents: x.cents,
      paidCents: 0,
      dueDate: x.due,
      periodStart: null,
      createdAt: '2026-10-01T16:00:00Z',
    });
  }
  const state: State = { charges, payments: [], nextPayment: 1 };
  for (const p of DEMO.payments) {
    const memberId = memberOf(p.player);
    const allocations = p.pays.map(([key, cents]) => ({ chargeId: chargeId(p.player - 1, key), cents }));
    applyPayment(state, {
      memberId,
      date: p.date,
      method: p.method,
      createdAt: `${p.date}T23:15:00Z`,
      allocations,
      clientUuid: null,
    });
  }
  return state;
}

function applyPayment(
  state: State,
  p: { memberId: string; date: string; method: 'cash' | 'transfer'; createdAt: string; allocations: { chargeId: string; cents: number }[]; clientUuid: string | null },
): Payment {
  const n = state.nextPayment++;
  for (const a of p.allocations) {
    const c = state.charges.find((x) => x.id === a.chargeId);
    if (c) c.paidCents = Math.min(c.amountCents, c.paidCents + a.cents);
  }
  const amountCents = p.allocations.reduce((s, a) => s + a.cents, 0);
  const payment: Payment = {
    id: id('9a70' + String(n).padStart(4, '0'), n),
    memberId: p.memberId,
    amountCents,
    date: p.date,
    method: p.method,
    createdAt: p.createdAt,
    folio: `R-${String(DEMO.firstFolio + n - 1).padStart(4, '0')}`,
    receiptId: id('4ec0' + String(n).padStart(4, '0'), n),
    shareToken: `film${String(n).padStart(4, '0')}token`,
    clientUuid: p.clientUuid,
    allocations: p.allocations,
    balanceAfterCents: openCents(state, p.memberId),
  };
  state.payments.push(payment);
  return payment;
}

/** Set at the end of the file, once every helper above and below is defined. */
let state: State;

/** Back to the data as written above (every run starts here). */
export function resetFixtures(): void {
  state = initialState();
}

/** A fresh copy of the books as DATA writes them (no payment recorded on the set): the desk set reads the same club. */
export function demoLedger(): { charges: Charge[]; payments: Payment[] } {
  const s = initialState();
  return { charges: s.charges, payments: s.payments };
}

// -----------------------------------------------------------------------------
// Derived reads
// -----------------------------------------------------------------------------

const outstanding = (c: Charge) => c.amountCents - c.paidCents;
const openCharges = (s: State, memberId?: string) =>
  s.charges.filter((c) => outstanding(c) > 0 && (memberId === undefined || c.memberId === memberId));
function openCents(s: State, memberId: string) {
  return openCharges(s, memberId).reduce((sum, c) => sum + outstanding(c), 0);
}
const overdueCents = (s: State, memberId: string) =>
  openCharges(s, memberId)
    .filter((c) => c.dueDate < DEMO.today)
    .reduce((sum, c) => sum + outstanding(c), 0);
const paidCentsOf = (s: State, memberId: string) =>
  s.charges.filter((c) => c.memberId === memberId).reduce((sum, c) => sum + c.paidCents, 0);

/** Monday of the team week holding `day` (YYYY-MM-DD). */
function weekStart(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}
const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/**
 * The scope of a filtered read (the Finanzas chips: mig 469-471 take p_season_id, p_season_category_id,
 * p_concept_id): which players and which charges count. «Operaciones del equipo» (the general season) holds none
 * of this team's charges; every charge here belongs to the one competition.
 */
type Scope = { player: (memberId: string) => boolean; charge: (c: Charge) => boolean };
function scopeOf(args: Record<string, unknown>): Scope {
  const season = typeof args.p_season_id === 'string' ? args.p_season_id : null;
  const category = typeof args.p_season_category_id === 'string' ? args.p_season_category_id : null;
  const concept = typeof args.p_concept_id === 'string' ? args.p_concept_id : null;
  const inCategory = (memberId: string) => !category || DEMO.categories[playerById.get(memberId)?.cat ?? -1]?.id === category;
  return {
    player: inCategory,
    charge: (c) => (!season || season === DEMO.season.id) && inCategory(c.memberId) && (!concept || c.conceptId === concept),
  };
}
const ALL: Scope = { player: () => true, charge: () => true };

/** A payment's part in a scope (by allocation, b8's ruling). */
const scopedCents = (s: State, p: Payment, scope: Scope) =>
  p.allocations.reduce((sum, a) => {
    const c = s.charges.find((x) => x.id === a.chargeId);
    return sum + (c && scope.charge(c) ? a.cents : 0);
  }, 0);

function balancesSummary(s: State, scope: Scope = ALL) {
  const open = (memberId: string) =>
    openCharges(s, memberId)
      .filter(scope.charge)
      .reduce((sum, c) => sum + outstanding(c), 0);
  const lateOf = (memberId: string) =>
    openCharges(s, memberId)
      .filter((c) => scope.charge(c) && c.dueDate < DEMO.today)
      .reduce((sum, c) => sum + outstanding(c), 0);
  const members = DEMO.players.filter((p) => scope.player(p.id)).map((p) => {
    const openNow = open(p.id);
    const late = lateOf(p.id);
    return {
      memberId: p.id,
      fullName: p.name,
      currentOutstandingCents: openNow,
      upcomingOutstandingCents: 0,
      overdueCents: late,
      agingTier: late > 0 ? 'overdue' : openNow > 0 ? 'current' : 'paidUp',
    };
  });
  const total = members.reduce((sum, m) => sum + m.currentOutstandingCents, 0);
  const totalOverdue = members.reduce((sum, m) => sum + m.overdueCents, 0);
  const monday = weekStart(DEMO.today);
  const sunday = addDays(monday, 6);
  const collectedThisWeek = s.payments
    .filter((p) => p.date >= monday && p.date <= sunday)
    .reduce((sum, p) => sum + (scope === ALL ? p.amountCents : scopedCents(s, p, scope)), 0);
  const dueThisWeek = openCharges(s)
    .filter((c) => scope.charge(c) && c.dueDate >= monday && c.dueDate <= sunday)
    .reduce((sum, c) => sum + outstanding(c), 0);
  const recent = [...s.payments]
    .filter((p) => scope === ALL || scopedCents(s, p, scope) > 0)
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
    .slice(0, 10)
    .map((p) => ({
      id: p.id,
      memberId: p.memberId,
      playerName: playerById.get(p.memberId)?.name ?? '—',
      amountCents: p.amountCents,
      paymentDate: p.date,
      paymentMethod: p.method,
    }));
  const memberMap: Record<string, string[]> = {};
  for (const c of DEMO.categories) memberMap[c.id] = [];
  for (const p of DEMO.players) memberMap[DEMO.categories[p.cat].id].push(p.id);
  return {
    generalSeasonId: DEMO.generalSeasonId,
    concepts: DEMO.concepts,
    seasonCategories: DEMO.categories.map((c) => ({ id: c.id, name: c.name })),
    seasonCategoryMemberMap: memberMap,
    members,
    analytics: {
      totalCurrentOutstanding: total,
      departedOutstandingCents: 0,
      departedOwingCount: 0,
      totalOverdue,
      dueThisWeek: { amountDue: dueThisWeek, collectedThisWeek },
    },
    formerMembers: [],
    recentPayments: recent,
  };
}

function openObligations(s: State) {
  const rows = openCharges(s)
    .slice()
    .sort((a, b) => a.memberId.localeCompare(b.memberId) || a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt))
    .map((c) => ({
      id: c.id,
      memberId: c.memberId,
      seasonId: DEMO.season.id,
      description: c.description,
      itemName: c.itemName,
      systemKind: null,
      outstandingCents: outstanding(c),
      dueDate: c.dueDate,
      isUpcoming: false,
      nextDue: c.dueDate,
      partsTotal: 1,
      partsCovered: 0,
      parts: [],
    }));
  return { obligations: rows };
}

/** team_members rows for the selects the app makes (players only; the coach's seat is in the layout RPC). */
function playerRow(p: (typeof DEMO.players)[number]) {
  return {
    id: p.id,
    display_name: p.name,
    nickname: null,
    status: 'active',
    role: 'player',
    gender: p.gender,
    birth_date: p.birth,
    member_id: null,
    joined_on: p.joined,
    joined_at: `${p.joined}T15:00:00Z`,
    participation_status: 'participating',
    user_id: null,
    invite_email: null,
    avatar_url: null,
    removed_at: null,
    users: null,
  };
}

function enrollmentRow(p: (typeof DEMO.players)[number], i: number) {
  const cat = DEMO.categories[p.cat];
  return {
    id: id('e9a00000', i + 1),
    team_member_id: p.id,
    season_category_id: cat.id,
    jersey_number: p.number,
    position: null,
    created_at: `${p.joined}T15:00:00Z`,
    season_categories: {
      name: cat.name,
      team_id: DEMO.team.id,
      is_active: true,
      sort_order: cat.sortOrder,
      season_id: DEMO.season.id,
      gender: null,
      min_age: null,
      max_age: null,
      seasons: { name: DEMO.season.name, start_date: DEMO.season.startDate, age_date: null, is_active: true },
    },
  };
}

function paymentRow(p: Payment, extra = false) {
  const player = playerById.get(p.memberId);
  return {
    id: p.id,
    amount_cents: p.amountCents,
    payment_date: p.date,
    payment_method: p.method,
    created_at: p.createdAt,
    voided_at: null,
    void_reason: null,
    balance_after_cents: p.balanceAfterCents,
    evidence_url: null,
    player_member_id: p.memberId,
    credit_cents: 0,
    set_aside_cents: 0,
    set_aside_id: null,
    set_aside_snapshot: null,
    credit_after_cents: null,
    team_members: { display_name: player?.name ?? null, nickname: null, status: 'active', users: null },
    receipts: [{ id: p.receiptId, reference_number: p.folio, share_token: p.shareToken, status: 'active' }],
    obligation_payment_allocations: p.allocations.map((a) => {
      const c = state.charges.find((x) => x.id === a.chargeId);
      return {
        obligation_id: a.chargeId,
        amount_cents: a.cents,
        player_obligations: c
          ? {
              description: c.description,
              amount_cents: c.amountCents,
              paid_cents: c.paidCents,
              period_start: c.periodStart,
              due_date: c.dueDate,
              obligation_items: { name: c.itemName, system_kind: null, recurring_fee_id: null, recurring_fees: null },
            }
          : null,
      };
    }),
    ...(extra ? { type: 'payment', forgiveness_reason: null, note: null } : {}),
  };
}

// =============================================================================
// The fake Supabase
// =============================================================================

export type FixtureRequest = { method: string; url: URL; body: unknown; headers?: Record<string, string> };
export type FixtureAnswer = { status: number; json: unknown; headers?: Record<string, string> };

const ok = (json: unknown): FixtureAnswer => ({ status: 200, json });

/** PostgREST filter value of `col` (`eq.x` -> `x`), if any. */
const filter = (url: URL, col: string) => url.searchParams.get(col);
const eq = (url: URL, col: string) => filter(url, col)?.replace(/^eq\./, '') ?? null;

/** `.single()` asks for one object (Accept: application/vnd.pgrst.object+json); else rows. */
function rows(req: FixtureRequest, list: unknown[]): FixtureAnswer {
  const accept = req.headers?.accept ?? req.headers?.Accept ?? '';
  if (accept.includes('vnd.pgrst.object')) {
    return list.length === 1 ? ok(list[0]) : { status: 406, json: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null } };
  }
  return ok(list);
}

/** Every request the app makes to Supabase on the set. null: not known here (the caller logs it). */
export function answer(req: FixtureRequest): FixtureAnswer | null {
  const { url, method } = req;
  const path = url.pathname;

  // ---- auth
  if (path.startsWith('/auth/v1/')) return authAnswer(req);

  // ---- RPCs
  if (path.startsWith('/rest/v1/rpc/')) {
    const fn = path.slice('/rest/v1/rpc/'.length);
    const args = (req.body ?? {}) as Record<string, unknown>;
    return rpcAnswer(fn, args);
  }

  // ---- tables
  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length);
    if (method !== 'GET' && method !== 'HEAD') return null;
    return tableAnswer(table, req);
  }

  // ---- storage (no photos on the set: the app draws initials)
  return null;
}

/**
 * The web app's own routes the phone calls, on the app's origin or on EXPO_PUBLIC_WEB_URL
 * (http://localhost:8790 in the export): the HTTP-cache drop of the first launch's account reset
 * (lib/site-data.web.ts, never awaited) and the cache ping after a payment («finance:payment»),
 * fire-and-forget. null: not known here.
 */
export function answerSite(req: FixtureRequest): FixtureAnswer | null {
  if (req.url.pathname === '/api/auth/clear-cache') return ok({ ok: true });
  if (req.url.pathname === '/api/native/revalidate') return ok({ ok: true });
  return null;
}

function authAnswer(req: FixtureRequest): FixtureAnswer | null {
  const path = req.url.pathname;
  if (path === '/auth/v1/user') return ok(sessionModule.authUser());
  if (path === '/auth/v1/token') return ok(sessionModule.session());
  if (path === '/auth/v1/logout') return { status: 204, json: null };
  return null;
}

function rpcAnswer(fn: string, args: Record<string, unknown>): FixtureAnswer | null {
  switch (fn) {
    case 'get_layout_page_data_v2':
      return ok({
        activeTeam: {
          id: DEMO.team.id,
          name: DEMO.team.name,
          primary_color: DEMO.team.primaryColor,
          logo_url: null,
          is_archived: false,
        },
        activeTeamMembership: { member_id: DEMO.coach.memberId, role: 'head_coach' },
        managerPermissions: {},
      });
    case 'finance_pin_flag':
      return ok({ allowed: true, pinSetAt: null });
    case 'get_balances_summary':
      return ok(balancesSummary(state, scopeOf(args)));
    case 'get_member_open_obligations':
      return ok(openObligations(state));
    case 'get_member_credit':
      return ok({ free_cents: 0, since: null, set_asides: [], pay_ahead: [] });
    case 'get_team_credit':
      return ok({ total_cents: 0, holders: [] });
    case 'record_payment_with_allocations':
      return ok(recordPayment(args));
    case 'mark_receipt_shared':
      return ok(null);
    case 'get_finance_week_series':
      return ok(weekSeries(state, args));
    case 'get_finance_recent_payments':
      return ok(scopedRecent(state, args));
    // Nothing waiting on the coach: no charge decisions, join requests, family notices; the setup checklist is done.
    case 'list_charge_notices':
    case 'get_setup_checklist_state':
      return ok(null);
    case 'list_join_requests':
    case 'list_family_notices':
      return ok([]);
    default:
      return null;
  }
}

/** Mig 465: 8 team weeks of money received (Mon..Sun, oldest first) and the month's expenses. */
function weekSeries(s: State, args: Record<string, unknown>) {
  const weeks = Number(args.p_weeks) || 8;
  const scoped = ['p_season_id', 'p_season_category_id', 'p_concept_id'].some((k) => typeof args[k] === 'string');
  const scope = scopeOf(args);
  const centsOf = (p: Payment) => (scoped ? scopedCents(s, p, scope) : p.amountCents);
  const last = weekStart(DEMO.today);
  const list = Array.from({ length: weeks }, (_, i) => {
    const start = addDays(last, -7 * (weeks - 1 - i));
    const end = addDays(start, 6);
    const paid = s.payments.filter((p) => p.date >= start && p.date <= end && centsOf(p) > 0);
    return { weekStart: start, receivedCents: paid.reduce((sum, p) => sum + centsOf(p), 0), paymentCount: paid.length };
  });
  return { asOf: DEMO.today, weeks: list, monthStart: `${DEMO.today.slice(0, 7)}-01`, monthExpensesCents: 0 };
}

/** Mig 471: the payments with a part in a scope, newest first, each with that part. */
function scopedRecent(s: State, args: Record<string, unknown>) {
  const scope = scopeOf(args);
  const limit = Number(args.p_limit) || 10;
  return [...s.payments]
    .filter((p) => scopedCents(s, p, scope) > 0)
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
    .slice(0, limit)
    .map((p) => ({ id: p.id, scopeCents: scopedCents(s, p, scope) }));
}

function recordPayment(args: Record<string, unknown>): string {
  const clientUuid = typeof args.p_client_uuid === 'string' ? args.p_client_uuid : null;
  // Idempotent by the request key, as the real RPC (mig 189).
  const again = clientUuid ? state.payments.find((p) => p.clientUuid === clientUuid) : undefined;
  if (again) return again.id;
  const allocations = ((args.p_allocations as { obligation_id: string; amount_cents: number }[] | undefined) ?? []).map((a) => ({
    chargeId: a.obligation_id,
    cents: Number(a.amount_cents) || 0,
  }));
  const payment = applyPayment(state, {
    memberId: String(args.p_player_member_id),
    date: String(args.p_payment_date ?? DEMO.today),
    method: args.p_payment_method === 'transfer' ? 'transfer' : 'cash',
    createdAt: new Date(Date.parse(DEMO.now) + 60_000).toISOString(),
    allocations,
    clientUuid,
  });
  // The amount typed (a part may be kept as credit; not on the set).
  const typed = Number(args.p_amount_cents);
  if (Number.isFinite(typed) && typed > 0) payment.amountCents = typed;
  return payment.id;
}

function tableAnswer(table: string, req: FixtureRequest): FixtureAnswer | null {
  const { url } = req;
  // supabase-js strips the spaces of a select: 'id,avatar_url,status,...'.
  const select = (url.searchParams.get('select') ?? '').replace(/\s+/g, '');
  // A count (HEAD, Prefer: count=exact): nothing pending anywhere on the set.
  if (req.method === 'HEAD') return { status: 200, json: null, headers: { 'content-range': '*/0' } };
  switch (table) {
    case 'teams':
      if (select === 'timezone') return rows(req, [{ timezone: DEMO.timeZone }]);
      if (select === 'required_document_types') return rows(req, [{ required_document_types: [] }]);
      return rows(req, [
        {
          id: DEMO.team.id,
          name: DEMO.team.name,
          timezone: DEMO.timeZone,
          primary_color: DEMO.team.primaryColor,
          logo_url: null,
          join_code: DEMO.team.joinCode,
          is_archived: false,
        },
      ]);
    case 'team_members': {
      const status = filter(url, 'status') ?? '';
      if (status.startsWith('in.')) return rows(req, []); // former players: none
      const role = eq(url, 'role');
      if (role && role !== 'player') return rows(req, []);
      // The photos read (avatar_url or an account): no photos on the set.
      if (select.startsWith('id,avatar_url')) return rows(req, []);
      return rows(req, DEMO.players.map(playerRow).sort((a, b) => a.display_name.localeCompare(b.display_name, 'es')));
    }
    case 'season_roster':
      return rows(req, DEMO.players.map(enrollmentRow));
    case 'seasons':
      return rows(req, [
        {
          id: DEMO.season.id,
          name: DEMO.season.name,
          kind: 'season',
          start_date: DEMO.season.startDate,
          end_date: DEMO.season.endDate,
          age_date: null,
          is_active: true,
          archived_at: null,
          season_categories: DEMO.categories.map((c) => ({
            id: c.id,
            name: c.name,
            is_active: true,
            sort_order: c.sortOrder,
            sport_type: 'flag_football',
            gender: null,
            min_age: null,
            max_age: null,
          })),
        },
      ]);
    // Empty on the set: groups, contacts, expenses, recurring fees, the agenda, announcements, documents, links.
    case 'practice_group_members':
    case 'emergency_contacts':
    case 'practice_groups':
    case 'budget_entries':
    case 'recurring_fees':
    case 'events':
    case 'announcements':
    case 'team_document_types':
    case 'member_documents':
    case 'parent_link_requests':
    case 'parent_invites':
    case 'season_fee_config':
      return rows(req, []);
    case 'obligation_payments': {
      const member = eq(url, 'player_member_id');
      const ids = filter(url, 'id')?.match(/^in\.\((.*)\)$/)?.[1].split(',');
      const list = [...state.payments]
        .filter((p) => (!member || p.memberId === member) && (!ids || ids.includes(p.id)))
        .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
      const limit = Number(url.searchParams.get('limit') ?? '500');
      return rows(req, list.slice(0, limit).map((p) => paymentRow(p, !!member)));
    }
    default:
      return null;
  }
}

/** For family.ts: one member's charges and payments in the live state (copies), in the order they were made. */
export function booksOf(memberId: string): { charges: Charge[]; payments: Payment[] } {
  return {
    charges: state.charges.filter((c) => c.memberId === memberId).map((c) => ({ ...c })),
    payments: state.payments.filter((p) => p.memberId === memberId).map((p) => ({ ...p, allocations: p.allocations.map((a) => ({ ...a })) })),
  };
}

/** For the walk's checks: what she owes now. */
export function owedNow(memberId: string): { openCents: number; overdueCents: number; paidCents: number } {
  return { openCents: openCents(state, memberId), overdueCents: overdueCents(state, memberId), paidCents: paidCentsOf(state, memberId) };
}

state = initialState();
