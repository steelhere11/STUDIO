import * as THREE from 'three';

/**
 * The captured UI: one image per film frame of UI time, deduplicated (a still
 * UI is one file). Written by tools/capture.ts as `<uiDir>/manifest.json`.
 */
export interface UiManifest {
  fps: number;
  width: number;
  height: number;
  scale: number;
  /** frames[i] = file (relative to the manifest) shown at UI frame i. */
  frames: string[];
}

/** Loads UI frames as textures on demand, keeping a small LRU cache. */
export class UiFrames {
  private cache = new Map<string, Promise<THREE.Texture>>();
  private order: string[] = [];

  constructor(
    private readonly base: string,
    readonly manifest: UiManifest,
    private readonly renderer: THREE.WebGLRenderer,
    private readonly keep = 24,
  ) {}

  static async load(base: string, renderer: THREE.WebGLRenderer, keep?: number): Promise<UiFrames> {
    const res = await fetch(`${base}/manifest.json`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`No UI capture at ${base} (${res.status}). Run: npm run capture`);
    return new UiFrames(base, (await res.json()) as UiManifest, renderer, keep);
  }

  /** The file shown at UI time u (seconds), clamped to the capture. */
  fileAt(u: number): string {
    const f = this.manifest.frames;
    const i = Math.min(f.length - 1, Math.max(0, Math.round(u * this.manifest.fps)));
    return f[i];
  }

  texture(file: string): Promise<THREE.Texture> {
    const hit = this.cache.get(file);
    if (hit) {
      this.order = this.order.filter((k) => k !== file);
      this.order.push(file);
      return hit;
    }
    const p = (async () => {
      const img = new Image();
      img.decoding = 'async';
      img.src = `${this.base}/${file}`;
      await img.decode();
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;
      return tex;
    })();
    this.cache.set(file, p);
    this.order.push(file);
    while (this.order.length > this.keep) {
      const old = this.order.shift() as string;
      this.cache.get(old)?.then((t) => t.dispose());
      this.cache.delete(old);
    }
    return p;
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
