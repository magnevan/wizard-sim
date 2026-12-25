/**
 * What hangs in the Cold source: a snowstorm that winds itself into a star of ice. Loose snow with weight, blown about by a wind
 * that never repeats, draws in to a knot; the star grows out of the knot arm by arm, only where flakes land; it turns, puts out
 * needles and glints; a crack runs through it, its pieces start apart, and the wind that built it takes them back and wears them
 * down, flake by flake, into the snow they were. No two stars are the same, and none comes out bare.
 *
 * Running wild it follows the store's gusts: it cracks as one is about to come and bursts as it goes out. Calm, it hangs whole.
 *
 * Mist, ice, snow and glints are all quads of one draw, so there is one shader. Lengths in here are in the star's own measure,
 * SIZE u to one, y up. The sim reads none of it. why: design/2026-12-25-five-sources-in-motion, code/2026-12-25-snow-in-one-draw
 */
import * as THREE from 'three';
import { workAdd } from '@wizard-sim/sim';
import { rng } from '../world/foliage';
import { PITCH } from './camera3d';
import { TAU, clamp, noisePicture, smooth, swirl, swirlAt, swirlTo, wander } from './source-kit';

/** u to one of the star's own measure, before the source's own size. */
export const SIZE = 11.5;
/** Flakes, how many of them build a star, puffs of mist, the most pieces a star has, the cold it breathes out, and glints. */
const FLAKES = 2200, BUILD = 1300, PUFFS = 44, PIECES = 420, BREATHS = 28, GLINTS = 64;
/** Where each sort begins in the draw, which is painted in order. */
const AT = { puff: 0, back: PUFFS, ice: PUFFS + PIECES, breath: PUFFS + PIECES * 2, snow: PUFFS + PIECES * 2 + BREATHS, glint: PUFFS + PIECES * 2 + BREATHS + FLAKES } as const, ALL = AT.glint + GLINTS;
const KIND = { snow: 0, ice: 1, back: 2, glint: 3, mist: 4 } as const;
/** How far under the star the floor lies. */
const FLOOR = -0.17;
/** s: the storm after a burst before it draws in, the drawing in, and how long a star takes to grow between two gusts at most. */
const BLOWS = 1.1, DRAWS = 0.6, GROWS = 1.8;

const rnd = rng(23), some = (a: number, b: number): number => a + rnd() * (b - a), mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const gauss = (): number => { let u = 0; for (let i = 0; i < 5; i++) u += rnd(); return (u - 2.5) * 1.55; };
type P3 = [number, number, number];

/** One piece of a star: a straight bar from a to b in its plane. `from`: how far along the star it begins; `arm`; `late`: a needle put out while it hangs. */
interface Bar { ax: number; ay: number; bx: number; by: number; w: number; from: number; long: number; arm: number; late: boolean }
/** The habits a star can have, and how many side branches and how thick a bar each has. */
const HABITS = { fern: { n: [7, 11], w: [0.0034, 0.005] }, star: { n: [3, 6], w: [0.0066, 0.0088] }, plate: { n: [4, 7], w: [0.0046, 0.006] }, needle: { n: [4, 8], w: [0.003, 0.0042] }, lace: { n: [5, 8], w: [0.0034, 0.005] } } as const;
const NAMES = ['fern', 'star', 'plate', 'fern', 'needle', 'lace'] as const;

function sketch(): { bars: Bar[]; reach: number; full: number } {
  const bars: Bar[] = [], habit = NAMES[Math.floor(rnd() * 6)], H = HABITS[habit], arms = habit === 'needle' && rnd() < 0.6 ? 12 : 6, L = some(0.108, 0.134), fat = some(H.w[0], H.w[1]);
  let arm = 0;
  const add = (ax: number, ay: number, bx: number, by: number, w: number, from: number, late = false): void => { bars.push({ ax, ay, bx, by, w, from, long: Math.hypot(bx - ax, by - ay), arm, late }); };
  // the branches every arm has: how far out, how long, how many twigs, how thick
  const n = Math.round(some(H.n[0], H.n[1])), wave = some(0, TAU), waves = some(1.4, 3.6), peak = some(0.2, 0.7), amp = habit === 'star' ? 0.4 : habit === 'needle' ? some(0.2, 0.3) : some(0.38, 0.56);
  const branches = Array.from({ length: n }, (_, i) => {
    const x = mix(0.2, 0.93, (i + some(-0.18, 0.18) + 0.3) / n);
    return { x, long: Math.max(0.05, amp * Math.exp(-(((x - peak) / 0.42) ** 2)) * (0.62 + 0.38 * Math.sin(wave + x * waves * 6))), twigs: habit === 'fern' || habit === 'lace' ? Math.round(some(0, 3.4)) : 0, w: some(0.55, 0.8) };
  });
  const core = some(0.12, 0.27), rings = habit === 'plate' ? 2 : rnd() < 0.6 ? 1 : 0;
  for (let a = 0; a < 6; a++) {
    arm = (a * arms) / 6;
    const t0 = (a / 6) * TAU, t1 = ((a + 1) / 6) * TAU;
    for (let r = 0; r <= rings; r++) { const q = L * core * (1 + r * 0.85); add(Math.cos(t0) * q, Math.sin(t0) * q, Math.cos(t1) * q, Math.sin(t1) * q, fat * (r ? 0.7 : 1), q); }
  }
  for (let a = 0; a < arms; a++) {
    arm = a;
    const small = arms === 12 && a % 2 === 1, th = (a / arms) * TAU, c = Math.cos(th), s = Math.sin(th), long = L * (small ? 0.62 : 1) * some(0.95, 1.03) * (rnd() < 0.05 ? 0.72 : 1);
    for (let i = 0; i < 6; i++) { const p = (long * i) / 6, q = (long * (i + 1)) / 6; add(c * p, s * p, c * q, s * q, fat * (1.05 - 0.1 * i), p); }
    if (small) continue;
    for (const b of branches) for (const side of [-1, 1]) {
      if (rnd() < 0.025) continue;
      const x = long * b.x, l = long * b.long * some(0.92, 1.06), an = th + (side * TAU) / 6, ca = Math.cos(an), sa = Math.sin(an), X = c * x, Y = s * x;
      for (let k = 0; k < 2; k++) add(X + (ca * l * k) / 2, Y + (sa * l * k) / 2, X + (ca * l * (k + 1)) / 2, Y + (sa * l * (k + 1)) / 2, fat * b.w * (1 - 0.35 * k), x + (l * k) / 2);
      for (let k = 0; k < b.twigs; k++) { const y = l * (0.35 + 0.22 * k), m = l * 0.34 * (1 - 0.2 * k); add(X + ca * y, Y + sa * y, X + ca * y + c * m, Y + sa * y + s * m, fat * 0.42, x + y, rnd() < 0.6); }
    }
    if (habit === 'plate' || (habit === 'lace' && rnd() < 0.5)) { const q = long * some(0.9, 0.94), w = long * 0.085; for (const side of [-1, 1]) add(c * q, s * q, c * q + Math.cos(th + (side * TAU) / 6) * w, s * q + Math.sin(th + (side * TAU) / 6) * w, fat * 1.3, q); }
  }
  // (pieces are taken out at random when there are too many, never the middle's)
  while (bars.length > PIECES) bars.splice(Math.floor(some(60, bars.length)), 1);
  let reach = 0, full = 0;
  for (const b of bars) { reach = Math.max(reach, b.from + b.long); if (!b.late) full += b.long * b.w; }
  return { bars, reach, full: full / (reach * reach) };
}
/** A new star's plan; too bare a one is thrown back. */
export function starPlan(): { bars: Bar[]; reach: number; full: number } { for (let i = 0; ; i++) { const s = sketch(); if (s.full >= 0.36 || i > 40) return s; } }

/** A piece in the air: its ends now, when it is grown, how worn it is (0 to 1), and how fast it goes. */
interface Piece extends Bar { A: P3; B: P3; born: number; done: number; worn: number; lasts: number; crack: number; on: boolean; gone: boolean; seed: number; key: number; v: P3; n1: THREE.Vector3; n2: THREE.Vector3 }
/** A lump of pieces blown off together, turning about its middle. */
interface Lump { p: P3; v: P3; out: number; high: number; axis: THREE.Vector3; spin: number; age: number; split: number; parts: { s: Piece; wears: number; a: THREE.Vector3; b: THREE.Vector3 }[] }
interface Star { pieces: Piece[]; reach: number; age: number; grows: number; turn: number; pace: number; tipX: number; tipY: number; lumps: Lump[] | null }
/** A flake: free, on its way to a piece (1), or part of it (2). */
interface Flake { p: P3; v: P3; out: number; high: number; w: number; quick: number; doing: 0 | 1 | 2; to: Piece | null; f: number; lands: number; flies: number; p0: P3 | null; v0: P3; waits: number; now: boolean; hot: number }

const shader = (): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uN: { value: noisePicture() }, uWarm: { value: 0 } }, side: THREE.DoubleSide,
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `attribute vec3 aA, aB, aW; attribute vec4 aC; varying vec2 q; varying vec4 c; varying float asp, seed, kind;
    void main() {
      if (aW.x <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec4 A = modelViewMatrix * vec4(aA, 1.0), B = modelViewMatrix * vec4(aB, 1.0); vec2 d = B.xy - A.xy; float l = length(d), w = aW.x * length(modelMatrix[0].xyz);
      d = l > 1e-5 ? d / l : vec2(1.0, 0.0); vec3 p = mix(A.xyz, B.xyz, position.x); p.xy += d * w * (position.x * 2.0 - 1.0) + vec2(-d.y, d.x) * w * position.y;
      q = position.xy; c = aC; seed = aW.y; kind = aW.z; asp = (l + 2.0 * w) / (2.0 * w); gl_Position = projectionMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: `uniform float uT, uWarm; uniform sampler2D uN; varying vec2 q; varying vec4 c; varying float asp, seed, kind;
    float n(vec2 p) { return textureLod(uN, p / 64.0, 0.0).r; }
    float cloud(vec2 p) { return 0.55 * n(p) + 0.29 * n(p * 2.1 + 7.3) + 0.16 * n(p * 4.3 + 3.1); }
    vec4 icy(vec3 k, float a) { k = mix(k, k * vec3(1.35, 0.72, 0.4), uWarm); return vec4(k * k * 1.15 * a, a); }
    void main() {
      float along = (q.x * 2.0 - 1.0) * asp;
      if (kind < 0.5) {   // a flake, drawn out along its way
        float d = length(vec2(max(abs(along) - asp + 1.0, 0.0), q.y)); if (d > 1.0) discard;
        float g = 1.0 - d * d, a = c.a * g * g; gl_FragColor = icy(c.rgb, a); gl_FragColor.a *= 0.85; return;
      }
      if (kind < 2.5) {   // a bar of ice: two faces that take the light apart, frost at its edges, and a darker one behind it
        float e = abs(q.y), x = q.x * asp, tip = min(q.x, 1.0 - q.x) * asp * 2.0, w = min(1.0, tip * 0.9 + 0.1);
        if (e > w) discard; e /= w;
        if (kind > 1.5) { gl_FragColor = icy(mix(vec3(0.03, 0.16, 0.42), vec3(0.12, 0.38, 0.74), c.r), c.a * 0.75); return; }
        float lit = mix(c.r, c.g, smoothstep(-0.06, 0.06, q.y)), grain = n(vec2(x * 1.3 + seed * 7.0, q.y * 1.5 + seed));
        vec3 k = mix(vec3(0.05, 0.27, 0.66), vec3(0.52, 0.8, 1.0), clamp(lit * 0.72 + grain * 0.22, 0.0, 1.0)) + vec3(1.0, 0.99, 0.95) * pow(max(lit - 0.62, 0.0), 2.0) * 4.5;
        k = mix(k, vec3(0.93, 1.0, 1.0), smoothstep(0.8, 0.98, e) * 0.5 + smoothstep(0.1, 0.0, e) * 0.35) + vec3(0.62, 0.88, 1.0) * c.b;
        gl_FragColor = icy(min(k, vec3(1.7)), c.a * (0.8 + 0.2 * min(lit, 1.0))); return;
      }
      vec2 o = vec2(q.x * 2.0 - 1.0, q.y); float d = length(o); if (d > 1.0) discard;
      if (kind < 3.5) {   // a glint
        float r = max(0.0, 1.0 - abs(o.x) * 9.0) * (1.0 - abs(o.y)) + max(0.0, 1.0 - abs(o.y) * 9.0) * (1.0 - abs(o.x)) + exp(-d * d * 22.0);
        gl_FragColor = icy(vec3(1.0, 1.05, 1.1), r * c.a); gl_FragColor.a *= 0.3; return;
      }
      float s = sin(seed), co = cos(seed); o = mat2(co, s, -s, co) * o;   // mist
      float m = cloud(o * 1.7 + vec2(c.r * 60.0, uT * 0.35 + c.g * 30.0)) * 1.2 + n(o * 5.0 + vec2(-uT * 0.5, c.r * 90.0)) * 0.3;
      gl_FragColor = icy(mix(vec3(0.42, 0.68, 0.94), vec3(0.84, 0.95, 1.0), clamp(m * 0.8, 0.0, 1.0)), c.a * smoothstep(1.0, 0.15, d) * smoothstep(0.55, 1.15, m + 0.25 * (1.0 - d)));
    }`,
});

const EYE = new THREE.Vector3(0, Math.sin(PITCH), Math.cos(PITCH)), SUN = new THREE.Vector3(-0.42, 0.62 * EYE.z + 0.66 * EYE.y, 0.66 * EYE.z - 0.62 * EYE.y).normalize();
const HALF = EYE.clone().add(SUN).normalize(), HALF2 = new THREE.Vector3(0.55, 0.2, 0.8).add(EYE).normalize();
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), EU = new THREE.Euler();
const AXIS_Z = new THREE.Vector3(0, 0, 1);

export class SnowStar {
  /** In the effects' scene, its middle where the source hangs; its scale is the source's size. */
  readonly mesh: THREE.Mesh;
  /** How bright the star is, 0 to over 1: for the light it throws on what stands round it. */
  glow = 0;
  private readonly a = new Float32Array(ALL * 3); private readonly b = new Float32Array(ALL * 3); private readonly c = new Float32Array(ALL * 4); private readonly w = new Float32Array(ALL * 3);
  private readonly mat = shader();
  private readonly geo = new THREE.InstancedBufferGeometry();
  private readonly flakes: Flake[] = Array.from({ length: FLAKES }, () => {
    const a = some(0, TAU), r = some(0.03, 0.14);
    return { p: [Math.cos(a) * r, some(-0.07, 0.07), Math.sin(a) * r], v: [0, 0, 0], out: 0.025 + 0.12 * Math.sqrt(rnd()), high: gauss() * 0.045, w: rnd() < 0.05 ? some(0.0026, 0.0042) : some(0.0008, 0.0021), quick: some(1.6, 4.2), doing: 0, to: null, f: 0, lands: 0, flies: 1, p0: null, v0: [0, 0, 0], waits: 0, now: false, hot: 0 };
  });
  private readonly puffs = Array.from({ length: PUFFS }, () => { const a = some(0, TAU), out = some(0.03, 0.12); return { p: [Math.cos(a) * out, some(-0.05, 0.05), Math.sin(a) * out] as P3, v: [0, 0, 0] as P3, out, high: gauss() * 0.035, w: some(0.065, 0.125), a: rnd(), b: rnd(), age: some(0, 4), life: some(3, 7), pop: false }; });
  private readonly breaths = Array.from({ length: BREATHS }, () => ({ p: [0, 0, 0] as P3, v: [0, 0, 0] as P3, w: 0, a: 0, b: 0, age: 1, life: 0 }));
  private readonly glints = Array.from({ length: GLINTS }, () => ({ p: [0, 0, 0] as P3, v: null as P3 | null, w: 0, age: 1, life: 0 }));
  /** The waves of light that run out through it: how far, how fast, how strong. */
  private pulses: { r: number; v: number; k: number }[] = [];
  private star: Star | null = null;
  /** The next star's plan, drawn up while nothing else is due. */
  private next: ReturnType<typeof starPlan> | null = null;
  private phase: 'storm' | 'draw' | 'grow' | 'still' | 'crack' | 'burst' = 'storm';
  private clock = 0; private last = -1; private gust = 1; private tight = 1; private spin = 1; private spins = 1; private axis = some(0, 99); private feed = 0; private due = 0;
  /** What a new star or a burst leaves for the next frames, one piece each, so that no one frame has it all to do. */
  private later: (() => void)[] = [];
  private readonly off: P3 = [0, 0, 0]; private from: P3 = [0, 0, 0]; private cracks = 0.7;
  /** The wind's middle and lean this tick. */
  private lean = { ax: 0, az: 0, x: 0, y: 0, z: 0 };

  constructor() {
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]); this.geo.instanceCount = ALL;
    for (const [k, of, n] of [['aA', this.a, 3], ['aB', this.b, 3], ['aC', this.c, 4], ['aW', this.w, 3]] as const) this.geo.setAttribute(k, new THREE.InstancedBufferAttribute(of, n).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
  }

  /**
   * `gust`: s until the store's next gust, or under 0 when none will come; `blew`: did one go out just now; `warm`: how much it
   * glows of the Fire it took, 0 to 1; t: s.
   */
  sync(gust: number, blew: boolean, warm: number, t: number): void {
    const dt = this.last < 0 || t < this.last ? 1 / 60 : Math.min(0.05, t - this.last);
    this.last = t; this.mesh.visible = true;
    this.mat.uniforms.uT.value = t % 3600; this.mat.uniforms.uWarm.value = warm;
    if (dt > 0) { this.step(dt, t, gust, blew); this.fill(t); }
  }
  hide(): void { this.mesh.visible = false; this.last = -1; }

  private go(phase: SnowStar['phase']): void { this.phase = phase; this.clock = 0; }

  /** A flake that is part of a piece is in the air again, where the piece is now. */
  private loose(p: Flake, s: Piece): void { for (let j = 0; j < 3; j++) { p.p[j] = mix(s.A[j], s.B[j], p.f); p.v[j] = s.v[j]; } }
  /** What it does next: by the store's gusts while they come, and by its own slow clock when they don't. */
  private phases(t: number, gust: number, blew: boolean): void {
    const c = this.clock, wild = gust >= 0;
    if (blew && this.star && !this.star.lumps) { this.shatter(); this.go('burst'); return; }
    if (this.phase === 'storm') { if (!this.next) this.next = starPlan(); else if (c > (wild ? 0.05 : 1)) this.go('draw'); }
    else if (this.phase === 'draw') { if (c > DRAWS && (!wild || gust > 1.6)) { this.begin(t, wild ? Math.min(GROWS, Math.max(0.9, gust - 1.6)) : some(2.4, 3.2)); this.go('grow'); } }
    else if (this.phase === 'grow') {
      if (c > this.star!.grows * 1.17 + 0.3 || (wild && gust < 1)) {
        this.go('still'); this.pulses.push({ r: 0, v: 0.34, k: 1.5 }); this.glow = 1.5;
        for (const s of this.star!.pieces) if (s.from + s.long > this.star!.reach * 0.9) this.flash(s.B, some(0.008, 0.017));
      }
    } else if (this.phase === 'still') { if (wild && gust < 1) { this.crack(gust); this.go('crack'); } }
    else if (this.phase === 'crack') { if (!wild) { this.go('still'); for (const s of this.star!.pieces) s.crack = 9; } }
    else if (c > BLOWS) { if (!this.next) this.next = starPlan(); if (!this.star || !this.star.lumps?.length || c > BLOWS + 0.6) { this.star = null; for (const p of this.flakes) { if (p.doing === 2 && p.to) this.loose(p, p.to); p.to = null; p.doing = 0; } this.go('draw'); } }
  }

  private flash(p: P3, w: number, v: P3 | null = null): void {
    const g = this.glints.find((x) => x.age >= x.life);
    if (g) { g.p = [p[0], p[1], p[2]]; g.v = v; g.age = 0; g.life = v ? some(0.35, 0.9) : some(0.16, 0.5); g.w = w; }
  }
  /** A place on the star, turned as it hangs now. */
  private hung(x: number, y: number, o: P3): void { V.set(x, y, 0).applyQuaternion(Q); o[0] = V.x + this.off[0]; o[1] = V.y + this.off[1]; o[2] = V.z + this.off[2]; }
  private turn(t: number, dt: number): void {
    const s = this.star!, e = smooth(0, 2.5, s.age);
    s.turn += s.pace * (0.35 + 0.65 * e) * dt;
    EU.set(-0.7 + s.tipX + 0.3 * wander(40, t * 0.35), s.tipY + 0.42 * wander(41, t * 0.31), 0);
    Q.setFromEuler(EU).multiply(Q1.setFromAxisAngle(AXIS_Z, s.turn));
    this.off[1] = 0.006 * wander(42, t * 0.5); this.off[0] = 0.005 * wander(43, t * 0.4);
  }

  /** A star begins: when each piece grows (in spurts, no two arms in step), and which flakes fly to it. */
  private begin(t: number, grows: number): void {
    const plan = this.next ?? starPlan(), reach = plan.reach, wave = some(0, TAU), lag = Array.from({ length: 12 }, () => some(-0.16, 0.16)), cut = Array.from({ length: 12 }, () => [some(0.26, 0.42), some(0.58, 0.82)]);
    this.next = null;
    const when = (d: number, a: number): number => { const x = clamp(d / reach); return 0.3 + grows * clamp(x ** 0.92 + 0.055 * Math.sin(x * 15 + wave) * Math.min(1, x * 5)) * (1 + lag[a] * x); };
    let total = 0;
    const sum: number[] = [], main: Piece[] = [];
    const pieces = plan.bars.map((b): Piece => {
      const l = b.long || 1, px = -(b.by - b.ay) / l, py = (b.bx - b.ax) / l, x = (b.from + b.long / 2) / reach, ct = cut[b.arm], born = b.late ? grows + 0.5 + some(0, 4) : when(b.from, b.arm);
      const s: Piece = {
        ...b, A: [0, 0, 0], B: [0, 0, 0], v: [0, 0, 0], born, done: b.late ? born + some(0.25, 0.8) : Math.max(born + 0.05, when(b.from + b.long, b.arm)), worn: 0, lasts: some(0.45, 1.1) + b.long * 12, crack: 9, on: false, gone: false, seed: some(1, 99),
        key: x < ct[0] ? 100 + Math.floor(b.arm / 2) : b.arm * 3 + (x < ct[1] ? 0 : 1),   // (the lump it breaks off with)
        n1: new THREE.Vector3(-px * 0.55, -py * 0.55, 0.8 + some(-0.12, 0.12)).normalize(), n2: new THREE.Vector3(px * 0.55, py * 0.55, 0.8 + some(-0.12, 0.12)).normalize(),
      };
      if (!s.late) { total += s.long * (0.5 + s.w * 90); sum.push(total); main.push(s); }
      return s;
    });
    this.star = { pieces, reach, age: 0, grows, turn: some(0, TAU), pace: (rnd() < 0.5 ? -1 : 1) * some(0.1, 0.26), tipX: some(-0.25, 0.25), tipY: some(-0.3, 0.3), lumps: null };
    this.pulses = [];
    this.turn(t, 0);
    // each flake goes to a place on its own side; the ones that start later keep flying in the wind until then
    let near: { p: Flake; d: number; a: number }[] = [], goals: { s: Piece; f: number; a: number }[] = [];
    this.later = [() => { near = this.flakes.map((p) => ({ p, d: Math.hypot(...p.p), a: Math.atan2(p.p[1] + p.p[2] * 0.5, p.p[0]) })).sort((x, y) => x.d - y.d).slice(0, BUILD).sort((x, y) => x.a - y.a); }, () => {
    const o: P3 = [0, 0, 0]; let k = 0;
    goals = near.map((_, i) => {
      const x = ((i + rnd()) / near.length) * total;
      while (k < sum.length - 1 && sum[k] < x) k++;
      while (k > 0 && sum[k - 1] >= x) k--;
      const s = main[k], f = rnd();
      this.hung(mix(s.ax, s.bx, f), mix(s.ay, s.by, f), o);
      return { s, f, a: Math.atan2(o[1] + o[2] * 0.5, o[0]) };
    }).sort((x, y) => x.a - y.a); }, () =>
    near.forEach(({ p }, i) => { const g = goals[i]; p.to = g.s; p.f = g.f; p.lands = mix(g.s.born, g.s.done, g.f); p.flies = Math.min(some(0.45, 1.05), p.lands); p.doing = 1; p.p0 = null; })];
  }

  /** A crack runs through it, from a tip or from the middle, in the time there is until the gust. */
  private crack(gust: number): void {
    const { pieces, reach } = this.star!, tip = rnd() < 0.6, o = tip ? pieces[Math.floor(rnd() * pieces.length)].B : this.off;
    this.from = [o[0], o[1], o[2]]; this.cracks = Math.max(0.3, gust * 0.85);
    for (const s of pieces) s.crack = (Math.hypot(s.A[0] - o[0], s.A[1] - o[1], s.A[2] - o[2]) / (reach * (tip ? 2 : 1))) * this.cracks * 0.75 + some(0, 0.05);
  }
  private lump(of: Piece[], v: P3, k: number): Lump {
    const c: P3 = [0, 0, 0];
    for (const s of of) for (let j = 0; j < 3; j++) c[j] += (s.A[j] + s.B[j]) / 2 / of.length;
    return {
      p: c, v, out: some(0.055, 0.125), high: gauss() * 0.045, axis: new THREE.Vector3(some(-1, 1), some(-1, 1), some(-1, 1)).normalize(), spin: some(2.5, 7) * (rnd() < 0.5 ? -1 : 1) * k, age: 0, split: of.length > 1 ? some(0.25, 0.7) : 99,
      parts: of.map((s) => ({ s, wears: of.length > 1 ? some(0.2, 1) : some(0, 0.35), a: new THREE.Vector3(s.A[0] - c[0], s.A[1] - c[1], s.A[2] - c[2]), b: new THREE.Vector3(s.B[0] - c[0], s.B[1] - c[1], s.B[2] - c[2]) })),
    };
  }
  private shatter(): void {
    const star = this.star!, lumps = new Map<number, Piece[]>(), out = V.copy(AXIS_Z).applyQuaternion(Q).toArray() as P3, hard = some(1.1, 1.5);
    this.glow = 2.4;
    for (const s of star.pieces) { if (!s.on) { s.gone = true; continue; } const l = lumps.get(s.key); if (l) l.push(s); else lumps.set(s.key, [s]); }
    star.lumps = [...lumps.values()].map((l) => {
      const b = this.lump(l, [0, 0, 0], 0.8), d = b.p.map((x, j) => x - this.off[j] * 0.5 - this.from[j] * 0.35), q = Math.hypot(...d) + 0.008, fast = hard * some(0.15, 0.31) * (0.55 + 0.03 / (q + 0.03)), up = some(-0.1, 0.16);
      for (let j = 0; j < 3; j++) b.v[j] = (d[j] / q) * fast + out[j] * up + (j === 1 ? 0.03 : 0) + gauss() * 0.03;
      return b;
    });
    for (const p of this.flakes) {
      if (p.doing === 2) { p.now = rnd() < 0.18; p.waits = some(0, 0.12); continue; }
      p.doing = 0; p.to = null; p.p0 = null;
      const l = Math.hypot(...p.p) + 0.015;
      for (let j = 0; j < 3; j++) p.v[j] += (p.p[j] / l) * some(0.25, 0.6) * hard * Math.exp(-l * 7);
    }
    this.later = [() => { this.puffs.forEach((p, i) => {
      if (i % 3) return;
      const d = [gauss(), gauss() * 0.8, gauss()], l = Math.hypot(...d) || 1, near = some(0.01, 0.05), fast = some(0.12, 0.42);
      p.p = d.map((x) => (x / l) * near) as P3; p.v = d.map((x) => (x / l) * fast) as P3; p.age = 0; p.life = some(1.1, 2.4); p.w = some(0.03, 0.065); p.pop = true;
    });
    for (let i = 0; i < 22; i++) { const s = star.pieces[Math.floor(rnd() * star.pieces.length)]; this.flash(s.B, some(0.006, 0.013), s.B.map((x, j) => (x - this.off[j]) * some(1.5, 5) + (j === 1 ? 0.08 : 0)) as P3); } }];
    this.spins = (rnd() < 0.35 ? -1 : 1) * Math.sign(this.spin || 1) * some(0.75, 1.35);
  }

  /** The wind on one thing: round and round, in or out to its own ring, and shaken. */
  private blow(p: { p: P3; v: P3; out: number; high: number }, drag: number, shake: number, dt: number): void {
    const { lean, gust, tight, spin } = this, x = p.p[0] - lean.x, z = p.p[2] - lean.z, y = p.p[1] - lean.y - lean.ax * x - lean.az * z, r = Math.sqrt(x * x + z * z) + 1e-4, knot = 1 - Math.min(1, tight), T = shake * gust;
    const round = ((spin * 0.62 * (r / 0.05)) / (0.55 + r * r * 300)) * gust * (1 + 0.7 * knot), pull = (p.out * tight - r) * (3.2 * gust + knot * 3);
    swirlAt(p.p[0], p.p[1], p.p[2]);
    const vx = (-z / r) * round + (x / r) * pull + swirl.x * T, vz = (x / r) * round + (z / r) * pull + swirl.z * T, vy = (p.high * tight * (1 + 12 * r) - y) * (3 * gust + knot * 3) + swirl.y * T + (lean.ax * vx + lean.az * vz) * 0.8 - (1 - Math.min(1, gust)) * 0.012, k = 1 - Math.exp(-dt * drag);
    p.v[0] += (vx - p.v[0]) * k; p.v[1] += (vy - p.v[1]) * k; p.v[2] += (vz - p.v[2]) * k;
    for (let j = 0; j < 3; j++) p.p[j] += p.v[j] * dt;
  }

  private step(dt: number, t: number, gust: number, blew: boolean): void {
    this.clock += dt;
    this.later.shift()?.();
    this.phases(t, gust, blew);
    const c = this.clock, ph = this.phase, grown = ph === 'grow' ? smooth(0, this.star!.grows, c) : 1, near = (k: number): number => 1 - Math.exp(-dt * k);
    const wind = { storm: 1, draw: 1.35, grow: mix(0.95, 0.32, grown), still: 0.22, crack: 0.1, burst: smooth(0.12, 1, c) * 1.25 }[ph];
    this.gust += (wind * (ph === 'storm' ? 1 + 0.45 * wander(20, t * 0.6) : 1) - this.gust) * near(ph === 'crack' ? 7 : 3.6);
    this.spin += (this.spins - this.spin) * near(0.9); this.axis += dt * this.gust;
    this.tight += ({ storm: 1, draw: 0.36, grow: mix(0.55, 1.05, grown), still: 1.05, crack: 1.05, burst: 1.1 }[ph] - this.tight) * near(ph === 'draw' ? 3.4 : 1.8);
    this.glow += ({ storm: 0.1, draw: 0.75 * smooth(0.1, 0.6, c), grow: 0.8, still: 0.52 + 0.16 * wander(44, t * 0.9), crack: 0.35 + 0.8 * smooth(0.2, 0.7, c), burst: 0.1 }[ph] - this.glow) * near(4);
    const A = this.axis, L = this.lean;
    L.ax = 0.5 * wander(22, A * 0.5); L.az = 0.5 * wander(23, A * 0.43); L.x = 0.022 * wander(24, A * 0.7); L.y = 0.014 * wander(25, A * 0.6); L.z = 0.022 * wander(26, A * 0.7);
    swirlTo(t);
    if (this.star) this.hangs(this.star, dt, t);
    this.snow(dt);
    this.mist(dt);
    for (const g of this.glints) { g.age += dt; if (g.v && g.age < g.life) for (let j = 0; j < 3; j++) g.p[j] += g.v[j] * dt * (1 - g.age / g.life); }
    workAdd('snow star flakes', FLAKES);
  }

  /** The star itself: hanging, cracking, or in lumps on the wind that built it. */
  private hangs(star: Star, dt: number, t: number): void {
    star.age += dt;
    if (star.lumps) { this.falls(star, dt); return; }
    this.turn(t, dt);
    for (const s of star.pieces) { this.hung(s.ax, s.ay, s.A); this.hung(s.bx, s.by, s.B); if (star.age > s.born) s.on = true; }
    if (this.phase === 'still') {
      if ((this.feed -= dt) < 0) { this.feed = rnd() < 0.3 ? some(0.18, 0.4) : some(0.7, 1.9); this.pulses.push({ r: 0, v: some(0.13, 0.3), k: some(0.5, 1.1) }); }
      if (rnd() < dt * 7) { const s = star.pieces[Math.floor(rnd() * star.pieces.length)]; if (s.on) this.flash(s.B, some(0.005, 0.015)); }
    }
    this.pulses = this.pulses.filter((p) => {
      const r0 = p.r; p.r += p.v * dt;
      if (r0 < star.reach && p.r >= star.reach) { for (const s of star.pieces) if (s.from + s.long > star.reach * 0.88 && rnd() < 0.5) this.flash(s.B, some(0.006, 0.014) * p.k, s.B.map((x, j) => (x - this.off[j]) * some(0.15, 0.7)) as P3); this.glow += 0.25 * p.k; }
      return p.r < star.reach * 1.5;
    });
    if (this.phase !== 'crack') return;
    // the lumps start apart along the crack, each its own way, and shiver
    const o = smooth(0, this.cracks, this.clock);
    for (const s of star.pieces) if (this.clock > s.crack) {
      const e = smooth(0, 0.4, this.clock - s.crack);
      for (let j = 0; j < 3; j++) { const way = Math.sin(s.key * 12.9898 + j * 4.1), by = (0.0034 * way + (s.A[j] - this.off[j]) * 0.055) * e + Math.sin(t * 71 + s.key * 13 + j * 2) * 0.0007 * o; s.A[j] += by; s.B[j] += by; }
      if (rnd() < dt * 0.5) this.flash(s.A, some(0.004, 0.011));
    }
  }

  /** The wind takes the lumps back: nothing falls and nothing fades; they break smaller and wear down into flakes. */
  private falls(star: Star, dt: number): void {
    const more: Lump[] = [];
    star.lumps = star.lumps!.filter((b) => {
      b.age += dt; this.blow(b, mix(1.5, 3.6, smooth(0.2, 1, b.age)), 0.12, dt);
      b.spin *= Math.exp(-dt * 0.5); Q1.setFromAxisAngle(b.axis, b.spin * dt);
      for (const g of b.parts) {
        g.a.applyQuaternion(Q1); g.b.applyQuaternion(Q1);
        for (let j = 0; j < 3; j++) { g.s.A[j] = b.p[j] + g.a.getComponent(j); g.s.B[j] = b.p[j] + g.b.getComponent(j); }
        g.s.v = b.v;
        if (b.age > g.wears) g.s.worn = Math.min(1, g.s.worn + dt / (g.s.lasts * 0.8));
        if (g.s.worn >= 1) g.s.gone = true;
      }
      b.parts = b.parts.filter((g) => !g.s.gone);
      const n = b.parts.length;
      if (!n) return false;
      if (b.age < b.split || n === 1) return true;
      const into = n > 9 ? 3 : 2, halves: Piece[][] = Array.from({ length: into }, () => []);
      b.parts.forEach((g, i) => halves[Math.floor((i / n) * into)].push(g.s));
      for (const l of halves) if (l.length) more.push(this.lump(l, b.v.map((x) => x * some(0.8, 1.15) + gauss() * 0.035) as P3, 1));
      this.flash(b.p, some(0.006, 0.012));
      return false;
    }).concat(more);
  }

  private snow(dt: number): void {
    const star = this.star, o: P3 = [0, 0, 0];
    for (const p of this.flakes) {
      if (p.doing === 1 && star) {
        const left = p.lands - star.age;
        if (left > p.flies) this.blow(p, p.quick, 0.17, dt);
        else {
          // it leaves the wind on a curve that bends in to its place
          if (!p.p0) { p.p0 = [p.p[0], p.p[1], p.p[2]]; p.v0 = p.v.map((x) => x * p.flies * 1.1) as P3; }
          const s = p.to!, u = clamp(1 - left / p.flies), u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u;
          this.hung(mix(s.ax, s.bx, p.f), mix(s.ay, s.by, p.f), o);
          for (let j = 0; j < 3; j++) { const q = a * p.p0[j] + b * p.v0[j] + (1 - a) * o[j] - (u3 - u2) * (o[j] - this.off[j]) * 0.5; p.v[j] = (q - p.p[j]) / Math.max(dt, 0.001); p.p[j] = q; }
          if (u >= 1) { p.doing = 2; p.p0 = null; if (rnd() < 0.05) this.flash(p.p, some(0.005, 0.013)); }
        }
      } else if (p.doing === 2 && star) {
        if (!star.lumps) continue;
        // it comes off the piece it was part of, as that wears down to it
        p.waits -= dt;
        const s = p.to!;
        if (!(p.now && p.waits < 0) && s.worn < p.f && !s.gone) continue;
        for (let j = 0; j < 3; j++) { p.p[j] = mix(s.A[j], s.B[j], p.f) + gauss() * 0.002; p.v[j] = p.now ? s.v[j] * some(0.5, 2.2) + gauss() * 0.13 : s.v[j] * some(0.5, 1.1) + gauss() * 0.03; }
        p.doing = 0; p.to = null; p.hot = 1;
      } else { p.doing = 0; this.blow(p, this.phase === 'burst' ? p.quick * (0.3 + 0.7 * Math.min(1, this.gust)) : p.quick, 0.17, dt); }
      const d = Math.sqrt(p.p[0] * p.p[0] + p.p[1] * p.p[1] + p.p[2] * p.p[2]);
      if (d > 0.19 && !p.to) for (let j = 0; j < 3; j++) p.v[j] -= (p.p[j] / d) * (d - 0.19) * 14 * dt;
      if (p.p[1] < FLOOR) p.p[1] = FLOOR;
      p.hot = p.hot > 0.02 ? p.hot * Math.exp(-dt * 0.8) : 0;
    }
  }

  /** The mist the wind carries, and the cold the star breathes out: heavy air that slides off it, falls, and runs away over the floor. */
  private mist(dt: number): void {
    const hung = !!this.star && !this.star.lumps;
    for (const p of this.puffs) {
      p.age += dt * (p.pop ? 1 : 0.4 + this.gust);
      if (p.age > p.life) { const a = some(0, TAU); p.age = 0; p.pop = false; p.w = some(0.065, 0.125); p.life = some(3, 7); p.p = [Math.cos(a) * p.out, p.high, Math.sin(a) * p.out]; p.a = rnd(); p.b = rnd(); }
      if (p.pop) { const k = Math.exp(-dt * 2.4); for (let j = 0; j < 3; j++) { p.v[j] *= k; p.p[j] += p.v[j] * dt; } } else this.blow(p, 2.2, 0.1, dt);
    }
    this.due = Math.min(2, this.due + dt * (hung ? 8 : 0));
    for (const p of this.breaths) {
      if (p.age >= p.life) {
        if (this.due < 1 || !hung) continue;
        this.due--;
        const s = this.star!.pieces[Math.floor(rnd() * this.star!.pieces.length)];
        if (!s.on) continue;
        p.p = s.A.map((x) => x * 0.8) as P3; p.v = [some(-0.012, 0.012), -0.01, some(-0.012, 0.012)]; p.age = 0; p.life = some(2.6, 4.6); p.a = rnd(); p.b = rnd(); p.w = some(0.018, 0.034);
      }
      p.age += dt;
      const low = p.p[1] < FLOOR + 0.05, r = Math.hypot(p.p[0], p.p[2]) + 0.01;
      p.v[1] += ((low ? 0 : -0.085) - p.v[1]) * (1 - Math.exp(-dt * (low ? 6 : 1.4)));
      if (low) { p.v[0] += (p.p[0] / r) * 0.1 * dt; p.v[2] += (p.p[2] / r) * 0.1 * dt; }
      for (let j = 0; j < 3; j++) p.p[j] += p.v[j] * dt;
    }
  }

  private put(i: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, r: number, g: number, b: number, a: number, seed: number, kind: number): void {
    const j = i * 3, k = i * 4;
    this.a[j] = ax * SIZE; this.a[j + 1] = ay * SIZE; this.a[j + 2] = az * SIZE; this.b[j] = bx * SIZE; this.b[j + 1] = by * SIZE; this.b[j + 2] = bz * SIZE;
    this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b; this.c[k + 3] = a; this.w[j] = w * SIZE; this.w[j + 1] = seed; this.w[j + 2] = kind;
  }
  private round(i: number, p: P3, w: number, r: number, g: number, a: number, seed: number, kind: number): void { this.put(i, p[0], p[1], p[2], p[0], p[1], p[2], w, r, g, 1, a, seed, kind); }
  private none(i: number): void { this.w[i * 3] = 0; }

  /** Everything into the draw. */
  private fill(t: number): void {
    const star = this.star, hung = !!star && !star.lumps;
    this.puffs.forEach((p, i) => {
      const h = p.age / p.life;
      this.round(AT.puff + i, p.p, p.w * (0.7 + (p.pop ? 1.9 * Math.sqrt(h) : 0.7 * h)), p.a, p.b, p.pop ? 0.3 * (1 - h) ** 1.6 : Math.sin(Math.PI * h) * 0.2 * clamp(this.gust * 1.15) * (hung ? 0.32 : 1) * (1 - smooth(0.1, 0.25, Math.hypot(...p.p))), p.a * TAU + t * 0.15 * (p.b - 0.5), KIND.mist);
    });
    this.breaths.forEach((p, i) => {
      const h = p.age < p.life ? p.age / p.life : 1;
      if (h >= 1) this.none(AT.breath + i); else this.round(AT.breath + i, p.p, p.w * (0.8 + 2.1 * h), p.a, p.b, 0.14 * smooth(0, 0.15, h) * (1 - smooth(0.45, 1, h)), p.a * TAU + t * 0.2 * (p.b - 0.5), KIND.mist);
    });
    this.flakes.forEach((p, i) => {
      const n = AT.snow + i;
      if (p.doing === 2 && star && (star.lumps || star.age > p.lands + 0.1)) { this.none(n); return; }
      const [x, y, z] = p.p, d = Math.sqrt(x * x + y * y + z * z), fade = 1 - 0.75 * smooth(0.2, 0.32, d), trail = p.p0 ? 0.01 : 0.003 + 0.009 * ((p.quick - 1.6) / 2.6) ** 2, lit = 0.8 + 0.2 * clamp(0.5 + z * 5), v = p.v;
      const a = fade * (p.p0 ? 1 : Math.max(p.hot, (0.4 + 0.6 * clamp(0.5 + z * 6)) * (0.45 + (0.55 * (p.quick - 1.6)) / 2.6)));
      this.put(n, x - v[0] * trail, y - v[1] * trail, z - v[2] * trail, x + v[0] * trail, y + v[1] * trail, z + v[2] * trail, p.w * (1 + 1.1 * p.hot) * (1 - 0.35 * Math.min(1, Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) * 2.2)), 0.9 * lit, 0.97 * lit, 1, a, 0, KIND.snow);
    });
    this.glints.forEach((g, i) => { const h = g.age / g.life; if (h < 1) this.round(AT.glint + i, g.p, g.w * 1.3, 1, 1, Math.sin(Math.PI * h), 0, KIND.glint); else this.none(AT.glint + i); });
    for (let i = 0; i < PIECES; i++) {
      const s = star?.pieces[i];
      if (!star || !s || !s.on || s.gone) { this.none(AT.ice + i); this.none(AT.back + i); } else this.bar(i, star, s, t);
    }
    for (const k of ['aA', 'aB', 'aC', 'aW']) this.geo.getAttribute(k).needsUpdate = true;
  }

  /** One piece and its dark back: as far as it has grown, lit on its two faces, and glowing where it is new, struck by a pulse, or cracked. */
  private bar(i: number, star: Star, s: Piece, t: number): void {
    const A = s.A, B = s.B, hung = !star.lumps, grown = hung ? clamp((star.age - s.born) / (s.done - s.born)) : 1, tw = 1 + 0.25 * Math.sin(s.seed * 9);
    let l1: number, l2: number, glow: number, x = 0, y = -0.003, z = 0;
    if (hung) {
      const face = (n: THREE.Vector3): number => { V.copy(n).applyQuaternion(Q); return 0.22 + 0.42 * Math.max(0, V.dot(SUN)) + 0.9 * Math.max(0, V.dot(HALF)) ** 26 + 0.5 * Math.max(0, V.dot(HALF2)) ** 30; };
      l1 = face(s.n1); l2 = face(s.n2);
      V.set(0, 0, -0.0042).applyQuaternion(Q); x = V.x; y = V.y; z = V.z;
      glow = grown > 0.02 ? 0.75 * Math.exp(-Math.max(0, star.age - s.done) * 3.2) : 0;
      const d = s.from + s.long / 2;
      for (const p of this.pulses) { const e = (d - p.r) / 0.011; glow += p.k * 0.75 * Math.exp(-e * e) + (e < 0 ? p.k * 0.16 * Math.exp(e * 0.28) : 0); }
      if (this.phase === 'crack' && this.clock > s.crack) glow += 0.25 + 0.9 * Math.exp(-(this.clock - s.crack) * 9);
    } else {
      l1 = 0.72 + 0.5 * (0.5 + 0.5 * Math.sin(s.seed + t * 13)) ** 6; l2 = 0.62 + 0.5 * (0.5 + 0.5 * Math.sin(s.seed * 3 + t * 11)) ** 6;
      glow = 0.5 * Math.exp(-this.clock * 5) + 0.35 * Math.min(1, s.worn * 6);
    }
    // (worn away from one end, flake by flake)
    const bx = mix(A[0], B[0], grown), by = mix(A[1], B[1], grown), bz = mix(A[2], B[2], grown), ax = mix(A[0], bx, s.worn), ay = mix(A[1], by, s.worn), az = mix(A[2], bz, s.worn), w = s.w * 1.15 * mix(0.45, 1, grown) * (1 - 0.45 * s.worn);
    this.put(AT.back + i, ax + x, ay + y, az + z, bx + x, by + y, bz + z, w * 1.12, l1, 0, 0, 1, 0, KIND.back);
    this.put(AT.ice + i, ax, ay, az, bx, by, bz, w, l1 * tw, l2 * (2 - tw), Math.min(1.3, glow), 1, s.seed, KIND.ice);
  }
}
