/**
 * Where the studio keeps a film's edits.
 *
 * - On the dev server (`npm run studio`): the film's edits.json in the repo,
 *   through the studio's server (`/__studio/edits`).
 * - Hosted (the studio published as a claude.ai page): the page's database,
 *   one document per film (`edits/<project>-<film>`), which Claude reads and
 *   copies into the repo's edits.json. With no database (signed out, or the
 *   page opened somewhere else), the browser's own storage, with a warning.
 */
import type { FilmEdits } from '../core/edits';
import { HOSTED } from '../engine/assets';

interface Snapshot {
  exists: boolean;
  data(): unknown;
}
interface DocRef {
  get(): Promise<Snapshot>;
  set(data: unknown): Promise<unknown>;
}
interface Db {
  doc(path: string): DocRef;
}
type Claude = { use(name: string): Promise<unknown> };

let dbPromise: Promise<Db | null> | null = null;
function db(): Promise<Db | null> {
  dbPromise ??= (async () => {
    const claude = (window as unknown as { claude?: Claude }).claude;
    if (!claude?.use) return null;
    try {
      return ((await Promise.race([claude.use('db'), new Promise((r) => setTimeout(() => r(null), 10000))])) as Db | null) ?? null;
    } catch {
      return null;
    }
  })();
  return dbPromise;
}

const docPath = (filmId: string) => `edits/${filmId.replace(/[^\w-]+/g, '-')}`;
const localKey = (filmId: string) => `studio.edits.${filmId}`;

/** Where Save writes, in words for the status line. */
export let savedWhere = HOSTED ? 'this page' : 'edits.json';

export async function loadFilmEdits(filmId: string): Promise<FilmEdits> {
  if (!HOSTED) {
    try {
      const r = await fetch(`/__studio/edits?film=${encodeURIComponent(filmId)}`, { cache: 'no-store' });
      return r.ok ? ((await r.json()) as FilmEdits) : {};
    } catch {
      return {};
    }
  }
  const d = await db();
  if (d) {
    savedWhere = 'the studio page (Claude reads it)';
    try {
      const snap = await d.doc(docPath(filmId)).get();
      const v = snap.exists ? (snap.data() as { edits?: FilmEdits } | null) : null;
      return structuredClone(v?.edits ?? {});
    } catch (err) {
      console.warn('db read failed', err);
    }
  }
  savedWhere = 'this browser only (not shared with Claude)';
  try {
    return JSON.parse(localStorage.getItem(localKey(filmId)) ?? '{}') as FilmEdits;
  } catch {
    return {};
  }
}

/** Save; returns where it went. */
export async function saveFilmEdits(filmId: string, edits: FilmEdits): Promise<string> {
  if (!HOSTED) {
    const r = await fetch(`/__studio/edits?film=${encodeURIComponent(filmId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(edits),
    });
    const j = (await r.json()) as { saved?: string; error?: string };
    if (!r.ok) throw new Error(j.error ?? `save failed (${r.status})`);
    return j.saved ?? 'edits.json';
  }
  const d = await db();
  if (d) {
    await d.doc(docPath(filmId)).set({ film: filmId, edits, savedAt: new Date().toISOString() });
    return 'the studio page (Claude reads it)';
  }
  localStorage.setItem(localKey(filmId), JSON.stringify(edits));
  return 'this browser only (not shared with Claude)';
}
