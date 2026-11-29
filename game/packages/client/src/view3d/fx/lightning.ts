/**
 * Lightning's casts in 3D, first pass (round lightning-2), from the user's picks on Codex's sheets (docs/reference/
 * spell-concepts/lightning/, round lightning-1). Kept shallow on purpose (the user: "we don't go hyper deep on this first
 * pass"). Every bolt is the sim's own zap event (a hop from one point to another), drawn as a jagged line:
 *
 * - **The arc** (Force, held; pick 3, "but realistically we have to tune it based on the number of runes so you can see a
 *   difference in power, so maybe 1 rune ends up looking more like 1"): one rune is a thin chain of bolts hopping body to
 *   body (pick 1); each more rune thickens it and adds branches, and from three runes tendrils reach down to the floor
 *   (pick 3's heavy current). It takes a new shape 8 times a second (the knob `rate`; it was 30), easing into each.
 * - **Discharge** (Area; picks 1 and 5): a starburst of bolts to everything in reach plus short ones crackling on the
 *   floor, a white flash at the caster, and a scorch star left on the paving.
 * - **The Shock burst** (the fork): the user, "shock burst should utilize segment of discharge's animation ideally", so
 *   its bolts are Discharge's (a snap, then a fading afterimage), with a small flash at the staff.
 * - **The strike** (Place; pick 1, "the strike is instant and doesn't need a warning"): a thick bolt from the sky with
 *   branches, a flash where it lands and a scorch star.
 * - **Shock** (Self; pick 4): bolts crackling over the caster.
 * - **Stunned** (pick 1): small arcs crawling over the body and down to the floor.
 * - **Parts** (picks 4 to 6): a star of short sparks at every bolt's end, a light, the scorch fading over a few seconds.
 *
 * Motion and look are tunable in the VFX Studio (knobs `3d.lightning.bolts.*` and `3d.lightning.scorch.*`, below).
 *
 * Palette: a white core in a pale violet-blue glow (Lightning's #c7a8ff, kept apart from Arcane's magenta). Bolts are
 * blended by max, not added, so where segments overlap at their joints the glow doesn't double into beads. Every shape
 * is a pure function of its event's tick, its ends and the clock, kept per tick and cut back on a rewind.
 */
import * as THREE from 'three';
import { EL, MAX_SEATS, specOf, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import type { SpellLights } from './lights';
import { FX_U } from './stage';
import { knobUniforms } from './knobs3d';
import { bodyHeight } from '../hud-marks';

/** Lifetimes (s): a held arc's hop, a snapped bolt (Discharge, the fork) with its afterimage, the strike, Shock, the scorch. */
const L = { chan: 0.24, snap: 0.32, snapFresh: 0.09, strike: 0.42, shock: 0.75, scorch: 3.2 };
const STAFF_H = 1.35, HIT_H = 1.0, SKY = 14;
const MAX_SEGS = 4000;

type Kind = 'chan' | 'snap' | 'strike' | 'discharge' | 'shock';
interface Rec { tick: number; kind: Kind; x: number; y: number; x2: number; y2: number; who: number; fromStaff: boolean; n: number; seed: number }

const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
type V3 = [number, number, number];

/**
 * A jagged line from a to b: midpoint displacement, each level pushing the middle of every piece sideways by up to
 * `rough` of its length (in the two directions across it), seeded so the same seed gives the same bolt.
 */
function jag(a: V3, b: V3, seed: number, rough: number, step = 0.22): V3[] {
  let pts: V3[] = [a, b];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const levels = Math.max(1, Math.min(7, Math.ceil(Math.log2(Math.max(len, 1e-3) / step))));
  for (let lv = 0; lv < levels; lv++) {
    const out: V3[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1], dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], sl = Math.hypot(dx, dy, dz) || 1e-4;
      const d: V3 = [dx / sl, dy / sl, dz / sl];
      // two directions across the piece
      let u: V3 = Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0];
      const ul = Math.hypot(...u) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
      const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      const h = seed * 7.31 + lv * 131.7 + i * 17.3, r1 = (hash(h) - 0.5) * 2 * rough * sl, r2 = (hash(h + 3.7) - 0.5) * 2 * rough * sl, t = 0.4 + 0.2 * hash(h + 9.1);
      out.push([p[0] + dx * t + u[0] * r1 + v[0] * r2, p[1] + dy * t + u[1] * r1 + v[1] * r2, p[2] + dz * t + u[2] * r1 + v[2] * r2], q);
    }
    pts = out;
  }
  return pts;
}

/**
 * The Studio's knobs (the user, on lightning-2: "it moves too wildly, too many changes per second. Could you add some
 * knobs in the studio to help me tune things"). Bolts re-roll their shape `rate` times a second (it was 30), and with
 * `morph` above 0 each shape eases into the next over that share of the hold instead of jumping.
 */
const K = knobUniforms('3d.lightning.bolts', {
  uKRate: [8, { min: 1, max: 40, step: 0.5, help: 'new bolt shapes a second (was 30)' }],
  uKMorph: [0.5, { min: 0, max: 1, help: 'share of each hold spent easing into the next shape (0: jump)' }],
  uKJag: [1, { min: 0.2, max: 2, help: 'how jagged: the sideways kick at each split' }],
  uKWidth: [1, { min: 0.3, max: 3, help: 'core width' }],
  uKCore: [1, { min: 0, max: 2, help: 'white core brightness' }],
  uKGlow: [1, { min: 0, max: 2, help: 'violet glow brightness' }],
  uKSpread: [1, { min: 0.5, max: 2, help: 'how far the glow reaches past the core' }],
  uKBranches: [1, { min: 0, max: 3, help: 'branches off the arc (by runes)' }],
  uKTendrils: [1, { min: 0, max: 3, help: 'tendrils to the floor (arc at 3+ runes)' }],
  uKAfter: [1, { min: 0, max: 3, help: 'afterimage length (Discharge, the fork, the strike)' }],
  uKStun: [6, { min: 1, max: 30, step: 0.5, help: 'Stunned and Shock: new arc shapes a second' }],
});
const KS = knobUniforms('3d.lightning.scorch', {
  uKLife: [1, { min: 0.2, max: 3, help: 'how long the scorch star stays (×3.2 s)' }],
  uKDark: [1, { min: 0, max: 2, help: 'how dark the scorch is' }],
  uKHot: [1, { min: 0, max: 3, help: 'its glow at first' }],
});

/** The shape clock jt() reads: which shape is showing, and how far it has eased into the next. */
let ROLL = 0, MIX = 0;
function clockAt(t: number, rate: number): void {
  const x = t * rate, f = x - Math.floor(x), m = K.k.uKMorph.v;
  ROLL = Math.floor(x);
  const e = m > 0 ? Math.min(1, Math.max(0, (f - (1 - m)) / m)) : 0;
  MIX = e * e * (3 - 2 * e);
}
/** jag() on the shape clock: the showing shape, eased toward the next by MIX; jaggedness by the knob. */
function jt(a: V3, b: V3, seed: number, rough: number, step = 0.22): V3[] {
  const r = rough * K.k.uKJag.v, p0 = jag(a, b, seed + ROLL * 101.3, r, step);
  if (MIX <= 0) return p0;
  const p1 = jag(a, b, seed + (ROLL + 1) * 101.3, r, step);
  return p0.map((p, i) => [p[0] + (p1[i][0] - p[0]) * MIX, p[1] + (p1[i][1] - p[1]) * MIX, p[2] + (p1[i][2] - p[2]) * MIX] as V3);
}

const VERT = /* glsl */ `
${K.glsl}
in vec3 aA, aB; in vec2 aC, aS;
out float vAlong, vAcross, vLen, vHalf, vI, vViewZ;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  float half_ = aS.x * uKWidth, H = half_ * 4.0 * uKSpread;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec4 mv = viewMatrix * vec4(p + side * aC.y * H, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = half_; vI = aS.y; vViewZ = mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar; uniform vec3 uGlow;
${K.glsl}
in float vAlong, vAcross, vLen, vHalf, vI, vViewZ;
out vec4 fxColor;
void main() {
  // distance to the segment (round caps), in core half-widths
  float out_ = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, out_)) / vHalf;
  float core = exp(-s * s * 1.6), glow = exp(-s * s * 0.14 / (uKSpread * uKSpread));
  vec3 c = (vec3(2.2) * core * uKCore + uGlow * glow * 0.85 * uKGlow) * vI;
  if (c.r + c.g + c.b < 0.004) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = vec4(c * clamp((scene + vViewZ) / 0.2, 0.0, 1.0), 0.0);
}`;

/** Every bolt of the frame in one draw: camera-facing quads per segment, written on the CPU each frame. */
class BoltBatch {
  readonly mesh: THREE.Mesh;
  private a = new Float32Array(MAX_SEGS * 4 * 3); private b = new Float32Array(MAX_SEGS * 4 * 3);
  private s = new Float32Array(MAX_SEGS * 4 * 2);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), c = new Float32Array(MAX_SEGS * 4 * 2), idx = new Uint32Array(MAX_SEGS * 6);
    for (let i = 0; i < MAX_SEGS; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SEGS * 4 * 3), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...FX_U, ...K.u, uGlow: { value: new THREE.Vector3(0.62, 0.52, 1.25) } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendEquationAlpha: THREE.MaxEquation,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.name = 'lightning.bolts';   // ?fxoff= (view3d/fx-off.ts)
  }
  begin(): void { this.n = 0; }
  seg(p: V3, q: V3, half: number, i: number): void {
    if (this.n >= MAX_SEGS || i <= 0.004) return;
    for (let k = 0; k < 4; k++) { const o = (this.n * 4 + k); this.a.set(p, o * 3); this.b.set(q, o * 3); this.s[o * 2] = half; this.s[o * 2 + 1] = i; }
    this.n++;
  }
  line(pts: V3[], half: number, i: number): void { for (let k = 0; k < pts.length - 1; k++) this.seg(pts[k], pts[k + 1], half, i); }
  dot(p: V3, half: number, i: number): void { this.seg(p, p, half, i); }
  end(): void {
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aS']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** The scorch star a strike or a Discharge leaves: dark rays of burnt paving, glowing violet for a moment, fading. */
const SCORCH = /* glsl */ `
uniform vec2 uC; uniform float uR, uAge, uRot;
${KS.glsl}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC; float r = length(d) / uR;
  if (r > 1.2 || uAge >= 1.0) return vec4(0.0);
  float a = atan(d.y, d.x);
  // rays: a few long ones and many short, broken by noise
  float rays = pow(abs(sin(a * 4.0 + uRot)), 6.0) * 0.6 + pow(abs(sin(a * 7.0 + uRot * 2.3)), 10.0) * 0.4 + 0.25 * vnoise3(vec3(a * 3.0, r * 4.0, uRot));
  float reach = 0.28 + 0.75 * rays;
  float m = 1.0 - smoothstep(reach * 0.75, reach, r);
  float hot = (1.0 - smoothstep(0.0, 0.12, uAge)) * (1.0 - smoothstep(0.0, reach, r));
  float fade = 1.0 - smoothstep(0.55, 1.0, uAge);
  hot *= uKHot;
  vec3 c = vec3(0.04, 0.03, 0.03) + vec3(0.5, 0.55, 1.4) * hot * 1.2;
  float al = min(1.0, m * (0.62 * fade) * uKDark * (0.75 + 0.25 * vnoise3(vec3(d * 5.0, 2.0))));
  return vec4(c * al + vec3(0.5, 0.55, 1.4) * hot * m * 0.6, al);
}`;

/** Lightning's casts, Stunned on bodies and the scorch (see the head of this file). */
export class LightningFx {
  readonly group = new THREE.Group();
  heightAt: HeightAt = () => 0;
  private recs: Rec[] = [];
  private bolts = new BoltBatch();
  private scorch: GroundDecal[] = [];

  constructor() {
    this.group.add(this.bolts.mesh);
    for (let i = 0; i < 6; i++) {
      const s = new GroundDecal({ look: SCORCH, uniforms: { ...KS.u, uC: { value: new THREE.Vector2() }, uR: { value: 1 }, uAge: { value: 1 }, uRot: { value: 0 } }, order: -1, step: 0.2 }, (x, z) => this.heightAt(x, z));
      s.mesh.name = 'lightning.scorch'; s.mesh.visible = false;
      this.scorch.push(s); this.group.add(s.mesh);
    }
  }

  /** After each sim step: its Lightning events become records. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    let n = 1, shape = '', hop = 0;
    for (const e of w.events) {
      if (e.kind === 'cast' && e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who]) {
        const sp = specOf(w, e.who), nl = sp.counts[EL.lightning - 1];
        const onlyL = nl > 0 && Array.from(sp.counts).every((c, i) => c === 0 || i === EL.lightning - 1);
        if (sp.shape === 'discharge') this.add({ tick, kind: 'discharge', x: w.bodies.x[e.who], y: w.bodies.y[e.who], x2: 0, y2: 0, who: e.who, fromStaff: true, n: nl, seed: tick });
        else if (sp.shape === 'self' && onlyL) this.add({ tick, kind: 'shock', x: w.bodies.x[e.who], y: w.bodies.y[e.who], x2: 0, y2: 0, who: e.who, fromStaff: false, n: nl, seed: tick });
      }
    }
    for (const e of w.events) {
      if (e.kind !== 'zap' || (e.look ?? EL.lightning) !== EL.lightning) continue;
      const seat = e.who >= 0 && e.who < MAX_SEATS && w.seats.active[e.who];
      const sp = seat ? specOf(w, e.who) : null;
      if (sp?.heal) continue;
      if (sp) { n = Math.max(1, sp.counts[EL.lightning - 1]); shape = sp.shape; }
      const x2 = e.x2 ?? e.x, y2 = e.y2 ?? e.y;
      if (shape === 'strike' && Math.abs(x2 - e.x) < 1e-6) { this.add({ tick, kind: 'strike', x: x2, y: y2, x2, y2, who: e.who, fromStaff: false, n, seed: tick + e.who * 13 }); continue; }
      const kind: Kind = shape === 'arc' ? 'chan' : 'snap';
      this.add({ tick, kind, x: e.x, y: e.y, x2, y2, who: e.who, fromStaff: !!seat, n, seed: kind === 'chan' ? 1000 + hop++ * 37 : tick * 3 + Math.round(x2 * 7 + y2 * 13) });   // a held arc's hops keep their seed from zap to zap, so only the shape clock changes them
    }
    this.recs = this.recs.filter((r) => (tick - r.tick) / 60 < Math.max(L.scorch * 3, L.shock) + 0.1);   // the scorch's life knob goes to ×3
  }

  private add(r: Rec): void {
    if (this.recs.some((q) => q.tick === r.tick && q.kind === r.kind && q.who === r.who && q.x === r.x && q.y === r.y && q.x2 === r.x2 && q.y2 === r.y2)) return;
    this.recs.push(r);
  }

  rewind(tick: number): void { this.recs = this.recs.filter((r) => r.tick <= tick); }
  reset(): void { this.recs = []; for (const s of this.scorch) s.mesh.visible = false; this.bolts.begin(); this.bolts.end(); }

  /** Each frame at effect time t (s): bolts, sparks, flashes, Stunned on bodies, scorch. */
  update(w: World, t: number, lights: SpellLights | null, bodyAt: (i: number) => [number, number] = (i) => [w.bodies.x[i], w.bodies.y[i]]): void {
    const B = this.bolts, g = (x: number, y: number): number => this.heightAt(x, y);
    const rate = K.k.uKRate.v, after = K.k.uKAfter.v, scorchLife = L.scorch * KS.k.uKLife.v;
    const snapLife = L.snapFresh + (L.snap - L.snapFresh) * after, strikeLife = 0.12 + (L.strike - 0.12) * after;
    B.begin();
    let sc = 0;
    for (const r of this.recs) {
      const age = t - r.tick / 60;
      if (age < 0) continue;
      if (r.kind === 'chan' || r.kind === 'snap') {
        const life = r.kind === 'chan' ? L.chan : snapLife;
        if (age > life) continue;
        const fresh = r.kind === 'chan' || age < L.snapFresh;
        // a held arc fades only at the end of its hop; a snapped bolt holds its shape after the snap and fades (the afterimage)
        const k = r.kind === 'chan' ? 1 - Math.max(0, (age - life * 0.7) / (life * 0.3)) : fresh ? 1 : 0.55 * (1 - (age - L.snapFresh) / Math.max(1e-3, life - L.snapFresh));
        clockAt(fresh ? t : r.tick / 60 + L.snapFresh, rate);
        const ang = Math.atan2(r.y2 - r.y, r.x2 - r.x);
        const ax = r.fromStaff ? r.x + Math.cos(ang) * 0.6 : r.x, ay = r.fromStaff ? r.y + Math.sin(ang) * 0.6 : r.y;
        const a: V3 = [ax, g(r.x, r.y) + (r.fromStaff ? STAFF_H : HIT_H), ay], b: V3 = [r.x2, g(r.x2, r.y2) + HIT_H, r.y2];
        this.bolt(a, b, r.n, r.seed * 1.7, k, r.kind === 'chan');
        if (fresh) {
          this.sparks(b, r.seed + ROLL, k);
          if (r.fromStaff && r.kind === 'snap') B.dot(a, 0.16, 1.2);
          lights?.add(b[0], b[1] + 0.2, b[2], 0xb8a8ff, 4 * k, 5);
        }
      } else if (r.kind === 'strike') {
        if (age < strikeLife) {
          const k = age < 0.12 ? 1 : 1 - (age - 0.12) / Math.max(1e-3, strikeLife - 0.12), gy = g(r.x, r.y);
          clockAt(age < 0.12 ? t : r.tick / 60 + 0.12, rate);
          const top: V3 = [r.x + 0.3 * (hash(r.seed) - 0.5), gy + SKY, r.y - 0.3], foot: V3 = [r.x, gy, r.y];
          const pts = jt(top, foot, r.seed, 0.16, 0.35);
          B.line(pts, 0.11 + 0.025 * r.n, (age < 0.12 ? 1.2 : 0.6) * k);
          for (let j = 0; j < Math.round((3 + r.n) * K.k.uKBranches.v); j++) {   // branches off its lower half
            const i = Math.floor(pts.length * (0.35 + 0.55 * hash(r.seed + j * 5.1))), p = pts[i], h = r.seed + j * 11.3;
            const q: V3 = [p[0] + (hash(h) - 0.5) * 3, Math.max(gy, p[1] - 1 - 2 * hash(h + 1)), p[2] + (hash(h + 2) - 0.5) * 3];
            B.line(jt(p, q, h, 0.25), 0.04, 0.7 * k);
          }
          if (age < 0.16) { B.dot([r.x, gy + 0.3, r.y], 0.7 * (1 - age / 0.16) + 0.2, 1.4); this.sparks([r.x, gy + 0.1, r.y], r.seed + ROLL, 1, 8, 1.1); }
          lights?.add(r.x, gy + 2, r.y, 0xc8b8ff, 14 * k, 12);
        }
        if (age < scorchLife) this.scorchAt(sc++, r.x, r.y, 1.3 + 0.15 * r.n, age / scorchLife, r.seed);
      } else if (r.kind === 'discharge') {
        if (age < snapLife) {
          // the flash at the caster and short bolts crackling out over the floor round them (the bolts to bodies are zaps)
          const gy = g(r.x, r.y), k = age < L.snapFresh ? 1 : 0.55 * (1 - (age - L.snapFresh) / Math.max(1e-3, snapLife - L.snapFresh));
          clockAt(age < L.snapFresh ? t : r.tick / 60 + L.snapFresh, rate);
          if (age < 0.14) B.dot([r.x, gy + 0.9, r.y], 0.9 * (1 - age / 0.14) + 0.25, 1.3);
          const m = 7 + 2 * r.n;
          for (let j = 0; j < m; j++) {
            const an = (j / m) * Math.PI * 2 + hash(r.seed + j) * 0.6, d = 1.2 + 1.8 * hash(r.seed + j * 3.3);
            B.line(jt([r.x, gy + 0.9, r.y], [r.x + Math.cos(an) * d, g(r.x + Math.cos(an) * d, r.y + Math.sin(an) * d) + 0.05, r.y + Math.sin(an) * d], r.seed + j * 7, 0.3), 0.045, 0.8 * k);
          }
          lights?.add(r.x, gy + 1.2, r.y, 0xc8b8ff, 12 * k, 9);
        }
        if (age < scorchLife) this.scorchAt(sc++, r.x, r.y, 2.2 + 0.2 * r.n, age / scorchLife, r.seed);
      } else if (r.kind === 'shock' && age < L.shock) {
        // Shock on yourself: bolts crackling over the caster, on the Stunned clock
        const k = 1 - age / L.shock, [bx, by] = bodyAt(r.who), gy = g(bx, by), h = bodyHeight(w, r.who);
        clockAt(t, K.k.uKStun.v);
        for (let j = 0; j < 3 + r.n; j++) this.crawl(bx, gy, by, h, Math.max(0.3, w.bodies.r[r.who]), r.seed * 3 + j * 17, k, j % 2 === 0);
        lights?.add(bx, gy + h * 0.6, by, 0xc8b8ff, 4 * k, 4);
      }
    }
    // Stunned: small arcs crawling over each stunned body and down to the floor
    const b = w.bodies;
    clockAt(t, K.k.uKStun.v);
    for (let i = 0; i < b.kind.length; i++) {
      if (!b.kind[i] || b.hp[i] <= 0 || b.stun[i] <= 0) continue;
      const [bx, by] = bodyAt(i), gy = g(bx, by), h = bodyHeight(w, i);
      for (let j = 0; j < 2; j++) this.crawl(bx, gy, by, h, Math.max(0.3, b.r[i]), i * 31 + j * 7, 0.8, j === 0);
    }
    for (let i = sc; i < this.scorch.length; i++) this.scorch[i].mesh.visible = false;
    B.end();
  }

  /**
   * One bolt from a to b: thin at one rune (a crisp chain), thicker with each more rune, with branches from two, and from
   * three tendrils reaching down to the floor (the heavy current). Where branches leave the bolt holds still; their shapes
   * follow the shape clock.
   */
  private bolt(a: V3, b: V3, n: number, seed: number, k: number, held: boolean): void {
    const B = this.bolts, pts = jt(a, b, seed, 0.2);
    const half = 0.035 + 0.022 * Math.min(n - 1, 4);
    B.line(pts, half, 1.1 * k);
    const branches = Math.round(Math.min(n - 1, 4) * 2 * K.k.uKBranches.v);
    for (let j = 0; j < branches; j++) {
      const i = 1 + Math.floor((pts.length - 2) * hash(seed + j * 4.7)), p = pts[i], h = seed + j * 9.1;
      const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, len = 0.4 + 0.7 * hash(h);
      const q: V3 = [p[0] + (dx / l) * len * 0.6 + (hash(h + 1) - 0.5) * len * 1.4, p[1] - 0.15 - 0.4 * hash(h + 2), p[2] + (dz / l) * len * 0.6 + (hash(h + 3) - 0.5) * len * 1.4];
      B.line(jt(p, q, h, 0.3), half * 0.45, 0.8 * k);
    }
    const tendrils = n >= 3 && held ? Math.round((n - 1) * K.k.uKTendrils.v) : 0;
    for (let j = 0; j < tendrils; j++) {   // tendrils to the floor
      const i = 1 + Math.floor((pts.length - 2) * hash(seed + j * 6.3 + 50)), p = pts[i], h = seed + j * 13.7 + 50;
      const q: V3 = [p[0] + (hash(h) - 0.5) * 1.6, this.heightAt(p[0], p[2]) + 0.02, p[2] + (hash(h + 1) - 0.5) * 1.6];
      B.line(jt(p, q, h, 0.28), half * 0.35, 0.7 * k);
    }
  }

  /** The star of short sparks where a bolt lands. */
  private sparks(at: V3, seed: number, k: number, m = 4, len = 0.45): void {
    for (let j = 0; j < m; j++) {
      const h = seed * 1.3 + j * 7.7, th = hash(h) * Math.PI * 2, ph = (hash(h + 1) - 0.3) * 1.6, l = len * (0.5 + 0.5 * hash(h + 2));
      const q: V3 = [at[0] + Math.cos(th) * Math.cos(ph) * l, at[1] + Math.sin(ph) * l, at[2] + Math.sin(th) * Math.cos(ph) * l];
      this.bolts.line(jt(at, q, h, 0.3, 0.12), 0.025, 0.9 * k);
    }
    this.bolts.dot(at, 0.09, 1.1 * k);
  }

  /** A small arc over a body: from one point on it to another, or down to the floor beside it. */
  private crawl(x: number, gy: number, y: number, h: number, rad: number, seed: number, k: number, toFloor: boolean): void {
    seed += ROLL * 53;   // where it runs moves on with each new shape
    const at = (s: number, hy: number, out: number): V3 => { const a = hash(s) * Math.PI * 2; return [x + Math.cos(a) * rad * out, gy + hy, y + Math.sin(a) * rad * out]; };
    const p = at(seed, h * (0.3 + 0.6 * hash(seed + 1)), 0.8);
    const q = toFloor ? at(seed + 5, 0.02, 1.4 + 0.6 * hash(seed + 6)) : at(seed + 9, h * (0.2 + 0.6 * hash(seed + 2)), 0.8);
    this.bolts.line(jag(p, q, seed, 0.3 * K.k.uKJag.v, 0.1), 0.022, 0.85 * k);
  }

  private scorchAt(i: number, x: number, y: number, r: number, age: number, seed: number): void {
    const s = this.scorch[i];
    if (!s) return;
    s.mesh.visible = true;
    s.u.uC.value.set(x, y); s.u.uR.value = r; s.u.uAge.value = age; s.u.uRot.value = hash(seed) * 6.28;
    const key = `${x},${y},${r}`;
    if (s.mesh.userData.at !== key) { s.mesh.userData.at = key; s.cover({ x0: x - r * 1.25, z0: y - r * 1.25, x1: x + r * 1.25, z1: y + r * 1.25 }); }
  }

  dispose(): void { this.bolts.dispose(); for (const s of this.scorch) { s.mesh.geometry.dispose(); s.material.dispose(); } }
}
