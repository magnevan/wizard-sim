/**
 * Ice on bodies in 3D (concepts in docs/reference/spell-concepts/ice/ice-caltrops-shatter-1.jpg, bottom row):
 *
 * - **Pierced:** each Ice shard (a missile) that hits a body sticks in it on the side it came from, tip buried, angled
 *   along its flight, quivering for a moment. A body holds a few; the oldest drops when more arrive, and all of them
 *   loosen after `hold` s and fall to the floor.
 * - **Shattered** (the sim's `shatter` event: Earth on a frozen body): the frozen crust bursts into clear chunks of ice
 *   thrown away from the blow and up, tumbling, landing and sliding to a stop, with glassy chips, glitter and a cold puff.
 * - **The melting aftermath:** whatever lands lies on the floor, shrinks as it melts and leaves a wet sheen that dries:
 *   duller and slower than the live effect, never reading as a hazard.
 *
 * The shards and chunks are lit meshes in the world scene, in the Ice spikes' clear ice (ice-spikes.ts, so its
 * look and clarity knobs apply); chips, glitter, puffs and puddles are in the effects scene. Every frame is a function of
 * the clock and a record's seed; only a shard still in a body follows the body's drawn position.
 */
import * as THREE from 'three';
import { EL, HIT_KIND, type World } from '@wizard-sim/sim';
import { type HeightAt } from './decal';
import { facetGeometry, iceMaterial, shardGeometry } from './ice-spikes';
import { knobUniforms } from './knobs3d';
import type { SpellLights } from './lights';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { bodyHeight } from '../hud-marks';

const KB = knobUniforms('3d.ice.bodies', {
  uKStuck: [1, { min: 0, max: 2, help: 'stuck — the size of the shards stuck in a body: higher = bigger, 0 = none' }],
  uKHold: [1.4, { min: 0.2, max: 5, help: 'hold — seconds a shard stays stuck in a body before it drops: higher = longer' }],
  uKChunks: [1, { min: 0, max: 2, help: 'chunks — the size of the ice chunks a shattered body bursts into: higher = bigger, 0 = none' }],
  uKMelt: [1, { min: 0.3, max: 3, help: 'melt — how long fallen ice takes to melt and its wet patch to dry: higher = slower' }],
  uKPuddle: [1, { min: 0, max: 2, help: 'puddle — how dark and glossy the wet patch under melting ice is: higher = wetter, 0 = none' }],
});

/** Stuck: at most `per` shards in one body; quiver for `quiver` s. Fallen and shattered ice rests `rest` s, then melts over
 * `melt` s; its puddle dries over `dry` s (both × the melt knob). */
const S = { per: 5, len: 0.6, w: 0.09, quiver: 0.35, rest: 1.0, melt: 1.6, dry: 2.6 };
/** A shatter: `n` chunks, `big` of them large. */
const X = { n: 11, big: 3, rest: 1.4 };
const CAP_SHARDS = 240, CAP_CHUNKS = 160, CAP_PUDDLES = 300, MAX_BURSTS = 8, PER_BURST = 80;
const G = 9.5;
const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** One shard stuck in a body. dir: its flight (unit). ang: where round the body it went in; hy: how high (0..1 of it). */
interface Stuck { who: number; tick: number; seed: number; dx: number; dz: number; ang: number; hy: number; pitch: number; len: number; deadAt: number }
/** One shatter: where the body stood, its size, and the blow's direction. */
interface Burst { who: number; tick: number; seed: number; x: number; z: number; h: number; r: number; dx: number; dz: number }

/** A rough block of clear ice: a gem-like lump, wider than tall. */
function blockGeometry(seed: number): THREE.BufferGeometry {
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const g = facetGeometry(rnd, 5 + Math.floor(rnd() * 2), [[-0.45, 0.7, 0.25], [0.05, 1.0, 0.25], [0.45, 0.65, 0.3]], new THREE.Vector3((rnd() - 0.5) * 0.4, 0.75, (rnd() - 0.5) * 0.4));
  g.translate(0, -0.1, 0);
  return g;
}

// ---- the shatter's chips, glitter and puff: per burst PER_BURST quads, read from uniform arrays ----------------------

const BURST_GLSL = /* glsl */ `
${KB.glsl}
uniform vec4 uA[${MAX_BURSTS}];   // x, ground, z, age (s; below 0: none)
uniform vec4 uB[${MAX_BURSTS}];   // blow dx, dz, body height, radius
Particle emitParticle(float slot, float back) {
  Particle o = P0();
  int bi = int(slot / ${PER_BURST}.0); float k = mod(slot, ${PER_BURST}.0) + float(bi) * 131.0;
  vec4 A = uA[bi], B = uB[bi];
  float a = A.w - back, j = mod(slot, ${PER_BURST}.0);
  if (A.w < 0.0 || a < 0.0) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  vec3 rad = vec3(cos(ang), 0.0, sin(ang)), blow = vec3(B.x, 0.0, B.y);
  vec3 c = A.xyz + vec3(0.0, B.z * (0.2 + 0.7 * rnd(k, 2.0)), 0.0) + rad * B.w * 0.5;
  if (j < 46.0) {
    // a glassy chip thrown out with the chunks, tumbling, falling, gone as it lands
    float q = a / (0.55 + 0.35 * rnd(k, 3.0));
    if (q >= 1.0) return o;
    vec3 v = rad * (1.5 + 3.0 * rnd(k, 4.0)) + blow * (1.0 + 2.0 * rnd(k, 5.0)) + vec3(0.0, 1.5 + 3.5 * rnd(k, 6.0), 0.0);
    vec3 p = c + v * a + vec3(0.0, -0.5 * ${G.toFixed(1)} * a * a, 0.0);
    if (p.y < A.y + 0.02) return o;
    o.alive = true; o.pos = p;
    o.size = 0.04 + 0.07 * rnd(k, 7.0); o.aspect = 0.55; o.rot = a * (8.0 + 12.0 * rnd(k, 8.0)) + rnd(k, 9.0) * 6.28;
    o.col = vec4(0.0, rnd(k, 10.0), 0.0, 1.0 - q * q);
    return o;
  }
  if (j < 58.0) {
    // a cold puff bursting out of the body and rolling away along the floor
    float q = a / (0.8 + 0.5 * rnd(k, 3.0));
    if (q >= 1.0) return o;
    float e = 1.0 - exp(-4.0 * a);
    o.alive = true;
    o.pos = A.xyz + vec3(0.0, B.z * (0.25 + 0.4 * rnd(k, 4.0)) * (1.0 - 0.6 * q), 0.0) + (rad * (0.6 + 0.9 * rnd(k, 5.0)) + blow * 0.5) * e;
    o.size = (0.35 + 0.55 * q) * (0.7 + 0.5 * B.w);
    o.col = vec4(1.0, 0.0, 0.0, 0.28 * (1.0 - q) * smoothstep(0.0, 0.08, a));
    return o;
  }
  // glitter: diamond dust hanging where the body stood, settling and twinkling out
  float q = a / (1.4 + 0.8 * rnd(k, 3.0));
  if (q >= 1.0) return o;
  o.alive = true;
  o.pos = c + rad * B.w * 0.8 * rnd(k, 4.0) + vec3(0.0, -0.4 * a, 0.0) * rnd(k, 5.0);
  o.size = 0.055; o.aspect = 1.0;
  float tw = pow(0.5 + 0.5 * sin(a * (9.0 + 9.0 * rnd(k, 6.0)) + rnd(k, 7.0) * 6.28), 6.0);
  o.col = vec4(2.0, 0.0, 0.0, tw * (1.0 - q));
  return o;
}`;

const BURST_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x < 0.5) {
    float d = abs(uv.x) + abs(uv.y);
    if (d > 1.0) return vec4(0.0);
    vec3 c = mix(vec3(0.12, 0.45, 0.55), vec3(1.2, 1.4, 1.5) * (0.6 + 0.8 * col.y), smoothstep(0.0, 0.6, 1.0 - d + 0.25 * uv.y));
    return vec4(c, 1.0) * col.w;
  }
  if (col.x < 1.5) {
    float m = exp(-dot(uv, uv) * 2.5) * col.w;
    return vec4(vec3(0.85, 0.95, 1.0) * m, m);
  }
  float s = exp(-abs(uv.x) * 14.0) * exp(-abs(uv.y) * 2.0) + exp(-abs(uv.y) * 14.0) * exp(-abs(uv.x) * 2.0) + exp(-dot(uv, uv) * 8.0);
  return vec4(vec3(1.4, 1.7, 1.9) * s * col.w, 0.0);
}`;

// ---- puddles: flat wet patches, darker and glossy, with a ragged edge --------------------------------------------------

const PUDDLE_VERT = /* glsl */ `
attribute vec2 aP;   // wetness 0..1, seed
varying vec2 vUv; varying vec2 vP; varying vec3 vW;
void main() {
  vUv = uv * 2.0 - 1.0; vP = aP;
  vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const PUDDLE_FRAG = /* glsl */ `
${KB.glsl}
varying vec2 vUv; varying vec2 vP; varying vec3 vW;
void main() {
  float a = atan(vUv.y, vUv.x), s = vP.y * 40.0;
  float edge = 0.78 + 0.12 * sin(a * 3.0 + s) + 0.07 * sin(a * 7.0 + s * 1.7) + 0.04 * sin(a * 13.0 + s * 2.3);
  float r = length(vUv) / edge;
  // the patch dries from its edge inward
  float m = (1.0 - smoothstep(vP.x - 0.25, vP.x, r)) * step(0.001, vP.x) * uKPuddle;
  if (m <= 0.002) discard;
  // a sky glint across it, moving with the view
  vec3 v = normalize(cameraPosition - vW);
  float sheen = pow(clamp(1.0 - abs(dot(normalize(vec3(vUv.x, 1.2, vUv.y)), v)) + 0.15, 0.0, 1.0), 3.0);
  float rim = smoothstep(0.55, 0.95, r) * (1.0 - smoothstep(0.95, 1.0, r));
  vec3 c = vec3(0.55, 0.75, 0.85) * (0.12 * sheen + 0.12 * rim);
  gl_FragColor = vec4(c * m, 0.28 * m);
}`;

export class IceBodiesFx {
  /** Chips, glitter, puffs and puddles: in the effects scene. */
  readonly group = new THREE.Group();
  /** Stuck shards and chunks: in the world scene, lit. */
  readonly meshes = new THREE.Group();
  heightAt: HeightAt = () => 0;
  private stuck: Stuck[] = [];
  private bursts: Burst[] = [];
  /** Where each stuck shard's body was last drawn, so a shard dropping after its body is gone starts from there. */
  private lastAt = new Map<Stuck, [number, number, number, number]>();
  private readonly shards: THREE.InstancedMesh;
  private readonly chunks: THREE.InstancedMesh[] = [];
  private readonly puddles: THREE.InstancedMesh;
  private readonly puddleP: THREE.InstancedBufferAttribute;
  private readonly parts: ParticleBatch;
  private readonly U = { uA: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4(0, 0, 0, -1)) }, uB: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4()) }, ...KB.u };
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion();
  private p = new THREE.Vector3(); private s = new THREE.Vector3(); private v = new THREE.Vector3(); private up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const mat = iceMaterial();
    this.shards = new THREE.InstancedMesh(shardGeometry(3301), mat, CAP_SHARDS);
    this.shards.name = 'ice.stuck';
    for (let v = 0; v < 2; v++) { const im = new THREE.InstancedMesh(blockGeometry(5113 + v * 419), mat, CAP_CHUNKS); im.name = 'ice.chunks'; this.chunks.push(im); }
    for (const im of [this.shards, ...this.chunks]) { im.castShadow = true; im.frustumCulled = false; im.count = 0; this.meshes.add(im); }
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    this.puddleP = new THREE.InstancedBufferAttribute(new Float32Array(CAP_PUDDLES * 2), 2);
    pg.setAttribute('aP', this.puddleP);
    this.puddles = new THREE.InstancedMesh(pg, premulMaterial(new THREE.ShaderMaterial({ uniforms: { ...KB.u, ...FX_U }, vertexShader: PUDDLE_VERT, fragmentShader: PUDDLE_FRAG })), CAP_PUDDLES);
    this.puddles.frustumCulled = false; this.puddles.count = 0; this.puddles.renderOrder = -2; this.puddles.name = 'ice.puddles';
    this.parts = new ParticleBatch({ motion: BURST_GLSL, look: BURST_LOOK, cap: MAX_BURSTS * PER_BURST, uniforms: this.U, order: 5, soft: 0.15 });
    this.parts.u.uSeed.value = 811; this.parts.count = MAX_BURSTS * PER_BURST; this.parts.mesh.name = 'ice.shatter';
    this.group.add(this.puddles, this.parts.mesh);
  }

  /** The longest a record can show (s). */
  private life(): number { const mk = KB.k.uKMelt.v; return KB.k.uKHold.v + 1 + (S.rest + S.melt + S.dry) * mk + 0.5; }

  afterStep(w: World): void {
    const tick = w.clock[0], b = w.bodies;
    for (let i = 0; i < b.kind.length; i++) {
      if (!b.kind[i]) continue;
      // the step's hits carry the tick they happened on, which the clock has already passed
      const ht = b.lastHit[i];
      if (ht > 0 && ht >= tick - 2 && b.lastEl[i] === EL.ice && b.lastKind[i] === HIT_KIND.missile && !this.stuck.some((s) => s.tick === ht && s.who === i)) {
        const l = Math.hypot(b.lastDX[i], b.lastDY[i]), seed = (ht * 31 + i * 17) % 9973;
        if (l > 1e-6) this.stuck.push({ who: i, tick: ht, seed, dx: b.lastDX[i] / l, dz: b.lastDY[i] / l, ang: (hash(seed) - 0.5) * 1.4, hy: 0.3 + 0.45 * hash(seed + 1), pitch: -0.1 - 0.25 * hash(seed + 2), len: S.len * (0.75 + 0.5 * hash(seed + 3)), deadAt: -1 });
      }
    }
    for (const s of this.stuck) if (s.deadAt < 0 && (!b.kind[s.who] || b.hp[s.who] <= 0)) s.deadAt = tick;
    for (const e of w.events) {
      if (e.kind !== 'shatter' || e.who < 0 || this.bursts.some((r) => r.tick === tick && r.who === e.who)) continue;
      const j = e.who, l = Math.hypot(b.lastDX[j], b.lastDY[j]);
      this.bursts.push({ who: j, tick, seed: (tick * 13 + j * 7) % 9973, x: e.x, z: e.y, h: bodyHeight(w, j), r: Math.max(0.3, b.r[j]), dx: l > 1e-6 ? b.lastDX[j] / l : 0, dz: l > 1e-6 ? b.lastDY[j] / l : 0 });
    }
    const L = this.life() * 60;
    this.stuck = this.stuck.filter((s) => tick - s.tick < L);
    this.bursts = this.bursts.filter((r) => tick - r.tick < L);
    for (const k of this.lastAt.keys()) if (!this.stuck.includes(k)) this.lastAt.delete(k);
  }

  rewind(tick: number): void {
    this.stuck = this.stuck.filter((s) => s.tick <= tick); this.bursts = this.bursts.filter((r) => r.tick <= tick);
    for (const s of this.stuck) if (s.deadAt > tick) s.deadAt = -1;
  }

  /** Draw at time t (s, the sim clock). bodyAt: where each body is drawn. */
  update(w: World, t: number, bodyAt: (i: number) => [number, number], lights: SpellLights | null): void {
    const mk = KB.k.uKMelt.v, hold = KB.k.uKHold.v;
    let ns = 0, np = 0;
    const nc = [0, 0];
    const puddle = (x: number, z: number, size: number, wet: number, seed: number) => {
      if (np >= CAP_PUDDLES || wet <= 0.01 || size <= 0.01) return;
      this.p.set(x, this.heightAt(x, z) + 0.015, z); this.q.identity(); this.s.set(size, 1, size);
      this.m.compose(this.p, this.q, this.s); this.puddles.setMatrixAt(np, this.m);
      this.puddleP.setXY(np, Math.min(1, wet), hash(seed) * 10); np++;
    };
    /** Lying ice melting where it landed (age a since it landed): size factor, and its puddle. */
    const melting = (a: number, x: number, z: number, size: number, seed: number, rest: number): number => {
      const melt = Math.max(0, Math.min(1, (a - rest * mk) / (S.melt * mk)));
      const wet = Math.min(1, a / 0.4) * (1 - Math.max(0, (a - (rest + S.melt) * mk) / (S.dry * mk)));
      puddle(x, z, size * (1.6 + 1.2 * melt), wet, seed);
      return 1 - melt;
    };

    // ---- shards stuck in bodies, then dropping ----
    const by = new Map<number, Stuck[]>();
    for (const s of this.stuck) { if (s.tick / 60 > t) continue; const l = by.get(s.who) ?? []; l.push(s); by.set(s.who, l); }
    const sk = KB.k.uKStuck.v;
    for (const [who, list] of by) {
      list.sort((a, b) => a.tick - b.tick);
      list.forEach((s, idx) => {
        const born = s.tick / 60, a = t - born;
        // it drops after `hold`, or when the per-body limit is passed, or when the body dies
        let drop = born + hold * (0.85 + 0.3 * hash(s.seed + 5));
        if (idx + S.per < list.length) drop = Math.min(drop, list[idx + S.per].tick / 60);
        if (s.deadAt >= 0) drop = Math.min(drop, s.deadAt / 60);
        const len = s.len * sk, wd = S.w * sk * (0.8 + 0.4 * hash(s.seed + 6));
        if (len <= 0.01) return;
        // the shard's axis: its flight, turned a little by where it went in, tipped down
        const yaw = Math.atan2(s.dz, s.dx) + s.ang * 0.4, ca = Math.cos(s.pitch);
        const ax = this.v.set(Math.cos(yaw) * ca, Math.sin(s.pitch), Math.sin(yaw) * ca);
        let bx: number, bz: number, g: number, h: number, r: number;
        if (t < drop && w.bodies.kind[who]) {
          [bx, bz] = bodyAt(who); g = this.heightAt(bx, bz); h = bodyHeight(w, who); r = Math.max(0.3, w.bodies.r[who]);
          this.lastAt.set(s, [bx, bz, h, r]);
        } else {
          const at = this.lastAt.get(s); if (!at) return;
          [bx, bz, h, r] = at; g = this.heightAt(bx, bz);
        }
        // where it went in: on the side it came from, round by ang
        const ea = Math.atan2(-s.dz, -s.dx) + s.ang;
        const ex = bx + Math.cos(ea) * r * 0.8, ez = bz + Math.sin(ea) * r * 0.8, ey = g + h * s.hy;
        if (t < drop) {
          // driven in: it slides the last bit in over 50 ms, then quivers
          const slide = Math.max(0, 1 - a / 0.05), qv = Math.sin(a * 55) * Math.exp(-a / (S.quiver * 0.35)) * 0.12;
          const back = len * (0.62 + 0.5 * slide);
          this.p.set(ex - ax.x * back, ey - ax.y * back, ez - ax.z * back);
          this.q.setFromUnitVectors(this.up, ax);
          this.q2.setFromAxisAngle(this.p.clone().set(-ax.z, 0, ax.x).normalize(), qv); this.q.premultiply(this.q2);
          this.s.set(wd, len, wd); this.m.compose(this.p, this.q, this.s);
          if (ns < CAP_SHARDS) this.shards.setMatrixAt(ns++, this.m);
          return;
        }
        // falling: from where it stuck, out and down, turning to lie flat; then lying and melting
        const f = t - drop, y0 = ey - g, vy = 0.6, vo = 0.5 + 0.4 * hash(s.seed + 7);
        const tl = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0.05, y0 - 0.03))) / G;
        const ff = Math.min(f, tl);
        const px = ex + Math.cos(ea) * vo * ff, pz = ez + Math.sin(ea) * vo * ff;
        const py = f < tl ? g + y0 + vy * ff - 0.5 * G * ff * ff : g + 0.03;
        const k = Math.min(1, f / tl);
        // it comes to lie along its flight (give or take), so from the game camera it reads as lying, not standing
        const lie = yaw + (hash(s.seed + 8) - 0.5) * 1.0, lx = Math.cos(lie), lz = Math.sin(lie);
        // (melting draws the puddle with the shared scratch vectors: before this shard's own are set)
        const left = f < tl ? 1 : melting(f - tl, px, pz, len * 0.5, s.seed, S.rest);
        if (left <= 0.02) return;
        this.q.setFromUnitVectors(this.up, ax);
        this.q2.setFromUnitVectors(this.up, this.p.set(lx, -0.08, lz).normalize());
        this.q.slerp(this.q2, k * k);
        this.p.set(px - lx * len * 0.5 * k, py, pz - lz * len * 0.5 * k);
        this.s.set(wd * left, len * (0.4 + 0.6 * left), wd * left); this.m.compose(this.p, this.q, this.s);
        if (ns < CAP_SHARDS) this.shards.setMatrixAt(ns++, this.m);
      });
    }

    // ---- shattered bodies: chunks thrown out, landing, sliding, melting ----
    const ck = KB.k.uKChunks.v;
    let nb = 0;
    for (const r of this.bursts) {
      const a = t - r.tick / 60;
      if (a < 0) continue;
      if (nb < MAX_BURSTS && a < 3) {
        this.U.uA.value[nb].set(r.x, this.heightAt(r.x, r.z), r.z, a);
        this.U.uB.value[nb].set(r.dx, r.dz, r.h, r.r); nb++;
      }
      if (lights && a < 0.4) lights.add(r.x, this.heightAt(r.x, r.z) + r.h * 0.5, r.z, 0xbff4ff, 2.2 * (1 - a / 0.4), 3.5);
      if (ck <= 0) continue;
      for (let c = 0; c < X.n; c++) {
        const hs = r.seed * 3.1 + c * 7.7, big = c < X.big;
        const size = (big ? 0.28 + 0.12 * hash(hs) : 0.12 + 0.12 * hash(hs)) * ck * Math.min(1.6, 0.6 + 0.35 * r.h);
        const ang = (c + 0.5 * hash(hs + 1)) / X.n * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
        const y0 = r.h * (0.15 + 0.7 * hash(hs + 2)), sp = (big ? 1.2 : 1.8) + 2.2 * hash(hs + 3);
        const vx = ca * sp + r.dx * (1.5 + hash(hs + 4)), vz = sa * sp + r.dz * (1.5 + hash(hs + 4)), vy = 1.6 + 2.6 * hash(hs + 5) * (big ? 0.6 : 1);
        const x0 = r.x + ca * r.r * 0.5, z0 = r.z + sa * r.r * 0.5, rest = size * 0.32;
        const tl = (vy + Math.sqrt(vy * vy + 2 * G * Math.max(0.01, y0 - rest))) / G;
        // after landing it slides on with a third of its speed, slowing to a stop
        const sl = a > tl ? (1 - Math.exp(-5 * (a - tl))) / 5 * 0.35 : 0, fa = Math.min(a, tl);
        const x = x0 + vx * (fa + sl), z = z0 + vz * (fa + sl), g = this.heightAt(x, z);
        const y = a < tl ? this.heightAt(r.x, r.z) + y0 + vy * a - 0.5 * G * a * a : g + rest;
        const left = a < tl ? 1 : melting(a - tl, x, z, size, hs, X.rest);
        if (left <= 0.02) continue;
        const spin = (big ? 4 : 9) * (0.5 + hash(hs + 6)), turn = spin * (fa + (a > tl ? (1 - Math.exp(-6 * (a - tl))) / 6 : 0));
        this.p.set(hash(hs + 7) - 0.5, hash(hs + 8) - 0.5, hash(hs + 9) - 0.5).normalize();
        this.q.setFromAxisAngle(this.p, turn + hash(hs + 10) * 6.28);
        this.p.set(x, y - (1 - left) * rest, z); this.s.setScalar(size * (0.35 + 0.65 * left));
        this.m.compose(this.p, this.q, this.s);
        const v = c & 1;
        if (nc[v] < CAP_CHUNKS) this.chunks[v].setMatrixAt(nc[v]++, this.m);
      }
    }
    for (let i = nb; i < MAX_BURSTS; i++) this.U.uA.value[i].w = -1;
    this.parts.mesh.visible = nb > 0;

    this.shards.count = ns; this.shards.instanceMatrix.needsUpdate = true;
    this.chunks.forEach((im, v) => { im.count = nc[v]; im.instanceMatrix.needsUpdate = true; });
    this.puddles.count = np; this.puddles.instanceMatrix.needsUpdate = true; this.puddleP.needsUpdate = true;
    this.group.visible = np > 0 || nb > 0;
    this.meshes.visible = ns > 0 || nc[0] + nc[1] > 0;
  }

  /** Whether anything is drawn, so the host can skip the update. */
  get busy(): boolean { return this.stuck.length > 0 || this.bursts.length > 0; }

  reset(): void {
    this.stuck = []; this.bursts = []; this.lastAt.clear();
    for (const im of [this.shards, ...this.chunks, this.puddles]) im.count = 0;
    this.group.visible = this.meshes.visible = false;
  }

  dispose(): void {
    this.shards.geometry.dispose(); for (const im of this.chunks) im.geometry.dispose();
    (this.shards.material as THREE.Material).dispose();
    this.puddles.geometry.dispose(); (this.puddles.material as THREE.Material).dispose(); this.parts.dispose();
  }
}
