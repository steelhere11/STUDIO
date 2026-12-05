import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Film } from '../../core/film';

/** Load a film definition in Node (tsx): projects/<project>/films/<name>/film.ts */
export async function loadFilmNode(id: string): Promise<Film> {
  const [project, name] = id.split('/');
  const file = resolve(join('projects', project, 'films', name, 'film.ts'));
  return ((await import(pathToFileURL(file).href)) as { default: Film }).default;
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
