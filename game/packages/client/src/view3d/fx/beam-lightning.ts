/**
 * Lightning carried on Arcane's beam (Arcane + Lightning), round combo-5. Concept
 * docs/reference/spell-concepts/beams/beam-lightning-1.jpg, idea 2 (top-middle; the user: "2 looks the best"): the rail
 * in a sheath of ionised haze. Combo-3 and combo-4 built idea 1 and the user found both "pretty bad, not like the
 * concept". Built from Lightning's own approved casts (lightning.ts: the Arc, Stunned; the user closed that pass with
 * "looks good. Lets move on"): bolts are still frames that flash and die, fired anew on jittered beats; white cores in a
 * pale lavender glow; ionised air as veined haze along recent paths; arcs crawling over what is hit.
 *
 * Three structures for phase 1, switched by the knob `3d.beam.lightning.cand` (record:
 * docs/reference/spell-critiques/2026-12-01-codex-beam-lightning-2.md):
 * - **0, the arc on the line:** the approved Arc's bolt driven from the staff to the target, one at a time (the newest
 *   replaces the last), a few distinct forks per bolt, veined haze along the recent paths. No straight line at all.
 * - **1, channel and strikes:** a thin hot white straight channel (the ionised path), its brightness stepping on beats;
 *   discrete bolts striking along stretches of it on their own beats, each its own shape, their afterimages fading.
 * - **2, the sheath (panel 2 as drawn):** a straight white core inside a spindle of veined violet haze (widest mid-beam,
 *   tapering to both ends, its veins struck anew on each beat), hair-thin filaments running lengthwise through it,
 *   re-struck as still frames, and a fork or two leaving it.
 * Shared: a stepped leader at the launch then a return stroke; a crackle at the staff; on hit, arcs crawling over the body
 * and to the floor in a small pocket of charged air; on release the last bolt dies as an afterimage and the haze thins.
 *
 * The chain bolt to the next enemy isn't drawn: the beam's frame carries no second target.
 */
import * as THREE from 'three';
import { LINE_HEAD, type BeamFrame, type BeamLookDef, type BeamParts, type BeamPartsCtx } from './beam-core';
import { BeamStrip } from './beam-strip';
import { HASH, NOISE } from './glsl';
import { knobUniforms } from './knobs3d';
import { premulMaterial } from './particles';
import { FX_U } from './stage';

const K = knobUniforms('3d.beam.lightning', {
  uKCand: [2, { min: 0, max: 2, step: 1, help: 'phase-1 structure: 0 the arc on the line, 1 channel and strikes, 2 the sheath (panel 2)' }],
});

/** Arcane's own line is replaced: everything is drawn by the parts below. */
const LINE = /* glsl */ `${LINE_HEAD}
vec4 look(float along, float across, float len) { return vec4(0.0); }`;

// ---- the straight core and the sheath (candidates 1 and 2), its own strip --------------------------------------------

const CORE = /* glsl */ `
uniform float uKCand, uT, uOnC, uAfterC, uN, uWmax, uStroke;
// thin bright veins: ridges of a noise field where it crosses its middle, struck anew on each beat k (never drifting)
float veins(vec2 q, float k) {
  vec3 o = vec3(rnd(k, 71.0), rnd(k, 72.0), rnd(k, 73.0)) * 40.0;
  float r = clamp(1.0 - abs(fbm3(vec3(q, 0.0) + o) - 0.5) * 18.0, 0.0, 1.0);
  return r * r;
}
vec4 look(float along, float across, float len) {
  if (uKCand < 0.5) return vec4(0.0);
  float s = along / max(len, 1e-3);
  float ends = smoothstep(-0.03, 0.05, along) * smoothstep(len + 0.06, len - 0.04, along);
  // the beat: a still frame each 1/14 s (the core's brightness steps, never slides)
  float beat = floor(uT * 14.0);
  float seg = floor(along * 2.2 + rnd(beat, 9.0) * 3.0);
  float flick = 0.75 + 0.35 * rnd(beat, 3.0);
  float stretch = 0.7 + 0.45 * step(0.55, rnd(seg + beat * 17.0, 11.0));
  float side = abs(across);
  vec3 c = vec3(0.0); float a = 0.0;
  float on = uOnC;
  // the core: a crisp white line and a narrow lavender glow (the card's #ffffff -> #c7a8ff)
  float cw = 0.018 + 0.003 * uN;
  cw *= 1.0 + 0.8 * uStroke;
  float core = exp(-pow(side / cw, 2.0) * 1.4) * ends * on;
  float glow = exp(-pow(side / (cw * 4.5), 2.0) * 1.2) * ends * on;
  float br = flick * stretch * (1.0 + 0.6 * uStroke);
  if (uKCand < 1.5) {
    c += vec3(1.6, 1.55, 1.7) * core * br + vec3(0.42, 0.30, 1.25) * glow * 0.6 * br;
    a += min(1.0, core * 0.9 + glow * 0.45);
    return vec4(c, clamp(a, 0.0, 0.9));
  }
  // candidate 2: the spindle of ionised haze round the core, widest mid-beam, its outline re-rolled on each beat
  float sb = floor(uT * 12.0);
  float prof = pow(clamp(sin(3.14159 * clamp(s, 0.0, 1.0)), 0.0, 1.0), 0.9);
  float wob = 0.8 + 0.4 * vnoise3(vec3(along * 1.3, sb * 3.1, 1.0));
  float w = uWmax * prof * wob + 0.03;
  float aftK = uAfterC > 0.0 ? pow(max(0.0, 1.0 - uAfterC * 2.0), 2.0) : 1.0;
  float env = exp(-pow(side / w, 4.0) * 1.5) * ends * max(on, aftK * step(1e-4, uAfterC) * 0.4);
  float v = veins(vec2(along * 2.4, across / w * 1.5), sb) + 0.35 * veins(vec2(along * 4.0, across / w * 2.6), sb + 50.0);
  vec3 haze = vec3(0.10, 0.05, 0.58) + vec3(0.75, 0.7, 1.5) * v * 0.85;
  c += haze * env;
  a += env * 0.9;
  // the rail: a white core in its own pale lavender glow, over the haze
  float cw2 = (0.038 + 0.005 * uN) * (1.0 + 0.8 * uStroke);
  float core2 = exp(-pow(side / cw2, 2.0) * 1.2) * ends * on, glow2 = exp(-pow(side / (cw2 * 2.6), 2.0)) * ends * on;
  c = c * (1.0 - glow2 * 0.6) + vec3(0.75, 0.62, 1.4) * glow2 * 0.7 * br;
  c = c * (1.0 - core2) + vec3(1.7, 1.65, 1.8) * core2 * br;
  a = max(a, max(core2 * 0.95, glow2 * 0.85));
  return vec4(c, clamp(a, 0.0, 0.9));
}`;

// ---- the bolts: Lightning's own (lightning.ts), as camera-facing pieces written on the CPU each frame -----------------

type V3 = [number, number, number];
const MAX_SEGS = 2400;
const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const add = (p: V3, q: V3, k = 1): V3 => [p[0] + q[0] * k, p[1] + q[1] * k, p[2] + q[2] * k];
const norm = (p: V3): V3 => { const l = Math.hypot(...p) || 1; return [p[0] / l, p[1] / l, p[2] / l]; };
const cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
/** Two unit directions across d: u level (on the floor's plane), v up-ish. */
const across = (d: V3): [V3, V3] => { const u = norm(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [1, 0, 0]); return [u, cross(d, u)]; };

/**
 * A bolt's channel from a to b (lightning.ts's channel()): `segs` straight pieces, each joint pushed sideways by its own
 * amount, most in the middle and none at the ends, so it runs forward with sharp kinks. `amp` is the largest push in u.
 * `flat` keeps the push mostly level (seen from above, sideways pushes read; up-down ones vanish).
 */
function channel(a: V3, b: V3, seed: number, segs: number, amp: number, flat = 0.5): V3[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const d: V3 = L > 1e-4 ? [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L] : [1, 0, 0];
  const [u, v] = across(d);
  const pts: V3[] = [a];
  for (let i = 1; i < segs; i++) {
    const h = seed * 5.17 + i * 13.1, s = (i + (hash(h + 2) - 0.5) * 0.5) / segs, env = Math.pow(Math.sin(Math.PI * s), 0.5);
    const o1 = (hash(h) - 0.5) * 2 * amp * env, o2 = (hash(h + 1) - 0.5) * 2 * amp * env * flat;
    pts.push([a[0] + (b[0] - a[0]) * s + u[0] * o1 + v[0] * o2, a[1] + (b[1] - a[1]) * s + u[1] * o1 + v[1] * o2, a[2] + (b[2] - a[2]) * s + u[2] * o1 + v[2] * o2]);
  }
  pts.push(b);
  return pts;
}

/** A bolt's brightness `a` s after it fired: full for `hold`, then an afterimage from `tail` dying over `decay`, gone at `life`. */
function fadeOf(a: number, life: number, hold: number, tail: number, decay: number): number {
  if (a < 0 || a >= life) return 0;
  if (a < hold) return 1;
  return tail * Math.exp(-(a - hold) / decay) * (1 - a / life);
}

/** The beat: bolt n fires at born(n) (jittered, some beats skipped). */
const bornOf = (n: number, rate: number, salt: number): number => (n + 0.8 * (hash(n * 1.31 + salt) - 0.5)) / rate;
const firesAt = (n: number, salt: number, gaps: number): boolean => hash(n * 2.17 + salt * 0.37 + 0.5) >= gaps;
/** The newest bolt fired at or before t (and before `end`, the release), or null. */
function latest(t: number, rate: number, salt: number, gaps: number, end: number, from = 0): { n: number; born: number } | null {
  for (let n = Math.floor(t * rate) + 1; n >= Math.floor(t * rate) - 8; n--) {
    const born = bornOf(n, rate, salt);
    if (born > t || born >= end || !firesAt(n, salt, gaps)) continue;
    if (born < from) return null;
    return { n, born };
  }
  return null;
}
/** Every bolt fired in (t - life, t], before `end`. */
function recent(t: number, rate: number, salt: number, gaps: number, life: number, end: number, from: number, draw: (n: number, born: number) => void): void {
  for (let n = Math.floor((t - life) * rate) - 1; n <= Math.floor(t * rate) + 1; n++) {
    const born = bornOf(n, rate, salt);
    if (born > t || born < from || born <= t - life || born >= end || !firesAt(n, salt, gaps)) continue;
    draw(n, born);
  }
}

const VERT = /* glsl */ `
in vec3 aA, aB; in vec2 aC, aS;
out float vAlong, vAcross, vLen, vHalf, vI, vViewZ, vHz;
out vec3 vWp;
void main() {
  vec3 d = aB - aA; float len = length(d); vec3 dir = len > 1e-5 ? d / len : vec3(1.0, 0.0, 0.0);
  // a negative width is haze (ionised air): its own soft band, no core
  vHz = aS.x < 0.0 ? 1.0 : 0.0;
  float half_ = abs(aS.x), H = vHz > 0.5 ? half_ : half_ * 4.8;
  float along = mix(-H, len + H, aC.x);
  vec3 p = aA + dir * along;
  vec3 side = cross(dir, normalize(cameraPosition - p)); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);
  vec4 mv = viewMatrix * vec4(p + side * aC.y * H, 1.0);
  vAlong = along; vAcross = aC.y * H; vLen = len; vHalf = half_; vI = aS.y; vViewZ = mv.z; vWp = p + side * aC.y * H;
  gl_Position = projectionMatrix * mv;
}`;

/** lightning.ts's bolt: a white core in a blue-violet glow that fades to nothing at the quad's edge; covering a touch so it holds on pale stone. */
const FRAG = /* glsl */ `
#include <packing>
uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear, uFar, uHazeT;
${HASH}
${NOISE}
in float vAlong, vAcross, vLen, vHalf, vI, vViewZ, vHz;
in vec3 vWp;
out vec4 fxColor;
void main() {
  if (vLen > 1e-4 && vAlong > vLen) discard;
  float o = vAlong < 0.0 ? -vAlong : max(vAlong - vLen, 0.0);
  float s = length(vec2(vAcross, o)) / vHalf;
  vec4 col;
  if (vHz > 0.5) {
    // the ionised air: Lightning's "tex 3" veins through a dim violet haze
    float m = max(0.0, 1.0 - s); m = m * m * (3.0 - 2.0 * m);
    float r = 1.0 - abs(2.0 * fbm3(vWp * 1.6 + vec3(0.0, uHazeT * 0.5, uHazeT * 0.2)) - 1.0);
    float vein = pow(r, 10.0);
    col = vec4((vec3(0.30, 0.16, 0.80) * 0.7 + vec3(0.8, 0.7, 1.4) * vein * 2.2) * m * vI, m * 0.6 * vI);
  } else {
    float core = exp(-s * s * 1.6), glow = max(0.0, (exp(-s * s * 0.0972) - 0.1065) / 0.8935);
    vec3 c = (vec3(2.0) * core + vec3(0.42, 0.30, 1.25) * glow * 0.8) * vI;
    col = vec4(c, min(1.0, core * 0.9 + glow * 0.5) * vI);
  }
  if (col.r + col.g + col.b < 0.004) discard;
  float scene = -perspectiveDepthToViewZ(texture(uDepth, gl_FragCoord.xy / uRes).r, uNear, uFar);
  fxColor = col * clamp((scene + vViewZ) / 0.2, 0.0, 1.0);
}`;

class Bolts {
  readonly mesh: THREE.Mesh;
  readonly hazeT = { value: 0 };
  private a = new Float32Array(MAX_SEGS * 12); private b = new Float32Array(MAX_SEGS * 12);
  private s = new Float32Array(MAX_SEGS * 8);
  private n = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), c = new Float32Array(MAX_SEGS * 8), idx = new Uint32Array(MAX_SEGS * 6);
    for (let i = 0; i < MAX_SEGS; i++) {
      c.set([0, -1, 1, -1, 1, 1, 0, 1], i * 8);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SEGS * 12), 3));
    g.setAttribute('aA', new THREE.BufferAttribute(this.a, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aB', new THREE.BufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aC', new THREE.BufferAttribute(c, 2));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = premulMaterial(new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...FX_U, uHazeT: this.hazeT }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.name = 'arcane.lightning.bolts';
  }
  begin(): void { this.n = 0; }
  seg(p: V3, q: V3, half: number, i: number): void {
    if (this.n >= MAX_SEGS || i <= 0.01) return;
    for (let k = 0; k < 4; k++) { const o = this.n * 4 + k; this.a.set(p, o * 3); this.b.set(q, o * 3); this.s[o * 2] = half; this.s[o * 2 + 1] = i; }
    this.n++;
  }
  line(pts: V3[], half: number, i: number): void { for (let k = 0; k < pts.length - 1; k++) this.seg(pts[k], pts[k + 1], half, i); }
  haze(pts: V3[], half: number, i: number): void { for (let k = 0; k < pts.length - 1; k++) this.seg(pts[k], pts[k + 1], -half, i); }
  dot(p: V3, half: number, i: number): void { this.seg(p, p, half, i); }
  end(): void {
    const g = this.mesh.geometry;
    for (const k of ['aA', 'aB', 'aS']) g.attributes[k].needsUpdate = true;
    g.setDrawRange(0, this.n * 6);
    this.mesh.visible = this.n > 0;
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** The body the hit's arcs crawl over (a goblin, about): its centre sits this far past the beam's end, radius, height. */
const BODY = { past: 0.47, r: 0.34, h: 1.1 };

class LightningParts implements BeamParts {
  readonly group = new THREE.Group();
  private B = new Bolts();
  private core: BeamStrip;
  private CU = { uT: { value: 0 }, uOnC: { value: 0 }, uAfterC: { value: 0 }, uN: { value: 1 }, uWmax: { value: 0.18 }, uStroke: { value: 0 } };
  private endAge = Infinity; private lastAge = 0;
  constructor(private ctx: BeamPartsCtx) {
    this.core = new BeamStrip({ look: CORE, uniforms: { ...K.u, ...this.CU } as Record<string, THREE.IUniform>, order: 4, soft: 0.15 });
    this.core.mesh.name = 'arcane.lightning.core';
    this.group.add(this.core.mesh, this.B.mesh);
  }

  update(f: BeamFrame): void {
    const B = this.B, t = f.age, n = f.n, len = f.len, cand = Math.round(K.k.uKCand.v);
    if (t < this.lastAge - 0.02) this.endAge = Infinity;
    this.lastAge = t;
    if (f.on < 1 && this.endAge === Infinity) this.endAge = t - (1 - f.on) * 0.14;
    if (f.on >= 1 && f.after <= 0) this.endAge = Infinity;
    const end = this.endAge;
    B.begin();
    B.hazeT.value = t;
    // the straight core's strip (candidates 1 and 2)
    const CU = this.CU;
    CU.uT.value = f.t; CU.uOnC.value = f.on * (f.grow >= 1 ? 1 : 0); CU.uAfterC.value = f.after; CU.uN.value = n; CU.uWmax.value = 0.18 + 0.015 * n;
    this.core.mesh.visible = cand > 0 && len > 0.05 && (f.on > 0 || f.after < 1);
    if (this.core.mesh.visible) this.core.set(f.a, f.b, 0.5, 0.15);
    if (len < 0.05) { B.end(); return; }

    const A: V3 = [f.a.x, f.a.y, f.a.z], E: V3 = [f.b.x, f.b.y, f.b.z];
    const d: V3 = norm([E[0] - A[0], E[1] - A[1], E[2] - A[2]]), [u, v] = across(d);
    const at = (s: number): V3 => add(A, d, s);
    const radial = (th: number): V3 => add(add([0, 0, 0], u, Math.cos(th)), v, Math.sin(th));
    const gy = f.groundY, seed0 = this.ctx.seed;
    const half = 0.032 + 0.008 * Math.min(n, 5);
    // the bolt's landing: on the body's near side (the beam's end is the edge of its collision circle)
    const land = (sd: number): V3 => (f.hit ? add(add(E, d, 0.1 + 0.08 * hash(sd + 41)), [0, 1, 0], (hash(sd + 42) - 0.6) * 0.35) : E);
    let stroke = 0;

    // ---- the launch: a stepped leader reaching out as the beam grows, then the return stroke (all three) -------------
    const full = f.grow > 1e-3 ? len / f.grow : len;
    if (f.grow < 1 && f.on > 0) {
      const Ef = add(A, d, full), pts = channel(A, Ef, seed0 + 3, Math.max(8, Math.round(full * 3.5)), 0.12);
      const keep = pts.filter((p) => Math.hypot(p[0] - A[0], p[2] - A[2]) <= len + 1e-3);
      B.line(keep, half * 0.9, 0.95);
      // the leader's tip: two short feelers forward
      const tip = keep[keep.length - 1];
      for (let c = 0; c < 2; c++) B.line(channel(tip, add(tip, norm(add(d, radial(hash(seed0 + c) * 6.28), 0.8)), 0.35), seed0 + 9 + c, 3, 0.08), half * 0.5, 0.7);
      B.dot(A, 0.2, 1.2);
    }
    const t1 = 0.1;   // the return stroke: when the beam has reached its target (LIFE.grow in arcane.ts)
    const rs = t - t1, strokeOn = f.grow >= 1 && rs >= 0 && rs < 0.3;
    if (strokeOn) {
      stroke = fadeOf(rs, 0.3, 0.07, 0.4, 0.06);
      const pts = channel(A, land(seed0 + 3), seed0 + 3, Math.max(8, Math.round(len * 3.5)), 0.12);
      B.line(pts, half * (rs < 0.07 ? 1.5 : 1), 1.2 * stroke);
      B.haze(pts, 0.16, 0.6 * Math.max(0, 1 - rs / 0.6));
      if (rs < 0.07) { B.dot(A, 0.24, 1.4); if (f.hit) B.dot(land(seed0 + 3), 0.22, 1.4); }
      // the stroke's own forks off its middle
      for (let j = 0; j < 3; j++) {
        const h = seed0 + 60 + j * 7, p = pts[1 + Math.floor(hash(h) * (pts.length - 2))];
        const side = hash(h + 1) < 0.5 ? -1 : 1, dir = norm(add(d, u, side * (0.6 + 0.8 * hash(h + 2))));
        B.line(channel(p, add(add(p, dir, 0.5 + 0.5 * hash(h + 3)), [0, -1, 0], 0.15), h, 3, 0.1), half * 0.45, 0.7 * stroke);
      }
    }
    CU.uStroke.value = rs >= 0 && rs < 0.07 ? 1 : 0;
    const hold = f.grow >= 1 ? t1 + 0.12 : Infinity;   // the regular strikes start after the return stroke

    // ---- the held beam --------------------------------------------------------------------------------------------
    if (cand === 0) this.arc(f, A, E, d, u, radial, half, hold, end, land);
    else if (cand === 1) this.strikes(f, A, d, u, radial, half, hold, end, at);
    else this.sheath(f, A, d, u, v, radial, half, hold, end, at, land);

    // ---- the staff: a white point and short arcs crackling off the tip -----------------------------------------------
    if (f.on > 0 && t < end) {
      B.dot(A, 0.09 + 0.02 * hash(Math.floor(t * 20)), 0.9 * f.on);
      for (let j = 0; j < 2; j++) {
        const L = latest(t, 9, 21 + j, 0.15, end, 0);
        if (!L) continue;
        const sd = L.n * 13 + j * 101, k = fadeOf(t - L.born, 0.15, 0.04, 0.4, 0.05);
        const dir = norm(add(d, radial(hash(sd + 1) * 6.2832), 0.5 + 0.6 * hash(sd + 2)));
        B.line(channel(A, add(A, dir, 0.16 + 0.18 * hash(sd + 4)), sd, 3, 0.05), half * 0.5, k * f.on);
      }
    }

    // ---- the hit: arcs crawling over the body and down to the floor, in a small pocket of charged air -------------------
    if (f.hit && f.hitOn > 0) {
      const ho = f.hitOn, C: V3 = [E[0] + d[0] * BODY.past, gy, E[2] + d[2] * BODY.past];
      const base = Math.atan2(-d[2], -d[0]);
      const onBody = (th: number, y: number, out = 1): V3 => [C[0] + Math.cos(th) * BODY.r * out, gy + y, C[2] + Math.sin(th) * BODY.r * out];
      for (let j = 0; j < 4 + Math.min(n, 4); j++) {
        const L = latest(t, 6, 31 + j * 3, 0.1, end, 0);
        if (!L) continue;
        const sd = L.n * 17 + j * 113, k = fadeOf(t - L.born, 0.35, 0.05, 0.5, 0.12);
        const th = base + (hash(sd + 1) - 0.5) * 3.4, p = onBody(th, BODY.h * (0.3 + 0.6 * hash(sd + 2)), 1.05);
        const floor = j % 3 === 2;
        const q = floor ? onBody(th + (hash(sd + 3) - 0.5) * 1.2, 0.02, 1.6 + 0.6 * hash(sd + 4)) : onBody(th + (hash(sd + 3) - 0.5) * 2.6, BODY.h * (0.2 + 0.7 * hash(sd + 5)), 1.05);
        const pts = channel(j % 4 === 0 ? land(sd) : p, q, sd, 5, 0.09, 1);
        B.line(pts, 0.02, 0.9 * k * ho);
        if (k >= 1) B.dot(q, 0.04, 1.1 * ho);
      }
      B.dot([C[0], gy + BODY.h * 0.55, C[2]], -0.55, 0.3 * ho);
      if (f.lights && stroke + (t % 0.25 < 0.05 ? 1 : 0) > 0) f.lights.add(E[0], E[1], E[2], 0xc8b8ff, 3 * ho, 4);
    }
    B.end();
  }

  /** Candidate 0: the approved Arc's bolt from the staff to the target, one at a time, a few distinct forks each. */
  private arc(f: BeamFrame, A: V3, _E: V3, d: V3, u: V3, _radial: (th: number) => V3, half: number, from: number, end: number, land: (sd: number) => V3): void {
    const B = this.B, t = f.age, len = f.len, rate = 6.5;
    const path = (n: number): V3[] => { const sd = n * 7.31 + 500; return channel(A, land(sd), sd, Math.max(7, Math.round(len * 2.6)), 0.22 + 0.02 * f.n); };
    // the haze every recent bolt left along its own path
    recent(t, rate, 1, 0.05, 0.6, end, from, (n, born) => { B.haze(path(n), 0.1, 0.4 * (1 - (t - born) / 0.6)); });
    const L = latest(t, rate, 1, 0.05, end, from);
    if (!L) return;
    const k = fadeOf(t - L.born, 0.6, 0.07, 0.55, 0.18), sd = L.n * 7.31 + 500, pts = path(L.n);
    B.line(pts, half * (t - L.born < 0.07 ? 1.4 : 1.15), 1.1 * k);
    // a few distinct forks, ending in the air
    const forks = 1 + (hash(sd + 1) < 0.6 ? 1 : 0) + (hash(sd + 2) < 0.25 ? 1 : 0);
    for (let j = 0; j < forks; j++) {
      const h = sd + 20 + j * 9, p = pts[1 + Math.floor((0.2 + 0.7 * hash(h)) * (pts.length - 2))];
      const side = hash(h + 1) < 0.5 ? -1 : 1, fl = 0.4 + 0.5 * hash(h + 2);
      const dir = norm(add(add(d, u, side * (0.5 + 0.9 * hash(h + 3))), [0, -1, 0], 0.25 * hash(h + 4)));
      const fp = channel(p, add(p, dir, fl), h, 3 + Math.floor(hash(h + 5) * 2), 0.12 * fl, 1);
      for (let m = 0; m < fp.length - 1; m++) B.seg(fp[m], fp[m + 1], half * 0.5 * (1 - m / fp.length) + 0.006, 0.65 * k);
    }
    if (k >= 1 && f.lights) f.lights.add((A[0] + pts[pts.length - 1][0]) / 2, A[1], (A[2] + pts[pts.length - 1][2]) / 2, 0x9078ff, 2.5, 4);
  }

  /** Candidate 1: discrete bolts striking along stretches of the straight channel, each its own shape, fading. */
  private strikes(f: BeamFrame, _A: V3, d: V3, u: V3, _radial: (th: number) => V3, half: number, from: number, end: number, at: (s: number) => V3): void {
    const B = this.B, t = f.age, len = f.len;
    for (let j = 0; j < 3; j++) {
      const main = j === 0;
      recent(t, main ? 5 : 3.5, 11 + j * 5, 0.1, 0.4, end, from, (n, born) => {
        const sd = n * 9.7 + j * 333, k = fadeOf(t - born, 0.4, 0.05, 0.45, 0.1);
        const l = Math.min(len, main ? 1.4 + 1.4 * hash(sd) : 0.6 + 0.9 * hash(sd)), s0 = hash(sd + 1) * Math.max(0, len - l);
        const pts = channel(at(s0), at(s0 + l), sd, Math.max(4, Math.round(l * 4)), main ? 0.2 : 0.13);
        B.line(pts, half * (main ? 1.3 : 0.75), (main ? 1.2 : 0.8) * k);
        B.haze(pts, 0.13, 0.5 * Math.max(0, 1 - (t - born) / 0.5));
        if (hash(sd + 3) < 0.5) {
          const p = pts[1 + Math.floor(hash(sd + 4) * (pts.length - 2))], side = hash(sd + 5) < 0.5 ? -1 : 1;
          B.line(channel(p, add(p, norm(add(d, u, side * (0.7 + 0.7 * hash(sd + 6)))), 0.3 + 0.4 * hash(sd + 7)), sd + 8, 3, 0.06, 1), half * 0.4, 0.6 * k);
        }
      });
    }
  }

  /** Candidate 2: filaments running lengthwise through the sheath (still frames, re-struck), and a fork or two leaving it. */
  private sheath(f: BeamFrame, A: V3, d: V3, u: V3, v: V3, _radial: (th: number) => V3, half: number, from: number, end: number, at: (s: number) => V3, land: (sd: number) => V3): void {
    const B = this.B, t = f.age, len = f.len, W = this.CU.uWmax.value;
    const prof = (s: number): number => Math.pow(Math.max(0, Math.sin(Math.PI * s)), 0.9);
    // filaments: each slot fires a new one ~7 a second; it runs most of the beam's length at its own offset inside the sheath
    for (let j = 0; j < 4; j++) {
      const L = latest(t, 7, 61 + j * 7, 0.05, end, from);
      if (!L) continue;
      const sd = L.n * 11.3 + j * 211, k = fadeOf(t - L.born, 0.35, 0.05, 0.5, 0.1);
      const s0 = 0.03 + 0.15 * hash(sd), s1 = 0.82 + 0.16 * hash(sd + 1), side = (j % 2 === 0 ? 1 : -1) * (0.35 + 0.6 * hash(sd + 2));
      const up = (hash(sd + 3) - 0.5) * 0.6, segs = Math.max(8, Math.round(len * 5));
      const pts: V3[] = [];
      for (let i = 0; i <= segs; i++) {
        const s = s0 + (s1 - s0) * (i / segs), w = W * prof(s), h = sd * 3.1 + i * 7.7, mid = i > 0 && i < segs;
        const off = side * w * (mid ? 0.75 + 0.5 * hash(h) : 0.1), lift = up * w * (mid ? 1 : 0);
        pts.push(add(add(at(s * len), u, off), v, lift));
      }
      pts[0] = at(s0 * len); pts[pts.length - 1] = j === 0 ? land(sd) : at(s1 * len);
      B.line(pts, half * 0.42, 0.95 * k);
    }
    // a distinct fork or two leaving the sheath and ending in the air
    for (let j = 0; j < 2; j++) {
      const L = latest(t, 5, 81 + j * 5, 0.2, end, from);
      if (!L) continue;
      const sd = L.n * 5.3 + j * 97, k = fadeOf(t - L.born, 0.4, 0.06, 0.5, 0.12);
      const s = 0.25 + 0.6 * hash(sd), side = (j === 0 ? 1 : -1), p = at(s * len);
      const dir = norm(add(add(d, u, side * (0.8 + 0.8 * hash(sd + 1))), [0, -1, 0], 0.3 * hash(sd + 2)));
      const fp = channel(p, add(p, dir, 0.6 + 0.4 * hash(sd + 3)), sd, 4, 0.1, 1);
      for (let m = 0; m < fp.length - 1; m++) B.seg(fp[m], fp[m + 1], half * 0.6 * (1 - m / fp.length) + 0.006, 1.0 * k);
      // a twig off it
      if (fp.length > 3) { const q = fp[2]; B.line(channel(q, add(q, norm(add(dir, u, -side * 0.8)), 0.25), sd + 5, 2, 0.05, 1), half * 0.3, 0.7 * k); }
    }
    void A;
  }

  dispose(): void { this.B.dispose(); this.core.dispose(); }
}

export const LIGHTNING_BEAM: BeamLookDef = {
  name: 'lightning',
  built: true,
  // Lightning's card: white cores in a pale lavender glow, a deeper violet for charged air; sparks fall fast and die quick
  pal: {
    spH: [1.4, 1.35, 1.5], spC: [0.35, 0.22, 0.7],
    fl: [[0.1, 0.06, 0.3], [0.55, 0.42, 0.85], [1.0, 0.95, 1.2], [1.4, 1.4, 1.5], [0.4, 0.3, 0.75]],
    floor: [0, 0, 0], star: 0, grav: 4, shedLife: 0.22, shedK: 0.6, light: [0xd0c4ff, 0xb8a8ff], launch: 0.8,
  },
  line: LINE,
  parts: (ctx) => new LightningParts(ctx),
};
