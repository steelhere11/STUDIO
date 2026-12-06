import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { realize, type FilmEdits, type FilmExport } from '../../core/edits';
import type { Film } from '../../core/film';

/** projects/<project>/films/<name>/ for "project/name". */
export function filmDir(id: string): string {
  const [project, name] = id.split('/');
  if (!/^[\w-]+$/.test(project ?? '') || !/^[\w-]+$/.test(name ?? '')) throw new Error(`Bad film id "${id}"`);
  return join('projects', project, 'films', name);
}

/** The film's saved edits (edits.json beside film.ts), or {}. */
export function loadEditsNode(id: string): FilmEdits {
  const file = join(filmDir(id), 'edits.json');
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as FilmEdits) : {};
}

/** Load a film definition in Node (tsx), with its saved edits applied: projects/<project>/films/<name>/film.ts */
export async function loadFilmNode(id: string, o: { edits?: FilmEdits; mix?: boolean } = {}): Promise<Film> {
  const file = resolve(join(filmDir(id), 'film.ts'));
  const exp = ((await import(pathToFileURL(file).href)) as { default: FilmExport }).default;
  return realize(exp, o.edits ?? loadEditsNode(id), o);
}

/** Every film in projects/<project>/films/<film>/film.ts, as "project/film". */
export function filmIdsNode(): string[] {
  const out: string[] = [];
  for (const p of readdirSync('projects')) {
    const dir = join('projects', p, 'films');
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) if (existsSync(join(dir, f, 'film.ts'))) out.push(`${p}/${f}`);
  }
  return out.sort();
}
