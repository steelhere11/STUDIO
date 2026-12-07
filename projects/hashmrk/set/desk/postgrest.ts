/**
 * A small PostgREST for the desk set: filters, order, limit and the single-object and count conventions over
 * in-memory rows. Enough for the plain table reads the web app's pages make; anything it cannot read faithfully
 * (an `or=` filter, an unknown operator) is refused, so a page never silently gets the wrong rows.
 */
import type { IncomingHttpHeaders } from 'node:http';

import type { StubAnswer } from '../receipt/fixtures.ts';

export type Row = Record<string, unknown>;

/** The value at a dotted path (embedded objects: `teams.name`). */
function at(row: Row, col: string): unknown {
  let v: unknown = row;
  for (const k of col.split('.')) {
    if (v === null || typeof v !== 'object') return undefined;
    v = (v as Row)[k];
  }
  return v;
}

function parseList(v: string): string[] {
  const inner = v.replace(/^\(/, '').replace(/\)$/, '');
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of inner) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur !== '' || inner.endsWith(',')) out.push(cur);
  return out;
}

const cmp = (a: unknown, b: string): number => {
  if (typeof a === 'number') return a - Number(b);
  const sa = String(a);
  return sa < b ? -1 : sa > b ? 1 : 0;
};

/** One `op.value` test on a value; null when the operator is unknown. */
function test(value: unknown, expr: string): boolean | null {
  let neg = false;
  let e = expr;
  if (e.startsWith('not.')) {
    neg = true;
    e = e.slice(4);
  }
  const dot = e.indexOf('.');
  const op = e.slice(0, dot);
  const arg = e.slice(dot + 1);
  let r: boolean;
  switch (op) {
    case 'eq':
      r = value !== null && value !== undefined && String(value) === arg;
      break;
    case 'neq':
      r = value !== null && value !== undefined && String(value) !== arg;
      break;
    case 'in':
      r = value !== null && value !== undefined && parseList(arg).includes(String(value));
      break;
    case 'is':
      r = arg === 'null' ? value === null || value === undefined : arg === 'true' ? value === true : arg === 'false' ? value === false : false;
      break;
    case 'gt':
      r = value !== null && value !== undefined && cmp(value, arg) > 0;
      break;
    case 'gte':
      r = value !== null && value !== undefined && cmp(value, arg) >= 0;
      break;
    case 'lt':
      r = value !== null && value !== undefined && cmp(value, arg) < 0;
      break;
    case 'lte':
      r = value !== null && value !== undefined && cmp(value, arg) <= 0;
      break;
    case 'like':
    case 'ilike': {
      const re = new RegExp(`^${arg.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[*%]/g, '.*')}$`, op === 'ilike' ? 'i' : '');
      r = value !== null && value !== undefined && re.test(String(value));
      break;
    }
    case 'cs': {
      const want = parseList(arg.replace(/^\{/, '(').replace(/\}$/, ')'));
      r = Array.isArray(value) && want.every((w) => (value as unknown[]).map(String).includes(w));
      break;
    }
    case 'ov': {
      const want = parseList(arg.replace(/^\{/, '(').replace(/\}$/, ')'));
      r = Array.isArray(value) && want.some((w) => (value as unknown[]).map(String).includes(w));
      break;
    }
    default:
      return null;
  }
  return neg ? !r : r;
}

const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'on_conflict', 'columns']);

export type Read = { rows: Row[]; problem: string | null };

/** Applies the query's filters, order and range to `rows`. */
export function query(url: URL, rows: Row[]): Read {
  let out = rows;
  for (const [key, value] of url.searchParams) {
    if (RESERVED.has(key)) continue;
    if (key === 'or' || key === 'and') {
      // Flat groups only: or=(a.op.v,b.op.v). A nested group is refused.
      const parts = parseList(value);
      if (parts.some((x) => /^(or|and|not\.or|not\.and)\(/.test(x))) return { rows: [], problem: `nested ${key}= filter` };
      const terms = parts.map((x) => {
        const d = x.indexOf('.');
        return { col: x.slice(0, d), expr: x.slice(d + 1) };
      });
      const kept: Row[] = [];
      for (const r of out) {
        const results = terms.map((t) => test(at(r, t.col), t.expr));
        if (results.some((x) => x === null)) return { rows: [], problem: `operator in ${key}=${value}` };
        if (key === 'or' ? results.some(Boolean) : results.every(Boolean)) kept.push(r);
      }
      out = kept;
      continue;
    }
    if (key.includes('.') && !/^[a-z_]+\.[a-z_]+$/.test(key)) return { rows: [], problem: `filter ${key}` };
    const filtered: Row[] = [];
    for (const r of out) {
      const t = test(at(r, key), value);
      if (t === null) return { rows: [], problem: `operator in ${key}=${value}` };
      if (t) filtered.push(r);
    }
    out = filtered;
  }
  const order = url.searchParams.get('order');
  if (order) {
    const keys = order.split(',').map((o) => {
      const [col, dir = 'asc', nulls] = o.split('.');
      return { col, desc: dir === 'desc', nullsFirst: nulls ? nulls === 'nullsfirst' : dir === 'desc' };
    });
    out = [...out].sort((a, b) => {
      for (const k of keys) {
        const x = at(a, k.col);
        const y = at(b, k.col);
        if (x === y) continue;
        if (x === null || x === undefined) return k.nullsFirst ? -1 : 1;
        if (y === null || y === undefined) return k.nullsFirst ? 1 : -1;
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
        if (c !== 0) return k.desc ? -c : c;
      }
      return 0;
    });
  }
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = url.searchParams.get('limit');
  out = out.slice(offset, limit ? offset + Number(limit) : undefined);
  return { rows: out, problem: null };
}

/**
 * The HTTP answer for rows: `.single()` / `.maybeSingle()` (Accept: application/vnd.pgrst.object+json) get one object
 * (406 when not exactly one), `count=exact` gets a Content-Range, HEAD gets no body.
 */
export function respond(req: { method: string; headers: IncomingHttpHeaders }, rows: Row[], total = rows.length): StubAnswer {
  const accept = String(req.headers.accept ?? '');
  const prefer = String(req.headers.prefer ?? '');
  const headers: Record<string, string> = {};
  if (prefer.includes('count=')) headers['content-range'] = rows.length ? `0-${rows.length - 1}/${total}` : `*/${total}`;
  if (accept.includes('vnd.pgrst.object')) {
    if (rows.length !== 1) {
      return {
        status: 406,
        json: { code: 'PGRST116', details: `The result contains ${rows.length} rows`, hint: null, message: 'JSON object requested, multiple (or no) rows returned' },
        headers,
      };
    }
    return { status: 200, json: rows[0], headers };
  }
  return { status: 200, json: rows, headers };
}
