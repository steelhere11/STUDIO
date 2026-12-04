import type { Film } from '../core/film';

// Every film in every project: projects/<project>/films/<film>/film.ts
const modules = import.meta.glob<{ default: Film }>('../projects/*/films/*/film.ts');

const idOf = (path: string) => path.replace('../projects/', '').replace('/films/', '/').replace('/film.ts', '');

export const filmIds: string[] = Object.keys(modules).map(idOf).sort();

export async function loadFilm(id: string): Promise<Film> {
  const key = Object.keys(modules).find((k) => idOf(k) === id);
  if (!key) throw new Error(`No film "${id}". Known: ${filmIds.join(', ')}`);
  return (await modules[key]()).default;
}
