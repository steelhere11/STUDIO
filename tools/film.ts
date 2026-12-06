/**
 * Everything for one film, in order: score → cards → render → encode.
 * (Capture is separate: it needs the product's web build and only reruns when the UI changes.)
 *
 *   npm run film -- --film hashmrk/pago [--format 16:9] [--quality final] [--social] [--hero 0:6.5]
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { FormatName } from '../core/film';
import { renderCard, renderFilmCards } from './card';
import { encode } from './encode';
import { loadFilmNode } from './lib/films';
import { args, hasFfmpeg } from './lib/session';
import { renderFrames } from './render';
import { renderScoreFiles } from './score';

const a = args();
if (!a.film) {
  console.error('usage: npm run film -- --film <project/film> [--format 16:9] [--quality final] [--social] [--hero from:to]');
  process.exit(1);
}
if (!hasFfmpeg()) {
  console.error('ffmpeg not found. Install it (Windows: winget install Gyan.FFmpeg) or set FFMPEG_PATH.');
  process.exit(1);
}
const format = (a.format ?? '16:9') as FormatName;
const film = await loadFilmNode(a.film);
const [project, name] = a.film.split('/');
if (!existsSync(join(film.uiDir, 'manifest.json'))) console.warn(`! no UI capture in ${film.uiDir} — run: npm run capture -- --film ${a.film}`);
if (film.score) await renderScoreFiles(a.film);
const card = join('projects', project, 'cards', 'end.html');
if (film.card) await renderFilmCards(a.film, format);
else if (existsSync(card)) await renderCard(card, join('out', project, name, 'cards', `end-${format.replace(':', 'x')}.png`), format);
await renderFrames({ film: a.film, format, quality: a.quality ?? 'final' });
await encode({ film: a.film, format, preset: 'master' });
if (a.social) await encode({ film: a.film, format, preset: 'social' });
if (a.hero) {
  const [from, to] = a.hero.split(':').map(Number);
  await encode({ film: a.film, format, preset: 'hero', from, to });
}
