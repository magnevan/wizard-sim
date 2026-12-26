/**
 * GLSL shared by the effects kit's shaders (GLSL ES 3.0: three's ShaderMaterial with glslVersion GLSL3).
 *
 * - `HASH`: rnd(k, salt) in 0..1, a pure function of a particle's index k, a salt per property and the emitter's seed
 *   (uSeed), as art/util.ts rand() is. Integer hashing, so it gives the same answer on every GPU.
 * - `NOISE`: smooth value noise in 2D and 3D, and fbm over it (for flame shapes, flicker, the floor's ember bed).
 * - `RAMPS`: the fire's heat ramp (hottest to coolest, as linear colours) and the blue-white of
 *   four and five runes.
 * - `DEPTH`: the stage's depth uniforms (FxStage) and the opaque scene's distance under this pixel, for clipping a
 *   ray march or fading a sprite where it meets the floor. A fragment shader only, after `#include <packing>`.
 * - `MARCH`: a ray march's start: where a ray enters an axis box, and a jitter per pixel for the first step.
 * - `BOX_VERT`: the vertex shader's main for a unit cube stretched over the axis box uBoxC +- uBoxH (declare those first).
 * - `FLOOR_GAS_RAMP`, `JET_GAS_RAMP`, `COLD_RAMP`, `FAN_K`: ramps and the fan mask that several effects share.
 *
 * why: code/2026-12-05-fx-glsl-kit
 */
export const HASH = /* glsl */ `
uniform float uSeed;
uint fxPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(float k, float salt) {
  uint h = fxPcg(uint(int(k)) ^ fxPcg(uint(int(salt)) + fxPcg(uint(int(uSeed)))));
  return float(h) / 4294967296.0;
}
`;

const FBM = /* glsl */ `
float fbm3(vec3 p) { return 0.55 * vnoise3(p) + 0.3 * vnoise3(p * 2.03 + 7.1) + 0.15 * vnoise3(p * 4.1 + 3.3); }
// fbm3 where only what is over floor0 matters: 0 as soon as the finer octaves can't lift it there
float fbm3Over(vec3 p, float floor0) {
  float n = 0.55 * vnoise3(p);
  if (n + 0.45 <= floor0) return 0.0;
  n += 0.3 * vnoise3(p * 2.03 + 7.1);
  if (n + 0.15 <= floor0) return 0.0;
  return n + 0.15 * vnoise3(p * 4.1 + 3.3);
}
`;

export const NOISE = /* glsl */ `
float fxH3(vec3 p) { uvec3 q = uvec3(ivec3(floor(p)) + 32768); return float(fxPcg(q.x ^ fxPcg(q.y ^ fxPcg(q.z)))) / 4294967296.0; }
uvec4 fxPcg4(uvec4 v) { uvec4 s = v * 747796405u + 2891336453u; uvec4 w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
// fxH3 at the cell's eight corners, blended: four at a time, the corners sharing what they can. Every effect calls this
// many times over, and Direct3D compiles each call anew. why: code/2026-12-22-shader-wait
float vnoise3(vec3 p) {
  vec3 f = fract(p), u = f * f * (3.0 - 2.0 * f);
  uvec3 q = uvec3(ivec3(floor(p)) + 32768);
  uvec4 yz = fxPcg4(uvec4(q.y, q.y + 1u, q.y, q.y + 1u) ^ fxPcg4(uvec4(q.z, q.z, q.z + 1u, q.z + 1u)));
  vec4 x = mix(vec4(fxPcg4(yz ^ q.x)), vec4(fxPcg4(yz ^ (q.x + 1u))), u.x) / 4294967296.0;
  vec2 y = mix(x.xz, x.yw, u.y);
  return mix(y.x, y.y, u.z);
}
${FBM}`;

/**
 * NOISE's vnoise3 and fbm3 read from a texture (`noise-tex.ts`: give the material its NOISE_U): one read instead of 14
 * hashes, for a look that takes many samples a pixel. It repeats every 64 cells. why: code/2026-12-26-flame-noise-from-a-texture
 */
export const NOISE_TEX = /* glsl */ `
uniform sampler3D uNoise3;
float vnoise3(vec3 p) {
  vec3 c = floor(p), f = p - c;
  return textureLod(uNoise3, (c + f * f * (3.0 - 2.0 * f) + 0.5) / 64.0, 0.0).r;
}
${FBM}`;

export const RAMPS = /* glsl */ `
// heat 0 (white hot) .. 1 (dark red, going out): art/spray-jet.ts HEAT, in linear light; only the white-hot end is
// past 1, so after the tone map the body stays a saturated orange instead of washing to pale yellow
vec3 fireRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(3.0, 2.6, 1.8), c1 = vec3(2.0, 1.3, 0.35), c2 = vec3(1.4, 0.55, 0.08), c3 = vec3(0.95, 0.22, 0.03), c4 = vec3(0.5, 0.07, 0.02), c5 = vec3(0.18, 0.03, 0.015);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.4) return mix(c1, c2, (h - 0.2) / 0.2);
  if (h < 0.6) return mix(c2, c3, (h - 0.4) / 0.2);
  if (h < 0.8) return mix(c3, c4, (h - 0.6) / 0.2);
  return mix(c4, c5, (h - 0.8) / 0.2);
}
// the blue-white a flame is born with from four runes (art/spray-jet.ts BLUE)
vec3 blueFlame(float k) { return mix(vec3(4.2, 4.4, 5.0), vec3(1.6, 2.4, 4.6), clamp(k, 0.0, 1.0)); }
`;

export const DEPTH = /* glsl */ `uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar;
// the opaque scene's view depth (u) under this pixel
float sceneZ() { return -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar); }
// how far along the ray rd from the camera the opaque scene is (u)
float sceneDist(vec3 rd) { vec3 fwd = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); return sceneZ() / max(dot(rd, fwd), 1e-3); }`;

export const FLOOR_GAS_RAMP = /* glsl */ `
// Fire's gas on the floor and on bodies (the patch, the spray's gas, a burning body): 0 hottest .. 1 going out;
// saturated (almost no blue), so after the tone map the core stays yellow and the body orange
vec3 gasRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(3.2, 1.6, 0.08), c1 = vec3(2.5, 0.8, 0.03), c2 = vec3(1.6, 0.3, 0.012), c3 = vec3(0.7, 0.08, 0.01), c4 = vec3(0.12, 0.02, 0.01);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.7) return mix(c2, c3, (h - 0.45) / 0.25);
  return mix(c3, c4, (h - 0.7) / 0.3);
}`;

export const JET_GAS_RAMP = /* glsl */ `
// Fire's gas in flight (the beam, the fireball): 0 hottest .. 1 going out; yellower than the floor's
vec3 gasRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(2.1, 1.35, 0.35), c1 = vec3(1.7, 0.62, 0.05), c2 = vec3(1.1, 0.22, 0.015), c3 = vec3(0.35, 0.025, 0.004), c4 = vec3(0.025, 0.004, 0.002);
  if (h < 0.2) return mix(c0, c1, h / 0.2);
  if (h < 0.45) return mix(c1, c2, (h - 0.2) / 0.25);
  if (h < 0.7) return mix(c2, c3, (h - 0.45) / 0.25);
  return mix(c3, c4, (h - 0.7) / 0.3);
}`;

export const COLD_RAMP = /* glsl */ `
// Cold's vapour: 0 dense (white) .. 1 thinnest (deep steel)
vec3 coldRamp(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(1.0, 1.03, 1.06), c1 = vec3(0.6, 0.86, 1.0), c2 = vec3(0.24, 0.5, 0.78), c3 = vec3(0.07, 0.18, 0.38), c4 = vec3(0.02, 0.05, 0.13);
  if (h < 0.25) return mix(c0, c1, h / 0.25);
  if (h < 0.5) return mix(c1, c2, (h - 0.25) / 0.25);
  if (h < 0.75) return mix(c2, c3, (h - 0.5) / 0.25);
  return mix(c3, c4, (h - 0.75) / 0.25);
}`;

export const FAN_K = /* glsl */ `
// how much of a ring at angle th is inside the fan (uFace, uHalf; uHalf over 3.1 is a whole ring), soft at its edge
// (cold.ts and ice-spikes.ts keep their own, wider or ragged edges)
float fanK(float th) {
  if (uHalf > 3.1) return 1.0;
  float d = abs(atan(sin(th - uFace), cos(th - uFace)));
  return 1.0 - smoothstep(uHalf * 0.85, uHalf * 1.08, d);
}`;

export const MARCH = /* glsl */ `
// how far along ray (ro, rd) it enters the axis box lo..hi (0 if it starts inside)
float boxEntry(vec3 ro, vec3 rd, vec3 lo, vec3 hi) { vec3 inv = 1.0 / rd, tn = min((lo - ro) * inv, (hi - ro) * inv); return max(max(max(tn.x, tn.y), tn.z), 0.0); }
// 0..1 per pixel, to start each pixel's march at a different point of its first step (hides banding)
float marchJitter() { return fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); }`;

export const BOX_VERT = /* glsl */ `out vec3 vWorld;
void main() {
  vec3 wp = uBoxC + position * uBoxH;
  vWorld = wp;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
