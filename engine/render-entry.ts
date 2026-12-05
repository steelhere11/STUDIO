/**
 * The headless render page. tools/render.ts opens /render.html?film=…&w=…&h=…&quality=…
 * and calls window.__render.frame(i) for each frame; the score renders here too.
 */
import { frameCount, timeOfFrame } from '../core/film';
import { renderScore } from './audio/score-engine';
import { loadFilm } from './films';
import { FilmPlayer } from './player';
import { QUALITY } from './post';

function toBase64(bytes: Uint8Array): string {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH) as unknown as number[]);
  return btoa(s);
}

async function main() {
  const q = new URLSearchParams(location.search);
  const film = await loadFilm(q.get('film') ?? '');
  const width = Number(q.get('w') ?? 1920);
  const height = Number(q.get('h') ?? 1080);
  const quality = QUALITY[(q.get('quality') ?? 'final') as keyof typeof QUALITY] ?? QUALITY.final;
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const player = await FilmPlayer.create(canvas, film, { width, height, quality, preserve: true });
  const gl = player.renderer.getContext();

  (window as unknown as { __render: unknown }).__render = {
    info: () => ({ id: film.id, fps: film.fps, duration: film.duration, frames: frameCount(film), width, height, renderer: (() => {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    })() }),
    async frame(i: number): Promise<string> {
      await player.renderAt(timeOfFrame(film, i));
      return toBase64(player.readPixels());
    },
    async score(opts: { sampleRate?: number; stems?: boolean; mix?: import('../core/score').MixOverrides } = {}) {
      const out = await renderScore(film, opts);
      return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, toBase64(v)]));
    },
  };
  document.title = 'ready';
}

main().catch((err) => {
  console.error(err);
  document.title = `error: ${String(err?.message ?? err)}`;
});
