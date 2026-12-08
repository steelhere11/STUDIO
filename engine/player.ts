import * as THREE from 'three';

import { frameAt, type Film } from '../core/film';
import { assetUrl } from './assets';
import { loadImageTexture, UiFrames } from './frames';
import { Post, QUALITY, type Quality } from './post';
import { Stage } from './stage';
import { studioEnvironment } from './studio-env';

export interface PlayerOptions {
  width: number;
  height: number;
  quality: Quality;
  /** Keep the drawing buffer for readPixels (headless render). */
  preserve?: boolean;
}

/**
 * Renders any instant of a film. Stateless between calls: the picture at t
 * depends only on the film's functions and the captured UI.
 */
export class FilmPlayer {
  readonly renderer: THREE.WebGLRenderer;
  readonly stage: Stage;
  readonly post: Post;
  private overlays = new Map<string, Promise<THREE.Texture>>();
  private blankUi: THREE.DataTexture;

  private constructor(
    readonly canvas: HTMLCanvasElement,
    readonly film: Film,
    readonly frames: UiFrames | null,
    opts: PlayerOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: !!opts.preserve,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(1);
    this.blankUi = new THREE.DataTexture(new Uint8Array([10, 10, 12, 255]), 1, 1);
    this.blankUi.needsUpdate = true;
    this.stage = new Stage(film.screen, this.blankUi);
    this.post = new Post(this.renderer, opts.quality);
    this.setSize(opts.width, opts.height);
  }

  static async create(canvas: HTMLCanvasElement, film: Film, opts: PlayerOptions): Promise<FilmPlayer> {
    // A throwaway renderer is not needed: UiFrames only reads capabilities, so build the player first.
    const player = new FilmPlayer(canvas, film, null, opts);
    // The studio (round 6): built once, only for a film that lights with it.
    if (film.lookAt(0).studio) player.stage.setEnv(studioEnvironment(player.renderer));
    try {
      const frames = await UiFrames.load(assetUrl(film.uiDir), player.renderer);
      (player as { frames: UiFrames | null }).frames = frames;
    } catch (err) {
      console.warn(String(err));
    }
    return player;
  }

  setSize(width: number, height: number) {
    this.renderer.setSize(width, height, false);
    this.post.setSize(width, height);
  }

  setQuality(q: Quality | keyof typeof QUALITY) {
    this.post.setQuality(typeof q === 'string' ? QUALITY[q] : q);
  }

  get size() {
    return { width: this.post.width, height: this.post.height };
  }

  /** '16x9', '9x16', '1x1', '4x5' from the output size: cards are rendered per aspect. */
  get aspect(): string {
    const r = this.post.width / this.post.height;
    const known: [string, number][] = [['16x9', 16 / 9], ['9x16', 9 / 16], ['1x1', 1], ['4x5', 4 / 5]];
    return known.reduce((best, k) => (Math.abs(k[1] - r) < Math.abs(best[1] - r) ? k : best))[0];
  }

  /** Forget loaded cards (after one is re-rendered under the same name). */
  clearOverlays() {
    this.overlays.clear();
  }

  /**
   * Draws a card live instead of loading its PNG (the hosted studio, where no
   * card can be rendered by a tool): given the overlay's src, a texture or null.
   */
  cardSource: ((src: string, size: { width: number; height: number }) => Promise<THREE.Texture> | null) | null = null;

  private overlay(src: string) {
    src = src.replace('{aspect}', this.aspect);
    const key = `${src}@${this.post.width}x${this.post.height}`;
    let p = this.overlays.get(key);
    if (!p) {
      p = this.cardSource?.(src, this.size) ?? loadImageTexture(assetUrl(src));
      this.overlays.set(key, p);
    }
    return p;
  }

  /**
   * Everything needed for time t, loaded before the synchronous draw.
   *
   * `live` (the studio while it plays): the UI comes from the half-size
   * proxies, frames ahead are prefetched, and a frame that isn't loaded yet
   * doesn't stop the picture: the latest loaded one stands in and `onLate`
   * is called when the right one arrives. Renders never pass `live`.
   */
  async renderAt(t: number, opts: { live?: boolean; onLate?: () => void } = {}) {
    const film = this.film;
    const u = film.uiAt ? film.uiAt(t) : t;
    if (this.frames) {
      if (opts.live) {
        const kind = this.frames.hasProxies ? 'proxy' : 'full';
        this.frames.prefetch(u, u + 1.5, kind);
        const got = this.frames.live(u, kind);
        if (got.texture) {
          this.stage.setUi(got.texture);
          if (!got.exact && got.pending) got.pending.then(() => opts.onLate?.()).catch(() => {});
        } else if (got.pending) this.stage.setUi(await got.pending);
      } else this.stage.setUi(await this.frames.texture(this.frames.fileAt(u)));
    }
    const ov = film.overlayAt?.(t) ?? null;
    const overlay = ov && ov.opacity > 0 ? { texture: await this.overlay(ov.src), opacity: ov.opacity } : { texture: null, opacity: 0 };
    const { width, height } = this.size;
    const shot = film.shotAt(t, width / height);
    const look = film.lookAt(t);
    // A film may keep its grain, dither and blur taps still (Film.stillNoise): a look choice, not a size one.
    const seed = film.stillNoise ? 0 : frameAt(film, t);
    // A dissolve: the outgoing shot first, into its own target; the incoming one mixes it under.
    const under = film.shotUnder?.(t, width / height) ?? null;
    if (under) {
      this.stage.apply(under.shot, look, width / height);
      this.post.renderUnder(this.stage.scene, this.stage.camera, under.shot, look, seed);
    }
    this.stage.apply(shot, look, width / height);
    this.post.render(this.stage.scene, this.stage.camera, shot, look, seed, overlay, under ? under.k : 1);
  }

  /** RGBA bytes of the last frame, top row first. */
  readPixels(): Uint8Array {
    const gl = this.renderer.getContext();
    const { width, height } = this.size;
    const buf = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    // Flip rows (GL is bottom-up).
    const row = width * 4;
    const out = new Uint8Array(buf.length);
    for (let y = 0; y < height; y++) out.set(buf.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    return out;
  }
}
