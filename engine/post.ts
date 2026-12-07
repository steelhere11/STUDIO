import * as THREE from 'three';

import type { Look, Shot } from '../core/film';
import { blendFrag, dofFrag, downFrag, finalFrag, fullscreenVert, upFrag } from './shaders';

export interface Quality {
  /** Depth-of-field taps per pixel (256 for finals, fewer for drafts). */
  taps: number;
  /** MSAA samples on the scene target. */
  msaa: number;
  /** Bloom mip levels. */
  bloomLevels: number;
}

export const QUALITY: Record<'draft' | 'preview' | 'final', Quality> = {
  draft: { taps: 32, msaa: 2, bloomLevels: 5 },
  preview: { taps: 96, msaa: 4, bloomLevels: 6 },
  final: { taps: 256, msaa: 4, bloomLevels: 7 },
};

function target(w: number, h: number, opts: { samples?: number; depth?: boolean } = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    colorSpace: THREE.NoColorSpace,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: opts.depth ?? false,
    samples: opts.samples ?? 0,
    generateMipmaps: false,
  });
}

/**
 * The film passes, in linear light: scene (rgb + depth in alpha) → depth of
 * field → bloom mip chain → final grade to sRGB with grain.
 */
export class Post {
  private sceneRT!: THREE.WebGLRenderTarget;
  private dofRT!: THREE.WebGLRenderTarget;
  /** A dissolve's outgoing picture, and the two mixed. */
  private underRT!: THREE.WebGLRenderTarget;
  private mixRT!: THREE.WebGLRenderTarget;
  private readonly blendMat: THREE.ShaderMaterial;
  private bloomDown: THREE.WebGLRenderTarget[] = [];
  private bloomUp: THREE.WebGLRenderTarget[] = [];
  private readonly quad: THREE.Mesh;
  private readonly orth = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly dofMat: THREE.ShaderMaterial;
  private readonly downMat: THREE.ShaderMaterial;
  private readonly upMat: THREE.ShaderMaterial;
  readonly finalMat: THREE.ShaderMaterial;
  private readonly blank: THREE.DataTexture;
  width = 0;
  height = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, public quality: Quality) {
    const mat = (frag: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: fullscreenVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    this.blank.needsUpdate = true;
    this.dofMat = mat(dofFrag, {
      tScene: { value: null },
      uRes: { value: new THREE.Vector2() },
      uFocus: { value: 1000 },
      uBlur: { value: 0.05 },
      uMaxBlur: { value: 0.045 },
      uInFocus: { value: 0.012 },
      uMaxR: { value: 0 },
      uSeed: { value: 0 },
      uTaps: { value: quality.taps },
    });
    this.downMat = mat(downFrag, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uKaris: { value: 0 } });
    this.blendMat = mat(blendFrag, { tA: { value: null }, tB: { value: null }, uK: { value: 1 } });
    this.upMat = mat(upFrag, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uRadius: { value: 1 } });
    this.finalMat = mat(finalFrag, {
      tColor: { value: null },
      tBloom: { value: null },
      tOverlay: { value: this.blank },
      uRes: { value: new THREE.Vector2() },
      uExposure: { value: 1.6 },
      uBloom: { value: 0.05 },
      uShoulder: { value: 0.7 },
      uVignette: { value: 0.55 },
      uGrain: { value: 0.05 },
      uAberration: { value: 0.001 },
      uFade: { value: 0 },
      uOverlay: { value: 0 },
      uSeed: { value: 0 },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dofMat);
    this.quad.frustumCulled = false;
  }

  setSize(w: number, h: number) {
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.dispose();
    this.sceneRT = target(w, h, { samples: this.quality.msaa, depth: true });
    this.dofRT = target(w, h);
    this.underRT = target(w, h);
    this.mixRT = target(w, h);
    this.bloomDown = [];
    this.bloomUp = [];
    let bw = w;
    let bh = h;
    for (let i = 0; i < this.quality.bloomLevels; i++) {
      bw = Math.max(1, Math.floor(bw / 2));
      bh = Math.max(1, Math.floor(bh / 2));
      this.bloomDown.push(target(bw, bh));
      this.bloomUp.push(target(bw, bh));
    }
  }

  setQuality(q: Quality) {
    const rebuild = q.msaa !== this.quality.msaa || q.bloomLevels !== this.quality.bloomLevels;
    this.quality = q;
    this.dofMat.uniforms.uTaps.value = q.taps;
    if (rebuild) {
      const [w, h] = [this.width, this.height];
      this.width = this.height = 0;
      this.setSize(w, h);
    }
  }

  private pass(material: THREE.ShaderMaterial, out: THREE.WebGLRenderTarget | null) {
    this.quad.material = material;
    this.renderer.setRenderTarget(out);
    this.renderer.render(this.quad, this.orth);
  }

  /**
   * A dissolve's outgoing shot: rendered (scene and depth of field) into its own target before `render` draws the
   * incoming one, which then mixes it under by `k` (the incoming shot's share).
   */
  renderUnder(scene: THREE.Scene, camera: THREE.Camera, shot: Shot, look: Look, frame: number) {
    this.layer(scene, camera, shot, look, frame, this.underRT);
    this.under = true;
  }
  private under = false;

  private layer(scene: THREE.Scene, camera: THREE.Camera, shot: Shot, look: Look, frame: number, out: THREE.WebGLRenderTarget) {
    const r = this.renderer;
    const { width: w, height: h } = this;
    // 1. Scene, linear HDR, depth in alpha. Clear alpha is far away.
    r.setRenderTarget(this.sceneRT);
    r.setClearColor(0x000000, 1);
    r.clear(true, true, true);
    r.render(scene, camera);

    // 2. Depth of field.
    const d = this.dofMat.uniforms;
    d.tScene.value = this.sceneRT.texture;
    d.uRes.value.set(w, h);
    d.uFocus.value = shot.focus ?? shot.distance;
    d.uBlur.value = shot.blur;
    d.uMaxBlur.value = look.maxBlur;
    d.uInFocus.value = look.inFocus;
    d.uMaxR.value = shot.blur > 0 ? h * 0.5 * look.maxBlur : 0;
    d.uSeed.value = frame % 64;
    this.pass(this.dofMat, out);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, shot: Shot, look: Look, frame: number, overlay: { texture: THREE.Texture | null; opacity: number }, dissolve = 1) {
    const { width: w, height: h } = this;
    this.layer(scene, camera, shot, look, frame, this.dofRT);
    let color = this.dofRT;
    if (this.under) {
      this.under = false;
      this.blendMat.uniforms.tA.value = this.underRT.texture;
      this.blendMat.uniforms.tB.value = this.dofRT.texture;
      this.blendMat.uniforms.uK.value = dissolve;
      this.pass(this.blendMat, this.mixRT);
      color = this.mixRT;
    }

    // 3. Bloom: down the chain, then back up adding each level.
    let src: THREE.Texture = color.texture;
    let sw = w;
    let sh = h;
    this.bloomDown.forEach((rt, i) => {
      this.downMat.uniforms.tSrc.value = src;
      this.downMat.uniforms.uTexel.value.set(1 / sw, 1 / sh);
      this.downMat.uniforms.uKaris.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, rt);
      src = rt.texture;
      sw = rt.width;
      sh = rt.height;
    });
    const n = this.bloomDown.length;
    let up: THREE.Texture = this.bloomDown[n - 1].texture;
    for (let i = n - 2; i >= 0; i--) {
      const small = i + 1 === n - 1 ? this.bloomDown[n - 1] : this.bloomUp[i + 1];
      this.upMat.uniforms.tSrc.value = up;
      this.upMat.uniforms.tBase.value = this.bloomDown[i].texture;
      this.upMat.uniforms.uTexel.value.set(1 / small.width, 1 / small.height);
      this.pass(this.upMat, this.bloomUp[i]);
      up = this.bloomUp[i].texture;
    }

    // 4. Grade to the canvas.
    const f = this.finalMat.uniforms;
    f.tColor.value = color.texture;
    f.tBloom.value = up;
    f.uRes.value.set(w, h);
    f.uExposure.value = look.exposure;
    // The chain sums n levels; normalise so `bloom` reads as a mix amount.
    f.uBloom.value = (look.bloom * 0.12) / n;
    f.uShoulder.value = look.shoulder;
    f.uVignette.value = look.vignette;
    f.uGrain.value = look.grain;
    f.uAberration.value = look.aberration;
    f.uFade.value = look.fade;
    f.tOverlay.value = overlay.texture ?? this.blank;
    f.uOverlay.value = overlay.texture ? overlay.opacity : 0;
    f.uSeed.value = frame;
    this.pass(this.finalMat, null);
  }

  dispose() {
    this.sceneRT?.dispose();
    this.dofRT?.dispose();
    this.underRT?.dispose();
    this.mixRT?.dispose();
    for (const rt of [...this.bloomDown, ...this.bloomUp]) rt.dispose();
  }
}
