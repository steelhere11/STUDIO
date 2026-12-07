/**
 * The desk set's club, derived from the native set's DEMO and its books (../fixtures.ts): the calendar (practices per
 * category, Saturday games), every attendance mark, and the money as the web app's reads report it. Pure data and
 * functions of DEMO: the same answers every run.
 */
import { DEMO, demoLedger, type Charge, type Payment } from '../fixtures.ts';

export const TODAY = DEMO.today; // 2026-10-14, Wednesday
export const ZONE = DEMO.timeZone;
/** Mexico City is UTC-6 all year (no DST since 2022): a local wall time → ISO instant. */
export const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00-06:00`).toISOString();
export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const dow = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
export const NOW_ISO = new Date(DEMO.now).toISOString();

const id = (block: string, n: number) => `${block}-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A stable hash in [0, 1) of a string (the marks' spread: same every run). */
export function h01(s: string): number {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619);
  x ^= x >>> 13;
  x = Math.imul(x, 0x5bd1e995);
  x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

// -----------------------------------------------------------------------------------------------------------------
// The calendar
// -----------------------------------------------------------------------------------------------------------------

export const PLACE = 'Campo Municipal · Cancha 2';
/** Practices: Sub-10 Monday and Wednesday 17:00–18:30; Sub-12 Tuesday and Thursday 18:00–19:30. */
const PRACTICE = [
  { cat: 0, days: [1, 3], start: '17:00', end: '18:30' },
  { cat: 1, days: [2, 4], start: '18:00', end: '19:30' },
];
/** Saturday games (both categories play the same opponent's club). */
const GAMES: { day: string; opponent: string; us?: number; them?: number }[] = [
  { day: '2026-09-05', opponent: 'Águilas', us: 21, them: 14 },
  { day: '2026-09-19', opponent: 'Toros', us: 28, them: 21 },
  { day: '2026-10-03', opponent: 'Lobos', us: 14, them: 20 },
  { day: '2026-10-17', opponent: 'Pumas' },
  { day: '2026-10-31', opponent: 'Águilas' },
];

export type ClubEvent = {
  id: string;
  type: 'practice' | 'game';
  title: string;
  cat: number;
  start: string;
  end: string;
  day: string;
  opponent: string | null;
  us: number | null;
  them: number | null;
};

function buildEvents(): ClubEvent[] {
  const out: ClubEvent[] = [];
  let n = 0;
  for (let day = DEMO.season.startDate; day <= DEMO.season.endDate; day = addDays(day, 1)) {
    for (const p of PRACTICE) {
      if (!p.days.includes(dow(day))) continue;
      n++;
      out.push({
        id: id('e7e00000', n),
        type: 'practice',
        title: `Práctica ${DEMO.categories[p.cat].name}`,
        cat: p.cat,
        start: at(day, p.start),
        end: at(day, p.end),
        day,
        opponent: null,
        us: null,
        them: null,
      });
    }
    const g = GAMES.find((x) => x.day === day);
    if (g) {
      DEMO.categories.forEach((_c, cat) => {
        n++;
        out.push({
          id: id('e7e00000', n),
          type: 'game',
          title: `vs ${g.opponent}`,
          cat,
          start: at(day, cat === 0 ? '09:00' : '11:00'),
          end: at(day, cat === 0 ? '10:00' : '12:00'),
          day,
          opponent: g.opponent,
          us: g.us ?? null,
          them: g.them ?? null,
        });
      });
    }
  }
  return out;
}
export const EVENTS = buildEvents();

/** An event's row (events, select=*). */
export function eventRow(e: ClubEvent, teamId: string, seasonId: string, categoryId: string, coachUserId: string) {
  return {
    id: e.id,
    team_id: teamId,
    season_id: seasonId,
    season_category_id: categoryId,
    practice_group_id: null,
    scope: 'category',
    type: e.type,
    title: e.title,
    description: null,
    start_time: e.start,
    end_time: e.end,
    location: PLACE,
    location_address: null,
    location_lat: null,
    location_lng: null,
    location_url: null,
    opponent: e.opponent,
    result_outcome: e.us === null ? null : e.us > (e.them ?? 0) ? 'win' : e.us < (e.them ?? 0) ? 'loss' : 'tie',
    result_score_us: e.us,
    result_score_them: e.them,
    result_forfeit: false,
    approval_status: 'approved',
    attendance_closed_at: e.end < NOW_ISO ? e.end : null,
    attendance_closed_by: null,
    attendance_reopened_at: null,
    auto_close_override_minutes: null,
    cancellation_reason: null,
    cancelled_at: null,
    cancelled_by: null,
    client_uuid: null,
    created_at: '2026-08-10T15:00:00Z',
    is_generated: e.type === 'practice',
    late_threshold_override_minutes: null,
    pending_changes: null,
    qr_rotation_override_seconds: null,
    stats_finalized_at: null,
    stats_finalized_by: null,
    submitted_by: coachUserId,
    uniform_id: null,
    updated_at: null,
  };
}

// -----------------------------------------------------------------------------------------------------------------
// Attendance: every past event of a player's category is marked (a few absences, a few late arrivals)
// -----------------------------------------------------------------------------------------------------------------

export type Mark = { eventId: string; memberId: string; status: 'present' | 'absent_excused' | 'absent_unexcused'; arrival: string | null };

export function markOf(e: ClubEvent, memberId: string): Mark {
  const r = h01(`${e.id}|${memberId}`);
  // Most come; a few miss (some excused); a few arrive late (arrival = minutes after start).
  const status = r < 0.07 ? 'absent_unexcused' : r < 0.12 ? 'absent_excused' : 'present';
  const late = status === 'present' && h01(`late|${e.id}|${memberId}`) < 0.1;
  return { eventId: e.id, memberId, status, arrival: late ? 'late' : status === 'present' ? 'on_time' : null };
}

export const playersOf = (cat: number) => DEMO.players.filter((p) => p.cat === cat);

// -----------------------------------------------------------------------------------------------------------------
// Money: the books of the native set (the same charges, payments, folios), as the web app's reads report them
// -----------------------------------------------------------------------------------------------------------------

export const LEDGER = demoLedger();
const outstanding = (c: Charge) => c.amountCents - c.paidCents;
/** A charge counts as current once its period (or, without one, its creation) has started. */
const isCurrent = (c: Charge) => (c.periodStart ?? c.createdAt.slice(0, 10)) <= TODAY;
const chargesOf = (memberId: string) => LEDGER.charges.filter((c) => c.memberId === memberId);
const paymentsOf = (memberId: string) => LEDGER.payments.filter((p) => p.memberId === memberId);

export function memberMoney(memberId: string, inScope: (c: Charge) => boolean = () => true) {
  const cs = chargesOf(memberId).filter(inScope);
  const cur = cs.filter(isCurrent);
  const up = cs.filter((c) => !isCurrent(c));
  const open = cs.filter((c) => outstanding(c) > 0);
  const late = open.filter((c) => c.dueDate < TODAY);
  const sum = (xs: Charge[], f: (c: Charge) => number) => xs.reduce((s, c) => s + f(c), 0);
  const pays = paymentsOf(memberId);
  const currentOutstanding = sum(cur, outstanding);
  const overdue = sum(late, outstanding);
  return {
    currentAssessedCents: sum(cur, (c) => c.amountCents),
    currentSettledCents: sum(cur, (c) => c.paidCents),
    upcomingAssessedCents: sum(up, (c) => c.amountCents),
    upcomingSettledCents: sum(up, (c) => c.paidCents),
    forgivenCents: 0,
    currentOutstandingCents: currentOutstanding,
    upcomingOutstandingCents: sum(up, outstanding),
    totalOwedCents: sum(cs, (c) => c.amountCents),
    totalPaidCents: sum(cs, (c) => c.paidCents),
    openCount: open.length,
    oldestUnpaidDue: open.map((c) => c.dueDate).sort()[0] ?? null,
    overdueCents: overdue,
    agingTier: (cs.length === 0 ? 'noCharges' : overdue > 0 ? 'overdue' : currentOutstanding > 0 ? 'current' : 'paidUp') as
      | 'overdue'
      | 'current'
      | 'paidUp'
      | 'noCharges',
    lastPaymentAt: pays.length ? pays.map((p) => p.createdAt).sort().at(-1)! : null,
    lastPayment: pays.length ? [...pays].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1)! : null,
    /** Por vencer · 1–30 · 31–60 · 60+ days late (Σ = her pending). */
    bands: [0, 1, 2, 3].map((b) =>
      sum(
        open.filter((c) => {
          const days = Math.round((Date.parse(`${TODAY}T12:00:00Z`) - Date.parse(`${c.dueDate}T12:00:00Z`)) / 86400000);
          return b === 0 ? days <= 0 : b === 1 ? days >= 1 && days <= 30 : b === 2 ? days >= 31 && days <= 60 : days > 60;
        }),
        outstanding,
      ),
    ) as [number, number, number, number],
  };
}

/** Months of the season so far, 'YYYY-MM-01', charged (by period or creation) and collected (by payment date). */
export function months(): { m: string; chargedCents: number; collectedCents: number }[] {
  const keys = new Set<string>();
  for (let d = DEMO.season.startDate.slice(0, 7); d <= TODAY.slice(0, 7); d = addDays(`${d}-28`, 7).slice(0, 7)) keys.add(d);
  return [...keys].sort().map((k) => ({
    m: `${k}-01`,
    chargedCents: LEDGER.charges.filter((c) => (c.periodStart ?? c.createdAt).slice(0, 7) === k).reduce((s, c) => s + c.amountCents, 0),
    collectedCents: LEDGER.payments.filter((p) => p.date.slice(0, 7) === k).reduce((s, p) => s + p.amountCents, 0),
  }));
}

export type { Charge, Payment };
