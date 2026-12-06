/**
 * The film's edits as the studio holds them: what is saved (edits.json), the
 * working draft, and undo/redo. Every panel changes the draft through
 * `change()`; Save writes it to the repo through the dev server.
 */
import type { FilmEdits } from '../core/edits';

/** Drop empty objects and undefined values, so a reset field leaves no trace in edits.json. */
export function prune<T>(v: T): T {
  if (Array.isArray(v)) return v.map(prune) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const p = prune(x);
      if (p === undefined) continue;
      if (p && typeof p === 'object' && !Array.isArray(p) && Object.keys(p).length === 0) continue;
      out[k] = p;
    }
    return out as T;
  }
  return v;
}

const same = (a: unknown, b: unknown) => JSON.stringify(prune(a)) === JSON.stringify(prune(b));

export class EditsStore {
  saved: FilmEdits;
  draft: FilmEdits;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private lastKey = '';
  private lastAt = 0;
  private listeners: ((why: 'change' | 'save' | 'load', key: string) => void)[] = [];

  constructor(
    readonly filmId: string,
    saved: FilmEdits,
  ) {
    this.saved = prune(structuredClone(saved));
    this.draft = structuredClone(this.saved);
  }

  get dirty(): boolean {
    return !same(this.draft, this.saved);
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }

  onChange(f: (why: 'change' | 'save' | 'load', key: string) => void) {
    this.listeners.push(f);
  }
  private emit(why: 'change' | 'save' | 'load', key = '') {
    for (const f of this.listeners) f(why, key);
  }

  /**
   * Change the draft. Changes with the same `key` within a second (one slider
   * drag, one viewport drag) are one undo step.
   */
  change(fn: (d: FilmEdits) => void, key = '') {
    const now = performance.now();
    if (!(key && key === this.lastKey && now - this.lastAt < 1000)) {
      this.undoStack.push(JSON.stringify(this.draft));
      if (this.undoStack.length > 200) this.undoStack.shift();
      this.redoStack = [];
    }
    this.lastKey = key;
    this.lastAt = now;
    fn(this.draft);
    this.draft = prune(this.draft);
    this.emit('change', key);
  }

  undo() {
    const s = this.undoStack.pop();
    if (s === undefined) return;
    this.redoStack.push(JSON.stringify(this.draft));
    this.draft = JSON.parse(s);
    this.lastKey = '';
    this.emit('load');
  }

  redo() {
    const s = this.redoStack.pop();
    if (s === undefined) return;
    this.undoStack.push(JSON.stringify(this.draft));
    this.draft = JSON.parse(s);
    this.lastKey = '';
    this.emit('load');
  }

  /** Back to what is saved. */
  revert() {
    if (!this.dirty) return;
    this.undoStack.push(JSON.stringify(this.draft));
    this.draft = structuredClone(this.saved);
    this.emit('load');
  }

  /** Write the draft to projects/<project>/films/<film>/edits.json. */
  async save(): Promise<string> {
    const body = prune(this.draft);
    const r = await fetch(`/__studio/edits?film=${encodeURIComponent(this.filmId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = (await r.json()) as { saved?: string; error?: string };
    if (!r.ok) throw new Error(j.error ?? `save failed (${r.status})`);
    this.saved = structuredClone(body);
    this.emit('save');
    return j.saved ?? 'edits.json';
  }
}
