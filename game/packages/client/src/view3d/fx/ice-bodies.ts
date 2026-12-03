/**
 * Ice on bodies in 3D (concepts in docs/reference/spell-concepts/ice/ice-caltrops-shatter-1.jpg, bottom row):
 *
 * - **A Caltrops step:** whoever is stabbed walking through Caltrops kicks up a little paving dust and a few ice chips at
 *   their feet. (A shard hitting a body bursts as it does on the ground: ice-stream.ts. Nothing stays in the body.)
 * - **Frozen** is the body itself turned to ice (model-pose.ts `frozen`), not drawn here.
 * - **Shattered** (the sim's `shatter` event: Earth on a frozen body): the frozen crust bursts into clear chunks of ice
 *   thrown away from the blow and up, tumbling, landing and sliding to a stop, with glassy chips, glitter and a cold puff.
 * - **The melting aftermath:** whatever lands lies on the floor, shrinks as it melts and leaves a wet sheen that dries:
 *   duller and slower than the live effect, never reading as a hazard.
 *
 * The chunks are lit meshes in the world scene, in the Ice spikes' clear ice (ice-spikes.ts, so its look and clarity
 * knobs apply); chips, glitter, puffs, dust and puddles are in the effects scene. Every frame is a function of the clock
 * and a record's seed.
 */
import * as THREE from 'three';
import { EL, HIT_KIND, ZONE, type World } from '@wizard-sim/sim';
import { type HeightAt } from './decal';
import { facetGeometry, iceMaterial } from './ice-spikes';
import { knobUniforms } from './knobs3d';
import type { SpellLights } from './lights';
import { ParticleBatch, premulMaterial } from './particles';
import { FX_U } from './stage';
import { bodyHeight } from '../hud-marks';

const KB = knobUniforms('3d.ice.bodies', {
  uKDust: [1, { min: 0, max: 3, help: 'dust — the puff of paving dust and ice chips a Caltrops stab kicks up at the feet: higher = more, 0 = none' }],
  uKChunks: [1, { min: 0, max: 2, help: 'chunks — the size of the ice chunks a shattered body bursts into: higher = bigger, 0 = none' }],
  uKMelt: [1, { min: 0.3, max: 3, help: 'melt — how long fallen ice takes to melt and its wet patch to dry: higher = slower' }],
  uKPuddle: [1, { min: 0, max: 2, help: 'puddle — how dark and glossy the wet patch under melting ice is: higher = wetter, 0 = none' }],
});

/** Shattered ice melts over `melt` s; its puddle dries over `dry` s (both × the melt knob). */
const S = { melt: 1.6, dry: 2.6 };
/** A shatter: `n` chunks, `big` of them large, resting `rest` s before they melt. */
const X = { n: 11, big: 3, rest: 1.4 };
/** A Caltrops step's dust: how long it shows (s). Records at most MAX_STEPS at once, PER_STEP quads each. */
const D = { life: 0.9 };
const CAP_CHUNKS = 160, CAP_PUDDLES = 300, MAX_BURSTS = 8, PER_BURST = 80, MAX_STEPS = 16, PER_STEP = 18;
const G = 9.5;
const hash = (n: number): number => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };

/** One Caltrops stab on a walker: where its feet were and which way it was walking (unit; 0 if standing). */
interface Step { who: number; tick: number; seed: number; x: number; z: number; dx: number; dz: number }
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

// ---- a Caltrops step: a low puff of paving dust and a few ice chips at the feet, PER_STEP quads a step ----------------

const STEP_GLSL = /* glsl */ `
${KB.glsl}
uniform vec4 uD[${MAX_STEPS}];   // x, ground, z, age (s; below 0: none)
uniform vec4 uE[${MAX_STEPS}];   // walk dx, dz, seed
Particle emitParticle(float slot, float back) {
  Particle o = P0();
  int si = int(slot / ${PER_STEP}.0); float j = mod(slot, ${PER_STEP}.0), k = j + uE[si].z * 17.0;
  vec4 A = uD[si]; vec2 walk = uE[si].xy;
  float a = A.w - back;
  if (A.w < 0.0 || a < 0.0 || uKDust <= 0.0) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  vec3 rad = vec3(cos(ang), 0.0, sin(ang));
  if (j < 12.0) {
    // dust: soft puffs low on the paving, rolling out from the foot and back along the walk, swelling and thinning
    if (j >= 6.0 + 6.0 * min(1.0, uKDust - 0.5)) return o;
    float q = a / (${D.life.toFixed(2)} * (0.6 + 0.4 * rnd(k, 2.0)));
    if (q >= 1.0) return o;
    float e = 1.0 - exp(-5.0 * a);
    o.alive = true;
    o.pos = A.xyz + rad * (0.08 + 0.4 * rnd(k, 3.0)) * e - vec3(walk.x, 0.0, walk.y) * 0.25 * e + vec3(0.0, 0.06 + 0.22 * e * rnd(k, 4.0), 0.0);
    o.size = (0.16 + 0.3 * q) * (0.7 + 0.3 * min(uKDust, 2.0)) * (0.8 + 0.4 * rnd(k, 5.0));
    o.col = vec4(1.0, rnd(k, 6.0), 0.0, 0.32 * (1.0 - q) * smoothstep(0.0, 0.05, a));
    return o;
  }
  // ice chips knocked off the spikes: hopping up and out, glinting, gone as they land
  float q = a / (0.28 + 0.12 * rnd(k, 2.0));
  if (q >= 1.0) return o;
  vec3 v = rad * (0.5 + 1.0 * rnd(k, 3.0)) + vec3(0.0, 1.4 + 1.2 * rnd(k, 4.0), 0.0);
  vec3 p = A.xyz + v * a + vec3(0.0, -0.5 * ${G.toFixed(1)} * a * a, 0.0);
  if (p.y < A.y + 0.01) return o;
  o.alive = true; o.pos = p;
  o.size = 0.035 + 0.03 * rnd(k, 5.0); o.aspect = 0.55; o.rot = a * 14.0 + rnd(k, 6.0) * 6.28;
  o.col = vec4(0.0, rnd(k, 7.0), 0.0, 1.0 - q * q);
  return o;
}`;

const STEP_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 0.5) {
    // dust in the paving's own sandy grey, a little darker in its middle
    float m = exp(-dot(uv, uv) * 2.2) * col.w;
    vec3 c = mix(vec3(0.62, 0.57, 0.5), vec3(0.78, 0.74, 0.68), col.y) * (0.85 + 0.15 * length(uv));
    return vec4(c * m, m);
  }
  float d = abs(uv.x) + abs(uv.y);
  if (d > 1.0) return vec4(0.0);
  vec3 c = mix(vec3(0.12, 0.45, 0.55), vec3(1.2, 1.4, 1.5) * (0.6 + 0.8 * col.y), smoothstep(0.0, 0.6, 1.0 - d + 0.25 * uv.y));
  return vec4(c, 1.0) * col.w;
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
  /** Chunks: in the world scene, lit. */
  readonly meshes = new THREE.Group();
  heightAt: HeightAt = () => 0;
  private steps: Step[] = [];
  private bursts: Burst[] = [];
  private readonly chunks: THREE.InstancedMesh[] = [];
  private readonly puddles: THREE.InstancedMesh;
  private readonly puddleP: THREE.InstancedBufferAttribute;
  private readonly parts: ParticleBatch;
  private readonly dust: ParticleBatch;
  private readonly U = { uA: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4(0, 0, 0, -1)) }, uB: { value: Array.from({ length: MAX_BURSTS }, () => new THREE.Vector4()) }, ...KB.u };
  private readonly UD = { uD: { value: Array.from({ length: MAX_STEPS }, () => new THREE.Vector4(0, 0, 0, -1)) }, uE: { value: Array.from({ length: MAX_STEPS }, () => new THREE.Vector4()) }, ...KB.u };
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion();
  private p = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor() {
    const mat = iceMaterial();
    for (let v = 0; v < 2; v++) { const im = new THREE.InstancedMesh(blockGeometry(5113 + v * 419), mat, CAP_CHUNKS); im.name = 'ice.chunks'; this.chunks.push(im); }
    for (const im of this.chunks) { im.castShadow = true; im.frustumCulled = false; im.count = 0; this.meshes.add(im); }
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    this.puddleP = new THREE.InstancedBufferAttribute(new Float32Array(CAP_PUDDLES * 2), 2);
    pg.setAttribute('aP', this.puddleP);
    this.puddles = new THREE.InstancedMesh(pg, premulMaterial(new THREE.ShaderMaterial({ uniforms: { ...KB.u, ...FX_U }, vertexShader: PUDDLE_VERT, fragmentShader: PUDDLE_FRAG })), CAP_PUDDLES);
    this.puddles.frustumCulled = false; this.puddles.count = 0; this.puddles.renderOrder = -2; this.puddles.name = 'ice.puddles';
    this.parts = new ParticleBatch({ motion: BURST_GLSL, look: BURST_LOOK, cap: MAX_BURSTS * PER_BURST, uniforms: this.U, order: 5, soft: 0.15 });
    this.parts.u.uSeed.value = 811; this.parts.count = MAX_BURSTS * PER_BURST; this.parts.mesh.name = 'ice.shatter';
    this.dust = new ParticleBatch({ motion: STEP_GLSL, look: STEP_LOOK, cap: MAX_STEPS * PER_STEP, uniforms: this.UD, order: 4, soft: 0.1 });
    this.dust.u.uSeed.value = 1213; this.dust.count = MAX_STEPS * PER_STEP; this.dust.mesh.name = 'ice.caltrops.dust';
    this.group.add(this.puddles, this.parts.mesh, this.dust.mesh);
  }

  /** The longest a record can show (s). */
  private life(): number { return (X.rest + S.melt + S.dry) * KB.k.uKMelt.v + 1.5; }

  afterStep(w: World): void {
    const tick = w.clock[0], b = w.bodies, z = w.zones;
    for (let i = 0; i < b.kind.length; i++) {
      if (!b.kind[i]) continue;
      // the step's hits carry the tick they happened on, which the clock has already passed. A Caltrops stab is an Ice
      // hit that isn't a missile's, on a body standing in a Caltrops zone (effects.ts: the zone's own hit kind is other)
      const ht = b.lastHit[i];
      if (!(ht > 0 && ht >= tick - 2 && b.lastEl[i] === EL.ice && b.lastKind[i] === HIT_KIND.other) || this.steps.some((s) => s.tick === ht && s.who === i)) continue;
      let inCaltrops = false;
      for (let k = 0; k < z.type.length && !inCaltrops; k++) inCaltrops = z.type[k] === ZONE.caltrops && Math.hypot(b.x[i] - z.x[k], b.y[i] - z.y[k]) <= z.r[k] + b.r[i];
      if (!inCaltrops) continue;
      const l = Math.hypot(b.vx[i], b.vy[i]);
      this.steps.push({ who: i, tick: ht, seed: (ht * 31 + i * 17) % 9973, x: b.x[i], z: b.y[i], dx: l > 1e-6 ? b.vx[i] / l : 0, dz: l > 1e-6 ? b.vy[i] / l : 0 });
    }
    for (const e of w.events) {
      if (e.kind !== 'shatter' || e.who < 0 || this.bursts.some((r) => r.tick === tick && r.who === e.who)) continue;
      const j = e.who, l = Math.hypot(b.lastDX[j], b.lastDY[j]);
      this.bursts.push({ who: j, tick, seed: (tick * 13 + j * 7) % 9973, x: e.x, z: e.y, h: bodyHeight(w, j), r: Math.max(0.3, b.r[j]), dx: l > 1e-6 ? b.lastDX[j] / l : 0, dz: l > 1e-6 ? b.lastDY[j] / l : 0 });
    }
    this.steps = this.steps.filter((s) => tick - s.tick < D.life * 60 + 6);
    if (this.steps.length > MAX_STEPS) this.steps = this.steps.slice(this.steps.length - MAX_STEPS);
    this.bursts = this.bursts.filter((r) => tick - r.tick < this.life() * 60);
  }

  rewind(tick: number): void {
    this.steps = this.steps.filter((s) => s.tick <= tick); this.bursts = this.bursts.filter((r) => r.tick <= tick);
  }

  /** Draw at time t (s, the sim clock). */
  update(w: World, t: number, lights: SpellLights | null): void {
    const mk = KB.k.uKMelt.v;
    let np = 0;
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

    // ---- Caltrops steps: dust and chips at the feet ----
    let nd = 0;
    for (const st of this.steps) {
      const a = t - st.tick / 60;
      if (a < 0 || a > D.life || nd >= MAX_STEPS) continue;
      this.UD.uD.value[nd].set(st.x, this.heightAt(st.x, st.z), st.z, a);
      this.UD.uE.value[nd].set(st.dx, st.dz, st.seed, 0); nd++;
    }
    for (let i = nd; i < MAX_STEPS; i++) this.UD.uD.value[i].w = -1;
    this.dust.mesh.visible = nd > 0;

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

    this.chunks.forEach((im, v) => { im.count = nc[v]; im.instanceMatrix.needsUpdate = true; });
    this.puddles.count = np; this.puddles.instanceMatrix.needsUpdate = true; this.puddleP.needsUpdate = true;
    this.group.visible = np > 0 || nb > 0 || nd > 0;
    this.meshes.visible = nc[0] + nc[1] > 0;
  }

  /** Whether anything is drawn, so the host can skip the update. */
  get busy(): boolean { return this.steps.length > 0 || this.bursts.length > 0; }

  reset(): void {
    this.steps = []; this.bursts = [];
    for (const im of [...this.chunks, this.puddles]) im.count = 0;
    this.group.visible = this.meshes.visible = false;
  }

  dispose(): void {
    for (const im of this.chunks) im.geometry.dispose();
    (this.chunks[0].material as THREE.Material).dispose();
    this.puddles.geometry.dispose(); (this.puddles.material as THREE.Material).dispose(); this.parts.dispose(); this.dust.dispose();
  }
}
