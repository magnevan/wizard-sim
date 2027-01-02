/**
 * Light on the floor plan of an indoor place by radiance cascades (a trial, ?indoorlight=cascades): walls and shut doors stop it, lamps and
 * spells give it, and lit walls throw a little of it back. The place seen from above is one small picture; for each of its spots the light that
 * comes in from every side is gathered in LEVELS passes: near by from few sides at many spots, further off from four times the sides at a
 * quarter of the spots, each pass taking over where the one before ends. What comes out is one map (mood.ts mdLamp) that every lit material
 * reads once, so the number of lights costs nothing. WebGL 2 has no compute shaders: every pass draws one rectangle.
 * why: code/2027-01-02-light-on-the-floor-plan
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export interface FloorLamp { x: number; y: number; r: number; color: THREE.Color }
/** Spots a u, how many passes, how far the nearest pass looks (u), the most lights and doors, and how much light a wall throws back. */
const SPOTS = 5, LEVELS = 5, NEAR = 0.22, MAX = 32, DOORS = 10, BACK = 0.45;

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** The place: r the way to the nearest thing that stops light (u, under 0 inside), g the light nearest to it or -1. */
const COMMON = `precision highp float;
uniform sampler2D uWall; uniform vec2 uSize; uniform vec4 uLamp[${MAX}]; uniform vec4 uGlow[${MAX}]; uniform int uLamps; uniform vec4 uDoor[${DOORS}]; uniform int uDoors;
varying vec2 vUv;`;
const PLACE = `${COMMON}
void main() {
  vec2 p = vUv * uSize; float d = texture2D(uWall, vUv).r, which = -1.0;
  for (int i = 0; i < ${DOORS}; i++) { if (i >= uDoors) break; vec2 q = abs(p - uDoor[i].xy) - uDoor[i].zw; d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)); }
  for (int i = 0; i < ${MAX}; i++) { if (i >= uLamps) break; float e = distance(p, uLamp[i].xy) - uLamp[i].z; if (e < d) { d = e; which = float(i); } }
  gl_FragColor = vec4(d, which, 0.0, 1.0);
}`;
const GATHER = `${COMMON}
uniform sampler2D uPlace, uUpper, uBefore; uniform float uLevel; uniform vec2 uSpots;
const float TAU = 6.2831853;
/** Light along one line from a to b; w: 1 if nothing stopped it. */
vec4 along(vec2 a, vec2 b) {
  vec2 d = b - a; float l = length(d), t = 0.0; d /= max(l, 1e-5);
  for (int k = 0; k < 24; k++) {
    vec2 p = a + d * t, uv = p / uSize;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
    vec2 s = texture2D(uPlace, uv).rg;
    if (s.x < 0.03) {
      int w = int(floor(texelFetch(uPlace, ivec2(uv * vec2(textureSize(uPlace, 0))), 0).g + 0.5));
      if (w >= 0) return vec4(uGlow[w].rgb, 0.0);
      return vec4(texture2D(uBefore, (p - d * 0.35) / uSize).rgb * ${BACK.toFixed(2)}, 0.0);
    }
    t += max(s.x, 0.03); if (t >= l) break;
  }
  return vec4(0.0, 0.0, 0.0, 1.0);
}
void main() {
  // sides lie in tiles, each a small picture of all the spots of this level
  float n = exp2(uLevel), side = 2.0 * n; vec2 spots = uSpots / n, at = floor(gl_FragCoord.xy), tile = floor(at / spots), spot = at - tile * spots;
  float dirs = side * side, dir = tile.x + tile.y * side, angle = (dir + 0.5) / dirs * TAU;
  vec2 p = (spot + 0.5) / spots * uSize, to = vec2(cos(angle), sin(angle));
  float a = uLevel < 0.5 ? 0.0 : ${NEAR.toFixed(3)} * (pow(4.0, uLevel) - 1.0) / 3.0, b = ${NEAR.toFixed(3)} * (pow(4.0, uLevel + 1.0) - 1.0) / 3.0;
  if (texture2D(uPlace, p / uSize).r < -0.02 && texture2D(uPlace, p / uSize).g < 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  if (uLevel > ${(LEVELS - 1.5).toFixed(1)}) { gl_FragColor = along(p + to * a, p + to * b); return; }
  // on to each of the four spots of the next level round this one, and what came in there from the same side
  vec2 up = spots / 2.0, q = (spot + 0.5) / 2.0 - 0.5, base = floor(q), f = q - base; vec4 sum = vec4(0.0);
  float upSide = side * 2.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(k & 1, k >> 1), c = clamp(base + o, vec2(0.0), up - 1.0), w = mix(1.0 - f, f, o);
    vec4 l = along(p + to * a, (c + 0.5) / up * uSize + to * b);
    if (l.a > 0.5) { vec4 far = vec4(0.0); for (int j = 0; j < 4; j++) { float e = dir * 4.0 + float(j); far += texelFetch(uUpper, ivec2(vec2(mod(e, upSide), floor(e / upSide)) * up + c), 0); } l = far * 0.25; }
    sum += l * w.x * w.y;
  }
  gl_FragColor = sum;
}`;
/** What comes in from all sides at each spot, smoothed by its neighbours that stand in the open. */
const SUM = `${COMMON}
uniform sampler2D uUpper, uPlace; uniform vec2 uSpots;
vec3 at(ivec2 s) { vec3 c = vec3(0.0); ivec2 n = ivec2(uSpots); for (int k = 0; k < 4; k++) c += texelFetch(uUpper, s + n * ivec2(k & 1, k >> 1), 0).rgb; return c * 0.25; }
void main() {
  ivec2 s = ivec2(gl_FragCoord.xy), n = ivec2(uSpots); vec3 sum = vec3(0.0); float w = 1e-4;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(s + ivec2(x, y), ivec2(0), n - 1); float k = step(0.0, texture2D(uPlace, (vec2(q) + 0.5) / uSpots).r + 0.02) * (x == 0 && y == 0 ? 2.0 : 1.0); sum += at(q) * k; w += k; }
  gl_FragColor = vec4(sum / w, 1.0);
}`;

export class FloorLight {
  private readonly spots: THREE.Vector2;
  private readonly size: THREE.Vector2;
  private readonly wall: THREE.DataTexture;
  private readonly place: THREE.WebGLRenderTarget;
  private readonly sides: THREE.WebGLRenderTarget[];
  private readonly out: THREE.WebGLRenderTarget[];
  private readonly quad = new FullScreenQuad();
  private readonly mats: THREE.ShaderMaterial[];
  private readonly u: Record<string, THREE.IUniform>;
  private turn = 0;

  /** `w` by `h` u; `solid(x, y)`: does rock stand there (u from the corner)? */
  constructor(w: number, h: number, solid: (x: number, y: number) => boolean) {
    const even = (v: number): number => Math.ceil((v * SPOTS) / 2 ** (LEVELS - 1)) * 2 ** (LEVELS - 1), W = even(w), H = even(h);
    this.spots = new THREE.Vector2(W, H); this.size = new THREE.Vector2(W / SPOTS, H / SPOTS);
    this.wall = new THREE.DataTexture(farFrom(W, H, (x, y) => (x + 0.5) / SPOTS >= w || (y + 0.5) / SPOTS >= h || solid((x + 0.5) / SPOTS, (y + 0.5) / SPOTS)), W, H, THREE.RedFormat, THREE.FloatType);
    this.wall.needsUpdate = true;
    const to = (x: number, y: number, filter: THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(x, y, { type: THREE.HalfFloatType, minFilter: filter as THREE.MinificationTextureFilter, magFilter: filter, depthBuffer: false, generateMipmaps: false });
    this.place = to(W * 2, H * 2, THREE.NearestFilter); this.sides = [0, 1].map(() => to(W * 2, H * 2, THREE.NearestFilter)); this.out = [0, 1].map(() => to(W, H, THREE.LinearFilter));
    const v4 = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4());
    this.u = { uWall: { value: this.wall }, uSize: { value: this.size }, uLamp: { value: v4(MAX) }, uGlow: { value: v4(MAX) }, uLamps: { value: 0 }, uDoor: { value: v4(DOORS) }, uDoors: { value: 0 }, uPlace: { value: null }, uUpper: { value: null }, uBefore: { value: null }, uLevel: { value: 0 }, uSpots: { value: this.spots } };
    this.mats = [PLACE, GATHER, SUM].map((fragmentShader) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: this.u, depthTest: false, depthWrite: false }));
  }

  get map(): THREE.Texture { return this.out[this.turn].texture; }
  /** The map's box on the ground: as MOOD_U.mdLampBox wants it, for a place whose corner lies at x, z. */
  box(x: number, z: number, out: THREE.Vector4): THREE.Vector4 { return out.set(x, z, 1 / this.size.x, 1 / this.size.y); }

  /** Lights it from `lamps` (u from the corner) round `doors` (middle and half size). */
  render(renderer: THREE.WebGLRenderer, lamps: readonly FloorLamp[], doors: readonly (readonly [number, number, number, number])[]): void {
    const { u } = this, n = Math.min(MAX, lamps.length), m = Math.min(DOORS, doors.length);
    for (let i = 0; i < n; i++) { const l = lamps[i]; (u.uLamp.value as THREE.Vector4[])[i].set(l.x, l.y, l.r, 0); (u.uGlow.value as THREE.Vector4[])[i].set(l.color.r, l.color.g, l.color.b, 0); }
    for (let i = 0; i < m; i++) (u.uDoor.value as THREE.Vector4[])[i].set(...doors[i]);
    u.uLamps.value = n; u.uDoors.value = m;
    const keep = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
    const draw = (mat: number, to: THREE.WebGLRenderTarget): void => { this.quad.material = this.mats[mat]; renderer.setRenderTarget(to); this.quad.render(renderer); };
    u.uUpper.value = u.uPlace.value = null; u.uBefore.value = null;
    draw(0, this.place);
    u.uPlace.value = this.place.texture; u.uBefore.value = this.map;
    for (let l = LEVELS - 1; l >= 0; l--) { u.uLevel.value = l; u.uUpper.value = l === LEVELS - 1 ? null : this.sides[(l + 1) % 2].texture; draw(1, this.sides[l % 2]); }
    u.uUpper.value = this.sides[0].texture; u.uBefore.value = null; this.turn = 1 - this.turn;
    draw(2, this.out[this.turn]);
    renderer.setRenderTarget(keep); renderer.autoClear = auto;
  }

  dispose(): void { this.wall.dispose(); this.place.dispose(); for (const t of [...this.sides, ...this.out]) t.dispose(); for (const m of this.mats) m.dispose(); this.quad.dispose(); }
}

/** How far each texel is from rock, u, and under 0 inside it. */
function farFrom(W: number, H: number, solid: (x: number, y: number) => boolean): Float32Array {
  const rock = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) rock[y * W + x] = solid(x, y) ? 1 : 0;
  /** Squared texels to the nearest one that is `of` (a row, then a column). */
  const to = (of: number): Float64Array => {
    const far = 1e6, g = new Float64Array(W * H), out = new Float64Array(W * H);
    for (let y = 0; y < H; y++) { let d = far; for (let x = 0; x < W; x++) { d = rock[y * W + x] === of ? 0 : d + 1; g[y * W + x] = d; } d = far; for (let x = W - 1; x >= 0; x--) { d = rock[y * W + x] === of ? 0 : d + 1; g[y * W + x] = Math.min(g[y * W + x], d); } }
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) { let best = Infinity; for (let q = 0; q < H && best > 0; q++) { const v = g[q * W + x]; if (v < far) best = Math.min(best, v * v + (q - y) ** 2); } out[y * W + x] = best; }
    return out;
  };
  const a = to(1), b = to(0);
  return Float32Array.from(a, (v, i) => (v > 0 ? Math.sqrt(v) - 0.5 : 0.5 - Math.sqrt(b[i])) / SPOTS);
}
