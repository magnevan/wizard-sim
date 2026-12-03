/**
 * The Frost arc (Lightning's held arc carrying Cold): Cold's look on Lightning's path, beat and chain (the second element
 * dominates). Concept: docs/reference/spell-concepts/arcs/arc-frost-1.jpg, panel 2 (rime lightning) with panel 1's mist
 * as its trail and the bottom row's floor veins. Each bolt is every line Lightning would draw for it (`ArcHop.strands()`:
 * the main channel, splits that part and rejoin, near-parallel streaks, forks toward the goblin; same seed, same kinks),
 * each at its own width and brightness as a share of the main channel's, so the hierarchy is the approved arc's. The
 * splits and streaks stand further off the channel (`spread`) and the arc adds rime threads of its own beside it
 * (`threads`), so the bundle reads as several lines at the game camera; the main channel's core and steel are thinner
 * than the strands' share would make them (`coreW`):
 *
 * - **The body** (knob `mode`): by default (2) Cold's freezing vapour sheathing the path (`arc-frost-vapour.ts`), dense
 *   and white near it, steel blue at its lumpy torn edges, hanging a little below the bolt; it is there from the strike
 *   and thins over `vapourLife` s, so the line from staff to target holds between strikes on the pale sand. Mode 1 keeps
 *   the strips and ferns alone, bolder (the runner-up).
 * - **The strike** (while the bolt holds, h.k = 1): a white core in a pale cyan glow over a dark steel line (contrast on
 *   the pale stone), a pale ice-blue light at the hit (`0xd8f4ff`), and a burst of small frost ferns on the body.
 * - **Ferns**: feathery frost branching off the kinks of the main channel and its splits, two levels fine below each stem
 *   (one on a chain hop), out almost at once (`grow`), so each strike lands whole, and then never moving; streaks and forks carry fewer,
 *   shorter ones (`FERNS_BY`), so the bundle stays readable. The stems at a staff bolt's two sharpest kinks are longer
 *   and bolder. More Cold runes, more ferns.
 * - **The ghost**: after the strike every strand and its ferns stay as a dark steel line with a pale spine and frost, fading
 *   with Lightning's afterimage until the next bolt strikes; a replaced bolt's ghost lingers `ghost` s more under the
 *   new one, its ferns fainter than its spine.
 * - **Snowflakes** (`flakes`): small pale six-armed stars breaking off a bolt's rime as it fades, tumbling down and
 *   drifting, lying near flat so the high camera sees their arms.
 * - **Mist**: a ragged cool grey-blue veil along each bolt's path (and a pocket round the body it hit) that hangs a
 *   moment, then sinks and spreads as it thins (`mistLife`), and a little snow powder drifting down out of it.
 * - **Floor veins**: some bolts fork down to the paving (often from two Lightning runes, sometimes at one) and leave
 *   frost spreading from where the fork landed: a few wandering veins fanned away from the bolt, a ragged rime film
 *   under each, feathery barbs off them, melting unevenly tips first within `veinLife` s.
 *
 * Everything is a pure function of the bolt's seed and age (no state kept from frame to frame), so rollback and frozen
 * frames draw the same. The strips are one draw call of segment quads (camera-facing in the air, flat on the floor),
 * premultiplied so the steel darks can darken the stone; the vapour is one ray-marched draw. Knobs: `3d.arc.frost.*`.
 */
import * as THREE from 'three';
import type { HeightAt } from './decal';
import type { SpellLights } from './lights';
import { channel, hash, surface, type ArcHop, type ArcLook, type Strand, type V3 } from './lightning';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import { NOISE } from './glsl';
import { getKnob } from '../../art/fx-knobs';
import { FrostVapour, type VapourPath } from './arc-frost-vapour';

const MAX_SEGS = 14000;

const K = knobUniforms('3d.arc.frost', {
  uKCore: [1, { min: 0, max: 2, help: 'the strike: white core brightness' }],
  uKGlow: [1, { min: 0, max: 2, help: 'the strike: pale cyan glow round the core' }],
  uKWidth: [1, { min: 0.3, max: 3, help: 'bolt width' }],
  uKDark: [1.2, { min: 0, max: 2, help: 'the dark steel line under the bolt and at the ferns\' roots (contrast on the pale stone)' }],
  uKFerns: [1, { min: 0, max: 3, help: 'how many frost ferns branch off the kinks (by Cold runes)' }],
  uKFernLen: [1, { min: 0.3, max: 2.5, help: 'how long the ferns are' }],
  uKGrow: [0.03, { min: 0.01, max: 0.4, step: 0.01, help: 'seconds the ferns take to grow out (then they hold still)' }],
  uKGhost: [0.2, { min: 0.05, max: 2, step: 0.05, help: 'seconds the grey-blue ghost of a bolt and its ferns lasts after the strike' }],
  uKGhostTone: [1.3, { min: 0, max: 2, help: 'how dark and strong the ghost is' }],
  uKBurst: [1, { min: 0, max: 2.5, help: 'the burst of frost on the body it hits' }],
  uKMist: [0.8, { min: 0, max: 2.5, help: 'the mist veil left along the path' }],
  uKMistLife: [2, { min: 0.2, max: 4, step: 0.05, help: 'seconds the mist lasts' }],
  uKSink: [1, { min: 0, max: 2.5, help: 'how far the mist sinks and spreads' }],
  uKPowder: [1, { min: 0, max: 3, help: 'snow powder drifting down from the mist' }],
  uKVeins: [1, { min: 0, max: 2.5, help: 'chance a bolt forks to the floor and leaves frost veins (likelier with Lightning runes)' }],
  uKVeinLife: [2.4, { min: 0.3, max: 5, step: 0.1, help: 'seconds the floor veins last' }],
  uKLight: [1, { min: 0, max: 3, help: 'the pale ice-blue light at the hit' }],
  uKSpread: [2, { min: 1, max: 3, help: 'how far Lightning’s splits and streaks stand off the channel, so the bundle reads as several lines' }],
  uKThreads: [1.5, { min: 0, max: 3, help: 'rime threads of the arc’s own running beside the channel (more with runes)' }],
  uKCoreW: [0.6, { min: 0.3, max: 1.5, help: 'the main channel’s core and steel width, as a share of the strands’' }],
  uKFlakes: [0, { min: 0, max: 3, help: 'snowflakes breaking off a bolt’s rime as it fades, drifting down' }],
  uKMode: [2, { min: 1, max: 2, step: 1, help: 'the body of the bolt: 2 freezing vapour sheathing the path with the ferns on top, 1 bold strips and ferns alone' }],
  uKVapour: [0.35, { min: 0, max: 2.5, help: 'mode 2: how dense the freezing vapour round the bolt is' }],
  uKVapourLife: [0.12, { min: 0.05, max: 1.5, step: 0.05, help: 'mode 2: seconds the vapour takes to thin after the strike' }],
});

/** Lightning's own knobs, read so the path matches its bolts exactly (they live in lightning.ts). */
const lk = (name: string, d: number): number => getKnob(`3d.lightning.bolts.${name}`)?.v ?? d;

/**
 * Segment styles (aS.z): 0 light (core and glow), 1 dark line, 2 mist; +4 lies flat on the floor instead of facing the
 * camera. aS.w is the tone (0 the strike's white, 1 the grey-blue ghost / the film's grey-blue), aX the glow's share.
 */
const LIGHT = 0, DARK = 1, MIST = 2, FLAT = 4;
/** One arm of a snowflake: a fine pale line, a little glow. */
const B_SEG = (B: SegBatch, a: V3, b: V3, half: number, i: number): void => B.seg(a, b, half, i, LIGHT, 0.15, 0.5);

const VERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC; in vec4 aS; in float aX;
out float vAlong, vAcross, vLen, vHalf, vI, vViewZ, vTone, vGlow;
flat out int vStyle; flat out int vFlat;
out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  int st = int(aS.z + 0.5); bool flat_ = st >= 4; st = st - (flat_ ? 4 : 0);
  float half_ = aS.x, H = st == 0 ? half_ * 4.0 : half_;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side;
  if (flat_) { side = cross(dir, vec3(0.0, 1.0, 0.0)); float l = length(side); side = l > 1e-4 ? side / l : vec3(1.0, 0.0, 0.0); }
  else { side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0); }
  vec4 mv = viewMatrix * vec4(p + side * aC.y * H, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = half_; vI = aS.y; vViewZ = mv.z; vTone = aS.w; vGlow = aX;
  vStyle = st; vFlat = flat_ ? 1 : 0; vWp = p + side * aC.y * H;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uT;
uint fxPcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
${NOISE}
in float vAlong, vAcross, vLen, vHalf, vI, vViewZ, vTone, vGlow;
flat in int vStyle; flat in int vFlat;
in vec3 vWp;
out vec4 fxColor;
void main() {
  // lines are rounded at both ends, so a kink shows no notch (their cores are nearly opaque, so the overlap at a joint
  // doesn't bead); the mist's end is cut square under the next piece's start, so its joints aren't drawn twice
  if (vStyle == 2 && vLen > 1e-4 && vAlong > vLen) discard;
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, o)) / vHalf;
  vec4 c;
  if (vStyle == 0) {
    // light: a crisp core (white, or the ghost's grey-blue) and a pale cyan glow reaching four half-widths
    float core = smoothstep(1.0, 0.55, s), glow = max(0.0, (exp(-s * s * 0.2) - 0.041) / 0.959);
    vec3 cc = mix(vec3(2.4, 2.6, 2.8), vec3(0.42, 0.56, 0.74), vTone);
    float ca = mix(0.92, 0.85, vTone);
    vec3 gc = vec3(0.1, 0.75, 1.7);
    c = vec4(cc * core * ca + gc * glow * 0.8 * vGlow, core * ca + glow * 0.2 * vGlow) * vI;
  } else if (vStyle == 1) {
    // a dark line: deep steel (tone 0) or the rime's grey-blue film (tone 1), soft-edged
    float m = max(0.0, 1.0 - s); m = m * m * (3.0 - 2.0 * m);
    vec3 dc = mix(vec3(0.03, 0.09, 0.2), vec3(0.36, 0.52, 0.72), vTone);
    c = vec4(dc, 1.0) * m * vI;
  } else {
    // mist: a soft band, ragged by noise in world space drifting slowly down (cold mist sinks), pale blue-white
    float m = max(0.0, 1.0 - s); m = m * m * (3.0 - 2.0 * m);
    vec3 q = vWp * 1.6 + vec3(0.0, uT * 0.25, 0.0);
    float n = fbm3(q), n2 = vnoise3(q * 2.7 + 5.0);
    // a thin veil everywhere on the path with ragged denser clumps in it, so it carries between strikes
    float r = mix(0.4, 1.0, smoothstep(0.32, 0.72, n * 0.85 + n2 * 0.3 + 0.25 * m - 0.1));
    float a = m * r * vI;
    // a cool grey-blue, not white: on the pale sand white only washes it out, the tint is what reads as cold
    c = vec4(mix(vec3(0.45, 0.67, 0.98), vec3(0.33, 0.49, 0.76), vTone) * a, a);
  }
  if (c.a < 0.002 && c.r + c.g + c.b < 0.004) discard;
  if (vFlat == 0) {
    float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
    c *= clamp((scene + vViewZ) / (vStyle == 2 ? 0.5 : 0.2), 0.0, 1.0);
  }
  fxColor = c;
}`;

/** Every segment of the frame in one draw: quads written on the CPU each frame. */
class SegBatch {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(MAX_SEGS * 4 * 3); private b = new Float32Array(MAX_SEGS * 4 * 3);
  private s = new Float32Array(MAX_SEGS * 4 * 4); private x = new Float32Array(MAX_SEGS * 4);
  private n = 0;
  constructor(order: number, name: string, readonly uT: THREE.IUniform<number>) {
    const g = new THREE.BufferGeometry(), c = new Float32Array(MAX_SEGS * 4 * 2), idx = new Uint32Array(MAX_SEGS * 6);
    for (let i = 0; i < MAX_SEGS; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SEGS * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aX', new THREE.BufferAttribute(this.x, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, uT: this.uT }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      // premultiplied: rgb adds light, alpha darkens what's under it (the steel lines and the ghost need to darken the sand)
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.name = name;   // ?fxoff= (view3d/fx-off.ts)
  }
  begin(): void { this.n = 0; }
  seg(p: V3, q: V3, half: number, i: number, style: number, tone = 0, glow = 1): void {
    if (this.n >= MAX_SEGS || i <= 0.004 || half <= 0) return;
    for (let k = 0; k < 4; k++) {
      const o = this.n * 4 + k;
      this.a.set(p, o * 3); this.b.set(q, o * 3);
      this.s[o * 4] = half; this.s[o * 4 + 1] = i; this.s[o * 4 + 2] = style; this.s[o * 4 + 3] = tone; this.x[o] = glow;
    }
    this.n++;
  }
  line(pts: V3[], half: number, i: number, style: number, tone = 0, glow = 1): void { for (let k = 0; k < pts.length - 1; k++) this.seg(pts[k], pts[k + 1], half, i, style, tone, glow); }
  end(): void {
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aS', 'aX']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const add = (p: V3, d: V3, s: number): V3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
/** Rotate unit vector d by angle th toward unit vector w (both in one plane, w at right angles to d). */
const turn = (d: V3, w: V3, th: number): V3 => { const c = Math.cos(th), s = Math.sin(th); return norm([d[0] * c + w[0] * s, d[1] * c + w[1] * s, d[2] * c + w[2] * s]); };
/** A unit vector at right angles to d, lying level (in the floor's plane), or x when d is vertical. */
const levelSide = (d: V3): V3 => { const l = Math.hypot(d[0], d[2]); return l > 1e-4 ? [-d[2] / l, 0, d[0] / l] : [1, 0, 0]; };

/** How a fern is drawn: its tone (0 white .. 1 ghost), brightness, glow share, root darkness, and whether it lies flat. */
/** Ferns by strand kind: chance and length as shares of the main channel's, and their levels. */
const FERNS_BY: Record<Strand['kind'], [number, number, number]> = { main: [1, 1, 2], split: [0.85, 0.85, 2], twin: [0.15, 0.5, 1], fork: [0.4, 0.5, 1], tendril: [0, 0, 0] };

interface FernPaint { tone: number; i: number; glow: number; dark: number; flat: boolean; floorY?: (x: number, z: number) => number; film?: boolean }

export class FrostArc implements ArcLook {
  readonly group = new THREE.Group();
  private uT = { value: 0 };
  /** Three layers, drawn in this order: the floor's veins, the mist, then the bolts and ferns over both. */
  private F = new SegBatch(4, 'arc.frost.floor', this.uT);
  private M = new SegBatch(5, 'arc.frost.mist', this.uT);
  private B = new SegBatch(6, 'arc.frost.bolts', this.uT);
  private lights: SpellLights | null = null;
  private hits = new Map<string, number>();
  private V = new FrostVapour();
  private vap: VapourPath[] = [];
  private floorY = 0;
  constructor(readonly heightAt: HeightAt) { this.group.add(this.F.mesh, this.M.mesh, this.V.mesh, this.B.mesh); }

  /** The body's build (knob mode): 2 freezing vapour round the path (the default), 1 bold strips and ferns. */
  private get mode(): number { return Math.round(K.k.uKMode.v); }

  /** The longest any part of a bolt lasts: the mist, the veins or the ghost. */
  get trailLife(): number { return Math.max(K.k.uKMistLife.v, K.k.uKVeinLife.v + 0.3, K.k.uKGhost.v + 0.2); }

  begin(t: number, lights: SpellLights | null): void { this.lights = lights; for (const b of [this.F, this.M, this.B]) b.begin(); this.uT.value = t; this.hits.clear(); this.vap = []; }

  /** Lightning's main channel for this hop, kink for kink (a chain hop is its plainer four-piece link). */
  private path(h: ArcHop): V3[] { return h.strands()[0].pts; }

  /** The bolt's width: Lightning's, a little wider with its runes, thinner down the chain. */
  private half(h: ArcHop): number {
    const down = h.fromStaff ? 1 : 0.72 * Math.pow(0.85, Math.max(0, h.link - 1));
    return (0.04 + 0.012 * Math.min(h.n - 1, 4)) * K.k.uKWidth.v * down * (this.mode === 1 ? 1.25 : 1);
  }

  /**
   * One fern: a stem from p along d (len u) with side branches alternating along it, angled forward like frost on a
   * window, each with its own smaller branches for `levels` more levels. `g` (0..1) is how far it has grown: a branch
   * starts once the stem's tip has passed its root. `w` is the plane's other direction (at right angles to d).
   */
  private fern(p: V3, d: V3, w: V3, len: number, levels: number, seed: number, g: number, half: number, P: FernPaint): void {
    if (g <= 0 || len < 0.03) return;
    const B = P.flat ? this.F : this.B, pieces = 3, gl = len * g;
    // the stem: a few short pieces, kinked a little, tapering
    const pts: V3[] = [p];
    for (let i = 1; i <= pieces; i++) {
      const s = i / pieces, h = seed * 3.1 + i * 7.7, kink = (hash(h) - 0.5) * 0.18 * len / pieces;
      pts.push(add(add(p, d, len * s), w, i < pieces ? kink : 0));
    }
    if (P.floorY) for (const q of pts) q[1] = P.floorY(q[0], q[2]);
    for (let i = 0; i < pieces; i++) {
      const s0 = i / pieces, s1 = (i + 1) / pieces;
      if (s0 * len >= gl) break;
      const f = Math.min(1, (gl - s0 * len) / ((s1 - s0) * len)), q = f < 1 ? [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * f] as V3 : pts[i + 1];
      const hw = half * (1 - 0.6 * s0);
      // a dark steel line at the root for contrast on the pale stone, under the light
      if (P.dark > 0 && s0 < 0.5) B.seg(pts[i], q, hw * 2.4, P.dark * (1 - s0 * 1.6), DARK + (P.flat ? FLAT : 0), 0);
      B.seg(pts[i], q, hw, P.i, (P.film ? DARK : LIGHT) + (P.flat ? FLAT : 0), P.tone, P.glow);
    }
    if (levels <= 0) return;
    // side branches: alternating, angled 50 to 65 degrees forward, shorter toward the tip
    const m = 3 + Math.floor(hash(seed + 5) * 3);
    for (let j = 0; j < m; j++) {
      const s = 0.2 + 0.72 * (j + 0.3 * hash(seed + j * 2.3)) / m;
      if (gl <= s * len) break;
      const side = (j + Math.floor(hash(seed + 1) * 2)) % 2 === 0 ? 1 : -1, th = side * (0.85 + 0.25 * hash(seed + j * 4.1));
      const bd = turn(d, w, th), bw = norm([w[0] * Math.cos(th) - d[0] * Math.sin(th), w[1] * Math.cos(th) - d[1] * Math.sin(th), w[2] * Math.cos(th) - d[2] * Math.sin(th)]);
      const bl = len * (0.5 - 0.3 * s) * (0.8 + 0.4 * hash(seed + j * 6.7));
      const at = add(p, d, len * s), bg = clamp01((gl - s * len) / Math.max(0.01, (1 - s) * len));
      this.fern(at, bd, bw, bl, levels - 1, seed * 1.37 + j * 19.1 + 3, bg, half * 0.62, { ...P, dark: P.dark * 0.6 });
    }
  }

  /**
   * The ferns along a strand: off its kinks, a stem to one side or both, swept forward along the bolt. The main channel
   * and its splits carry the frost; streaks and forks fewer, shorter ferns, so the bundle stays readable.
   */
  private ferns(h: ArcHop, pts: V3[], g: number, half: number, P: FernPaint, kind: Strand['kind'] = 'main', salt = 0): void {
    const [pk, lenShare, lv] = FERNS_BY[kind];
    if (pk <= 0) return;
    const d = norm([h.b[0] - h.a[0], h.b[1] - h.a[1], h.b[2] - h.a[2]]), u = levelSide(d);
    const chain = !h.fromStaff, levels = chain ? 1 : lv;
    const p = clamp01((chain ? 0.3 : 0.35) + 0.12 * (h.carry - 1)) * K.k.uKFerns.v * (this.mode === 1 ? 1.35 : 1) * pk;
    const lenK = K.k.uKFernLen.v * (chain ? 0.6 : 1) * (1 + 0.12 * Math.min(h.carry - 1, 3)) * (this.mode === 1 ? 1.15 : 1) * lenShare;
    // the stems at a staff bolt's two sharpest kinks are its hero fronds: longer and bolder, so the frost still reads at
    // the game camera
    const turn = (i: number): number => {
      const a = norm([pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]]), b = norm([pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]]);
      return 1 - (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    };
    const sharp = chain || kind !== 'main' ? [] : Array.from({ length: Math.max(0, pts.length - 2) }, (_, k) => k + 1).sort((x, y) => turn(y) - turn(x)).slice(0, 2);
    for (let i = 1; i < pts.length - 1; i++) {
      for (let side = -1; side <= 1; side += 2) {
        const hs = h.seed * 0.73 + i * 11.3 + side * 5.1 + salt * 101.7;
        if (hash(hs) >= p && !(sharp.includes(i) && side === (hash(h.seed + i) < 0.5 ? -1 : 1))) continue;
        const hero = sharp.includes(i);
        // a stem swept forward (toward the goblin, sometimes back), a little up or down
        const fwd = hash(hs + 1) < 0.75 ? 1 : -1, th = 0.6 + 0.45 * hash(hs + 2);
        let sd = norm([d[0] * Math.cos(th) * fwd + u[0] * Math.sin(th) * side, d[1] * Math.cos(th) * fwd + (hash(hs + 3) - 0.45) * 0.5, d[2] * Math.cos(th) * fwd + u[2] * Math.sin(th) * side]);
        if (P.flat) sd = norm([sd[0], 0, sd[2]]);
        const w = levelSide(sd), len = (0.4 + 0.5 * hash(hs + 4)) * lenK * (hero ? 1.3 : 1);
        this.fern(pts[i], sd, w, len, levels, hs + 9, g, Math.max(0.024, half * 0.7) * (hero ? 1.4 : 1), P);
      }
    }
  }

  bolt(h: ArcHop): void {
    if (h.k <= 0) return;
    const B = this.B, pts = this.path(h), half = this.half(h), g = clamp01(h.age / K.k.uKGrow.v);
    // the strike is the hold (h.k then is 1 less Lightning's per-bolt variation, so it isn't always exactly 1)
    const strike = h.age < lk('hold', 0.14), chainK = (h.fromStaff ? 1 : lk('chain', 0.8)) * (strike ? 0.7 + 0.3 * h.k : 1);
    if (strike) {
      // the strike: dark steel under, a white core in pale cyan over it, ferns growing out
      const mode = this.mode;
      // every line Lightning would draw (main channel, splits, parallel streaks, forks), each at its own width and
      // brightness relative to the main channel, so the hierarchy is the approved arc's
      this.eachStrand(h, (st, pts, wk, ik, j) => {
        const cw = st.kind === 'main' ? K.k.uKCoreW.v : 1, sw = (m: number): number => half * wk * cw * (st.taper ? 1 - m / (pts.length - 1) : 1) + (st.taper ? 0.004 : 0);
        // the steel under the other strands is narrow, so a sliver of stone shows between the threads of the bundle
        const main = st.kind === 'main', par = st.kind === 'split' || st.kind === 'twin', dw = main ? (mode === 2 ? 3.4 : 2.6) : 2.2, ci = par ? Math.max(ik, 0.9) : ik;
        for (let m = 0; m < pts.length - 1; m++) B.seg(pts[m], pts[m + 1], sw(m) * dw, 0.9 * K.k.uKDark.v * Math.min(1, ik + 0.2), DARK, 0);
        // the core: thinner in the vapour (the vapour is the body), the glow wider when the strips are the whole body
        for (let m = 0; m < pts.length - 1; m++) B.seg(pts[m], pts[m + 1], sw(m) * (mode === 2 ? 1.0 : 1.1) * (par ? 1.2 : 1), 1.4 * K.k.uKCore.v * chainK * ci, LIGHT, 0, K.k.uKGlow.v * (mode === 1 ? 1.4 : 1) * (main ? 1 : 1.2));
        this.ferns(h, pts, g, half * Math.max(0.6, wk), { tone: 0, i: 1.3 * chainK * Math.min(1, ik + 0.2), glow: 0.6 * K.k.uKGlow.v, dark: 0.7 * K.k.uKDark.v, flat: false }, st.kind, j);
      });
      // the burst of frost on the body: small ferns all round the contact, growing as fast
      const hit = surface(h.b, h.a, h.fromStaff ? 0.35 : 0.3), bk = K.k.uKBurst.v * (h.fromStaff ? 1 : 0.6);
      if (bk > 0) {
        const m = Math.round((h.fromStaff ? 6 : 4) + Math.min(h.carry, 4));
        for (let j = 0; j < m; j++) {
          const hs = h.seed * 1.9 + j * 13.7, th = (j / m) * Math.PI * 2 + hash(hs) * 0.8, ph = (hash(hs + 1) - 0.3) * 1.4;
          const dd = norm([Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)]);
          this.fern(hit, dd, levelSide(dd), (0.18 + 0.16 * hash(hs + 2)) * bk, 1, hs, g, half * 0.4, { tone: 0, i: 1.0, glow: 0.6, dark: 0.35 * K.k.uKDark.v, flat: false });
        }
        B.seg(hit, hit, (0.09 + 0.02 * Math.min(h.n, 4)) * bk, 1.4, LIGHT, 0, 1);
      }
      const key = `${h.b[0].toFixed(1)},${h.b[2].toFixed(1)}`;
      if (!this.hits.has(key)) {
        this.hits.set(key, 1);
        this.lights?.add(hit[0], hit[1] + 0.2, hit[2], 0xd8f4ff, (h.fromStaff ? 5 : 2.5) * K.k.uKLight.v, 5);
      }
    } else {
      // after the strike the newest bolt stays as its ghost until the next one strikes (older ghosts: trail())
      this.ghost(h, pts, half, Math.min(1, h.k / lk('tail', 0.55)) * chainK, 1, true);
      this.lights?.add(h.b[0], h.b[1] + 0.2, h.b[2], 0xd8f4ff, 2 * h.k * K.k.uKLight.v * (h.fromStaff ? 1 : 0.5), 4);
    }
  }

  /**
   * Lightning's strands for this hop, its splits and streaks pushed further out (`uKSpread`) so the bundle reads as
   * several lines at the game camera, plus rime threads of the Frost arc's own (`uKThreads`): near-parallel strands
   * beside the channel, more with Lightning's runes and Cold's.
   */
  private strands(h: ArcHop): Strand[] {
    const ss = h.strands();
    if (!h.fromStaff) return ss;
    const main = ss[0].pts, dx = h.b[0] - h.a[0], dz = h.b[2] - h.a[2], l = Math.hypot(dx, dz) || 1, px = -dz / l, pz = dx / l;
    const spread = K.k.uKSpread.v, len = Math.hypot(dx, h.b[1] - h.a[1], dz);
    // the side a strand bows to: the sign of its middle's offset from the line a to b
    const sideOf = (pts: V3[]): number => { const q = pts[pts.length >> 1]; return ((q[0] - h.a[0]) * px + (q[2] - h.a[2]) * pz) < 0 ? -1 : 1; };
    const out: Strand[] = ss.map((st) => {
      if (st.kind !== 'split' && st.kind !== 'twin') return st;
      const sd = sideOf(st.pts), n = st.pts.length - 1, add = (spread - 1) * 0.16 * Math.min(1, len / 3);
      const pts = st.pts.map((p, i) => {
        const t = i / n, e = sd * add * (st.kind === 'twin' ? Math.min(1, t / 0.15, (1 - t) / 0.15) : Math.sin(Math.PI * t));
        return [p[0] + px * e, p[1], p[2] + pz * e] as V3;
      });
      return { ...st, pts };
    });
    const at = (s: number): V3 => {
      const f = s * (main.length - 1), i = Math.min(main.length - 2, Math.floor(f)), r = f - i, p = main[i], q = main[i + 1];
      return [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r, p[2] + (q[2] - p[2]) * r];
    };
    const threads = Math.round(K.k.uKThreads.v * (1 + 0.5 * Math.min(h.n - 1, 3) + 0.5 * Math.min(h.carry - 1, 3)));
    for (let j = 0; j < threads; j++) {
      const hs = h.seed * 1.31 + j * 23.9 + 900, s0 = 0.04 + 0.3 * hash(hs), s1 = Math.min(0.97, s0 + 0.35 + 0.5 * hash(hs + 1));
      // alternate sides, each further out than the last on its side
      const sd = (j + Math.floor(hash(h.seed + 77) * 2)) % 2 === 0 ? 1 : -1, off = sd * (0.14 + 0.1 * Math.floor(j / 2) + 0.1 * hash(hs + 2)) * spread;
      const A = at(s0), Bp = at(s1), segs = 3 + Math.floor(5 * (s1 - s0));
      const cp = channel(A, Bp, hs, segs, 0.07 * lk('jag', 1.4));
      const pts = cp.map((p, i) => { const t = i / (cp.length - 1), e = Math.min(1, t / 0.2, (1 - t) / 0.2) * off; return [p[0] + px * e, p[1], p[2] + pz * e] as V3; });
      out.push({ kind: 'twin', pts, half: ss[0].half * (0.45 + 0.2 * hash(hs + 3)), i: ss[0].i * (0.6 + 0.25 * hash(hs + 4)) });
    }
    return out;
  }

  /**
   * Each strand of the bolt, with its width and brightness as shares of the main channel's (`wk`, `ik`); a fork's
   * brightness is squared as it fades (it dies before the channel, as Lightning's do), at fade k.
   */
  private eachStrand(h: ArcHop, f: (st: Strand, pts: V3[], wk: number, ik: number, j: number) => void, k = 1): void {
    const ss = this.strands(h), m = ss[0];
    ss.forEach((st, j) => f(st, st.pts, st.half / m.half, (st.i / m.i) * (st.squared ? k : 1), j));
  }

  /** A bolt's ghost: its strands and ferns frozen as dark steel lines with pale frost, at strength gk (0..1). */
  private ghost(h: ArcHop, _pts: V3[], half: number, gk: number, fernK = 1, newest = false): void {
    gk *= K.k.uKGhostTone.v;
    if (gk <= 0.01) return;
    this.eachStrand(h, (st, pts, wk, ik, j) => {
      let gi = gk * ik; const cw = st.kind === 'main' ? K.k.uKCoreW.v : 1, sw = (m: number): number => half * wk * cw * (st.taper ? 1 - m / (pts.length - 1) : 1) + (st.taper ? 0.004 : 0);
      if (gi <= 0.01) return;
      const main = st.kind === 'main';
      if (st.kind === 'split' || st.kind === 'twin') gi = Math.max(gi, 0.8 * gk);
      for (let m = 0; m < pts.length - 1; m++) this.B.seg(pts[m], pts[m + 1], sw(m) * (main ? (newest ? 2.2 : 2.3) : 1.6), 0.9 * Math.min(gk, gi + 0.2), DARK, 0);
      // the spine stays easier to follow than its ferns, so the eye keeps the line from staff to target between strikes
      for (let m = 0; m < pts.length - 1; m++) this.B.seg(pts[m], pts[m + 1], sw(m) * (newest ? 1.4 : 1.15), (newest ? 1.1 : 0.55) * gi, LIGHT, newest ? 0.2 : 0.65, newest ? 0.45 : 0.1);
      this.ferns(h, pts, 1, half * Math.max(0.6, wk), { tone: 0.3, i: 0.8 * gi * fernK, glow: 0.1, dark: 0.6 * gi * fernK, flat: false }, st.kind, j);
    }, gk);
  }

  trail(h: ArcHop): void {
    const B = this.B, age = h.age, pts = this.path(h), half = this.half(h), hold = lk('hold', 0.14);
    const chainK = h.fromStaff ? 1 : 0.7;
    // mode 2: the freezing vapour round the path, there from the strike, thinning after it
    if (this.mode === 2 && h.fromStaff) {
      const s = clamp01(age / 0.04) * (age < hold ? 1 : Math.exp(-(age - hold) / K.k.uKVapourLife.v));
      // the sheath draws back from the bends just after the flash, so the ferns' roots on the ghost show
      const shrink = 1 - 0.25 * clamp01((age - hold) / 0.12);
      if (s > 0.01) this.vap.push({ pts, s, r: (0.16 + 0.03 * Math.min(h.carry, 4) + 0.02 * Math.min(h.n - 1, 3)) * shrink });
      this.floorY = this.heightAt(h.b[0], h.b[2]);
    }
    // the ghost: the bolt and its ferns, frozen, a dark steel / grey-blue trace fading
    const gl = K.k.uKGhost.v;
    if (age >= hold && age < hold + gl) {
      const f = 1 - (age - hold) / gl;
      // an older bolt's ferns fade faster than its spine, so the newest ferns are the ones that read
      this.ghost(h, pts, half, f * f * chainK, 0.35);
    }
    // snowflakes breaking off the rime as it fades: from the ferns' reach either side of the channel, tumbling down
    if (h.fromStaff && K.k.uKFlakes.v > 0 && age >= hold) this.flakes(h, pts, age - hold);
    // the mist: hangs a moment, then sinks and spreads as it thins
    const ml = K.k.uKMistLife.v;
    if (age < ml && K.k.uKMist.v > 0) {
      const q = age / ml, sinkT = Math.max(0, age - 0.25), sink = K.k.uKSink.v * 0.55 * (1 - Math.exp(-sinkT / 0.9));
      const a = clamp01(age / 0.06) * (1 - q) * (1 - q * 0.4) * K.k.uKMist.v * (0.62 + 0.08 * Math.min(h.carry, 4)) * chainK;
      const wd = 1.4 * (0.22 + 0.05 * Math.min(h.carry, 4) + 0.3 * K.k.uKSink.v * (1 - Math.exp(-age / 0.8))) * (h.fromStaff ? 1 : 0.7);
      const mp = pts.map((p, i) => {
        const fl = this.heightAt(p[0], p[2]) + 0.15;
        // each stretch sinks at its own pace, so the veil sags unevenly
        const s = sink * (0.7 + 0.6 * hash(h.seed + i * 3.3));
        return [p[0], Math.max(fl, p[1] - s), p[2]] as V3;
      });
      this.M.line(mp, wd, a, MIST, q * 0.6);
      // a pocket of cold air round the body it hit, settling to its feet as it thins
      const b = h.b, fl = this.heightAt(b[0], b[2]) + 0.2, pk: V3 = [b[0], Math.max(fl, b[1] - sink * 0.8), b[2]];
      this.M.seg(pk, pk, (0.42 + 0.06 * Math.min(h.carry, 4) + 0.25 * (1 - Math.exp(-age / 0.6))) * (h.fromStaff ? 1 : 0.8), a * 1.1, MIST, q * 0.6);
      // snow powder: a few motes falling slowly out of the veil, swaying
      const motes = Math.round((2 + 1.5 * Math.min(h.carry, 4)) * K.k.uKPowder.v * (h.fromStaff ? 1 : 0.5));
      for (let j = 0; j < motes; j++) {
        const hs = h.seed * 2.3 + j * 17.9, s = 0.1 + 0.8 * hash(hs), born = 0.05 + 0.3 * hash(hs + 1), life = 1.1 + 0.7 * hash(hs + 2), ma = age - born;
        if (ma < 0 || ma > life) continue;
        const i = Math.min(pts.length - 2, Math.floor(s * (pts.length - 1))), r = s * (pts.length - 1) - i, p0 = pts[i], p1 = pts[i + 1];
        const x = p0[0] + (p1[0] - p0[0]) * r + (hash(hs + 3) - 0.5) * 0.3 + Math.sin(ma * 2.2 + j) * 0.06;
        const z = p0[2] + (p1[2] - p0[2]) * r + (hash(hs + 4) - 0.5) * 0.3 + Math.cos(ma * 1.9 + j) * 0.06;
        const y = Math.max(this.heightAt(x, z) + 0.05, p0[1] + (p1[1] - p0[1]) * r + (hash(hs + 5) - 0.6) * 0.25 - ma * (0.32 + 0.2 * hash(hs + 6)));
        const ml2 = ma / life, mk = clamp01(ma / 0.15) * (1 - ml2 * ml2);
        const pt: V3 = [x, y, z];
        B.seg(pt, pt, 0.022 + 0.012 * hash(hs + 7), 0.75 * mk, LIGHT, 0.3, 0.4);
      }
    }
    // floor veins: some bolts fork to the paving and leave branching rime there
    this.veins(h, pts, half, age, hold);
  }

  /** The snowflakes a bolt's rime sheds as it fades, `t` s after the strike: small pale six-armed stars, never dark. */
  private flakes(h: ArcHop, pts: V3[], t: number): void {
    const m = Math.round((8 + 3 * Math.min(h.carry, 4)) * K.k.uKFlakes.v), d = norm([h.b[0] - h.a[0], 0, h.b[2] - h.a[2]]), u = levelSide(d);
    for (let j = 0; j < m; j++) {
      const hs = h.seed * 3.7 + j * 29.3 + 1300, born = 0.03 + 0.2 * hash(hs), life = 0.8 + 0.5 * hash(hs + 1), ma = t - born;
      if (ma < 0 || ma > life) continue;
      const sv = 0.1 + 0.8 * hash(hs + 2), i = Math.min(pts.length - 2, Math.floor(sv * (pts.length - 1))), r = sv * (pts.length - 1) - i;
      const p0 = pts[i], p1 = pts[i + 1], off = (hash(hs + 3) - 0.5) * 0.5 * K.k.uKFernLen.v;
      const drift = (hash(hs + 4) - 0.5) * 0.25 * ma;
      const x = p0[0] + (p1[0] - p0[0]) * r + u[0] * off + d[0] * drift + Math.sin(ma * 3 + j) * 0.04;
      const z = p0[2] + (p1[2] - p0[2]) * r + u[2] * off + d[2] * drift + Math.cos(ma * 2.6 + j) * 0.04;
      const y = Math.max(this.heightAt(x, z) + 0.04, p0[1] + (p1[1] - p0[1]) * r + (hash(hs + 5) - 0.5) * 0.15 - ma * (0.35 + 0.25 * hash(hs + 6)));
      const q = ma / life, k = clamp01(ma / 0.08) * (1 - q * q), sz = (0.06 + 0.03 * hash(hs + 7)) * (1 - 0.3 * q), rot = hash(hs + 8) * 3 + ma * (1.5 + hash(hs + 9));
      const c: V3 = [x, y, z];
      for (let a = 0; a < 3; a++) {
        const th = rot + a * Math.PI / 3, ex = Math.cos(th) * sz, ey = Math.sin(th) * sz;
        // the arms lie in the ground plane (tilted a little), as the high game camera sees them; upright they read as ticks
        const e: V3 = [u[0] * ex + d[0] * ey, 0.3 * ey, u[2] * ex + d[2] * ey];
        B_SEG(this.B, [c[0] - e[0], c[1] - e[1], c[2] - e[2]], [c[0] + e[0], c[1] + e[1], c[2] + e[2]], 0.011, 1.1 * k);
      }
    }
  }

  /** A fork from the bolt down to the floor (while it strikes), and the rime veins it leaves on the paving. */
  private veins(h: ArcHop, pts: V3[], half: number, age: number, hold: number): void {
    const vl = K.k.uKVeinLife.v;
    if (age >= vl || !h.fromStaff) return;
    const chance = K.k.uKVeins.v * (h.n >= 2 ? 0.55 + 0.15 * Math.min(h.n - 2, 3) : 0.22);
    const hs = h.seed * 3.7 + 71;
    if (hash(hs) >= chance) return;
    const B = this.B, s = 0.3 + 0.55 * hash(hs + 1), i = Math.min(pts.length - 2, Math.floor(s * (pts.length - 1))), p = pts[i];
    const d = norm([h.b[0] - h.a[0], 0, h.b[2] - h.a[2]]), u = levelSide(d), side = hash(hs + 2) < 0.5 ? -1 : 1, off = 0.4 + 0.7 * hash(hs + 3);
    const fx = p[0] + u[0] * side * off + d[0] * (hash(hs + 4) - 0.3) * 0.6, fz = p[2] + u[2] * side * off + d[2] * (hash(hs + 4) - 0.3) * 0.6;
    const foot: V3 = [fx, this.heightAt(fx, fz) + 0.03, fz];
    // the fork itself: drawn only with the strike
    if (age < hold) {
      const fp = channel(p, foot, hs + 5, 4, 0.12);
      B.line(fp, half * 1.6, 0.6 * K.k.uKDark.v, DARK, 0);
      B.line(fp, half * 0.7, 1.0, LIGHT, 0, 0.8);
      B.seg(foot, foot, 0.07, 1.2, LIGHT, 0, 1);
    }
    // the veins: a frost front spreading out from the foot (fast, then slowing), holding, then melting unevenly
    // the frost front creeps out over about half a second, nearly evenly, so the eye can follow it from the contact
    const gx = clamp01(age / (K.k.uKGrow.v * 5.5)), g = gx * (1.3 - 0.3 * gx), q = age / vl, f = q < 0.3 ? 1 : 1 - (q - 0.3) / 0.7;
    const hot = clamp01(1 - age / 0.35);
    const floorY = (x: number, z: number): number => this.heightAt(x, z) + 0.025;
    // a few veins, all running away from the bolt in a fan swept forward (frost creeping from where the fork landed),
    // never a full ring (that reads as a stamped snowflake)
    const base = Math.atan2(u[2] * side * 0.8 + d[2] * 0.6, u[0] * side * 0.8 + d[0] * 0.6);
    const m = 1 + (hash(hs + 6) < 0.6 ? 1 : 0) + (h.n >= 3 ? 1 : 0), runes = 1 + 0.12 * Math.min(h.carry - 1, 3);
    // a broken patch of frozen paving round the contact, spreading with the front
    const pr = (0.22 + 0.18 * Math.min(h.n - 1, 3) * 0.5) * g, pa = Math.cos(base), pb = Math.sin(base);
    for (let k = 0; k < 3; k++) {
      const off = (k - 1) * pr * 0.7, c: V3 = [foot[0] + pa * off + pb * (hash(hs + k) - 0.5) * pr * 0.5, 0, foot[2] + pb * off - pa * (hash(hs + k + 3) - 0.5) * pr * 0.5];
      c[1] = floorY(c[0], c[2]);
      this.F.seg(c, c, pr * (0.8 + 0.4 * hash(hs + k + 7)), 0.8 * f, MIST + FLAT, 0.5);
    }
    for (let j = 0; j < m; j++) {
      const vs = hs + j * 23.1, th = base + (j - (m - 1) / 2) * 0.95 + (hash(vs) - 0.5) * 0.6;
      // the first is the runner, long and bold enough to follow out from under the mist
      this.vein(foot, th, (0.85 + 0.65 * hash(vs + 1)) * runes * (j === 0 ? 1.5 : 1), 2, vs + 3, g, j === 0 ? 0.032 : 0.02, f, hot, floorY);
    }
  }

  /**
   * One frost vein on the floor: a wandering stem from p heading `th` (radians, level), `len` long, side veins forking
   * off it for `levels` more levels. `g` (0..1) is how far the frost front has spread along it, `f` (1..0) its life:
   * each piece melts on its own, the tips first. A grey-blue film under a white vein with a steel edge.
   */
  private vein(p: V3, th: number, len: number, levels: number, seed: number, g: number, half: number, f: number, hot: number, floorY: (x: number, z: number) => number): void {
    if (g <= 0 || len < 0.05 || f <= 0) return;
    const pieces = levels >= 2 ? 6 : 4, step = len / pieces, gl = len * g;
    let x = p[0], z = p[2], a = th;
    const pts: V3[] = [[x, floorY(x, z), z]], dirs: number[] = [];
    for (let i = 1; i <= pieces; i++) {
      a += (hash(seed + i * 3.7) - 0.5) * 0.75; dirs.push(a);
      x += Math.cos(a) * step; z += Math.sin(a) * step; pts.push([x, floorY(x, z), z]);
    }
    const dk = K.k.uKDark.v;
    for (let i = 0; i < pieces; i++) {
      const s0 = i / pieces;
      if (s0 * len >= gl) break;
      const fr = Math.min(1, (gl - s0 * len) / step), p0 = pts[i], p1 = pts[i + 1];
      const q: V3 = [p0[0] + (p1[0] - p0[0]) * fr, p0[1] + (p1[1] - p0[1]) * fr, p0[2] + (p1[2] - p0[2]) * fr];
      const fk = clamp01((f - 0.3 * hash(seed + i * 5.3) - 0.25 * s0) / 0.45), hw = half * (1 - 0.55 * s0);
      // the rime film: a ragged frosted band (the mist's texture, lying flat), and a steel edge right under the vein
      // (the film is at the root; the fine veins run out over bare stone)
      this.F.seg(p0, q, (0.03 + hw * 6) * (1.4 - 0.8 * s0), fk * (levels === 2 ? 0.75 : 0.35) * (1 - 0.6 * s0), MIST + FLAT, 0.35);
      this.F.seg(p0, q, hw * 2.2, 0.45 * fk * dk, DARK + FLAT, 0);
      // the white vein over both, in the film's layer so the settling mist veils it: frosted paving, not a lit crack
      this.F.seg(p0, q, hw, 0.35 * fk, LIGHT + FLAT, 0.2, 0.08 + 0.2 * hot);
      // feathery barbs off the vein, alternating and swept forward (frost on glass, not a glowing crack)
      const dx = (p1[0] - p0[0]) / step, dz = (p1[2] - p0[2]) / step;
      for (let k = 0; k < 3; k++) {
        const s1 = (k + 0.5) / 3;
        if (s1 > fr) break;
        if (hash(seed + i * 4.3 + k * 1.7) < 0.33) continue;
        const sd = (k + i) % 2 === 0 ? 1 : -1, bl = (0.06 + 0.08 * hash(seed + i * 9.1 + k)) * (1 - 0.4 * s0);
        const at: V3 = [p0[0] + (p1[0] - p0[0]) * s1, p0[1] + (p1[1] - p0[1]) * s1, p0[2] + (p1[2] - p0[2]) * s1];
        const bx = dx * 0.6 - dz * sd * 0.8, bz = dz * 0.6 + dx * sd * 0.8, tip: V3 = [at[0] + bx * bl, 0, at[2] + bz * bl];
        tip[1] = floorY(tip[0], tip[2]);
        this.F.seg(at, tip, hw * 0.6, 0.35 * fk, LIGHT + FLAT, 0.2, 0.05);
      }
    }
    if (levels <= 0) return;
    // side veins: forking off alternately, angled forward, shorter toward the tip
    const m = 2 + Math.floor(hash(seed + 5) * 2) + (levels >= 2 ? 1 : 0);
    for (let j = 0; j < m; j++) {
      const s = 0.12 + 0.75 * (j + 0.5 * hash(seed + j * 2.3)) / m;
      if (gl <= s * len) break;
      const i = Math.min(pieces - 1, Math.floor(s * pieces)), r = s * pieces - i, p0 = pts[i], p1 = pts[i + 1];
      const at: V3 = [p0[0] + (p1[0] - p0[0]) * r, p0[1] + (p1[1] - p0[1]) * r, p0[2] + (p1[2] - p0[2]) * r];
      const sd = (j + Math.floor(hash(seed + 1) * 2)) % 2 === 0 ? 1 : -1, bth = dirs[i] + sd * (0.55 + 0.45 * hash(seed + j * 4.1));
      const bl = len * (0.3 + 0.25 * hash(seed + j * 6.7)) * (1 - 0.45 * s);
      this.vein(at, bth, bl, levels - 1, seed * 1.37 + j * 19.1 + 3, clamp01((gl - s * len) / Math.max(0.01, bl * 1.6)), half * 0.65, f, hot, floorY);
    }
  }

  end(): void { for (const b of [this.F, this.M, this.B]) b.end(); this.V.set(this.mode === 2 ? this.vap : [], this.uT.value, this.floorY + 0.02, K.k.uKVapour.v); }
  reset(): void { for (const b of [this.F, this.M, this.B]) { b.begin(); b.end(); } this.V.set([], 0, 0, 1); }
  dispose(): void { for (const b of [this.F, this.M, this.B]) b.dispose(); this.V.dispose(); }
}
