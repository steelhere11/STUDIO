/**
 * The desk set's data: the web app («Escritorio», flag-manager apps/web /dashboard/team/<id>) signed in as the demo
 * coach of the native set (DEMO in ../fixtures.ts: same team, coach, players, ids), answered by a local fake Supabase
 * (../receipt/stub.ts) from this file. Everything is made up.
 */
import { createPrivateKey, createPublicKey, sign as signWith, type KeyObject } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';

import { DEMO } from '../fixtures.ts';
import type { StubAnswer } from '../receipt/fixtures.ts';
import { EVENTS, LEDGER, NOW_ISO, TODAY, eventRow, markOf, memberMoney, months, playersOf, type Charge } from './club.ts';
import { query, respond, type Row } from './postgrest.ts';

export type DeskRequest = { method: string; url: URL; body: unknown; headers: IncomingHttpHeaders };

export const DESK = {
  team: DEMO.team,
  coach: DEMO.coach,
  timeZone: DEMO.timeZone,
};

/** The server's clock on the set (clock.cjs): the native set's moment, 2026-10-14 18:30 in Mexico City. */
export const SERVER_NOW = Date.parse(DEMO.now);

// -----------------------------------------------------------------------------------------------------------------
// The session. The web app verifies the access token itself against the project's published keys (team-auth.ts: jose
// jwtVerify with the JWKS at /auth/v1/.well-known/jwks.json, issuer <url>/auth/v1, audience authenticated; the proxy's
// getClaims does the same), so the set signs a real ES256 token with a key made for this run and the stub publishes
// the public half. The token expires in 2100: nothing ever refreshes it.
// -----------------------------------------------------------------------------------------------------------------

const b64url = (s: string | Buffer) => Buffer.from(s).toString('base64url');
const EXP = 4102444800; // 2100-01-01
const KID = 'film-set-key';

/**
 * The set's signing key: a throwaway P-256 key made for this fake project only (it signs nothing real, and the stub is
 * the only issuer that trusts it). Fixed, so a stub restarted while `next dev` keeps its cached JWKS still matches.
 */
const SET_KEY = {
  kty: 'EC',
  crv: 'P-256',
  x: 'b147uIiNxkVpQSe9hfgXhBcjFELvi43JZhW4LMVRx-o',
  y: '4YshyE7WA7TXvhkeLbw3766lZV8Eyx71zvBm-3FwW-I',
  d: 'K0IKG6paWhBWGPu6eCZBGumRGWwnzKrVlTbVI6Wwe2g',
};
let keys: { privateKey: KeyObject; jwk: Record<string, unknown> } | null = null;
function signingKey() {
  if (!keys) {
    const privateKey = createPrivateKey({ key: SET_KEY, format: 'jwk' });
    const publicKey = createPublicKey(privateKey);
    keys = { privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'ES256', use: 'sig', key_ops: ['verify'] } };
  }
  return keys;
}

export const USER = {
  id: DESK.coach.userId,
  aud: 'authenticated',
  role: 'authenticated',
  email: DESK.coach.email,
  email_confirmed_at: '2026-08-01T12:00:00Z',
  phone: '',
  confirmed_at: '2026-08-01T12:00:00Z',
  last_sign_in_at: '2026-10-14T12:00:00Z',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { full_name: DESK.coach.name },
  identities: [],
  created_at: '2026-08-01T12:00:00Z',
  updated_at: '2026-10-14T12:00:00Z',
  is_anonymous: false,
};

/** The coach's access token for a stub origin (the issuer is the stub's /auth/v1). */
export function accessToken(stubOrigin: string): string {
  const head = b64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: KID }));
  const body = b64url(
    JSON.stringify({
      iss: `${stubOrigin}/auth/v1`,
      sub: USER.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: USER.email,
      phone: '',
      user_metadata: USER.user_metadata,
      app_metadata: USER.app_metadata,
      exp: EXP,
      iat: 1786000000,
      session_id: '5e550000-0000-4000-8000-000000000001',
      aal: 'aal1',
      amr: [{ method: 'password', timestamp: 1786000000 }],
      is_anonymous: false,
    }),
  );
  // ES256 in a JWT is the raw r||s pair (IEEE P1363), not DER.
  const sig = signWith('sha256', Buffer.from(`${head}.${body}`), { key: signingKey().privateKey, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64url(sig)}`;
}

/** @supabase/ssr's cookie for this session: `sb-<host's first label>-auth-token`, `base64-` + base64url JSON, chunked. */
export function sessionCookies(stubOrigin: string): { name: string; value: string }[] {
  const name = `sb-${new URL(stubOrigin).hostname.split('.')[0]}-auth-token`;
  const session = {
    access_token: accessToken(stubOrigin),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: EXP,
    refresh_token: 'film-set-refresh',
    user: USER,
  };
  const value = `base64-${b64url(JSON.stringify(session))}`;
  const CHUNK = 3180;
  if (value.length <= CHUNK) return [{ name, value }];
  const out: { name: string; value: string }[] = [];
  for (let i = 0; i * CHUNK < value.length; i++) out.push({ name: `${name}.${i}`, value: value.slice(i * CHUNK, (i + 1) * CHUNK) });
  return out;
}

// -----------------------------------------------------------------------------------------------------------------
// The club's tables (DEMO + the native set's books)
// -----------------------------------------------------------------------------------------------------------------

const TOURS = ['sidebar', 'seasons', 'cuota', 'roster', 'attendance', 'stats', 'settings', 'parent-home', 'my-balance', 'dashboard', 'finance', 'balances', 'transactions', 'receipt'];
const CATEGORY_COLORS = ['#397BE9', '#44C352'];

const teamRow: Row = {
  id: DESK.team.id,
  name: DESK.team.name,
  primary_color: DESK.team.primaryColor,
  secondary_color: '#0A0A0C',
  logo_url: null,
  banner_url: null,
  city: 'Guadalajara',
  state: 'Jalisco',
  created_at: '2026-08-01T12:00:00Z',
  created_by: DESK.coach.userId,
  currency: 'MXN',
  default_locale: 'es-MX',
  description: null,
  document_footer_note: null,
  financial_contact_email: null,
  financial_contact_name: null,
  financial_contact_whatsapp: null,
  google_drive_url: null,
  instagram_url: null,
  invite_code: null,
  is_archived: false,
  archived_at: null,
  archive_warning_at: null,
  join_code: DESK.team.joinCode,
  join_code_shared_at: '2026-08-02T12:00:00Z',
  last_activity_at: '2026-10-14T18:00:00Z',
  max_roster_size: null,
  organization_id: null,
  payment_instructions: null,
  public_site_url: null,
  receipt_prefix: 'R',
  required_document_types: [],
  timezone: DESK.timeZone,
  visibility: 'private',
  whatsapp_group_link: null,
};

function memberRow(m: { id: string; userId: string | null; name: string; role: string; gender?: string; birth?: string; joined?: string }): Row {
  return {
    id: m.id,
    team_id: DESK.team.id,
    user_id: m.userId,
    display_name: m.name,
    nickname: null,
    role: m.role,
    status: 'active',
    participation_status: 'active',
    avatar_url: null,
    birth_date: m.birth ?? null,
    gender: m.gender ?? null,
    claim_status: m.userId ? 'claimed' : 'unclaimed',
    claim_token: null,
    client_uuid: null,
    invite_email: null,
    joined_at: `${m.joined ?? '2026-08-01'}T12:00:00Z`,
    joined_on: m.joined ?? '2026-08-01',
    member_id: null,
    needs_v6_onboarding: false,
    notification_prefs: {},
    person_id: null,
    removal_reason: null,
    removed_at: null,
    removed_by: null,
    setup_checklist_dismissed_at: '2026-08-20T12:00:00Z',
    setup_checklist_folded_at: '2026-08-20T12:00:00Z',
    setup_steps_skipped: [],
    title: null,
    web_tours_seen: TOURS,
  };
}

export const TABLES: Record<string, Row[]> = {
  teams: [teamRow],
  users: [
    {
      id: DESK.coach.userId,
      email: DESK.coach.email,
      full_name: DESK.coach.name,
      locale: 'es-MX',
      account_type: 'adult',
      avatar_url: null,
      created_at: '2026-08-01T12:00:00Z',
      date_of_birth: null,
      name_changed_at: null,
      phone: null,
      platform_admin: false,
      primary_role: 'coach',
    },
  ],
  team_members: [
    memberRow({ id: DESK.coach.memberId, userId: DESK.coach.userId, name: DESK.coach.name, role: 'head_coach' }),
    ...DEMO.players.map((p) => memberRow({ id: p.id, userId: null, name: p.name, role: 'player', gender: p.gender, birth: p.birth, joined: p.joined })),
  ],
  seasons: [
    {
      id: DEMO.season.id,
      team_id: DESK.team.id,
      name: DEMO.season.name,
      kind: 'competition',
      start_date: DEMO.season.startDate,
      end_date: DEMO.season.endDate,
      is_active: true,
      archived_at: null,
      age_date: null,
      created_at: '2026-08-01T12:00:00Z',
    },
  ],
  season_categories: DEMO.categories.map((c, i) => ({
    id: c.id,
    season_id: DEMO.season.id,
    team_id: DESK.team.id,
    name: c.name,
    sort_order: c.sortOrder,
    color: CATEGORY_COLORS[i] ?? null,
    gender: null,
    is_active: true,
    max_age: null,
    min_age: null,
    sport_type: 'flag_5',
    created_at: '2026-08-01T12:00:00Z',
  })),
};

TABLES.events = EVENTS.map((e) => eventRow(e, DESK.team.id, DEMO.season.id, DEMO.categories[e.cat].id, DESK.coach.userId));
TABLES.season_roster = DEMO.players.map((p, i) => ({
  id: `5e570000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  season_id: DEMO.season.id,
  season_category_id: DEMO.categories[p.cat].id,
  team_member_id: p.id,
  jersey_number: p.number,
  position: null,
  is_active: true,
  created_at: `${p.joined}T15:00:00Z`,
}));
TABLES.season_fee_config = [
  {
    id: 'fee00000-0000-4000-8000-000000000001',
    season_id: DEMO.season.id,
    team_id: DESK.team.id,
    amount_cents: DEMO.monthlyFeeCents,
    fee_name: DEMO.concepts[0].name,
    due_date: null,
    tag_id: null,
    created_at: '2026-08-10T15:00:00Z',
    created_by: DESK.coach.userId,
  },
];
TABLES.push_tokens = [];
TABLES.announcements = [];

// -----------------------------------------------------------------------------------------------------------------
// Money reads (get_balances_page, get_finance_desk, get_overview_page_data_v2, get_todo_summary)
// -----------------------------------------------------------------------------------------------------------------

const catOf = (memberId: string) => DEMO.players.find((p) => p.id === memberId)?.cat ?? -1;
const CONCEPT_COLORS = ['#DC692E', '#397BE9'];

function scopeCharge(args: Record<string, unknown>): (c: Charge) => boolean {
  const season = typeof args.p_season_id === 'string' ? args.p_season_id : null;
  const category = typeof args.p_season_category_id === 'string' ? args.p_season_category_id : null;
  return (c) => (!season || season === DEMO.season.id) && (!category || DEMO.categories[catOf(c.memberId)]?.id === category);
}

function balancesSummary(args: Record<string, unknown>) {
  const inScope = scopeCharge(args);
  const category = typeof args.p_season_category_id === 'string' ? args.p_season_category_id : null;
  const players = DEMO.players.filter((p) => !category || DEMO.categories[p.cat].id === category);
  const members = players.map((p) => {
    const m = memberMoney(p.id, inScope);
    const { lastPayment: _lp, bands: _b, ...rest } = m;
    return {
      memberId: p.id,
      userId: null,
      fullName: p.name,
      displayName: p.name,
      nickname: null,
      avatarUrl: null,
      gender: p.gender,
      joinedAt: `${p.joined}T12:00:00Z`,
      ...rest,
    };
  });
  const sum = (f: (m: (typeof members)[number]) => number) => members.reduce((s, m) => s + f(m), 0);
  const collected = sum((m) => m.totalPaidCents);
  const pending = sum((m) => m.currentOutstandingCents);
  const monday = addDaysIso(TODAY, -((new Date(`${TODAY}T12:00:00Z`).getUTCDay() + 6) % 7));
  const sunday = addDaysIso(monday, 6);
  const weekPays = LEDGER.payments.filter((p) => p.date >= monday && p.date <= sunday && players.some((x) => x.id === p.memberId));
  const dueWeek = LEDGER.charges.filter((c) => inScope(c) && c.dueDate >= monday && c.dueDate <= sunday && c.amountCents > c.paidCents);
  const recent = [...LEDGER.payments]
    .filter((p) => players.some((x) => x.id === p.memberId))
    .sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt))
    .slice(0, 10)
    .map((p) => ({ id: p.id, memberId: p.memberId, playerName: DEMO.players.find((x) => x.id === p.memberId)?.name ?? '', amountCents: p.amountCents, paymentDate: p.date, paymentMethod: p.method }));
  const memberMap: Record<string, string[]> = {};
  for (const c of DEMO.categories) memberMap[c.id] = DEMO.players.filter((p) => DEMO.categories[p.cat].id === c.id).map((p) => p.id);
  return {
    asOfToday: TODAY,
    watermarkDate: TODAY,
    teamCurrency: 'MXN',
    generalSeasonId: DEMO.generalSeasonId,
    activeSeasonId: DEMO.season.id,
    scope: { seasonId: (args.p_season_id as string | null) ?? null, practiceGroupId: null, seasonCategoryId: category },
    seasons: [
      { id: DEMO.season.id, name: DEMO.season.name, kind: 'temporada', startDate: DEMO.season.startDate, endDate: DEMO.season.endDate, isActive: true, archivedAt: null },
      { id: DEMO.generalSeasonId, name: 'Operaciones del equipo', kind: 'general', startDate: DEMO.season.startDate, endDate: '2099-12-31', isActive: true, archivedAt: null },
    ],
    practiceGroups: [],
    concepts: DEMO.concepts.map((c, i) => ({ id: c.id, name: c.name, color: CONCEPT_COLORS[i] ?? '#9999A0' })),
    seasonCategories: DEMO.categories.map((c, i) => ({ id: c.id, name: c.name, color: ['#397BE9', '#44C352'][i] ?? null })),
    seasonCategoryMemberMap: memberMap,
    recurringFees: [
      {
        id: 'fee10000-0000-4000-8000-000000000001',
        name: DEMO.concepts[0].name,
        amountCents: DEMO.monthlyFeeCents,
        frequency: 'monthly',
        dueDay: 20,
        startDate: '2026-09-01',
        endDate: DEMO.season.endDate,
        isActive: true,
        autoAssignNewPlayers: true,
        createdAt: '2026-08-20T15:00:00Z',
        periodsGenerated: DEMO.months.length,
        tag: null,
      },
    ],
    wizardData: {
      competitions: [
        {
          id: DEMO.season.id,
          name: DEMO.season.name,
          isActive: true,
          memberIds: DEMO.players.map((p) => p.id),
          categories: DEMO.categories.map((c, i) => ({ id: c.id, name: c.name, color: ['#397BE9', '#44C352'][i] ?? null, memberIds: memberMap[c.id] })),
        },
      ],
      practiceGroups: [],
    },
    carryoverData: null,
    members,
    formerMembers: [],
    recentPayments: recent,
    analytics: {
      totalOwed: sum((m) => m.totalOwedCents),
      totalCollected: collected,
      totalForgiven: 0,
      totalOutstanding: pending + sum((m) => m.upcomingOutstandingCents),
      totalCurrentOutstanding: pending,
      totalUpcoming: sum((m) => m.upcomingOutstandingCents),
      collectionRate: collected + pending > 0 ? Math.round((collected / (collected + pending)) * 1000) / 10 : 0,
      collectionRatePrevMonth: null,
      collectionBase: collected + pending,
      totalOverdue: sum((m) => m.overdueCents),
      departedOverdueCents: 0,
      agingDistribution: {
        overdue: members.filter((m) => m.agingTier === 'overdue').length,
        current: members.filter((m) => m.agingTier === 'current').length,
        paidUp: members.filter((m) => m.agingTier === 'paidUp').length,
        noCharges: members.filter((m) => m.agingTier === 'noCharges').length,
      },
      dueThisWeek: {
        amountDue: dueWeek.reduce((s, c) => s + c.amountCents - c.paidCents, 0),
        playerCount: new Set(dueWeek.map((c) => c.memberId)).size,
        collectedThisWeek: weekPays.reduce((s, p) => s + p.amountCents, 0),
        paymentCountThisWeek: weekPays.length,
      },
      forgivenPlayerCount: 0,
      forgivenReason: null,
      feeCollectionSnapshot: [],
      owingPlayerCount: members.filter((m) => m.currentOutstandingCents > 0).length,
      totalPlayerCount: members.length,
      departedOutstandingCents: 0,
      departedOwingCount: 0,
    },
  };
}

function addDaysIso(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function financeDesk() {
  return {
    asOf: TODAY,
    months: months(),
    members: DEMO.players.map((p) => {
      const m = memberMoney(p.id);
      return {
        memberId: p.id,
        onRoster: true,
        bands: m.bands,
        lastPayment: m.lastPayment ? { id: m.lastPayment.id, date: m.lastPayment.date, amountCents: m.lastPayment.amountCents, method: m.lastPayment.method } : null,
      };
    }),
  };
}

function overview(args: Record<string, unknown>) {
  const f = (args.p_filters ?? {}) as Record<string, unknown>;
  const all = DEMO.players.map((p) => memberMoney(p.id));
  const sum = (g: (m: (typeof all)[number]) => number) => all.reduce((s, m) => s + g(m), 0);
  const collected = LEDGER.payments.reduce((s, p) => s + p.amountCents, 0);
  // The running total of money in, day by day from the season's start.
  const byDay = new Map<string, number>();
  for (const p of LEDGER.payments) byDay.set(p.date, (byDay.get(p.date) ?? 0) + p.amountCents);
  let run = 0;
  const chartData = [...byDay.keys()].sort().map((d) => {
    run += byDay.get(d)!;
    return { date: d, cumulative: run, dayAmount: byDay.get(d)!, dayForgiven: 0, dayRefunded: 0 };
  });
  const isAll = f.isAll !== false;
  return {
    teamCurrency: 'MXN',
    generalSeasonId: DEMO.generalSeasonId,
    activeSeasonId: DEMO.season.id,
    scope: { isAll, isGeneral: f.isGeneral === true, seasonId: (f.seasonId as string | null) ?? null },
    seasons: [
      { id: DEMO.season.id, name: DEMO.season.name, kind: 'temporada', startDate: DEMO.season.startDate, endDate: DEMO.season.endDate, isActive: true, archivedAt: null },
      { id: DEMO.generalSeasonId, name: 'Operaciones del equipo', kind: 'general', startDate: DEMO.season.startDate, endDate: null, isActive: true, archivedAt: null },
    ],
    currentSeason: { id: DEMO.season.id, name: DEMO.season.name, kind: 'temporada', startDate: DEMO.season.startDate },
    seasonCategoriesAllSeasons: DEMO.categories.map((c) => ({ id: c.id, name: c.name, season_id: DEMO.season.id })),
    seasonCategories: isAll ? null : DEMO.categories.map((c, i) => ({ id: c.id, name: c.name, color: ['#397BE9', '#44C352'][i] ?? null })),
    financialCategories: [],
    summary: { totalExpenses: 0, otherIncome: 0, paymentsCollected: collected, totalCollected: collected, netBalance: collected, byCategory: [] },
    hasEntries: isAll ? null : true,
    pnlByConcept: isAll ? null : [],
    pnlByBucket: isAll
      ? [
          {
            seasonId: DEMO.season.id,
            name: DEMO.season.name,
            kind: 'temporada',
            startDate: DEMO.season.startDate,
            endDate: DEMO.season.endDate,
            archivedAt: null,
            isActive: true,
            charged: sum((m) => m.totalOwedCents),
            collected,
            otherIncome: 0,
            expenses: 0,
            net: collected,
          },
        ]
      : null,
    uncategorizedRows: isAll ? [] : null,
    recurringFees: [],
    recurringExpenses: isAll ? [] : null,
    playerMemberCount: DEMO.players.length,
    activePlayers: null,
    pnlObligations: null,
    heroChart: {
      totalOwed: sum((m) => m.totalOwedCents),
      totalCurrentOutstanding: sum((m) => m.currentOutstandingCents),
      totalUpcoming: sum((m) => m.upcomingOutstandingCents),
      totalForgiven: 0,
      departedOutstandingCents: 0,
      departedOwingCount: 0,
      totalOverdue: sum((m) => m.overdueCents),
      seasonStartDate: DEMO.season.startDate,
      chartData,
    },
  };
}

/** The day-one guide, every step done (this club has been running since August). */
const GUIDE = {
  ok: true,
  steps: { fees: true, players: true, inviteFamilies: true, payment: true },
  desk: { competition: true, practices: true, joinPending: 0, codeShared: true },
  skipped: [],
  folded_at: '2026-08-20T12:00:00Z',
  dismissed_at: '2026-08-20T12:00:00Z',
};

function todoSummary() {
  const all = DEMO.players.map((p) => memberMoney(p.id));
  const late = all.reduce((s, m) => s + m.overdueCents, 0);
  return {
    ok: true,
    dayOne: false,
    requests: { count: 0, items: [] },
    decisions: { count: 0, names: [], addedBy: [] },
    unmarked: { count: 0, latest: null, oldestStart: null },
    late: { cents: late, players: all.filter((m) => m.overdueCents > 0).length, former: 0 },
    setup: GUIDE,
  };
}

// -----------------------------------------------------------------------------------------------------------------
// Attendance grid (get_team_attendance_grid, v1: events, members, marks, cells)
// -----------------------------------------------------------------------------------------------------------------

function attendanceGrid(args: Record<string, unknown>) {
  const after = typeof args.p_start_after === 'string' ? args.p_start_after : '0000';
  const before = typeof args.p_end_before === 'string' ? args.p_end_before : '9999';
  const counted = EVENTS.filter((e) => e.start >= after && e.start < before && e.end <= NOW_ISO);
  const members = DEMO.players.map((p) => p.id);
  const marks: [string | null, string | null, string | null][] = [];
  const cells: [number, number, number][] = [];
  counted.forEach((e, ei) => {
    for (const p of playersOf(e.cat)) {
      const m = markOf(e, p.id);
      marks.push([m.status, m.arrival, null]);
      cells.push([ei, members.indexOf(p.id), marks.length]);
    }
  });
  return {
    v: 1,
    events: counted.map((e) => [e.id, e.type, 'category', DEMO.season.id, DEMO.categories[e.cat].id, null, e.start, true]),
    members,
    marks,
    cells,
  };
}

// -----------------------------------------------------------------------------------------------------------------
// RPCs
// -----------------------------------------------------------------------------------------------------------------

function requestContext(): unknown {
  return {
    sessionAlive: true,
    team: { id: DESK.team.id, name: DESK.team.name, primary_color: DESK.team.primaryColor, logo_url: null, is_archived: false, timezone: DESK.timeZone },
    membership: { member_id: DESK.coach.memberId, role: 'head_coach', web_tours_seen: TOURS },
    permissions: [],
    ownFinanceGrant: false,
    teamSeasons: [{ id: DEMO.season.id, name: DEMO.season.name, is_active: true, archived_at: null }],
    activeSeasons: [
      {
        id: DEMO.season.id,
        name: DEMO.season.name,
        categories: DEMO.categories.map((c, i) => ({ id: c.id, name: c.name, color: CATEGORY_COLORS[i] ?? null })),
      },
    ],
    counters: { pendingInvites: 0, unreadAnnouncements: 0 },
    teams: [
      {
        id: DESK.team.id,
        name: DESK.team.name,
        logo_url: null,
        primary_color: DESK.team.primaryColor,
        is_archived: false,
        role: 'head_coach',
        member_id: DESK.coach.memberId,
        needs_v6_onboarding: false,
      },
    ],
  };
}

const RPC: Record<string, (args: Record<string, unknown>) => unknown> = {
  get_request_context: () => requestContext(),
  record_page_timing: () => null,
  get_balances_page: (a) => ({ summary: balancesSummary(a), credit: { holders: [] } }),
  get_finance_desk: () => financeDesk(),
  get_overview_page_data_v2: (a) => overview(a),
  get_setup_checklist_state: () => GUIDE,
  get_todo_summary: () => todoSummary(),
  list_family_notices: () => [],
  get_team_attendance_grid: (a) => attendanceGrid(a),
};

// -----------------------------------------------------------------------------------------------------------------
// Answers
// -----------------------------------------------------------------------------------------------------------------

const ok = (json: unknown): StubAnswer => ({ status: 200, json });

export function answerDesk(req: DeskRequest): StubAnswer | null {
  const path = req.url.pathname;
  if (path.startsWith('/rest/v1/rpc/')) {
    const fn = RPC[path.slice('/rest/v1/rpc/'.length)];
    if (!fn) return null;
    const args = (req.body && typeof req.body === 'object' ? req.body : Object.fromEntries(req.url.searchParams)) as Record<string, unknown>;
    return ok(fn(args));
  }
  if (path.startsWith('/rest/v1/') && (req.method === 'GET' || req.method === 'HEAD')) {
    const table = TABLES[path.slice('/rest/v1/'.length)];
    if (!table) return null;
    const read = query(req.url, table);
    if (read.problem) return null;
    return respond(req, read.rows);
  }
  if (path === '/auth/v1/.well-known/jwks.json') return ok({ keys: [signingKey().jwk] });
  if (path === '/auth/v1/user' && req.method === 'GET') return ok(USER);
  return null;
}
