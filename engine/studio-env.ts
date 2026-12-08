import * as THREE from 'three';

/**
 * The studio the device sits in, as its glass and metal see it (round 6, the owner on round 5's softbox: «it looks
 * like a simple ray sitting there, no physics at all»).
 *
 * Product renders read as physical because every glossy surface reflects the same room: a few softboxes with a real
 * shape (a face that falls off toward its edges, corners, a finite length), seen sharp in the glass, broad and soft in
 * brushed metal, and sliding across both as the camera moves. That is image-based lighting (Karis 2013, «Real Shading
 * in Unreal Engine 4»: GGX microfacets, the split-sum approximation). Here: the room is a small three.js scene of
 * emissive panels in the dark, prefiltered once by three's PMREMGenerator into a cube map whose mip levels are the
 * room seen through rougher and rougher surfaces; the scene shaders read it by roughness (`engine/shaders.ts`).
 *
 * World axes as the stage's: the device lies in the XY plane facing +Z; the camera stands on the −Y side at
 * azimuth 0, so the glass mostly reflects the +Y half of the sky, 55–70° up.
 */

/** A softbox: where it hangs (degrees: around Z from +Y toward +X, and above the horizon), how big, how bright. */
interface Softbox {
  az: number;
  el: number;
  /** Angular size, degrees (width along the horizon, height). */
  w: number;
  h: number;
  /** Radiance at its face (linear). */
  L: number;
  /** A tint (linear rgb multiplier). */
  tint?: [number, number, number];
  /** Degrees the panel turns about its own axis. */
  spin?: number;
}

/**
 * The rig: one wide key high behind the device (all the glass sees), low strips at the sides and a kicker behind the
 * camera for the metal frame. The room around them is near black, a little lighter toward the floor's horizon.
 */
const RIG: Softbox[] = [
  // The key: one wide diffuser high behind the device. The glass sees only it (at the camera's 55–70°), as a single
  // soft gradient with a defined edge that travels across the screen as the camera moves.
  { az: 8, el: 63, w: 92, h: 34, L: 3.2 },
  // Low strips at the sides and a kicker behind the camera: the glass never sees them at our angles; the frame's
  // rounded metal does, as the bright lines that run along its edges.
  { az: -60, el: 15, w: 16, h: 70, L: 7, tint: [1, 0.98, 0.95] },
  { az: 60, el: 15, w: 16, h: 70, L: 5, tint: [0.92, 0.96, 1] },
  { az: 180, el: 24, w: 44, h: 8, L: 3 },
];

const panelVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
/** A diffuser's face: brightest at its centre, falling off toward a soft rim, with rounded corners. */
const panelFrag = /* glsl */ `
  uniform vec3 uL;
  varying vec2 vUv;
  void main() {
    vec2 p = abs(vUv - 0.5) * 2.0;
    vec2 q = max(p - 0.78, 0.0) / 0.22;
    float corner = 1.0 - smoothstep(0.75, 1.0, length(q));
    float edge = smoothstep(1.0, 0.62, max(p.x, p.y));
    float hot = 1.0 - 0.45 * dot(p, p) * 0.5;
    gl_FragColor = vec4(uL * corner * edge * hot, 1.0);
  }
`;
const roomVert = /* glsl */ `
  varying vec3 vDir;
  void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
/** The room: near black above, a faint warm floor bounce below the horizon, the darkest straight down. */
const roomFrag = /* glsl */ `
  varying vec3 vDir;
  void main() {
    float z = vDir.z;
    vec3 sky = vec3(0.004, 0.0042, 0.0046) + vec3(0.006) * smoothstep(0.35, -0.05, z);
    vec3 floorC = vec3(0.012, 0.011, 0.010) * smoothstep(-1.0, -0.1, z);
    gl_FragColor = vec4(z > 0.0 ? sky : max(floorC, sky * 0.5), 1.0);
  }
`;

const dirOf = (az: number, el: number) => {
  const a = THREE.MathUtils.degToRad(az);
  const e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e));
};

export interface StudioEnv {
  texture: THREE.Texture;
  /** The last prefiltered mip level (the roughest). */
  maxLod: number;
  dispose(): void;
}

/** Builds and prefilters the studio once per renderer. */
export function studioEnvironment(renderer: THREE.WebGLRenderer, rig: Softbox[] = RIG): StudioEnv {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0, 0, 0);
  const R = 50;
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.5, 48, 24),
    new THREE.ShaderMaterial({ vertexShader: roomVert, fragmentShader: roomFrag, side: THREE.BackSide, depthWrite: false }),
  );
  scene.add(room);
  for (const b of rig) {
    const w = 2 * R * Math.tan(THREE.MathUtils.degToRad(b.w / 2));
    const h = 2 * R * Math.tan(THREE.MathUtils.degToRad(b.h / 2));
    const t = b.tint ?? [1, 1, 1];
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.ShaderMaterial({ vertexShader: panelVert, fragmentShader: panelFrag, uniforms: { uL: { value: new THREE.Vector3(b.L * t[0], b.L * t[1], b.L * t[2]) } }, side: THREE.DoubleSide }),
    );
    const d = dirOf(b.az, b.el);
    panel.position.copy(d).multiplyScalar(R);
    // Face the centre, with the panel's long side along the horizon.
    panel.up.set(0, 0, 1);
    panel.lookAt(0, 0, 0);
    if (b.spin) panel.rotateZ(THREE.MathUtils.degToRad(b.spin));
    scene.add(panel);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0, 0.1, 200, { size: 512 });
  pm.dispose();
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });
  return { texture: rt.texture, maxLod: Math.max(0, rt.texture.mipmaps.length - 1), dispose: () => rt.dispose() };
}
