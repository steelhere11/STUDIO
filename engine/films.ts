import { realize, type FilmEdits, type FilmExport } from '../core/edits';
import type { Film } from '../core/film';

// Every film in every project: projects/<project>/films/<film>/film.ts
const modules = import.meta.glob<{ default: FilmExport }>('../projects/*/films/*/film.ts');

const idOf = (path: string) => path.replace('../projects/', '').replace('/films/', '/').replace('/film.ts', '');

export const filmIds: string[] = Object.keys(modules).map(idOf).sort();

/** The film module's export: a Film, or a factory of its edits. */
export async function loadFilmExport(id: string): Promise<FilmExport> {
  const key = Object.keys(modules).find((k) => idOf(k) === id);
  if (!key) throw new Error(`No film "${id}". Known: ${filmIds.join(', ')}`);
  return (await modules[key]()).default;
}

/** The film's saved edits (projects/<p>/films/<f>/edits.json), served by the studio's dev server; {} if none. */
export async function loadEdits(id: string): Promise<FilmEdits> {
  try {
    const r = await fetch(`/__studio/edits?film=${encodeURIComponent(id)}`, { cache: 'no-store' });
    return r.ok ? ((await r.json()) as FilmEdits) : {};
  } catch {
    return {};
  }
}

/** A film with its saved edits applied (or the edits given; `mix: false` leaves the score's mix as the code has it). */
export async function loadFilm(id: string, o: { edits?: FilmEdits; mix?: boolean } = {}): Promise<Film> {
  const exp = await loadFilmExport(id);
  return realize(exp, o.edits ?? (await loadEdits(id)), o);
}
