import * as THREE from 'three';

/**
 * The captured UI: one image per film frame of UI time, deduplicated (a still
 * UI is one file). Written by tools/capture.ts as `<uiDir>/manifest.json`,
 * with half-size playback proxies in `<uiDir>/proxy/` (tools/proxies.ts).
 */
export interface UiManifest {
  fps: number;
  width: number;
  height: number;
  scale: number;
  /** frames[i] = file (relative to the manifest) shown at UI frame i. */
  frames: string[];
}

type Kind = 'full' | 'proxy';

/** One cache of textures (full captures or proxies), least recently used out first. */
class TextureCache {
  private map = new Map<string, Promise<THREE.Texture>>();
  private ready = new Map<string, THREE.Texture>();
  constructor(
    private readonly url: (file: string) => string,
    private readonly make: (img: HTMLImageElement) => THREE.Texture,
    private readonly keep: number,
  ) {}

  /** A texture now, if it is loaded (and mark it used). */
  peek(file: string): THREE.Texture | null {
    const t = this.ready.get(file);
    if (t) this.touch(file);
    return t ?? null;
  }

  has(file: string) {
    return this.map.has(file);
  }

  get(file: string): Promise<THREE.Texture> {
    const hit = this.map.get(file);
    if (hit) {
      this.touch(file);
      return hit;
    }
    const p: Promise<THREE.Texture> = (async () => {
      const img = new Image();
      img.decoding = 'async';
      img.src = this.url(file);
      await img.decode();
      const tex = this.make(img);
      // Kept only if it wasn't evicted while it loaded.
      if (this.map.has(file)) this.ready.set(file, tex);
      return tex;
    })();
    this.map.set(file, p);
    p.catch(() => this.map.get(file) === p && this.map.delete(file));
    while (this.map.size > this.keep) {
      const old = this.map.keys().next().value as string;
      this.map.get(old)?.then((t) => t.dispose()).catch(() => {});
      this.map.delete(old);
      this.ready.delete(old);
    }
    return p;
  }

  private touch(file: string) {
    const p = this.map.get(file);
    if (!p) return;
    this.map.delete(file);
    this.map.set(file, p);
  }
}

/**
 * Loads UI frames as textures on demand. Two sets: the full capture (renders,
 * and the studio when paused) and the half-size proxies (the studio while it
 * plays: a quarter of the pixels to fetch, decode and upload, prefetched
 * ahead of the playhead, so transitions don't stall the picture).
 */
export class UiFrames {
  private full: TextureCache;
  private proxy: TextureCache | null;
  /** The unique files in film order, for prefetching. */
  private readonly order: { file: string; i: number }[] = [];

  constructor(
    private readonly base: string,
    readonly manifest: UiManifest,
    private readonly renderer: THREE.WebGLRenderer,
    keep = 24,
    hasProxies = false,
  ) {
    const aniso = renderer.capabilities.getMaxAnisotropy();
    this.full = new TextureCache(
      (f) => `${base}/${f}`,
      (img) => {
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = aniso;
        tex.needsUpdate = true;
        return tex;
      },
      keep,
    );
    this.proxy = hasProxies
      ? new TextureCache(
          (f) => `${base}/proxy/${f.replace(/\.png$/, '.webp')}`,
          (img) => {
            // A proxy is mostly seen enlarged (the preview spans more pixels than its 590): no mipmaps, a quarter
            // less memory and no mip generation on upload.
            const tex = new THREE.Texture(img);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.needsUpdate = true;
            return tex;
          },
          // Proxies are small (590 × 1278): keep every one a film has, up to a few hundred.
          Math.max(keep, 240),
        )
      : null;
    let last = '';
    manifest.frames.forEach((file, i) => {
      if (file !== last) this.order.push({ file, i });
      last = file;
    });
  }

  static async load(base: string, renderer: THREE.WebGLRenderer, keep?: number): Promise<UiFrames> {
    const res = await fetch(`${base}/manifest.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`No UI capture at ${base} (${res.status}). Run: npm run capture`);
    const manifest = (await res.json()) as UiManifest;
    // Proxies are optional: a capture made before them plays from the full frames.
    const first = manifest.frames[0];
    // (A GET, not a HEAD: some hosts refuse HEAD; the file is small and the warm-up loads it anyway.)
    const hasProxies = !!first && (await fetch(`${base}/proxy/${first.replace(/\.png$/, '.webp')}`).then((r) => r.ok).catch(() => false));
    return new UiFrames(base, manifest, renderer, keep, hasProxies);
  }

  get hasProxies() {
    return !!this.proxy;
  }

  private indexAt(u: number) {
    return Math.min(this.manifest.frames.length - 1, Math.max(0, Math.round(u * this.manifest.fps)));
  }

  /** The file shown at UI time u (seconds), clamped to the capture. */
  fileAt(u: number): string {
    return this.manifest.frames[this.indexAt(u)];
  }

  private cache(kind: Kind) {
    return kind === 'proxy' && this.proxy ? this.proxy : this.full;
  }

  texture(file: string, kind: Kind = 'full'): Promise<THREE.Texture> {
    return this.cache(kind).get(file);
  }

  /**
   * For playback: the texture for UI time u if it is loaded, else the latest
   * loaded one before it (the picture keeps moving a frame behind rather than
   * stopping to wait), else null. Asks for the missing one either way.
   */
  live(u: number, kind: Kind = 'proxy'): { texture: THREE.Texture | null; exact: boolean; pending: Promise<THREE.Texture> | null } {
    const c = this.cache(kind);
    const file = this.fileAt(u);
    const now = c.peek(file);
    if (now) return { texture: now, exact: true, pending: null };
    const pending = c.get(file);
    const i = this.indexAt(u);
    for (let k = this.order.length - 1; k >= 0; k--) {
      if (this.order[k].i > i) continue;
      const t = c.peek(this.order[k].file);
      if (t) return { texture: t, exact: false, pending };
    }
    return { texture: null, exact: false, pending };
  }

  /** Start loading the frames of UI times [u0, u1] that aren't loaded yet. */
  prefetch(u0: number, u1: number, kind: Kind = 'proxy') {
    const c = this.cache(kind);
    const a = this.indexAt(u0);
    const b = this.indexAt(u1);
    for (const { file, i } of this.order) if (i >= a - 1 && i <= b && !c.has(file)) void c.get(file).catch(() => {});
  }

  /** Load every proxy (a few MB in all) so the first play is smooth too. */
  async warm(onProgress?: (done: number, total: number) => void) {
    if (!this.proxy) return;
    let done = 0;
    const files = this.order.map((o) => o.file);
    const next = async () => {
      while (files.length) {
        const f = files.shift()!;
        await this.proxy!.get(f).catch(() => {});
        onProgress?.(++done, this.order.length);
      }
    };
    await Promise.all([next(), next(), next(), next()]);
  }
}

/** Loads a card image (title, end card) once. */
export async function loadImageTexture(src: string): Promise<THREE.Texture> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.NoColorSpace; // composited in sRGB space by the final pass
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
