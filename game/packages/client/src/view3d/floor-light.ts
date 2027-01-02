/**
 * Light on the floor plan of an indoor place by radiance cascades (indoor-light.ts): walls, shut doors and bodies stop it, lamps and
 * spells give it, and lit walls throw a little of it back. The place seen from above is one small picture; for each of its spots the light that
 * comes in from every side is gathered in LEVELS passes: near by from few sides at many spots, further off from four times the sides at a
 * quarter of the spots, each pass taking over where the one before ends. What comes out is one map (mood.ts mdLamp) that every lit material
 * reads once, so the number of lights costs nothing. WebGL 2 has no compute shaders: every pass draws one rectangle.
 * With a view it works out only the spots in it, so a bigger place costs no more; lamps and walls count for BEYOND u round it.
 * why: code/2027-01-02-light-on-the-floor-plan
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export interface FloorLamp { x: number; y: number; r: number; color: THREE.Color }
/** A place as its light needs it. All but `from` and `corner` in u from the corner of what is lit. */
export interface LitPlace {
  /** Another one is another place. */
  readonly of: unknown;
  readonly size: readonly [number, number];
  solid(x: number, y: number): boolean;
  /** Its corner in the world (sim u), and as drawn (scene x and z). */
  readonly from: readonly [number, number]; readonly corner: readonly [number, number];
  /** How high its lamps hang, u, when their light on a wall is to fade above and below them; none: it stands as high as the wall. */
  readonly hang?: number;
  /** How many times stronger spells and the wizards' own light are here (1 without): for a place whose dark ground gives little of it back. */
  readonly gain?: number;
  /** Its lamps, for the asker to change, and what is shut: middle and half size. */
  lamps(): FloorLamp[]; shut(): [number, number, number, number][];
}
/** Spots a u, how many passes, how far the nearest pass looks (u), the most lights, doors and bodies, and how much light a wall throws back. */
const SPOTS = 5, LEVELS = 5, NEAR = 0.22, MAX = 32, DOORS = 10, BODIES = 24, BACK = 0.45;
/** What is worked out moves and grows by STEP spots, one spot of the last pass, or the light would crawl as the view glides; how far round the view things count, u, and over how many of them a lamp fades out. */
const STEP = 2 ** (LEVELS - 1), BEYOND = 12.8, FADES = 4;
/** The passes from this one on are the first half of the work, when it is done in two. */
const HALF = 2;
/** The floor in view, u from the place's corner: its middle, and how far it goes to each side at its top and at its bottom. */
export interface Seen { x: number; top: number; bottom: number; halfTop: number; halfBottom: number }

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** The place: r the way to the nearest thing that stops light (u, under 0 inside), g the light nearest to it or -1. */
const COMMON = `precision highp float;
uniform sampler2D uWall; uniform vec2 uAll, uFrom, uSize, uPlaceFrom, uPlaceSize; uniform vec4 uLamp[${MAX}]; uniform vec4 uGlow[${MAX}]; uniform int uLamps; uniform vec4 uDoor[${DOORS}]; uniform int uDoors; uniform vec4 uBody[${BODIES}]; uniform int uBodies;
varying vec2 vUv;`;
const PLACE = `${COMMON}
void main() {
  vec2 p = uPlaceFrom + vUv * uPlaceSize; float d = texture2D(uWall, p / uAll).r, which = -1.0;
  for (int i = 0; i < ${DOORS}; i++) { if (i >= uDoors) break; vec2 q = abs(p - uDoor[i].xy) - uDoor[i].zw; d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)); }
  for (int i = 0; i < ${BODIES}; i++) { if (i >= uBodies) break; d = min(d, distance(p, uBody[i].xy) - uBody[i].z); }
  for (int i = 0; i < ${MAX}; i++) { if (i >= uLamps) break; float e = distance(p, uLamp[i].xy) - uLamp[i].z; if (e < d) { d = e; which = float(i); } }
  gl_FragColor = vec4(d, which, 0.0, 1.0);
}`;
const GATHER = `${COMMON}
uniform sampler2D uPlace, uUpper, uBefore; uniform float uLevel, uBack; uniform vec2 uSpots, uWas; uniform vec4 uSeen; uniform vec2 uHalf;
const float TAU = 6.2831853;
/** A spot's middle lies between four texels of the place: a little to one side, or rounding picks another one each time the view moves. */
const float OFF = 0.02;
/** Light along one line from a to b; w: 1 if nothing stopped it. */
vec4 along(vec2 a, vec2 b) {
  vec2 d = b - a; float l = length(d), t = 0.0; d /= max(l, 1e-5);
  for (int k = 0; k < 24; k++) {
    vec2 p = a + d * t, uv = (p + OFF - uPlaceFrom) / uPlaceSize;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
    vec2 s = texture2D(uPlace, uv).rg;
    if (s.x < 0.03) {
      int w = int(floor(texelFetch(uPlace, ivec2(uv * vec2(textureSize(uPlace, 0))), 0).g + 0.5));
      if (w >= 0) return vec4(uGlow[w].rgb, 0.0);
      return vec4(texture2D(uBefore, (p - d * 0.35 - uWas) / uSize).rgb * uBack, 0.0);
    }
    t += max(s.x, 0.03); if (t >= l) break;
  }
  return vec4(0.0, 0.0, 0.0, 1.0);
}
void main() {
  // sides lie in tiles, each a small picture of all the spots of this level
  float n = exp2(uLevel), side = 2.0 * n; vec2 spots = uSpots / n, at = floor(gl_FragCoord.xy), tile = floor(at / spots), spot = at - tile * spots;
  float dirs = side * side, dir = tile.x + tile.y * side, angle = (dir + 0.5) / dirs * TAU;
  vec2 p = uFrom + (spot + 0.5) / spots * uSize, to = vec2(cos(angle), sin(angle));
  float a = uLevel < 0.5 ? 0.0 : ${NEAR.toFixed(3)} * (pow(4.0, uLevel) - 1.0) / 3.0, b = ${NEAR.toFixed(3)} * (pow(4.0, uLevel + 1.0) - 1.0) / 3.0;
  // nobody asks for the spots out of view (each pass reads the next one a spot further out)
  float over = 2.0 * n / ${SPOTS.toFixed(1)} + 0.5;
  if (abs(p.x - uSeen.x) > mix(uHalf.x, uHalf.y, clamp((p.y - uSeen.y) / (uSeen.z - uSeen.y), 0.0, 1.0)) + over || p.y < uSeen.y - over || p.y > uSeen.z + over) { gl_FragColor = vec4(0.0); return; }
  vec2 here = texture2D(uPlace, (p + OFF - uPlaceFrom) / uPlaceSize).rg;
  if (here.r < -0.02 && here.g < 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  if (uLevel > ${(LEVELS - 1.5).toFixed(1)}) { gl_FragColor = along(p + to * a, p + to * b); return; }
  // on to each of the four spots of the next level round this one, and what came in there from the same side
  vec2 up = spots / 2.0, q = (spot + 0.5) / 2.0 - 0.5, base = floor(q), f = q - base; vec4 sum = vec4(0.0);
  float upSide = side * 2.0;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(k & 1, k >> 1), c = clamp(base + o, vec2(0.0), up - 1.0), w = mix(1.0 - f, f, o);
    vec4 l = along(p + to * a, uFrom + (c + 0.5) / up * uSize + to * b);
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
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 q = clamp(s + ivec2(x, y), ivec2(0), n - 1); float k = step(0.0, texture2D(uPlace, (uFrom + (vec2(q) + 0.5) / uSpots * uSize - uPlaceFrom) / uPlaceSize).r + 0.02) * (x == 0 && y == 0 ? 2.0 : 1.0); sum += at(q) * k; w += k; }
  gl_FragColor = vec4(sum / w, 1.0);
}`;

export class FloorLight {
  /** All of the place, in spots. */
  private readonly all: readonly [number, number];
  private readonly wall: THREE.DataTexture;
  private place!: THREE.WebGLRenderTarget;
  private sides: THREE.WebGLRenderTarget[] = [];
  private out: THREE.WebGLRenderTarget[] = [];
  private readonly quad = new FullScreenQuad();
  private readonly mats: THREE.ShaderMaterial[];
  private readonly u: Record<string, THREE.IUniform>;
  private turn = 0; private whole = false;
  /** What is worked out, in spots: its corner and its size. */
  private at = [0, 0]; private n = [0, 0];
  /** The corner of the map that is shown, which is the one before this while half of the work is done. */
  private shown = [0, 0]; private begun = false;

  /** `w` by `h` u; `solid(x, y)`: does rock stand there (u from the corner)? */
  constructor(w: number, h: number, solid: (x: number, y: number) => boolean) {
    const even = (v: number): number => Math.ceil((v * SPOTS) / STEP) * STEP, W = even(w), H = even(h);
    this.all = [W, H];
    this.wall = new THREE.DataTexture(farFrom(W, H, (x, y) => (x + 0.5) / SPOTS >= w || (y + 0.5) / SPOTS >= h || solid((x + 0.5) / SPOTS, (y + 0.5) / SPOTS)), W, H, THREE.RedFormat, THREE.FloatType);
    this.wall.needsUpdate = true;
    const v4 = (n: number): THREE.Vector4[] => Array.from({ length: n }, () => new THREE.Vector4()), v2 = (): THREE.IUniform => ({ value: new THREE.Vector2() });
    this.u = {
      uWall: { value: this.wall }, uAll: { value: new THREE.Vector2(W / SPOTS, H / SPOTS) }, uFrom: v2(), uSize: v2(), uPlaceFrom: v2(), uPlaceSize: v2(), uWas: v2(), uSpots: v2(), uSeen: { value: new THREE.Vector4() }, uHalf: v2(), uBack: { value: BACK },
      uLamp: { value: v4(MAX) }, uGlow: { value: v4(MAX) }, uLamps: { value: 0 }, uDoor: { value: v4(DOORS) }, uDoors: { value: 0 }, uBody: { value: v4(BODIES) }, uBodies: { value: 0 }, uPlace: { value: null }, uUpper: { value: null }, uBefore: { value: null }, uLevel: { value: 0 },
    };
    this.mats = [PLACE, GATHER, SUM].map((fragmentShader) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: this.u, depthTest: false, depthWrite: false }));
  }

  get map(): THREE.Texture { return this.out[this.turn].texture; }
  /** The map's box on the ground: as MOOD_U.mdLampBox wants it, for a place whose corner lies at x, z. */
  box(x: number, z: number, out: THREE.Vector4): THREE.Vector4 { return out.set(x + this.shown[0] / SPOTS, z + this.shown[1] / SPOTS, SPOTS / this.n[0], SPOTS / this.n[1]); }

  /** Takes the spots that `seen` needs, or all of them. Is there no map for them yet? */
  private fit(seen: Seen | undefined): boolean {
    const { u, all } = this, need: number[] = [], at: number[] = [];
    const half = seen ? Math.max(seen.halfTop, seen.halfBottom) : 0, span = seen && [[seen.x - half, seen.x + half], [seen.top, seen.bottom]];
    for (const k of [0, 1]) {
      // (never smaller than it was: a view that is pulled out and back makes new pictures on the way out alone)
      const size = span ? Math.ceil(((span[k][1] - span[k][0]) * SPOTS) / STEP + 1) * STEP : Infinity;
      need[k] = Math.min(all[k], Math.max(size, this.whole ? 0 : this.n[k]));
      at[k] = span ? Math.min(all[k] - need[k], Math.max(0, Math.floor((span[k][0] * SPOTS) / STEP) * STEP)) : 0;
    }
    const fresh = need[0] !== this.n[0] || need[1] !== this.n[1];
    if (fresh) {
      this.drop(); this.n = need; this.shown = at;
      const [W, H] = need, to = (x: number, y: number, filter: THREE.MagnificationTextureFilter, format: THREE.PixelFormat = THREE.RGBAFormat): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(x, y, { format, type: THREE.HalfFloatType, minFilter: filter as THREE.MinificationTextureFilter, magFilter: filter, depthBuffer: false, generateMipmaps: false });
      const wide = (k: number): number => Math.min(all[k], need[k] + 2 * BEYOND * SPOTS);
      this.place = to(wide(0) * 2, wide(1) * 2, THREE.NearestFilter, THREE.RGFormat); this.sides = [0, 1].map(() => to(W * 2, H * 2, THREE.NearestFilter)); this.out = [0, 1].map(() => to(W, H, THREE.LinearFilter));
    }
    this.whole = !seen;
    (u.uWas.value as THREE.Vector2).set(this.shown[0] / SPOTS, this.shown[1] / SPOTS); this.at = at;
    (u.uFrom.value as THREE.Vector2).set(at[0] / SPOTS, at[1] / SPOTS); (u.uSize.value as THREE.Vector2).set(need[0] / SPOTS, need[1] / SPOTS); (u.uSpots.value as THREE.Vector2).set(need[0], need[1]);
    const pw = [this.place.width / 2, this.place.height / 2], pf = [0, 1].map((k) => Math.min(all[k] - pw[k], Math.max(0, at[k] - BEYOND * SPOTS)));
    (u.uPlaceFrom.value as THREE.Vector2).set(pf[0] / SPOTS, pf[1] / SPOTS); (u.uPlaceSize.value as THREE.Vector2).set(pw[0] / SPOTS, pw[1] / SPOTS);
    (u.uSeen.value as THREE.Vector4).set(seen?.x ?? 0, seen?.top ?? 0, seen?.bottom ?? 1e4, 0); (u.uHalf.value as THREE.Vector2).set(seen?.halfTop ?? 1e4, seen?.halfBottom ?? 1e4);
    return fresh;
  }

  /** Lights it from `lamps` (u from the corner) round `doors` (middle and half size) and `bodies` (middle and radius); `back`: a multiple of what the walls throw back. With `halves` a call does half of the work, and every other one brings a new map. */
  render(renderer: THREE.WebGLRenderer, lamps: readonly FloorLamp[], doors: readonly (readonly [number, number, number, number])[], bodies: readonly (readonly [number, number, number])[] = [], seen?: Seen, back = 1, halves = false): void {
    const keep = renderer.getRenderTarget(), auto = renderer.autoClear; renderer.autoClear = false;
    if (this.begun && halves) { this.finish(renderer); this.begun = false; } else {
      const fresh = this.fit(seen); this.start(renderer, lamps, doors, bodies, seen, back);
      if (halves && !fresh) this.begun = true; else { this.finish(renderer); this.begun = false; }
    }
    renderer.setRenderTarget(keep); renderer.autoClear = auto;
  }

  /** What stands where, and the light from far off. */
  private start(renderer: THREE.WebGLRenderer, lamps: readonly FloorLamp[], doors: readonly (readonly [number, number, number, number])[], bodies: readonly (readonly [number, number, number])[], seen: Seen | undefined, back: number): void {
    const { u } = this, off = (x: number, y: number): number => (seen ? outOf(seen, x, y) : 0);
    const lit = lamps.map((l) => ({ l, k: Math.min(1, (BEYOND - off(l.x, l.y)) / FADES) })).filter((q) => q.k > 0).sort((a, b) => b.k - a.k);
    const round = bodies.filter((b) => off(b[0], b[1]) < BEYOND).sort((a, b) => off(a[0], a[1]) - off(b[0], b[1]));
    const n = Math.min(MAX, lit.length), m = Math.min(DOORS, doors.length), nb = Math.min(BODIES, round.length);
    for (let i = 0; i < nb; i++) (u.uBody.value as THREE.Vector4[])[i].set(...round[i], 0);
    for (let i = 0; i < n; i++) { const { l, k } = lit[i]; (u.uLamp.value as THREE.Vector4[])[i].set(l.x, l.y, l.r, 0); (u.uGlow.value as THREE.Vector4[])[i].set(l.color.r * k, l.color.g * k, l.color.b * k, 0); }
    for (let i = 0; i < m; i++) (u.uDoor.value as THREE.Vector4[])[i].set(...doors[i]);
    u.uLamps.value = n; u.uDoors.value = m; u.uBodies.value = nb; u.uBack.value = BACK * back;
    u.uUpper.value = u.uPlace.value = null; u.uBefore.value = null;
    this.draw(renderer, 0, this.place);
    for (let l = LEVELS - 1; l >= HALF; l--) this.level(renderer, l);
  }
  /** The light from near by, and the map made of it all. */
  private finish(renderer: THREE.WebGLRenderer): void {
    const { u } = this;
    for (let l = HALF - 1; l >= 0; l--) this.level(renderer, l);
    u.uUpper.value = this.sides[0].texture; u.uBefore.value = null; this.turn = 1 - this.turn; this.shown = this.at;
    this.draw(renderer, 2, this.out[this.turn]);
  }
  private level(renderer: THREE.WebGLRenderer, l: number): void {
    const { u } = this; u.uPlace.value = this.place.texture; u.uBefore.value = this.map;
    u.uLevel.value = l; u.uUpper.value = l === LEVELS - 1 ? null : this.sides[(l + 1) % 2].texture; this.draw(renderer, 1, this.sides[l % 2]);
  }
  private draw(renderer: THREE.WebGLRenderer, mat: number, to: THREE.WebGLRenderTarget): void { this.quad.material = this.mats[mat]; renderer.setRenderTarget(to); this.quad.render(renderer); }

  private drop(): void { if (this.n[0]) for (const t of [this.place, ...this.sides, ...this.out]) t.dispose(); }
  dispose(): void { this.drop(); this.wall.dispose(); for (const m of this.mats) m.dispose(); this.quad.dispose(); }
}
/** How far (x, y) is out of the box round what is seen, u. */
function outOf(s: Seen, x: number, y: number): number {
  const half = Math.max(s.halfTop, s.halfBottom);
  return Math.hypot(Math.max(0, Math.abs(x - s.x) - half), Math.max(0, s.top - y, y - s.bottom));
}

/** How far each texel is from rock, u, and under 0 inside it. */
function farFrom(W: number, H: number, solid: (x: number, y: number) => boolean): Float32Array {
  const rock = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) rock[y * W + x] = solid(x, y) ? 1 : 0;
  /** Squared texels to the nearest one that is `of` (a row, then a column). */
  const to = (of: number): Float64Array => {
    const far = 1e6, g = new Float64Array(W * H), out = new Float64Array(W * H);
    for (let y = 0; y < H; y++) { let d = far; for (let x = 0; x < W; x++) { d = rock[y * W + x] === of ? 0 : d + 1; g[y * W + x] = d; } d = far; for (let x = W - 1; x >= 0; x--) { d = rock[y * W + x] === of ? 0 : d + 1; g[y * W + x] = Math.min(g[y * W + x], d); } }
    // (a row's distance squared is a parabola down the column: only those that are lowest somewhere are kept, `at` their rows and `till` where each ends, so a long map takes no second)
    const at = new Int32Array(H), till = new Float64Array(H + 1);
    for (let x = 0; x < W; x++) {
      let n = -1;
      for (let q = 0; q < H; q++) {
        const v = g[q * W + x]; if (v >= far) continue;
        let from = -Infinity;
        for (; n >= 0; n--) { const p = at[n], u = g[p * W + x]; from = (v * v + q * q - u * u - p * p) / (2 * (q - p)); if (from > till[n]) break; from = -Infinity; }
        at[++n] = q; till[n] = from;
      }
      till[n + 1] = Infinity;
      for (let y = 0, k = 0; y < H; y++) { while (till[k + 1] < y) k++; out[y * W + x] = n < 0 ? Infinity : g[at[k] * W + x] ** 2 + (at[k] - y) ** 2; }
    }
    return out;
  };
  const a = to(1), b = to(0);
  return Float32Array.from(a, (v, i) => (v > 0 ? Math.sqrt(v) - 0.5 : 0.5 - Math.sqrt(b[i])) / SPOTS);
}
