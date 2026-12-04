import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { Film } from '../../core/film';

/** Load a film definition in Node (tsx): projects/<project>/films/<name>/film.ts */
export async function loadFilmNode(id: string): Promise<Film> {
  const [project, name] = id.split('/');
  const file = resolve(join('projects', project, 'films', name, 'film.ts'));
  return ((await import(pathToFileURL(file).href)) as { default: Film }).default;
}
