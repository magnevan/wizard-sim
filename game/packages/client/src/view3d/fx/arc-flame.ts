/**
 * The Flame arc (Lightning's held arc carrying Fire): molten golden lightning. Lightning gives the path, the beat, the
 * chain and every line of the bolt (`h.strands()`: the main channel, splits, parallel streaks, forks, tendrils); Fire
 * gives the look: the strands are molten gold, and what flies off them are sparks like metal on a grinding wheel.
 * The reference vibe: golden-white lightning branching into fine filaments in a glowing amber haze, over molten ground.
 *
 * - **The strike** (`bolt()`, the newest bolt on a hop while it holds): each strand of Lightning's bolt as a white-hot
 *   core in a golden glow going amber and orange at its edge, with the strand's own width and brightness (so the main
 *   channel leads, the splits, streaks and forks follow, as in the Lightning arc); the main channel struck wider and
 *   brighter for the first instant; warm light at the hit and the staff.
 * - **What it leaves** (`trail()`, every bolt fired within linger): the strands cooling like a molten thread, gold to
 *   orange to deep red, thinning, gone over `afterLife`, the lesser strands almost at once so the main channel leads; a
 *   dense band of deep amber heated air along the path and round what was hit, veined with fine gold filaments,
 *   outliving the bolt (`haze`, `hazeLife`) so the path holds between strikes, as Lightning's violet ionised air does;
 *   showers of grinding sparks; where a fork reaches the floor, a molten glow on the paving with red-hot cracks round
 *   it, cooling.
 * - **Sparks** are small yellow-white streaks, fast, stretched by their speed, arcing down under gravity, some bouncing
 *   once, going orange and red as they die. Each one's flight is a closed form of its seed and age (never stepped), so
 *   rollback and frozen frames draw the same.
 * - By `mode` (the structure; default 1, the blind pick of round combo-14): 1 golden strands, the haze and spark
 *   showers off the hit, the fork tips and some kinks; 2 molten ropes that sag as they cool and drip glowing droplets
 *   that splat on the floor, sparks only at the hit; 3 every strand a bundle of hair-fine filaments in a denser haze,
 *   over a molten pool under the hit that throws the sparks.
 * - **Chain hops** (body to body) are one plain strand, no sparks off kinks.
 *
 * No flame shapes in mid-air, no violet. Everything is a pure function of the bolt's seed and age. All parts are
 * camera-facing quads (floor glow and cracks: flat) in one draw, blended premultiplied, in layers: floor, haze, strands,
 * sparks. The glow and haze mostly replace the sand (alpha) with saturated gold and deep amber: added light alone washed
 * to pale yellow on the pale floor.
 * Knobs: `3d.arc.flame.*` (below). Rounds combo-13 and combo-14: docs/reference/spell-critiques/2026-12-02-codex-arc-flame.md.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { channel, surface, type ArcHop, type ArcLook, type Strand } from './lightning';
import { knobUniforms } from './knobs3d';
import { getKnob } from '../../art/fx-knobs';
import { DEPTH, HASH, NOISE } from './glsl';
import { premulMaterial } from './particles';
import { FX_U } from './stage';
import { hash, type V3 } from './math';

const K = knobUniforms('3d.arc.flame', {
  uKMode: [1, { min: 1, max: 3, step: 1, help: 'the structure: 1 golden strands with spark showers, 2 molten strands that sag and drip, 3 bundles of fine filaments over a molten pool' }],
  uKCore: [1.3, { min: 0, max: 3, help: 'the white-hot core of each strand' }],
  uKGlow: [2, { min: 0.3, max: 4, help: 'how wide the golden glow round each strand is' }],
  uKTint: [1, { min: 0, max: 2, help: 'how much the glow tints what is behind it amber (alpha), so it reads on pale sand' }],
  uKAfter: [1, { min: 0, max: 2.5, help: 'the strands cooling after the strike: gold to orange to deep red' }],
  uKAfterLife: [0.3, { min: 0.05, max: 1, step: 0.01, help: 'seconds the cooling strands take to fall to about a third' }],
  uKHaze: [2.2, { min: 0, max: 4, help: 'heated air: brightness of the amber haze along the path and round what was hit' }],
  uKHazeWidth: [1.4, { min: 0.3, max: 3, help: 'heated air: how wide the haze is' }],
  uKHazeLife: [1.2, { min: 0.05, max: 4, step: 0.05, help: 'heated air: seconds the haze lasts' }],
  uKSparks: [1, { min: 0, max: 3, help: 'grinding sparks: how many' }],
  uKSparkSpeed: [1, { min: 0.3, max: 2.5, help: 'grinding sparks: how fast they fly (and so how long their streaks are)' }],
  uKBounce: [0.5, { min: 0, max: 1, help: 'grinding sparks: the share that bounce once on the floor' }],
  uKSag: [1, { min: 0, max: 3, help: 'mode 2: how far the molten strands sag as they cool' }],
  uKDrips: [1, { min: 0, max: 3, help: 'mode 2: molten droplets dripping off the strands and splatting' }],
  uKFilaments: [1, { min: 0, max: 2, help: 'mode 3: how many fine filaments each strand is made of' }],
  uKPool: [1, { min: 0, max: 2.5, help: 'the molten glow on the floor where a strike lands' }],
  uKCracks: [1, { min: 0, max: 3, help: 'chance of a fork to the floor, leaving a molten glow and red-hot cracks (by runes)' }],
  uKCrackLife: [2, { min: 0.3, max: 6, step: 0.1, help: 'seconds the floor glow and cracks take to cool and go' }],
  uKLight: [1, { min: 0, max: 3, help: 'the warm light at the hit and the staff' }],
});

/** Lightning's own knobs, read so the path and the strike match its bolts. */
const lk = (id: string, d: number): number => getKnob(`3d.lightning.bolts.${id}`)?.v ?? d;

/** Kinds of piece, as the shader tells them apart (aX.x). Floor kinds (4, 5) lie flat. */
const M = { strand: 0, haze: 1, spark: 2, crack: 4, pool: 5 } as const;
/** Layers, drawn in this order (premultiplied blending is order-dependent). */
const LAYERS = 4;
const L_FLOOR = 0, L_HAZE = 1, L_STRAND = 2, L_SPARK = 3;
const CAP = 3000;   // pieces per layer
const FLOATS = 14;  // a(3) b(3) w(4) x(4)
const G = 9.8;      // the sparks' gravity, u/s²

const VERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aW, aX;
out float vAlong, vAcross, vLen, vHalf, vViewZ;
out vec4 vW, vX; out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float H = aW.x;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along, side;
  if (aX.x > 3.5) side = normalize(vec3(-dir.z, 0.0, dir.x));   // floor pieces lie flat
  else { side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0); }
  vec3 wp = p + side * aC.y * H;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = H; vViewZ = mv.z; vW = aW; vX = aX; vWp = wp;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
#include <packing>
${DEPTH}
uniform float uT;
${K.glsl}
${HASH}
${NOISE}
in float vAlong, vAcross, vLen, vHalf, vViewZ;
in vec4 vW, vX; in vec3 vWp;
out vec4 fxColor;
// molten metal by heat: 0 white-hot .. 0.35 gold .. 0.65 orange .. 1 deep red going out
vec3 molten(float h) {
  h = clamp(h, 0.0, 1.0);
  vec3 c0 = vec3(2.6, 2.3, 1.5), c1 = vec3(2.2, 1.3, 0.25), c2 = vec3(1.7, 0.55, 0.05), c3 = vec3(0.8, 0.09, 0.015);
  if (h < 0.35) return mix(c0, c1, h / 0.35);
  if (h < 0.65) return mix(c1, c2, (h - 0.35) / 0.3);
  return mix(c2, c3, (h - 0.65) / 0.35);
}
void main() {
  float mode = vX.x, age = vX.y, heat = vX.z, ex = vX.w;
  float k = vW.y, A = vW.z + clamp(vAlong, 0.0, vLen), seed = vW.w;
  if (vLen > 1e-4 && vAlong > vLen && mode < 3.5) discard;   // a piece's end is cut square under the next one's start
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float r = length(vec2(vAcross, o)), s = r / vHalf;
  if (s >= 1.0) discard;
  // a strand's start reaches back only a wedge (the outer side of a kink): its glow's alpha laid over the piece before
  // it would cut that piece's core into dashes
  if (mode < 0.5 && vLen > 1e-4 && vAlong < -abs(vAcross) * 0.7) discard;
  vec4 c = vec4(0.0);
  if (mode < 0.5) {
    // a strand: the white-hot core (half-width ex) in a golden glow going amber and orange to its edge; the glow
    // tints what is behind it (alpha), so on pale sand it reads gold, not white
    float core = ex > 0.0 ? exp(-(r / ex) * (r / ex) * 1.6) : 0.0;
    float g = max(0.0, (exp(-s * s * 2.2) - 0.1108) / 0.8892);
    float shim = 0.8 + 0.4 * vnoise3(vec3(A * 7.0, seed * 0.31, age * 18.0));   // molten: its brightness crawls along it
    // the glow is mostly replacing the sand (alpha) with saturated gold going deep amber outward: added light alone
    // washed to white on the pale floor
    vec3 cc = molten(heat * 0.9) * uKCore;
    // white-hot core, deep gold round it, amber then burnt orange outward: the depth that sets it apart from pale sand
    vec3 gold = mix(vec3(1.3, 0.62, 0.04), vec3(0.8, 0.14, 0.015), heat), amber = mix(vec3(0.62, 0.17, 0.008), vec3(0.3, 0.035, 0.005), heat);
    vec3 rust = mix(vec3(0.32, 0.06, 0.004), vec3(0.14, 0.015, 0.003), heat);
    vec3 edge = mix(mix(gold, amber, smoothstep(0.05, 0.4, s)), rust, smoothstep(0.4, 0.85, s));
    c.rgb = (cc * core + edge * g) * shim * k;
    c.a = min(1.0, core * 0.8 + g * 0.85 * uKTint) * k;
  } else if (mode < 1.5) {
    // heated air: a soft amber band brightest on the path, veined (the ridges of a drifting noise field), tinting the sand
    float m = max(0.0, 1.0 - s); m = m * m * (3.0 - 2.0 * m);
    // fine veins, low contrast: big bright ridges read as wisps of flame
    vec3 q = vWp * 2.2;
    float rr = 1.0 - abs(2.0 * fbm3(q + vec3(0.0, uT * 0.5 + seed * 0.01, uT * 0.2)) - 1.0);
    float vein = 0.45 + 1.8 * pow(rr, 12.0);
    // deep amber air, its veins gold
    c.rgb = mix(vec3(0.5, 0.13, 0.01), vec3(1.4, 0.7, 0.08), min(1.0, vein * 0.35)) * vein * m * 0.8 * k;
    c.a = min(0.9, m * (0.55 + 0.15 * min(vein, 2.0)) * uKTint) * k;
  } else if (mode < 2.5) {
    // a spark (or a molten droplet): a fine streak, brightest at its head, a hot point in an orange rim
    float v = vLen > 1e-4 ? clamp(vAlong / vLen, 0.0, 1.0) : 1.0;
    float head = 0.35 + 0.65 * v * v;
    float g = exp(-s * s * 5.0), rim = exp(-s * s * 2.0);
    // ex picks the stuff (the guards' hit sparks, guards.ts): 0 molten metal, 1 Arcane glass, 2 water
    vec3 col = molten(heat), edgeC = vec3(0.45, 0.08, 0.01);
    if (ex > 1.5) { col = mix(vec3(1.1, 1.35, 1.5), vec3(0.3, 0.65, 0.95), clamp(heat, 0.0, 1.0)); edgeC = vec3(0.04, 0.2, 0.38); }
    else if (ex > 0.5) { col = mix(mix(vec3(2.4, 2.2, 2.6), vec3(2.2, 0.5, 2.4), clamp(heat / 0.45, 0.0, 1.0)), vec3(0.7, 0.08, 1.1), clamp((heat - 0.45) / 0.55, 0.0, 1.0)); edgeC = vec3(0.35, 0.03, 0.45); }
    c.rgb = (col * g * 2.0 + edgeC * (rim - g)) * head * k;
    c.a = rim * 0.9 * head * k;
  } else if (mode < 4.5) {
    // a crack in the paving: a dark line glowing red-hot inside, cooling; broken along its length
    float brk = smoothstep(0.22, 0.42, vnoise3(vec3(A * 3.2, seed * 0.29, 1.5)));
    float w = ex;
    float dark = (1.0 - smoothstep(w * 0.3, w, s)) * brk;
    float hw = w * mix(0.6, 0.32, min(1.0, heat * 2.0)), hot = exp(-(s / hw) * (s / hw)) * brk;
    float glowK = pow(1.0 - heat, 3.0);
    float a = dark * 0.4 * k;   // a faint dark seam only: a heavy one read as dirt or a scribble on the floor
    float emb = 0.45 * (1.0 - smoothstep(0.35, 1.0, heat)) * hot;
    c = vec4(vec3(0.03, 0.018, 0.012) * a + vec3(1.4, 0.12, 0.02) * emb * k + molten(0.45 + 0.55 * heat) * hot * glowK * k, a);
    fxColor = c; return;
  } else {
    // molten glow on the floor: a soft uneven pool, gold going orange to deep red as it cools, never a dark spot
    float n = fbm3(vec3(vWp.x * 3.0, seed * 0.17, vWp.z * 3.0));
    float g = exp(-s * s * 3.2) * smoothstep(0.25, 0.6, n + 0.45 * (1.0 - s));
    c.rgb = molten(0.45 + 0.55 * heat) * g * 1.1 * k;
    c.a = g * 0.7 * k * (1.0 - 0.5 * heat);
    fxColor = c; return;
  }
  if (c.a < 0.003 && c.r + c.g + c.b < 0.003) discard;
  float scene = sceneZ();
  fxColor = c * clamp((scene + vViewZ) / (mode > 0.5 && mode < 1.5 ? 0.4 : 0.2), 0.0, 1.0);
}`;

/** The frame's pieces, gathered per layer and written into one draw in layer order. */
class Batch {
  readonly mesh: THREE.Mesh;
  readonly u: { uT: THREE.IUniform<number> };
  private a = new Float32Array(CAP * LAYERS * 4 * 3); private b = new Float32Array(CAP * LAYERS * 4 * 3);
  private w = new Float32Array(CAP * LAYERS * 4 * 4); private x = new Float32Array(CAP * LAYERS * 4 * 4);
  private lay = Array.from({ length: LAYERS }, () => new Float32Array(CAP * FLOATS));
  private cnt = new Array<number>(LAYERS).fill(0);
  constructor() {
    const N = CAP * LAYERS, g = new THREE.BufferGeometry(), c = new Float32Array(N * 4 * 2), idx = new Uint32Array(N * 6);
    for (let i = 0; i < N; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aW', new THREE.BufferAttribute(this.w, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.u = { uT: { value: 0 } };
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...K.u, ...this.u, uSeed: { value: 0 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'arc.flame';   // ?fxoff= (view3d/fx-off.ts)
  }
  begin(): void { this.cnt.fill(0); }
  /** One piece: a line p to q (a dot if they meet), `half` u its quad's half-width, `k` its strength. */
  seg(layer: number, p: V3, q: V3, half: number, k: number, along: number, seed: number, mode: number, age: number, heat: number, ex: number): void {
    const n = this.cnt[layer];
    if (n >= CAP || k <= 0.003 || half <= 0) return;
    this.lay[layer].set([p[0], p[1], p[2], q[0], q[1], q[2], half, k, along, seed % 1000, mode, age, heat, ex], n * FLOATS);
    this.cnt[layer] = n + 1;
  }
  line(layer: number, pts: V3[], half: number, k: number, seed: number, mode: number, age: number, heat: number, ex: number, taper = false): void {
    let along = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const t = taper ? 1 - i / (pts.length - 1) : 1;
      this.seg(layer, pts[i], pts[i + 1], half * t + 0.01, k, along, seed, mode, age, heat, ex * t + (ex > 0 ? 0.004 : 0));
      along += dist(pts[i], pts[i + 1]);
    }
  }
  end(): void {
    let o = 0;
    for (let l = 0; l < LAYERS; l++) {
      const src = this.lay[l];
      for (let i = 0; i < this.cnt[l]; i++, o++) {
        const f = i * FLOATS;
        for (let v = 0; v < 4; v++) {
          const j = o * 4 + v;
          this.a.set(src.subarray(f, f + 3), j * 3); this.b.set(src.subarray(f + 3, f + 6), j * 3);
          this.w.set(src.subarray(f + 6, f + 10), j * 4); this.x.set(src.subarray(f + 10, f + 14), j * 4);
        }
      }
    }
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aW', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, o * 6);
    this.mesh.visible = o > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const dist = (p: V3, q: V3): number => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
const lerp3 = (p: V3, q: V3, s: number): V3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
const at = (pts: V3[], s: number): V3 => { const x = s * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)); return lerp3(pts[i], pts[i + 1], x - i); };
function smooth(e0: number, e1: number, x: number): number { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }

/** A hop's bolt and what grows off it: all from its seed. */
interface Shape { strands: Strand[]; hit: V3; f: number; n: number; c: number; floor: { p: V3; q: V3; seed: number }[] }

/**
 * A spark's flight from p with velocity v, t s after its birth: a parabola to the floor at fy, then (if it bounces) a
 * lower, slower hop; null once it has died on the floor. A closed form, never stepped.
 */
function flight(p: V3, v: V3, t: number, fy: number, bounce: boolean): V3 | null {
  const t1 = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * Math.max(0, p[1] - fy))) / G;
  if (t <= t1) return [p[0] + v[0] * t, p[1] + v[1] * t - 0.5 * G * t * t, p[2] + v[2] * t];
  if (!bounce) return null;
  const P: V3 = [p[0] + v[0] * t1, fy, p[2] + v[2] * t1], vy = -(v[1] - G * t1) * 0.35, u = t - t1;
  if (u > 2 * vy / G) return null;
  return [P[0] + v[0] * 0.55 * u, fy + vy * u - 0.5 * G * u * u, P[2] + v[2] * 0.55 * u];
}

/** The Flame arc's pieces and sparks, for the guards' hit sparks (guards.ts). */
export { Batch as MoltenBatch, flight as sparkFlight, M as MOLTEN, L_SPARK };

export class FlameArc implements ArcLook {
  readonly group = new THREE.Group();
  private B = new Batch();
  private lights: SpellLights | null = null;
  constructor(readonly heightAt: HeightAt) { this.group.add(this.B.mesh); }

  /** Long enough for the floor glow to cool and the haze to go. */
  get linger(): number { return Math.max(1.2, K.k.uKCrackLife.v + 0.1, K.k.uKHazeLife.v + 0.05); }

  begin(t: number, lights: SpellLights | null): void { this.lights = lights; this.B.begin(); this.B.u.uT.value = t; }
  end(): void { this.B.end(); }
  reset(): void { this.B.begin(); this.B.end(); }
  dispose(): void { this.B.dispose(); }

  private shape(h: ArcHop): Shape {
    const f = h.fromStaff ? 1 : 0.6 * Math.pow(0.7, Math.max(0, h.link - 1));
    const n = Math.min(Math.max(1, h.n), 4), c = Math.min(Math.max(1, h.carry), 4);
    const strands = [...h.strands()], pts = strands[0].pts, floor: Shape['floor'] = [];
    if (h.fromStaff) {
      // forks to the floor, from about three runes in all (where the molten glow and cracks are left); Lightning's own
      // tendrils (from three Lightning runes) land on the floor too
      const dx = h.b[0] - h.a[0], dz = h.b[2] - h.a[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      const T = n + c, pf = Math.min(1, 0.25 * (T - 1) * K.k.uKCracks.v), m2 = (hash(h.seed + 81) < pf ? 1 : 0) + (T >= 4 && hash(h.seed + 82) < pf * 0.5 ? 1 : 0);
      for (let j = 0; j < m2; j++) {
        const sd = h.seed + j * 13.3 + 900, p = at(pts, 0.45 + 0.45 * hash(sd));
        const sideOff = (hash(sd + 1) < 0.5 ? -1 : 1) * (0.35 + 0.7 * hash(sd + 2)), fwd = 0.6 * (hash(sd + 3) - 0.3);
        const qx = p[0] - uz * sideOff + ux * fwd, qz = p[2] + ux * sideOff + uz * fwd;
        const q: V3 = [qx, this.heightAt(qx, qz) + 0.03, qz];
        strands.push({ kind: 'fork', pts: channel(p, q, sd, 3, 0.2 * lk('jag', 1.4)), half: strands[0].half * 0.45, i: 0.75, taper: false });
        floor.push({ p, q, seed: sd });
      }
      for (const s of strands) if (s.kind === 'tendril') { const q = s.pts[s.pts.length - 1]; floor.push({ p: s.pts[0], q, seed: h.seed + q[0] * 3.1 }); }
    }
    return { strands, hit: surface(h.b, h.a), f, n, c, floor };
  }

  /** Mode 2: a strand sagging under its own weight as it cools (`drop` u at the middle of the main channel). */
  private sag(s: Strand, drop: number): V3[] {
    if (drop <= 0) return s.pts;
    const N = s.pts.length - 1, w = s.kind === 'fork' || s.kind === 'tendril' ? 0.4 : 1;
    return s.pts.map((p, i) => { const e = s.kind === 'fork' || s.kind === 'tendril' ? i / N : Math.sin(Math.PI * i / N); return [p[0], p[1] - drop * e * w, p[2]] as V3; });
  }

  /** Every strand of the bolt in molten gold at heat (0 white-hot .. 1 out), strength k, its widths ×wide. */
  private strands(S: Shape, seed: number, age: number, k: number, heat: number, wide: number, drop: number): void {
    const mode = Math.round(K.k.uKMode.v), gw = K.k.uKGlow.v;
    for (let j = 0; j < S.strands.length; j++) {
      // cooling, the lesser strands go almost at once (k⁴): left between strikes they read as straw; the main channel leads
      const s = S.strands[j], main = s.kind === 'main', ik = (!main && k < 1 ? k * k * k * k : s.squared ? k * k : k) * s.i;
      const half = s.half * S.f * (main ? wide : 1 + (wide - 1) * 0.4), pts = this.sag(s, drop);
      if (mode === 3) {
        // a bundle of hair-fine filaments round the strand's path, each on its own kinks, and a dim glow holding them
        this.B.line(L_STRAND, pts, half * 4.5 * gw, ik * 0.45, seed + j, M.strand, age, heat + 0.15, 0, s.taper);
        const m = Math.max(1, Math.round((main ? 3 : 2) * K.k.uKFilaments.v));
        for (let q = 0; q < m; q++) {
          const sd = seed * 1.3 + j * 11.7 + q * 5.3, fp: V3[] = [];
          for (let i = 0; i < pts.length - 1; i++) {
            const sub = channel(pts[i], pts[i + 1], sd + i * 3.1, 3, 0.09 + 0.05 * hash(sd + i));
            if (i > 0) sub.shift();
            fp.push(...sub);
          }
          this.B.line(L_STRAND, fp, half * 0.55 * 3 * gw, ik * (q === 0 ? 1 : 0.7), sd, M.strand, age, heat + 0.05 * q, half * (q === 0 ? 0.6 : 0.4), s.taper);
        }
        continue;
      }
      // mode 2: a thick molten rope, a narrow glow; mode 1: a fine white-hot core in a wide golden glow
      if (mode === 2) this.B.line(L_STRAND, pts, half * 4 * gw, ik, seed + j, M.strand, age, Math.min(1, heat + 0.3), half * 1.1, s.taper);
      else this.B.line(L_STRAND, pts, half * 8 * gw, ik, seed + j, M.strand, age, heat, half * 0.5, s.taper);
    }
  }

  /** The strike: the newest bolt on a hop while it holds at full strength. */
  bolt(h: ArcHop): void {
    const hold = lk('hold', 0.14);
    if (h.age >= hold) return;   // its cooling and what it leaves are trail()'s
    const S = this.shape(h), age = h.age, mode = Math.round(K.k.uKMode.v);
    // struck wide and white-hot for an instant, settling over the hold
    const flash = 1 - Math.min(1, age / 0.05);
    this.strands(S, h.seed, age, 1 + 0.5 * flash, 0.05 * (age / hold), 1.25 + 0.45 * flash, mode === 2 ? 0.05 * K.k.uKSag.v * (age / hold) : 0);
    // a white-hot point at the hit and the staff
    this.B.seg(L_SPARK, S.hit, S.hit, 0.16 * S.f, 1.2, 0, h.seed + 17, M.spark, age, 0, 0);
    const Lk = K.k.uKLight.v;
    this.lights?.add(S.hit[0], S.hit[1] + 0.3, S.hit[2], 0xffb040, (8 + 2.5 * S.c) * S.f * Lk, 6);
    if (h.fromStaff) {
      this.B.seg(L_SPARK, h.a, h.a, 0.12, 1, 0, h.seed + 23, M.spark, age, 0.05, 0);
      this.lights?.add(h.a[0], h.a[1], h.a[2], 0xffc060, 3.5 * Lk, 4);
      // the path lit warm on the floor below it
      this.lights?.add((h.a[0] + h.b[0]) / 2, (h.a[1] + h.b[1]) / 2, (h.a[2] + h.b[2]) / 2, 0xffa030, 2.5 * Lk, 4);
    }
  }

  /** What a bolt leaves: its strands cooling, the heated air, sparks and drips, the floor's molten glow and cracks. */
  trail(h: ArcHop): void {
    const hold = lk('hold', 0.14), age = h.age, mode = Math.round(K.k.uKMode.v);
    const S = this.shape(h), { n, c, f } = S;
    // the strands cooling like a molten thread: gold to orange to deep red, thinning
    if (age >= hold) {
      const u = age - hold, L = K.k.uKAfterLife.v;
      const ai = K.k.uKAfter.v * Math.exp(-u / L);
      if (ai > 0.02) {
        const drop = mode === 2 ? (0.1 + 0.8 * smooth(0, 3 * L, u)) * K.k.uKSag.v : 0;
        this.strands(S, h.seed, age, ai, 0.35 + 0.65 * smooth(0, 2.2 * L, u), 1 - 0.35 * smooth(0, 2 * L, u), drop);
        if (h.fromStaff && ai > 0.08) this.lights?.add(S.hit[0], S.hit[1] + 0.3, S.hit[2], 0xff7a20, 3 * ai * K.k.uKLight.v, 4);
      }
    }
    // heated air along the main path and round what was hit, outliving the bolt
    const hl = K.k.uKHazeLife.v;
    if (age < hl && K.k.uKHaze.v > 0) {
      const fz = 1 - age / hl, hz = K.k.uKHaze.v * fz * Math.min(1, age / 0.08 + 0.3) * (mode === 3 ? 1.35 : mode === 2 ? 0.8 : 1);
      const wd = K.k.uKHazeWidth.v * (mode === 3 ? 1.3 : 1) * Math.sqrt(f);
      this.B.line(L_HAZE, S.strands[0].pts, (0.4 + 0.08 * n) * wd, 0.8 * hz, h.seed, M.haze, age, 0, 0);
      this.B.seg(L_HAZE, S.hit, S.hit, (0.6 + 0.4 * (1 - fz) + 0.1 * n) * wd, 0.9 * hz, 0, h.seed + 5, M.haze, age, 0, 0);
    }
    this.sparks(h, S, mode);
    if (mode === 2) this.drips(h, S);
    // the floor: a molten glow where a fork landed, red-hot cracks round it, cooling
    const life = K.k.uKCrackLife.v;
    if (age < life) {
      const q = age / life;
      for (const fl of S.floor) {
        this.pool(fl.q, 0.5 + 0.06 * (n + c), fl.seed, age, life * 0.6);
        this.cracks(fl.q, fl.p, fl.seed, q, n + c);
      }
      // mode 3: a molten pool on the floor under what was hit
      if (mode === 3 && h.fromStaff) { const g = this.heightAt(S.hit[0], S.hit[2]); this.pool([S.hit[0], g + 0.03, S.hit[2]], 0.55 + 0.06 * (n + c), h.seed + 3, age, life * 0.5); }
    }
  }

  /** A molten glow on the floor at p (radius r), gold going deep red over `life`, never a dark spot. */
  private pool(p: V3, r: number, seed: number, age: number, life: number): void {
    if (age >= life) return;
    const q = age / life, k = K.k.uKPool.v * Math.min(1, age / 0.04 + 0.3) * (1 - smooth(0.5, 1, q));
    this.B.seg(L_FLOOR, [p[0], p[1] + 0.01, p[2]], [p[0], p[1] + 0.01, p[2]], r * (0.9 + 0.2 * (1 - q)), k, 0, seed, M.pool, age, Math.min(1, q * 1.4), 0);
  }

  /**
   * Grinding sparks: showers of tiny streaks thrown off the hit (mostly onward, past it), the fork tips and some kinks
   * (mode 1), the hit only (mode 2) or the molten pool (mode 3); fast and short, arcing down, some bouncing once,
   * cooling to orange and red. Born through the hold, so the shower runs while the bolt grinds.
   */
  private sparks(h: ArcHop, S: Shape, mode: number): void {
    const hold = lk('hold', 0.14), sv = K.k.uKSparkSpeed.v;
    const dx = h.b[0] - h.a[0], dz = h.b[2] - h.a[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
    type Src = { p: V3; dir: number; cone: number; m: number; up: number };
    const src: Src[] = [];
    const base = Math.atan2(uz, ux), q = K.k.uKSparks.v * (h.fromStaff ? 1 : 0.4);
    const gy = this.heightAt(S.hit[0], S.hit[2]);
    if (mode === 3 && h.fromStaff) src.push({ p: [S.hit[0], gy + 0.06, S.hit[2]], dir: base, cone: Math.PI, m: (10 + 4 * S.c) * q, up: 1.2 });
    src.push({ p: S.hit, dir: base, cone: 1.3, m: (mode === 3 ? 10 : 24 + 8 * S.c) * q, up: 0.6 });
    if (mode === 1 && h.fromStaff) {
      for (const s of S.strands) if (s.kind === 'fork' || s.kind === 'tendril') {
        const e = s.pts[s.pts.length - 1], b = s.pts[s.pts.length - 2];
        src.push({ p: e, dir: Math.atan2(e[2] - b[2], e[0] - b[0]), cone: 1.1, m: 4 * q, up: 0.5 });
      }
      const pts = S.strands[0].pts;
      for (let i = 1; i < pts.length - 1; i++) if (hash(h.seed * 1.9 + i * 3.3) < 0.3) src.push({ p: pts[i], dir: base + (hash(h.seed + i) - 0.5) * 2, cone: 1.6, m: 3 * q, up: 0.3 });
    }
    for (let si = 0; si < src.length; si++) {
      const sr = src[si], m = Math.round(sr.m), fy = this.heightAt(sr.p[0], sr.p[2]) + 0.02;
      for (let j = 0; j < m; j++) {
        const sd = h.seed * 0.77 + si * 41.3 + j * 19.3, born = hash(sd) * hold * 1.1, t = h.age - born;
        const life = 0.25 + 0.4 * hash(sd + 1);
        if (t < 0 || t > life) continue;
        const th = sr.dir + (hash(sd + 2) - 0.5) * 2 * sr.cone, el = -0.25 + (0.35 + sr.up) * hash(sd + 3);
        const sp = (3.5 + 4.5 * hash(sd + 4)) * sv, ce = Math.cos(el);
        const v: V3 = [Math.cos(th) * ce * sp, Math.sin(el) * sp, Math.sin(th) * ce * sp];
        const bounce = hash(sd + 5) < K.k.uKBounce.v;
        const p1 = flight(sr.p, v, t, fy, bounce);
        if (!p1) continue;
        const p0 = flight(sr.p, v, Math.max(0, t - 0.09), fy, bounce) ?? p1;
        const heat = Math.min(1, 0.05 + 1.3 * t / life), k = 1 - smooth(0.7, 1, t / life);
        this.B.seg(L_SPARK, p0, p1, 0.05 + 0.02 * hash(sd + 6), k, 0, sd, M.spark, t, heat, 0);
      }
    }
  }

  /** Mode 2: molten droplets dripping off the sagging strands, falling, splatting on the floor as small glowing spots. */
  private drips(h: ArcHop, S: Shape): void {
    if (!h.fromStaff) return;
    const m = Math.round((6 + 3 * S.c) * K.k.uKDrips.v), pts = S.strands[0].pts, hold = lk('hold', 0.14);
    for (let j = 0; j < m; j++) {
      const sd = h.seed * 1.37 + j * 23.1, born = hold * (0.3 + 1.6 * hash(sd)), t = h.age - born;
      if (t < 0) continue;
      const s = 0.12 + 0.76 * hash(sd + 1), p = at(pts, s);
      const drop = (0.1 + 0.8 * smooth(0, 0.9, born - hold)) * K.k.uKSag.v * Math.sin(Math.PI * s);
      const from: V3 = [p[0], p[1] - drop, p[2]], fy = this.heightAt(from[0], from[2]) + 0.03;
      const v: V3 = [(hash(sd + 2) - 0.5) * 0.4, -0.2, (hash(sd + 3) - 0.5) * 0.4];
      const p1 = flight(from, v, t, fy, false);
      if (p1) {
        const p0 = flight(from, v, Math.max(0, t - 0.045), fy, false) ?? p1;
        this.B.seg(L_SPARK, p0, p1, 0.08, 1, 0, sd, M.spark, t, 0.2 + 0.3 * Math.min(1, t / 0.5), 0);
      } else {
        // the splat: a small glowing spot, cooling and gone
        const t1 = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * Math.max(0, from[1] - fy))) / G;
        const land: V3 = [from[0] + v[0] * t1, fy, from[2] + v[2] * t1];
        this.pool(land, 0.12 + 0.08 * hash(sd + 4), sd, t - t1, 0.7);
      }
    }
  }

  /** Cracks in the paving round where a fork met it: a few broken, kinked lines leading off unevenly, glowing and cooling. */
  private cracks(p: V3, from: V3, seed: number, q: number, runes: number): void {
    const base = Math.atan2(p[2] - from[2], p[0] - from[0]);
    const m = 2 + (runes >= 4 ? 1 : 0) + (hash(seed + 5) < 0.5 ? 1 : 0);
    const k = (1 - smooth(0.55, 1, q)) * Math.min(1, q * 40 + 0.2);
    const heat = Math.min(1, q * 1.3);
    const g = (x: number, z: number): V3 => [x, this.heightAt(x, z) + 0.025, z];
    for (let j = 0; j < m; j++) {
      const sd = seed + j * 7.7 + 3;
      const ang = base + (j / m) * Math.PI * 2 + (hash(sd) - 0.5) * 1.4;   // roots leading off every way, unevenly (never a star)
      const len = (0.45 + 0.6 * hash(sd + 1)) * (0.85 + 0.08 * runes);
      const start = 0.04 + 0.12 * hash(sd + 2);
      let px = p[0] + Math.cos(ang) * start, pz = p[2] + Math.sin(ang) * start, a2 = ang, along = 0;
      const steps = 4 + Math.floor(hash(sd + 3) * 2), w = 0.065 + 0.025 * hash(sd + 4);
      let prev = g(px, pz);
      for (let s = 0; s < steps; s++) {
        a2 += (hash(sd + 10 + s) - 0.5) * 1.1;
        const sl = len / steps, nx = px + Math.cos(a2) * sl, nz = pz + Math.sin(a2) * sl, next = g(nx, nz);
        this.B.seg(L_FLOOR, prev, next, w * 2.5 * (1 - 0.55 * (s / steps)), k, along, sd, M.crack, q, heat, 0.4);
        along += sl; prev = next; px = nx; pz = nz;
      }
    }
  }
}
