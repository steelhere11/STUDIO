import * as THREE from 'three';

import type { Look, ScreenSpec, Shot } from '../core/film';
import { bodyFrag, sceneVert, screenFrag, surfaceFrag } from './shaders';
import type { StudioEnv } from './studio-env';

/** sRGB hex → linear rgb triple. */
export function linear(hex: number): THREE.Color {
  return new THREE.Color().setHex(hex, THREE.SRGBColorSpace);
}

function roundRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** A rounded rectangle face with 0–1 uvs over its bounding box. */
function roundRectGeometry(w: number, h: number, r: number): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(roundRect(w, h, r), 24);
  const pos = g.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + w / 2) / w;
    uv[i * 2 + 1] = (pos.getY(i) + h / 2) / h;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * The film back's SHORT side, mm: 20.25 (a 36 mm wide 16:9 frame). Every
 * format keeps it, so a subject fills the same share of the short side in
 * 16:9, 9:16 and 1:1 and one shot list serves them all.
 */
const SENSOR_SHORT = 20.25;
const sensorHeight = (aspect: number) => (aspect >= 1 ? SENSOR_SHORT : SENSOR_SHORT / aspect);

/**
 * Put a camera where a Shot says, for a screen spec and an output aspect. Pure
 * three.js math (no WebGL): the stage uses it, and so does `tools/coverage.ts`
 * to measure what the frame sees without rendering.
 */
export function placeCamera(cam: THREE.PerspectiveCamera, spec: Pick<ScreenSpec, 'width' | 'height'>, shot: Shot, aspect: number) {
  const target = new THREE.Vector3(shot.target.x - spec.width / 2, spec.height / 2 - shot.target.y, 0);
  const az = THREE.MathUtils.degToRad(shot.azimuth);
  const el = THREE.MathUtils.degToRad(shot.elevation);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.cos(az) * Math.cos(el), Math.sin(el));
  cam.position.copy(target).addScaledVector(dir, shot.distance);
  // Image "up" is the far side of the phone from where the camera stands: never degenerate.
  cam.up.set(-Math.sin(az), Math.cos(az), 0);
  cam.lookAt(target);
  cam.rotateZ(THREE.MathUtils.degToRad(shot.roll));
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(sensorHeight(aspect) / 2 / shot.focalLength));
  cam.aspect = aspect;
  cam.near = Math.max(0.5, shot.distance * 0.02);
  cam.far = shot.distance * 60 + 20000;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}

/**
 * The stage: one phone lying on a dark surface under a key light. World units
 * are points; the screen lies in the XY plane facing +Z, centred on the origin.
 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 1, 50000);
  readonly screenMat: THREE.ShaderMaterial;
  readonly bodyMat: THREE.ShaderMaterial;
  readonly surfaceMat: THREE.ShaderMaterial;
  private readonly lightUniform = { value: new THREE.Vector3() };
  private readonly sigma = { value: 620 };
  private readonly lightGain = { value: 1 };
  private readonly ambient = { value: 0.02 };
  private readonly setGain = { value: 1 };
  private readonly sheen = { value: new THREE.Vector4(0, 0, 1000, 0) };
  private readonly sheenAxis = { value: new THREE.Vector3(1, 0, 100) };
  private readonly env = { value: 0 };
  private readonly rim = { value: 1 };
  // The studio (round 6).
  private readonly envTex = { value: null as THREE.Texture | null };
  private readonly envLod = { value: 0 };
  private readonly envRot = { value: new THREE.Matrix3() };
  private readonly envGain = { value: 0 };
  private readonly glassGain = { value: 0 };
  private readonly glassRough = { value: 0.05 };
  private readonly edgeW = { value: 3 };
  private readonly metalGain = { value: 1 };
  private readonly metal = { value: new THREE.Vector3(0.56, 0.55, 0.53) };
  private readonly metalRough = { value: 0.28 };

  constructor(readonly spec: ScreenSpec, placeholder: THREE.Texture) {
    const { width: W, height: H, radius: R, bezel: B, thickness: T } = spec;
    const shared = {
      uLight: this.lightUniform,
      uLightSigma: this.sigma,
      uLightGain: this.lightGain,
      uAmbient: this.ambient,
      uSheen: this.sheen,
      uSheenAxis: this.sheenAxis,
      uEnvSheen: this.env,
      uEnv: this.envTex,
      uEnvLod: this.envLod,
      uEnvRot: this.envRot,
      uEnvGain: this.envGain,
      uGlass: this.glassGain,
      uGlassRough: this.glassRough,
    };

    this.screenMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: sceneVert,
      fragmentShader: screenFrag,
      uniforms: {
        ...shared,
        uUi: { value: placeholder },
        uUiSize: { value: new THREE.Vector2(W * spec.scale, H * spec.scale) },
        uGrid: { value: new THREE.Vector2(W * spec.scale, H * spec.scale) },
        uMask: { value: 1 },
        uGain: { value: 1 },
        uHalf: { value: new THREE.Vector2(W / 2, H / 2) },
        uRadius: { value: R },
        uEdgeW: this.edgeW,
      },
    });
    const screen = new THREE.Mesh(roundRectGeometry(W, H, R), this.screenMat);
    screen.position.z = 0.6;
    this.scene.add(screen);

    this.bodyMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: sceneVert,
      fragmentShader: bodyFrag,
      uniforms: { ...shared, uSet: this.setGain, uRim: this.rim, uMetalGain: this.metalGain, uMetal: this.metal, uMetalRough: this.metalRough, uAlbedo: { value: linear(0x0b0b0c) } },
    });
    const bodyShape = roundRect(W + 2 * B, H + 2 * B, R + B);
    const bevel = 3;
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(bodyShape, {
        depth: T - 2 * bevel,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 4,
        curveSegments: 24,
      }),
      this.bodyMat,
    );
    // Extrusion runs 0..depth along +Z (bevel adds ±bevel); its top face sits just under the glass.
    body.position.z = -(T - bevel);
    this.scene.add(body);

    this.surfaceMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: sceneVert,
      fragmentShader: surfaceFrag,
      uniforms: {
        ...shared,
        uSet: this.setGain,
        uAlbedo: { value: linear(0x2a2a2d) },
        uBodyHalf: { value: new THREE.Vector2(W / 2 + B, H / 2 + B) },
        uBodyRadius: { value: R + B },
      },
    });
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), this.surfaceMat);
    surface.position.z = -T - 0.5;
    this.scene.add(surface);
  }

  /** Screen points (top-left origin) → world. */
  toWorld(x: number, y: number, z = 0): THREE.Vector3 {
    return new THREE.Vector3(x - this.spec.width / 2, this.spec.height / 2 - y, z);
  }

  /** The studio the glass and metal reflect (built once per renderer: `studioEnvironment`). */
  setEnv(env: StudioEnv | null) {
    this.envTex.value = env?.texture ?? null;
    this.envLod.value = env?.maxLod ?? 0;
  }

  setUi(texture: THREE.Texture) {
    this.screenMat.uniforms.uUi.value = texture;
    const img = texture.image as { width?: number; height?: number } | undefined;
    if (img?.width && img?.height) this.screenMat.uniforms.uUiSize.value.set(img.width, img.height);
  }

  apply(shot: Shot, look: Look, aspect: number) {
    placeCamera(this.camera, this.spec, shot, aspect);

    const L = this.toWorld(look.light.x, look.light.y, 1400);
    this.lightUniform.value.copy(L);
    this.sigma.value = look.light.sigma;
    this.lightGain.value = look.light.gain;
    this.ambient.value = look.ambient;
    this.setGain.value = look.set ?? 1;
    const sh = look.sheen;
    if (sh && (sh.gain > 0 || sh.env > 0)) {
      const c = this.toWorld(sh.x, sh.y, sh.height);
      const a = THREE.MathUtils.degToRad(sh.angle);
      this.sheen.value.set(c.x, c.y, c.z, sh.gain);
      this.sheenAxis.value.set(Math.cos(a), -Math.sin(a), sh.width);
      this.env.value = sh.env;
    } else {
      this.sheen.value.w = 0;
      this.env.value = 0;
    }
    this.rim.value = look.rim ?? 1;
    const st = look.studio;
    if (st && this.envTex.value) {
      this.envGain.value = st.gain;
      this.glassGain.value = st.glass;
      this.metalGain.value = st.metal;
      this.glassRough.value = st.glassRough ?? 0.05;
      this.metalRough.value = st.metalRough ?? 0.28;
      this.edgeW.value = st.edge ?? 3;
      const f = st.frame ?? [0.56, 0.55, 0.53];
      this.metal.value.set(f[0], f[1], f[2]);
      // The room turns about the vertical: the lookup direction turns the other way.
      const a = THREE.MathUtils.degToRad(-st.turn);
      this.envRot.value.set(Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1);
    } else {
      this.envGain.value = 0;
      this.glassGain.value = 0;
    }
    this.screenMat.uniforms.uMask.value = look.pixelMask;
    this.screenMat.uniforms.uGain.value = look.screenGain;
  }

  /** Vertical field of view for a lens at an aspect ratio (for the inspector). */
  static fovOf(focalLength: number, aspect: number) {
    return THREE.MathUtils.radToDeg(2 * Math.atan(sensorHeight(aspect) / 2 / focalLength));
  }
}
