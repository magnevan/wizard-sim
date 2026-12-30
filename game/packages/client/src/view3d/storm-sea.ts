/**
 * The harbor's sea, drawn: all of its water, stormy south of the ice and calm at it, in place of the kit's (world/kit-water.ts).
 * It ends where nobody can see both. The waves are two looping films baked in a worker as the harbor is made (world/sea-bake.ts) and
 * played by the sim's clock, so every screen of a match shows the same ones. How hard it storms is the sim's (storm.ts).
 *
 * It is laid in blocks, only where there is water on screen, so its cost follows what you see of it. Where it storms comes from the
 * bay's own cells: small swells at the ice, growing with the way from it, and still water round ice a wizard has laid.
 * why: code/2026-12-23-storm-sea-baked
 */
import * as THREE from 'three';
import { BAY, CELL, FLOES, ICE_PHASE, IS, STORM, SURF, byStore, floeAt, floeSize, floesComing, harborCalm, harborPhase, harborStorm, iceSite, workAdd, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { opt, optNum } from '../dev-options';
import type { Shore } from '../world/kit-water';
import { STORM_GO, bakeSea, type Film, type SeaBake } from '../world/sea-bake';
import { ICE_FAR, STORM_GLSL, STORM_U } from '../world/storm';
import { sceneX, sceneZ } from './scene-map';
import { EDGES, PAINT_GLSL, StormWave, UNFILM_GLSL, WAVE_GLSL, waveUniforms } from './storm-wave';

/** Its reach from the store's crystal, u: x from and to, y from and to. It holds the whole bay, and as much open sea as any view from the harbor shows. */
const REACH = [-180, 60, -21, 170] as const;
/** u from the ice at which the storm is all there; from the landing out in the open that goblins swim to, u within which it dies down meanwhile; and the same round ice a wizard has laid, and past the rim of a floe with goblins on it. */
const FROM_ICE = 15, FROM_LANDING = [6, 13] as const, FROM_FLOE = [3.5, 7] as const, FROM_RAFT = [0.4, 3] as const;
/** The quay's south side from that landing on (x, y, x, y from the crystal) lies in the lee of no ice: the storm comes right up to it, over so many u round it. */
const STONE = [-14, 58, 18, 62] as const, TO_STONE = [3, 14] as const;
/** How high the waves stand in the storm, and in the calmest water, as a share of the baked ones. */
const WILD = 1.18, CALM = 0.27;
/** u from the store within which the camera has the films baked, which takes a second or two: a good way before any of the sea is in view. */
const NEAR = 220;
/** s in which the sea settles round new ice, or rises again. */
const SETTLES = 0.7;
/** s in which it rises over the whole bay once the ice has gone. */
const RISES = 8;
/** The sheet is laid in blocks, this many u a side and cells across, and only where there is water in view. Where the view is wider than WIDE u they are twice as wide, with as many cells. */
const BLOCK = 4, CELLS = 12, WIDE = 80;
/** The highest a crest stands over the calm sea, u. */
const TALLEST = 3;

const SEA = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2D wSdf; uniform vec4 wBox;
uniform sampler2DArray wMoveA, wMoveB, wSkinA, wSkinB;   // the baked sea: A the big waves, B the chop
uniform vec4 wFilmA, wFilmB;                             // 1 / size (u), frames, 1 / loop (s), how far a texel moves it (u)
uniform float wTime, wHigh; uniform vec2 wGo;
${STORM_GLSL}
${PAINT_GLSL}${WAVE_GLSL}
/** u to the shore (under 0: past it). */
float shoreD(vec2 p) { return textureLod(wSdf, (p - wBox.xy) / wBox.zw, 0.0).r * 8.0 - 4.0; }
vec4 film(sampler2DArray t, vec2 uv, vec4 f) { float at = fract(wTime * f.z) * f.y, i = floor(at); return mix(texture(t, vec3(uv, i)), texture(t, vec3(uv, mod(i + 1.0, f.y))), at - i); }
const mat2 TURN = mat2(0.921, -0.390, 0.390, 0.921);     // the chop is turned, so that the two never repeat together
vec2 uvA(vec2 p) { return p * wFilmA.x; }
vec2 uvB(vec2 p) { return TURN * p * wFilmB.x; }
/** How much of the baked waves' height there is where the sea is so wild, and so free of ice (seaAt). */
float tall(vec2 sea) { return max(${WILD.toFixed(2)} * wHigh * sea.x, ${CALM.toFixed(2)} * sea.y); }
uniform vec4 wEdge[${EDGES}];
/**
 * The wave that hits (sim storm.ts): one more swell, that stands up out of the sea on its way to an edge, tallest in front of
 * its middle, and is gone past it. x its height, y u ahead of its crest (under 0: behind), z how much of it is here, w the hush ahead of it.
 */
vec4 hitter(vec2 p) {
  vec4 most = vec4(0.0);
  for (int k = 0; k < ${EDGES}; k++) {
    vec4 e = wEdge[k]; if (e.z < 0.0) continue;
    float s = dot(p, wGo), c = dot(p, vec2(-wGo.y, wGo.x)) - e.y, far = abs(c) - e.z; e.x += e.w * clamp(c, -e.z, e.z);
    if (far > 14.0 || s < e.x - 19.0 || s > e.x + 16.0 || wWave.w <= 0.0) continue;
    float turn = ceil((s - wWave.x - 0.4 * wWave.y) / wWave.y), nth = wWave.z - turn;    // which of the waves this bit of sea belongs to: each keeps its own shape
    if (nth < -0.5) continue;
    float bend = (0.3 + 0.7 * smoothstep(1.0, 9.0, abs(c))) * (3.4 * (tn(vec2(c * 0.085 + nth * 3.7, 2.5)) - 0.5) + 1.5 * (tn(vec2(c * 0.27 + nth * 5.1, 7.5)) - 0.5)) - 0.012 * c * c;
    float off = s - bend - wWave.x - turn * wWave.y;
    float g = smoothstep(e.x - 19.0, e.x - 6.0, s) * (1.0 - smoothstep(e.x + 6.0, e.x + 16.0, s)) * (1.0 - smoothstep(2.0, 13.0, far + 2.0 * tn(vec2(c * 0.2, nth))));
    float end = min(10.5, 0.4 * wWave.y - 2.6), x = clamp(off > 0.0 ? off / 3.4 : -off / 6.5, 0.0, 1.0), h = 0.5 + 0.5 * cos(3.14159 * x), gone = 1.0 - smoothstep(0.55 * end, end, abs(off));
    vec4 w = vec4(g * 2.25 * wHigh * (0.72 + 0.5 * tn(vec2(c * 0.21 + nth * 7.3, 4.5))) * (pow(max(h, 0.0), 1.55) - 0.12 * gone), off, g, g * smoothstep(0.0, 2.0, off) * gone);
    if (w.z > most.z) most = w;
  }
  return most;
}`;

const VERT = /* glsl */ `
varying vec2 vP; varying vec4 vH;     // the water's height here (u), how wild and how free it is, and how near the bay's ice
varying vec4 vHit;                    // the wave that hits: its slope along x and z, its height, u ahead of its crest
attribute vec2 aBlock;                // its block's corner (scene x, z)
uniform vec2 wSheet;                  // a cell (u), the calm sea's height
${SEA}
void main() {
  vec2 p = aBlock + position.xz * wSheet.x; float d = shoreD(p);
  vP = p; vH = vHit = vec4(0.0);
  if (d < -2.5) { gl_Position = vec4(0.0); return; }   // (its triangles shrink to nothing)
  vec4 sea = seaAt(p); vH = vec4(0.0, sea.xy, sea.w);
  vec3 a = (film(wMoveA, uvA(p), wFilmA).xyz * 2.0 - 1.0) * wFilmA.w, b = (film(wMoveB, uvB(p), wFilmB).xyz * 2.0 - 1.0) * wFilmB.w;
  b.xz = b.xz * TURN;
  float open = smoothstep(0.15, 0.6, sea.x); vec4 w = hitter(p) * vec4(open, 1.0, 1.0, open);
  vHit = w.z > 0.0 ? vec4((hitter(p + vec2(0.3, 0.0)).x * open - w.x) / 0.3, (hitter(p + vec2(0.0, 0.3)).x * open - w.x) / 0.3, w.x, w.y) : vec4(0.0);
  // (the sea is lower just ahead of it, so that the eye finds it)
  vec3 m = (a + b) * tall(sea.xy) * (1.0 - 0.55 * w.w);
  m.xz *= smoothstep(0.0, 2.5, d); m.y += w.x; m.xz += wGo * 0.30 * w.x * smoothstep(0.4, 1.8, w.x) * smoothstep(0.0, 2.0, d);
  // lower at the shore, so it stays under a quay's floor
  m.y = min(m.y, mix(1.45, 1.0 + 2.4 * max(wHigh, 1.0), smoothstep(0.0, 1.6, d))) * smoothstep(-1.2, 0.5, d);
  // and lower still at the outer landing, whose steps go down into it: only their outer side is climbed
  m.y = min(m.y, mix(4.0, mix(0.05, 2.6, smoothstep(1.0, 4.5, d)), smoothstep(0.02, 0.25, sea.z)));
  // at the ice it stays under that
  m.y = min(m.y, mix(4.0, 0.03, smoothstep(0.1, 0.6, sea.w)));
  // and no deep trough there: it would bare the ground that a wall stands on
  m.y = max(m.y, mix(-0.05, -3.0, smoothstep(0.2, 3.5, d)));
  vH.x = m.y;
  // (the storm's middle level lies lower, so that its crests stay under a quay's floor; under the ice it lies just below that)
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x + m.x, wSheet.y + m.y - mix(0.04, 0.28, sea.x * smoothstep(0.0, 3.0, d)), p.y + m.z, 1.0);
}`;

const FRAG = /* glsl */ `
uniform vec3 wSun; uniform sampler2D wFoam; uniform float wFoamLod;
varying vec2 vP; varying vec4 vH, vHit;
${SEA}${UNFILM_GLSL}
/** The bubbles, lying on the water and pulled long the way the crests lie; bent by a slow noise so the picture's repeat doesn't show. */
vec2 bubbles(float s, float c) { return textureLod(wFoam, (vec2(c * 0.80, s * 1.15) + 1.1 * (tn2(vP * 0.22 + 4.0) - 0.5) + 0.25 * (tn2(vP * 1.1) - 0.5)) / 8.0, wFoamLod).rg; }
void main() {
  float d = shoreD(vP), s = dot(vP, wGo), c = dot(vP, vec2(-wGo.y, wGo.x)), full = vH.y;
  if (d < -0.24) discard;   // (as today's water: walls cover the rest)
  vec2 drift = wTime * vec2(0.10, 0.07);
  // the surface here: the big waves and the chop are one slope, one height and one foam from now on
  vec4 a = film(wSkinA, uvA(vP), wFilmA), b = film(wSkinB, uvB(vP), wFilmB); float t = max(tall(vH.yz), 0.15);
  vec2 slope = (a.xy * 4.0 - 2.0 + (b.xy * 4.0 - 2.0) * TURN * 0.9) * t + vHit.xy;
  vec3 n = normalize(vec3(-slope.x, mix(1.0, clamp(a.z * 2.0 - 0.5, 0.35, 1.5), full), -slope.y));
  float lit = dot(n, wSun), fall = -dot(slope, wGo), h = vH.x;             // fall: over 0 on the side that faces where it is going
  float fine = fb(vec2(c * 2.6, s * 0.9) - drift * 1.7), brush = fb(vec2(c * 1.1, s * 0.34) + drift);
  float up = clamp(mix(0.50, 0.40, full) + h * mix(0.8, 0.36, full) + mix(0.42, 0.26, full) * (brush - 0.5), 0.0, 1.0), face = smoothstep(0.05, 0.85, fall + 0.25 * (fine - 0.5));
  vec3 storm = mix(vec3(0.014, 0.150, 0.265), vec3(0.024, 0.340, 0.450), smoothstep(0.08, 0.50, up));
  storm = mix(storm, vec3(0.070, 0.580, 0.590), smoothstep(0.38, 0.85, up) * (0.30 + 0.70 * face));
  storm = mix(storm, vec3(0.27, 0.80, 0.42), smoothstep(0.58, 1.02, up + 0.24 * (fine - 0.5)) * face * 0.95);   // light through the thin top
  float shade = 0.62 + 0.62 * clamp(lit, 0.0, 1.0);
  storm *= shade;
  storm += vec3(0.16, 0.25, 0.30) * smoothstep(0.50, 1.05, n.y) * smoothstep(-0.05, 0.65, -fall) * 0.75;        // the sky on the backs
  storm += vec3(1.0, 0.80, 0.50) * smoothstep(0.955, 0.995, dot(n, normalize(wSun + vec3(0.0, 0.72, 0.69)))) * 0.14;   // the low sun, on what leans right
  vec3 col = storm;
  // (the foam's whites are bluer than they should look: the opening's golden grade turns plain white to cream)
  // foam, one amount for all of it: folded water and the chop's own. One pattern then tears it
  float old = tn(vec2(c * 0.13, s * 0.24) - drift * 0.3), foam = 0.0, fresh = 1.0; vec2 bub = vec2(0.5);
  float much = (max(a.w * 0.95, 0.46 * smoothstep(0.38, 0.80, old + 0.25 * a.w)) + b.w * 0.30 * smoothstep(0.05, 0.5, a.w + 0.35 * up)) * (0.62 + 0.62 * tn(vec2(c * 0.55, s * 0.8) + 31.0));
  // the wave that hits breaks along its top and trails foam behind it
  float ragged = tn(vec2(c * 1.3, s * 0.5)), top = smoothstep(0.9, 1.7, vHit.z + 0.5 * ragged);
  much = max(much, top * (vHit.w > 0.0 ? 1.0 - smoothstep(0.15, 0.55 + ragged * ragged, vHit.w) : exp(vHit.w / (1.6 + 2.2 * ragged))));
  much = clamp(much * mix(0.78, 1.0, smoothstep(0.3, 0.9, much)) * mix(0.42, 1.0, smoothstep(0.0, 0.85, full)), 0.0, 0.97);
  if (much > 0.03) {
    bub = bubbles(s, c);
    // how fresh it is: 1 where a crest is folding now, 0 for old drifts. Fresh foam is thick and lit, old foam a pale web
    fresh = min(1.0, max(smoothstep(0.35, 0.95, a.w) * 0.85, top * 1.1));
    float soft = mix(0.16, 0.07, fresh);
    foam = smoothstep(1.0 - much - soft, 1.0 - much + soft, bub.x) * smoothstep(0.03, 0.20, much) * mix(0.50, 1.0, smoothstep(0.15, 0.85, much));
  }
  // round stone and posts, wider as a wave stands against them, and a thin line along the ice
  float ice = (1.0 - vH.w) * ${ICE_FAR.toFixed(1)} - 0.55, edge = min(d, max(ice, 0.0));
  if (edge < 2.6 && vH.w < 0.98) {
    float wide = ice < d ? 0.10 + 0.45 * tn(vP * 1.3 + drift * 3.0) : (0.16 + 0.26 * full + 0.30 * full * smoothstep(0.2, 1.2, h)) * (0.25 + 2.6 * tn(vP * 1.7 + drift * 5.0) * tn(vP * 0.7 - drift * 3.0 + 4.0)), rim = clamp(1.0 - edge / max(wide, 0.02), 0.0, 0.85);
    if (rim > 0.0) {
      bub = bubbles(s, c);
      rim = smoothstep(1.0 - rim - 0.08, 1.0 - rim + 0.08, bub.x) * mix(0.75, 0.95, full);
      fresh = max(fresh * step(0.01, foam), 0.8 * rim); foam = max(foam, rim);
    }
  }
  vec3 white = mix(vec3(0.46, 0.64, 0.95), vec3(0.86, 0.90, 1.0), clamp(0.30 + 0.75 * lit + 1.5 * (bub.y - 0.5) + 0.25 * (fine - 0.45), 0.0, 1.0));
  white = mix(mix(col, vec3(0.48, 0.70, 0.96), 0.72), white, 0.35 + 0.65 * fresh);                             // the water shows through old foam
  col = mix(col, white, foam);
  gl_FragColor = vec4(painted(col), smoothstep(-0.24, -0.10, d));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** three's ACES filmic (tonemapping_pars_fragment.glsl.js), its two matrices undone. */
export const filmIn = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777).invert();
export const filmOut = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();

const smooth = (a: number, b: number, x: number): number => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

/** The bake, asked for once a page: in a worker, or here where a page may not have one. */
let baking: Promise<SeaBake> | null = null;
function bake(): Promise<SeaBake> {
  return (baking ??= new Promise((done) => {
    const here = (): void => done(bakeSea());
    try {
      const w = new Worker(new URL('../world/sea-bake.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<SeaBake>) => { done(e.data); w.terminate(); };
      w.onerror = () => { w.terminate(); here(); };
    } catch { here(); }
  }));
}

function repeating<T extends THREE.Texture>(t: T, mips = false): T {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips; t.needsUpdate = true;
  return t;
}
const filmOf = (f: Film): THREE.Vector4 => new THREE.Vector4(1 / f.size, f.frames, 1 / f.loop, f.moveBy);

export class StormSea {
  private mesh: THREE.Mesh; private wave: StormWave;
  private u = {
    ...STORM_U, ...waveUniforms(), wSdf: { value: null as THREE.Texture | null }, wBox: { value: new THREE.Vector4(0, 0, 1, 1) }, wNoise: { value: null as THREE.Texture | null }, wFoam: { value: null as THREE.Texture | null },
    wMoveA: { value: null as THREE.Texture | null }, wMoveB: { value: null as THREE.Texture | null }, wSkinA: { value: null as THREE.Texture | null }, wSkinB: { value: null as THREE.Texture | null },
    wFilmA: { value: new THREE.Vector4() }, wFilmB: { value: new THREE.Vector4() }, wTime: { value: 0 }, wHigh: { value: 1 }, wGo: { value: new THREE.Vector2(...STORM_GO) },
    wSheet: { value: new THREE.Vector2() }, wSun: { value: new THREE.Vector3(-0.72, 0.56, 0.42).normalize() }, wFoamLod: { value: 0 }, wExposure: { value: 1 }, wUnfilmA: { value: filmOut }, wUnfilmB: { value: filmIn },
  };
  /** Where it storms, a texel a u (storm.ts stMap), and its first point in the sim's x, y. */
  private map: THREE.DataTexture; private nx: number; private ny: number; private x0: number; private y0: number;
  /** How wild each texel may get while the bay's ice lies there, and how far the storm has risen over it since, 0 to 24. */
  private iced!: Uint8Array; private risen = 0;
  /** How calm the ice laid now wants each texel, the texels that aren't there yet, and the floes it was worked out from (their cells, hashed). */
  private want: Uint8Array; private easing: number[] = []; private floes = 0; private last = -1;
  /** Which blocks of the box, BLOCK u a side, have any water in them. */
  private wet: Uint8Array; private bx: number; private by: number;
  /** The corners of the blocks laid now. */
  private blocks: THREE.InstancedBufferAttribute; private frustum = new THREE.Frustum(); private ball = new THREE.Sphere(); private eye = new THREE.Matrix4();
  /** Textures still to be handed to the graphics card, one a frame. */
  private toUpload: THREE.Texture[] = [];
  private asked = false; private ready = false;
  private placed = -1; private level = 0;
  private ray = new THREE.Vector3();

  constructor(parent: THREE.Object3D, w: World) {
    const [ox, oy] = byStore(w, [0, 0]);
    this.x0 = Math.floor(ox + REACH[0]) - 1; this.y0 = Math.floor(oy + REACH[2]) - 1;
    this.nx = Math.ceil(REACH[1] - REACH[0]) + 3; this.ny = Math.ceil(REACH[3] - REACH[2]) + 3;
    this.want = new Uint8Array(this.nx * this.ny);
    this.bx = Math.ceil(this.nx / BLOCK); this.by = Math.ceil(this.ny / BLOCK); this.wet = new Uint8Array(this.bx * this.by);
    this.map = new THREE.DataTexture(this.chart(w), this.nx, this.ny, THREE.RGBAFormat);
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter; this.map.needsUpdate = true;
    STORM_U.stMap.value = this.map;
    // (a texel's middle is its point)
    STORM_U.stBox.value.set(sceneX(this.x0) - 0.5, sceneZ(this.y0) - 0.5, 1 / this.nx, 1 / this.ny);
    const at: number[] = [], index: number[] = [];
    for (let j = 0; j <= CELLS; j++) for (let i = 0; i <= CELLS; i++) at.push(i, 0, j);
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) { const a = j * (CELLS + 1) + i, b = a + CELLS + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index);
    this.blocks = new THREE.InstancedBufferAttribute(new Float32Array(this.wet.length * 2), 2); this.blocks.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBlock', this.blocks); g.instanceCount = 0;
    this.mesh = tag(new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'storm sea', uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide })), 'water');   // (both sides: a crest can fold over itself)
    // over the kit's water (-4), under the ice (-3, view3d/harbor.ts)
    this.mesh.renderOrder = -3.5; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    this.mesh.raycast = () => undefined;
    parent.add(this.mesh);
    this.wave = new StormWave(parent, w, this.u);
  }

  private take(s: SeaBake): void {
    const u = this.u, film = (f: Film, d: Uint8Array): THREE.Texture => repeating(new THREE.DataArrayTexture(d as Uint8Array<ArrayBuffer>, f.n, f.n, f.frames));
    const flat = (d: Uint8Array): THREE.DataTexture => { const n = Math.sqrt(d.length / 4); return new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n); };
    u.wMoveA.value = film(s.a, s.a.move); u.wSkinA.value = film(s.a, s.a.skin); u.wMoveB.value = film(s.b, s.b.move); u.wSkinB.value = film(s.b, s.b.skin);
    u.wFilmA.value.copy(filmOf(s.a)); u.wFilmB.value.copy(filmOf(s.b));
    u.wFoam.value = repeating(flat(s.foam), true); u.wNoise.value = repeating(flat(s.noise));
    this.toUpload = [u.wMoveA.value, u.wSkinA.value, u.wMoveB.value, u.wSkinB.value, u.wFoam.value, u.wNoise.value];
    this.ready = true;
  }

  /** The map as it is with no ice laid: r away from the bay's ice, g near the landing in the open, a under that ice. */
  private chart(w: World): Uint8Array<ArrayBuffer> {
    const { nx, ny } = this, px = new Uint8Array(nx * ny * 4); this.iced = new Uint8Array(nx * ny);
    const { bay } = iceSite(w), { gw, gh, w: W, h: H } = w.dims, [ox, oy] = byStore(w, [0, 0]);
    // u to the nearest cell that freezes, by two sweeps over the texels
    const far = new Float32Array(nx * ny).fill(999), land = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = Math.floor((this.x0 + i + W / 2) / CELL), cy = Math.floor((this.y0 + j + H / 2) / CELL);
      if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) continue;
      if (bay[cy * gw + cx] === 1) far[j * nx + i] = 0; else if (!bay[cy * gw + cx]) land[j * nx + i] = 1;
    }
    const pass = (i: number, j: number, di: number, dj: number): void => {
      const x = i + di, y = j + dj;
      if (x >= 0 && y >= 0 && x < nx && y < ny) far[j * nx + i] = Math.min(far[j * nx + i], far[y * nx + x] + (di && dj ? Math.SQRT2 : 1));
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { pass(i, j, -1, 0); pass(i, j, -1, -1); pass(i, j, 0, -1); pass(i, j, 1, -1); }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { pass(i, j, 1, 0); pass(i, j, 1, 1); pass(i, j, 0, 1); pass(i, j, -1, 1); }
    const [cx0, cy0, , cy1] = BAY.land[1];   // the causeway's end, the landing out in the open water
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = this.x0 + i - ox, y = this.y0 + j - oy, k = (j * nx + i) * 4, ice = Math.max(0, far[j * nx + i] - (land[j * nx + i] ? 4 : 0));   // (the water runs in under a landing's steps, and is as still there as beside them)
      const stone = 1 - smooth(TO_STONE[0], TO_STONE[1], Math.hypot(x - Math.max(STONE[0], Math.min(STONE[2], x)), y - Math.max(STONE[1], Math.min(STONE[3], y))));
      px[k] = this.iced[k / 4] = Math.round(255 * smooth(0, FROM_ICE, ice * (1 + 2 * stone)));
      px[k + 3] = Math.round(255 * Math.max(0, 1 - ice / ICE_FAR));
      px[k + 1] = Math.round(255 * (1 - smooth(FROM_LANDING[0], FROM_LANDING[1], Math.hypot(x - cx0, y - (cy0 + cy1) / 2))));
    }
    return px;
  }

  /** With the bay's ice gone the storm comes on over where it lay, in RISES s: up to the quay's long side and the haul road. */
  private rise(w: World, alpha: number): void {
    const to = harborPhase(w) === ICE_PHASE.over ? Math.round(24 * smooth(1, 1 + RISES, (w.ice!.state[IS.since] + alpha) / 60)) : 0;
    if (to === this.risen) return;
    this.risen = to;
    const px = this.map.image.data as Uint8Array, k = to / 24;
    for (let n = 0; n < this.iced.length; n++) px[n * 4] = Math.round(this.iced[n] + (255 - this.iced[n]) * k);
    this.map.needsUpdate = true;
  }

  /** Calm round the ice wizards have laid, easing in and out by `dt` s. */
  private settle(w: World, dt: number): void {
    const { nx, ny, want } = this, { gw, w: W, h: H } = w.dims, s = w.surf, px = this.map.image.data as Uint8Array, live = w.live;
    let key = 0;
    for (let k = 0; k < live.n; k++) if (s.kind[live.cells[k]] === SURF.floe) key = (key + Math.imul(live.cells[k] + 1, 0x9e3779b1)) | 0;
    workAdd('storm floe cells', live.n);
    // and the goblins' floes (sim floes.ts), where they are and where they will be once the sea has settled
    const drift: [number, number, number][] = [], [ox, oy] = byStore(w, [0, 0]);
    if (floesComing(w)) for (let k = 0; k < FLOES.lands.length; k++) for (const ahead of [0, SETTLES * 60]) {
      const p = floeAt(w, k, ahead);
      if (p) { drift.push([Math.round(ox + p[0] - this.x0), Math.round(oy + p[1] - this.y0), floeSize(w, k)]); key = (key + Math.imul(drift[drift.length - 1][0] * 509 + drift[drift.length - 1][1] + 1, 0x85ebca6b)) | 0; }
    }
    if (key !== this.floes) {
      this.floes = key; want.fill(0);
      for (const [i0, j0, size] of drift) for (let j = Math.max(1, j0 - 7); j <= Math.min(ny - 2, j0 + 7); j++) for (let i = Math.max(1, i0 - 7); i <= Math.min(nx - 2, i0 + 7); i++) {
        want[j * nx + i] = Math.max(want[j * nx + i], Math.round(255 * (1 - smooth(size + FROM_RAFT[0], size + FROM_RAFT[1], Math.hypot(i - i0, j - j0)))));
      }
      const at = new Set<number>(), r = Math.ceil(FROM_FLOE[1]);
      for (let k = 0; k < live.n; k++) {
        const c = live.cells[k];
        if (s.kind[c] !== SURF.floe) continue;
        const i = Math.round(((c % gw) + 0.5) * CELL - W / 2 - this.x0), j = Math.round((Math.floor(c / gw) + 0.5) * CELL - H / 2 - this.y0);
        if (i > 0 && j > 0 && i < nx - 1 && j < ny - 1) at.add(j * nx + i);
      }
      workAdd('storm floe texels', at.size * (2 * r + 1) ** 2);
      for (const q of at) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const i = (q % nx) + di, j = Math.floor(q / nx) + dj;
        if (i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1) continue;
        const v = Math.round(255 * (1 - smooth(FROM_FLOE[0], FROM_FLOE[1], Math.hypot(di, dj))));
        if (v > want[j * nx + i]) want[j * nx + i] = v;
      }
      this.easing.length = 0;
      for (let k = 0; k < want.length; k++) if (px[k * 4 + 2] !== want[k]) this.easing.push(k);
    }
    if (!this.easing.length) return;
    const step = Math.max(1, Math.round((255 * dt) / SETTLES));
    let n = 0;
    for (const k of this.easing) {
      const was = px[k * 4 + 2], to = want[k], now = was < to ? Math.min(to, was + step) : Math.max(to, was - step);
      px[k * 4 + 2] = now;
      if (now !== to) this.easing[n++] = k;
    }
    this.easing.length = n;
    this.map.needsUpdate = true;
  }

  /** Take the shore and the sea's height from the kit's own water. */
  private place(kit: THREE.Object3D, level: number): void {
    const p = new THREE.Vector3();
    this.level = level; this.u.wSdf.value = null; this.wet.fill(0);
    kit.traverse((o) => {
      const m = o as THREE.Mesh, shore = (m.material as THREE.Material | undefined)?.userData?.shore as Shore | undefined;
      if (!m.isMesh || !shore || Math.abs(m.getWorldPosition(p).y - level) > 0.5) return;
      this.u.wSdf.value = shore.sdf; this.u.wBox.value.set(...shore.box);
      const { data, width, height } = shore.sdf.image as { data: Uint8Array; width: number; height: number }, [bx, by, bw, bh] = shore.box;
      for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
        const a = Math.floor(((sceneX(this.x0 + i) - bx) / bw) * width), b = Math.floor(((sceneZ(this.y0 + j) - by) / bh) * height);
        // (a value of 112 is half a u past the shore)
        if (data[(Math.max(0, Math.min(height - 1, b)) * width + Math.max(0, Math.min(width - 1, a))) * 2] > 112) for (let c = 0; c < 4; c++) this.wet[Math.floor(Math.max(0, j - (c >> 1)) / BLOCK) * this.bx + Math.floor(Math.max(0, i - (c & 1)) / BLOCK)] = 1;   // (a point on a block's edge is both blocks')
      }
    });
  }

  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3, kit: THREE.Object3D, loadedAt: number, renderer: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera): void {
    const t = (w.clock[0] + alpha) / 60, asked = opt('storm'), p = harborPhase(w), since = (w.ice!.state[IS.since] + alpha) / 60;
    if (this.placed !== loadedAt) { this.place(kit, ground(...byStore(w, [-28, 30])).y); this.wave.place(w, ground, this.level); this.placed = loadedAt; }
    if (this.toUpload.length) renderer.initTexture(this.toUpload.pop()!);
    if (!this.asked && Math.hypot(cam.position.x - sceneX(this.x0 - REACH[0]), cam.position.z - sceneZ(this.y0 - REACH[2])) < NEAR) { this.asked = true; void bake().then((s) => this.take(s)); }
    const there = this.ready && !this.toUpload.length && !!this.u.wSdf.value, storm = asked ? optNum('storm', 1) : harborStorm(w);
    // the bay moves once its ice has gone
    STORM_U.stK.value.set(storm, harborCalm(w, alpha), p < ICE_PHASE.swim ? 1 : p === ICE_PHASE.swim ? 1 - smooth(0, 3, since) : 0, there ? 1 : 0);
    this.mesh.visible = there && this.cover(cam);
    if (!this.mesh.visible) { this.wave.hide(); return; }
    this.wave.sync(w, alpha, cam, renderer.domElement.height, storm);
    this.rise(w, alpha); this.settle(w, Math.max(0, Math.min(0.1, t - this.last))); this.last = t;
    this.u.wTime.value = t; this.u.wExposure.value = renderer.toneMappingExposure;
    // the bubble picture has 64 dots a u: blurred where the screen has fewer
    const tall = renderer.domElement.height, far = cam.position.distanceTo(this.ray.set(...this.middle));
    this.u.wFoamLod.value = Math.max(0, Math.log2((64 * far * 2 * Math.tan((cam.fov * Math.PI) / 360)) / tall));
  }

  private middle: [number, number, number] = [0, 0, 0];
  /** Lay the sheet under what the camera sees of the sea; false where it sees none. */
  private cover(cam: THREE.PerspectiveCamera): boolean {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    // (the highest crest, seen at the foot of the picture, belongs to water below it)
    for (const y of [this.level, this.level + TALLEST * Math.max(1, STORM.high)]) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const v = this.ray.set(a, b, 0.5).unproject(cam).sub(cam.position);
      if (v.y > -1e-3) return false;
      const k = (y - cam.position.y) / v.y, x = cam.position.x + v.x * k, z = cam.position.z + v.z * k;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    this.middle = [(x0 + x1) / 2, this.level, (z0 + z1) / 2];
    const wide = x1 - x0 > WIDE;
    const mx = sceneX(this.x0), mz = sceneZ(this.y0);
    x0 = Math.max(x0 - 2, mx); z0 = Math.max(z0 - 2, mz); x1 = Math.min(x1 + 2, mx + this.nx); z1 = Math.min(z1 + 2, mz + this.ny);
    if (x0 >= x1 || z0 >= z1) return false;
    // the blocks with water in them that the camera sees. Their corners stay on the same bits of water as the view moves
    const by = wide ? 2 : 1, size = BLOCK * by, at = this.blocks.array as Float32Array, { bx } = this;
    this.frustum.setFromProjectionMatrix(this.eye.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.ball.radius = size * 0.71 + TALLEST * Math.max(1, STORM.high);
    let n = 0;
    for (let j = Math.floor((z0 - mz) / size) * by; j < this.by && mz + j * BLOCK < z1; j += by) for (let i = Math.floor((x0 - mx) / size) * by; i < bx && mx + i * BLOCK < x1; i += by) {
      let wet = this.wet[j * bx + i];
      if (wide && !wet) wet = (i + 1 < bx ? this.wet[j * bx + i + 1] : 0) || (j + 1 < this.by ? this.wet[(j + 1) * bx + i] || (i + 1 < bx ? this.wet[(j + 1) * bx + i + 1] : 0) : 0);
      if (!wet) continue;
      const x = mx + i * BLOCK, z = mz + j * BLOCK;
      this.ball.center.set(x + size / 2, this.level, z + size / 2);
      if (this.frustum.intersectsSphere(this.ball)) { at[n * 2] = x; at[n * 2 + 1] = z; n++; }
    }
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n;
    this.blocks.clearUpdateRanges(); this.blocks.addUpdateRange(0, n * 2); this.blocks.needsUpdate = true;
    this.u.wSheet.value.set(size / CELLS, this.level);
    return n > 0;
  }

  hide(): void { this.mesh.visible = false; this.wave.hide(); STORM_U.stK.value.w = 0; }
}
