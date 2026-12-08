/**
 * Every shader the stage and the film passes use. GLSL ES 3.00 through
 * three's ShaderMaterial (which supplies the version line, `varying` and
 * `fragColor` defines). Scene materials write LINEAR light in rgb and the
 * view depth (pt) in alpha, so the depth-of-field pass needs no extra target.
 */

const common = /* glsl */ `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }
  // Interleaved gradient noise (Jimenez): cheap, well spread, good for rotating sample patterns.
  float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  // The studio's lights as the glass and metal see them (round 5, the owner's «lighting effects», after Revolut's
  // product renders): a long softbox above the device (a strip light, Gaussian across its width) and the broad glow it
  // throws around the room. Given a surface point and its reflected view ray: x = the strip, y = the broad glow
  // (four times its width).
  // Being reflections, both slide over the glass as the camera moves, the way a real screen catches a studio's lights.
  vec2 softbox(vec3 P, vec3 R, vec4 box, vec3 axis) {
    if (R.z < 1e-3) return vec2(0.0);
    vec2 Q = P.xy + R.xy * (box.z - P.z) / R.z;
    float d = dot(Q - box.xy, vec2(-axis.y, axis.x));
    float w = max(axis.z, 1.0);
    // A softbox has a flat face and soft edges (not a Gaussian's peak): full within ~half its half-width, gone by 1.5×.
    return vec2(1.0 - smoothstep(0.5 * w, 1.5 * w, abs(d)), exp(-d * d / (2.0 * 16.0 * w * w)));
  }
  // Rounded-rectangle signed distance; b = half size, r = corner radius.
  float sdRoundRect(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }
`;

/**
 * The studio as glossy surfaces see it (round 6, `engine/studio-env.ts`): a prefiltered cube map, read by roughness
 * (three's PMREM mips: lod = maxLod · r(2 − r), Filament's mapping), and Karis' analytic fit of the split-sum BRDF
 * (UE4 mobile) for how much of it a surface returns at a view angle. uEnvGain 0 = no studio (films before round 6).
 */
const envCommon = /* glsl */ `
  uniform samplerCube uEnv;
  uniform float uEnvLod;
  uniform mat3 uEnvRot;
  uniform float uEnvGain;
  vec3 envSpec(vec3 R, float rough) { return textureLod(uEnv, uEnvRot * R, uEnvLod * rough * (2.0 - rough)).rgb * uEnvGain; }
  vec3 envDiffuse(vec3 N) { return textureLod(uEnv, uEnvRot * N, uEnvLod).rgb * uEnvGain; }
  vec3 envBRDF(vec3 F0, float NoV, float rough) {
    const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
    const vec4 c1 = vec4(1.0, 0.0425, 1.04, -0.04);
    vec4 r = rough * c0 + c1;
    float a004 = min(r.x * r.x, exp2(-9.28 * NoV)) * r.x + r.y;
    vec2 AB = vec2(-1.04, 1.04) * a004 + r.zw;
    return F0 * AB.x + AB.y;
  }
`;

/** Shared vertex shader: world position, normal, view depth, uv. */
export const sceneVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 mv = viewMatrix * world;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/**
 * The display. Each captured UI pixel becomes a lit display pixel: three
 * vertical subpixel stripes with dark gaps, as the camera sees them up close.
 * As a display pixel shrinks under a few screen pixels the mask fades to the
 * plain (mipmapped) image, so a pull back never shimmers.
 */
export const screenFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  ${common}
  ${envCommon}
  uniform float uGlass;       // the studio in the cover glass (0 = none)
  uniform float uGlassRough;
  uniform float uEdgeW;       // the glass's rounded edge, pt (where it curves down into the frame)
  uniform sampler2D uUi;
  uniform vec2 uUiSize;       // the UI texture's size, px (the capture, or its half-size playback proxy)
  uniform vec2 uGrid;         // the display's pixels (the capture's size): the subpixel grid
  uniform float uMask;        // subpixel mask strength (0–1)
  uniform float uGain;        // screen brightness (linear)
  uniform vec3 uLight;        // key light position (world)
  uniform float uLightSigma;
  uniform float uLightGain;
  uniform float uAmbient;
  uniform vec2 uHalf;         // screen half size, pt
  uniform float uRadius;      // screen corner radius, pt
  uniform vec4 uSheen;        // the softbox: centre x, y (world), height above the glass (pt), strip gain (0 = none)
  uniform vec3 uSheenAxis;    // its long axis (unit, world xy) and the strip's half-width (Gaussian sigma, pt)
  uniform float uEnvSheen;    // the broad glow's gain
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vDepth;

  void main() {
    // Corner mask (the geometry is already rounded; this antialiases its edge).
    vec2 p = (vUv - 0.5) * uHalf * 2.0;
    float sd = sdRoundRect(p, uHalf, uRadius);
    float edge = 1.0 - smoothstep(-fwidth(sd), fwidth(sd), sd);

    vec2 px = vUv * uGrid;
    vec3 plain = texture(uUi, vUv).rgb;                              // filtered, linear
    // The display pixel's colour: the texel under it (the same pixel at full size; a proxy's covers 2 × 2).
    vec2 tp = vUv * uUiSize;
    vec3 lit = texelFetch(uUi, ivec2(clamp(floor(tp), vec2(0.0), uUiSize - 1.0)), 0).rgb;

    // How big one display pixel is on our film: mask only when it spans a few film pixels.
    float fw = max(fwidth(px.x), fwidth(px.y));
    float detail = 1.0 - smoothstep(0.14, 0.34, fw);

    vec2 cell = fract(px);
    float sx = cell.x * 3.0;
    float idx = floor(sx);
    float f = fract(sx);
    float aax = clamp(fwidth(sx), 1e-4, 0.5);
    float aay = clamp(fwidth(cell.y), 1e-4, 0.5);
    const float gap = 0.16;
    float stripe = smoothstep(gap * 0.5 - aax, gap * 0.5 + aax, f) * (1.0 - smoothstep(1.0 - gap * 0.5 - aax, 1.0 - gap * 0.5 + aax, f));
    float row = smoothstep(0.08 - aay, 0.08 + aay, cell.y) * (1.0 - smoothstep(0.92 - aay, 0.92 + aay, cell.y));
    vec3 chan = idx < 0.5 ? vec3(1.0, 0.0, 0.0) : (idx < 1.5 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
    // Energy kept equal to the plain image: each channel lights (1-gap)/3 of the width and 0.84 of the height.
    float fill = (1.0 - gap) * 0.84 / 3.0;
    const float glow = 0.05;                                           // light diffusing in the cover glass
    vec3 masked = lit * (chan * stripe * row / fill) * (1.0 - glow) + lit * glow;

    vec3 emission = mix(plain, masked, detail * uMask) * uGain;

    // Cover glass: the key light's reflection and a faint sheen at grazing angles.
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormal);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
    float pool = exp(-dot(vWorld.xy - uLight.xy, vWorld.xy - uLight.xy) / (2.0 * uLightSigma * uLightSigma));
    vec3 glass = vec3(0.0012 + 0.05 * fres) * (uLightGain * pool + uAmbient * 3.0);
    // The softbox in the cover glass (Schlick, glass F0 0.04): a band of light and its broad glow.
    vec2 sb = softbox(vWorld, reflect(-V, N), uSheen, uSheenAxis);
    glass += vec3((0.04 + 0.96 * fres) * (uSheen.w * sb.x + uEnvSheen * sb.y));
    // The studio in the glass. Near the border the cover glass curves down into the frame (2.5D glass): its normal
    // tips outward over the last uEdgeW points, so the edge catches the softboxes as a bright line that runs along it.
    if (uGlass > 0.0) {
      vec2 qe = abs(p) - (uHalf - uRadius);
      vec2 out2 = (qe.x > 0.0 && qe.y > 0.0) ? normalize(qe) : (qe.x > qe.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
      out2 *= sign(p + 1e-6);
      float e = clamp(1.0 + sd / max(uEdgeW, 1e-3), 0.0, 1.0);
      float tip = e * e * 1.2;
      vec3 Ng = normalize(vec3(out2 * sin(tip), cos(tip)));
      float NoVg = clamp(dot(Ng, V), 1e-3, 1.0);
      glass += envSpec(reflect(-V, Ng), uGlassRough) * envBRDF(vec3(0.04), NoVg, uGlassRough) * uGlass;
    }

    vec3 col = (emission + glass) * edge;
    fragColor = vec4(col, vDepth);
  }
`;

/** The phone's body and bezel: near-black glass and metal, lit by the key light's pool and a fresnel rim. */
export const bodyFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  ${common}
  uniform vec3 uLight;
  uniform float uLightSigma;
  uniform float uLightGain;
  uniform float uAmbient;
  uniform float uSet;
  uniform vec3 uAlbedo;
  ${envCommon}
  uniform vec4 uSheen;
  uniform vec3 uSheenAxis;
  uniform float uEnvSheen;
  uniform float uRim;         // the softbox in the polished edge (metal), against the glass's
  uniform float uGlass;
  uniform float uGlassRough;
  uniform float uMetalGain;   // the studio in the metal frame
  uniform vec3 uMetal;        // the frame's metal (F0, linear)
  uniform float uMetalRough;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vDepth;
  void main() {
    vec3 V = normalize(cameraPosition - vWorld);
    vec3 N = normalize(vNormal);
    vec3 L = normalize(uLight - vWorld);
    vec3 H = normalize(L + V);
    float pool = exp(-dot(vWorld.xy - uLight.xy, vWorld.xy - uLight.xy) / (2.0 * uLightSigma * uLightSigma));
    float diff = max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, H), 0.0), 140.0);
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
    vec3 col = uAlbedo * (uAmbient + diff * pool * uLightGain) + vec3(spec * 0.08 + fres * 0.025) * (pool * uLightGain + uAmbient);
    // The softbox: the bezel's face is glass (it continues the screen's reflection); the rounded edge is polished
    // metal (F0 0.55), where the strip reads as a bright line running along the device. A highlight is not set:
    // it is not sunk with the surface and the body (uSet).
    float top = smoothstep(0.97, 0.995, N.z);
    float F0 = mix(0.55, 0.04, top);
    float Fb = F0 + (1.0 - F0) * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
    vec2 sb = softbox(vWorld, reflect(-V, N), uSheen, uSheenAxis);
    vec3 refl = vec3(Fb * (uSheen.w * sb.x + uEnvSheen * sb.y)) * mix(uRim, 1.0, top);
    // The studio: the bezel is black glass (as the screen's), the frame is metal. Not sunk with the set.
    if (uEnvGain > 0.0) {
      float NoV = clamp(dot(N, V), 1e-3, 1.0);
      float rough = mix(uMetalRough, uGlassRough, top);
      vec3 F0m = mix(uMetal, vec3(0.04), top);
      refl += envSpec(reflect(-V, N), rough) * envBRDF(F0m, NoV, rough) * mix(uMetalGain, uGlass, top);
    }
    fragColor = vec4(col * uSet + refl, vDepth);
  }
`;

/** The table the phone lies on: dark, lit by a Gaussian pool, with a soft contact shadow. */
export const surfaceFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  ${common}
  uniform vec3 uLight;
  uniform float uLightSigma;
  uniform float uLightGain;
  uniform float uAmbient;
  uniform float uSet;
  uniform vec3 uAlbedo;
  uniform vec2 uBodyHalf;   // phone body half size, pt
  uniform float uBodyRadius;
  varying vec2 vUv;
  varying vec3 vWorld;
  varying vec3 vNormal;
  varying float vDepth;
  void main() {
    vec2 d = vWorld.xy - uLight.xy;
    float pool = exp(-dot(d, d) / (2.0 * uLightSigma * uLightSigma));
    // Shadow pushed away from the light, softer with distance from the body.
    vec2 away = normalize(vWorld.xy - uLight.xy + 1e-4) * 10.0;
    float sd = sdRoundRect(vWorld.xy - away * 0.0, uBodyHalf, uBodyRadius);
    float contact = 1.0 - 0.92 * exp(-max(sd, 0.0) / 10.0);
    float soft = 1.0 - 0.55 * exp(-max(sd, 0.0) / 90.0);
    float shadow = contact * soft;
    // A faint large-scale unevenness so the ground reads as a surface, not a void.
    float tex = 0.92 + 0.08 * hash12(floor(vWorld.xy / 2.0));
    vec3 col = uAlbedo * tex * (uAmbient + pool * uLightGain) * shadow;
    fragColor = vec4(col * uSet, vDepth);
  }
`;

export const fullscreenVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/**
 * Depth of field: scatter-as-gather over a golden-angle disc. Each tap counts
 * when its own blur disc reaches this pixel; background taps cannot blur over
 * a sharper foreground. Taps are rotated per pixel and per frame (the grain
 * hides what is left of the pattern).
 */
export const dofFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  ${common}
  uniform sampler2D tScene;
  uniform vec2 uRes;
  uniform float uFocus;
  uniform float uBlur;
  uniform float uMaxBlur;
  uniform float uInFocus;
  uniform float uMaxR;      // px
  uniform float uSeed;
  uniform int uTaps;
  varying vec2 vUv;
  float cocR(float d) {
    float rel = abs(d - uFocus) / max(d, 1e-3);
    return uRes.y * 0.5 * min(uMaxBlur, uBlur * max(0.0, rel - uInFocus));
  }
  void main() {
    vec4 c0 = texture(tScene, vUv);
    float r0 = cocR(c0.a);
    if (uMaxR < 0.75) { fragColor = vec4(c0.rgb, r0); return; }
    float w0 = 1.0 / max(r0 * r0, 1.0);
    vec3 acc = c0.rgb * w0;
    float wsum = w0;
    float rot = 6.2831853 * ign(gl_FragCoord.xy + uSeed * 7.13);
    float n = float(uTaps);
    for (int i = 0; i < 512; i++) {
      if (i >= uTaps) break;
      float k = (float(i) + 0.5) / n;
      float rr = sqrt(k) * uMaxR;
      float th = float(i) * 2.39996323 + rot;
      vec2 off = rr * vec2(cos(th), sin(th));
      vec4 s = texture(tScene, vUv + off / uRes);
      float rs = cocR(s.a);
      if (s.a > c0.a) rs = min(rs, r0 * 2.0 + 0.5);
      float cover = smoothstep(rr - 1.0, rr + 1.0, rs);
      float w = cover / max(rs * rs, 1.0);
      acc += s.rgb * w;
      wsum += w;
    }
    fragColor = vec4(acc / wsum, r0);
  }
`;

/** Bloom downsample (Jimenez 13-tap); the first level uses a Karis average against fireflies. */
export const downFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  uniform sampler2D tSrc;
  uniform vec2 uTexel;   // 1 / source size
  uniform float uKaris;
  varying vec2 vUv;
  vec3 tap(vec2 o) { return texture(tSrc, vUv + o * uTexel).rgb; }
  float karis(vec3 c) { return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))); }
  void main() {
    vec3 a = tap(vec2(-2, 2)), b = tap(vec2(0, 2)), c = tap(vec2(2, 2));
    vec3 d = tap(vec2(-2, 0)), e = tap(vec2(0, 0)), f = tap(vec2(2, 0));
    vec3 g = tap(vec2(-2, -2)), h = tap(vec2(0, -2)), i = tap(vec2(2, -2));
    vec3 j = tap(vec2(-1, 1)), k = tap(vec2(1, 1)), l = tap(vec2(-1, -1)), m = tap(vec2(1, -1));
    vec3 g0 = (a + b + d + e) * 0.25, g1 = (b + c + e + f) * 0.25, g2 = (d + e + g + h) * 0.25, g3 = (e + f + h + i) * 0.25, g4 = (j + k + l + m) * 0.25;
    vec3 col;
    if (uKaris > 0.5) {
      float w0 = karis(g0), w1 = karis(g1), w2 = karis(g2), w3 = karis(g3), w4 = karis(g4);
      col = (g0 * w0 * 0.125 + g1 * w1 * 0.125 + g2 * w2 * 0.125 + g3 * w3 * 0.125 + g4 * w4 * 0.5) /
            (w0 * 0.125 + w1 * 0.125 + w2 * 0.125 + w3 * 0.125 + w4 * 0.5);
    } else {
      col = g0 * 0.125 + g1 * 0.125 + g2 * 0.125 + g3 * 0.125 + g4 * 0.5;
    }
    fragColor = vec4(col, 1.0);
  }
`;

/** Bloom upsample: 3×3 tent, added onto the next larger level. */
export const upFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  uniform sampler2D tSrc;
  uniform sampler2D tBase;
  uniform vec2 uTexel;
  uniform float uRadius;
  varying vec2 vUv;
  void main() {
    vec2 o = uTexel * uRadius;
    vec3 s = texture(tSrc, vUv + vec2(-o.x, o.y)).rgb + 2.0 * texture(tSrc, vUv + vec2(0.0, o.y)).rgb + texture(tSrc, vUv + vec2(o.x, o.y)).rgb
           + 2.0 * texture(tSrc, vUv + vec2(-o.x, 0.0)).rgb + 4.0 * texture(tSrc, vUv).rgb + 2.0 * texture(tSrc, vUv + vec2(o.x, 0.0)).rgb
           + texture(tSrc, vUv + vec2(-o.x, -o.y)).rgb + 2.0 * texture(tSrc, vUv + vec2(0.0, -o.y)).rgb + texture(tSrc, vUv + vec2(o.x, -o.y)).rgb;
    fragColor = vec4(texture(tBase, vUv).rgb + s / 16.0, 1.0);
  }
`;

/** The film: aberration, bloom, exposure, shoulder, vignette, sRGB, grain, fade, overlay card, dither. */
/** A dissolve: the outgoing shot's picture under the incoming one, mixed in linear light (before bloom and grade). */
export const blendFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  uniform sampler2D tA;
  uniform sampler2D tB;
  uniform float uK;
  varying vec2 vUv;
  void main() { fragColor = mix(texture(tA, vUv), texture(tB, vUv), uK); }
`;

export const finalFrag = /* glsl */ `
  layout(location = 0) out highp vec4 fragColor;
  ${common}
  uniform sampler2D tColor;
  uniform sampler2D tBloom;
  uniform sampler2D tOverlay;
  uniform vec2 uRes;
  uniform float uExposure;
  uniform float uBloom;
  uniform float uShoulder;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uAberration;
  uniform float uFade;
  uniform float uOverlay;
  uniform float uSeed;
  varying vec2 vUv;

  vec3 shoulder(vec3 x, float k) {
    vec3 over = max(x - k, 0.0);
    return min(x, vec3(k)) + (1.0 - k) * (1.0 - exp(-over / (1.0 - k)));
  }
  vec3 toSrgb(vec3 c) {
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 p = vUv - 0.5;
    vec2 ab = p * uAberration * 2.0;
    vec3 col;
    col.r = texture(tColor, vUv - ab).r;
    col.g = texture(tColor, vUv).g;
    col.b = texture(tColor, vUv + ab).b;
    col += texture(tBloom, vUv).rgb * uBloom;
    col *= uExposure;
    col = shoulder(col, uShoulder);
    float r = length(p * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5);
    col *= mix(1.0, 1.0 - smoothstep(0.35, 1.15, r) * 0.85, uVignette);
    vec3 s = toSrgb(col);
    // Grain: per-frame, stronger in the mids, roughly Gaussian (sum of two uniforms).
    float n = hash12(gl_FragCoord.xy + vec2(uSeed * 37.0, uSeed * 91.0)) + hash12(gl_FragCoord.yx * 1.37 + uSeed * 13.0) - 1.0;
    float luma = dot(s, vec3(0.2126, 0.7152, 0.0722));
    s += n * uGrain * (0.35 + 0.65 * (1.0 - abs(luma * 2.0 - 1.0)));
    s *= 1.0 - uFade;
    vec4 ov = texture(tOverlay, vUv);
    s = mix(s, ov.rgb, ov.a * uOverlay);
    s += (hash12(gl_FragCoord.xy * 0.731 + uSeed) - 0.5) / 255.0;
    fragColor = vec4(clamp(s, 0.0, 1.0), 1.0);
  }
`;
