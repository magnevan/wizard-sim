/**
 * Life's casts on the ground (life.ts is the host, which keeps their records): the Healing ring and palm (`RingSlot`, a
 * rolling wave of green-gold air with riders) and the Healing spring (`SpringSlot`, a meadow of glowing grass). Each
 * slot draws one cast from its record and the clock.
 */
import * as THREE from 'three';
import { FAN_K } from './glsl';
import { GroundDecal, type HeightAt } from './decal';
import { OnHill } from './lean';
import { NovaRing } from './nova-ring';
import { ParticleBatch } from './particles';
import { EXTRAS, extrasUniforms, KR, KS, MOTE } from './life-kit';

// ---- the ring and the burst ---------------------------------------------------------------------------------------------

const FAN = /* glsl */ `
uniform float uFace, uHalf;
${FAN_K}`;

/** The wave of air: a soft green-gold wall, swirling wisps rolling up through it, its top a drifting crest. */
const AIR = /* glsl */ `
${KR.glsl}
uniform float uFade, uClock;
${FAN}
vec4 look(vec2 p) {
  float y = p.y / max(uHeight, 1e-3), fan = fanK(p.x);
  if (uFade <= 0.0 || fan <= 0.0) return vec4(0.0);
  float n = fbm3(vec3(cos(p.x) * 3.0, sin(p.x) * 3.0, y * 1.5 - uClock * 1.2));
  float top = 0.5 + 0.5 * n;
  if (y > top) return vec4(0.0);
  float body = (1.0 - smoothstep(top - 0.3, top, y)) * smoothstep(0.0, 0.1, y);
  float swirl = fbm3(vec3(p.x * 7.0 + y * 2.5 - uClock * 1.8, y * 3.0 - uClock * 0.8, 2.0));
  float wisp = smoothstep(0.5, 0.78, swirl);
  vec3 c = mix(vec3(0.22, 0.75, 0.14), vec3(1.2, 1.35, 0.6), wisp);
  float a = min(1.0, (0.32 + 0.75 * wisp) * body * uFade * fan * uKGlow);
  return vec4(c * a, a * 0.3);
}`;

export const N_RIDE = 220;

const RIDE_MOTION = /* glsl */ `
${KR.glsl}
${EXTRAS}
uniform vec3 uC; uniform float uFront, uFade, uAge, uN, uLife;
${FAN}
Particle emitParticle(float k, float back) {
  Particle o = P0();
  if (k > (50.0 + uN * 25.0) * uKDensity) return o;
  float a = uAge - back;
  if (a < 0.0 || uFade <= 0.0) return o;
  float ang = rnd(k, 1.0) * 6.2831853;
  if (fanK(ang) <= 0.0) return o;
  // riding the front, lagging a little, swirling round and rising as the wave rolls out
  float d = uFront * (0.72 + 0.32 * rnd(k, 2.0)), sw = (rnd(k, 3.0) - 0.5) * 2.0 * a;
  float ang2 = ang + sw / max(d, 0.6);
  float y = 0.12 + 0.6 * rnd(k, 4.0) * uKHeight + a * (0.5 + 1.3 * rnd(k, 5.0));
  o.alive = true;
  o.pos = uC + vec3(cos(ang2) * d, y, sin(ang2) * d);
  bool leaf = rnd(k, 6.0) < 0.4;
  o.size = leaf ? 0.14 + 0.07 * rnd(k, 7.0) : 0.05 + 0.05 * rnd(k, 7.0);
  o.aspect = leaf ? 0.5 : 1.0;
  o.rot = rnd(k, 8.0) * 6.28 + a * (rnd(k, 9.0) - 0.5) * 9.0;
  o.col = vec4(leaf ? 1.0 : 0.0, uFade * (1.0 - smoothstep(0.65, 1.0, a / uLife)), rnd(k, 10.0), 0.0);
  o.data = extraOf(k, 21.0);
  return o;
}`;

const RIDE_LOOK = /* glsl */ `
${KR.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (col.x > 0.5) {
    // a leaf of light: pointed at both ends, a bright midrib, green to gold; carrying an extra, in its colour round a
    // gold-white midrib
    float e = uv.x * uv.x * 1.0 + uv.y * uv.y * 0.55 + abs(uv.y) * 0.25;
    float m = 1.0 - smoothstep(0.75, 1.0, e), rib = exp(-uv.x * uv.x * 60.0) * m;
    vec3 c = data.w > 0.5 ? mix(data.xyz, vec3(1.5, 1.45, 0.9), rib * 0.6) : mix(vec3(0.14, 0.7, 0.08), vec3(1.3, 1.35, 0.6), 0.25 * col.z + rib * 0.8);
    float a = m * col.y * uKGlow;
    return vec4(c * a, a * 0.6);
  }
  if (data.w > 0.5) {
    // a mote in an extra's colour, white at its core
    float r2 = dot(uv, uv), core = exp(-r2 * 14.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502), k = col.y * uKGlow;
    return vec4(mix(data.xyz, vec3(1.6, 1.55, 1.3), core * 0.4) * (halo * 0.95 + core * 0.6) * k, halo * 0.35 * k);
  }
  return mote(uv, col.z, col.y * uKGlow);
}`;

/** Timing (s): the wave thrown out under drag, its life. */
export const R = { throw: 0.5, drag: 4, life: 1.1 };

export const easeDrag = (a: number, T: number, k: number): number => (1 - Math.exp(-k * a)) / (1 - Math.exp(-k * T));

export const ringLife = (): number => R.life * KR.k.uKLife.v + 0.3;

/** A brief green glow on the ground: a band just inside the front and a fainter wash behind it, fading with the wave. */
const RING_GROUND = /* glsl */ `
${KR.glsl}
uniform vec2 uGC; uniform float uGR, uGF, uGFace, uGHalf;
vec4 decal(vec3 wp) {
  if (uGF <= 0.0) return vec4(0.0);
  vec2 d = wp.xz - uGC; float r = length(d);
  if (r > uGR + 0.4) return vec4(0.0);
  if (uGHalf < 3.1) { float dd = abs(atan(sin(atan(d.y, d.x) - uGFace), cos(atan(d.y, d.x) - uGFace))); if (dd > uGHalf * 1.08) return vec4(0.0); }
  float band = exp(-pow((r - uGR * 0.92) / 0.45, 2.0)), wash = 0.25 * (1.0 - smoothstep(0.0, uGR, r));
  float n = 0.7 + 0.3 * vnoise3(vec3(wp.xz * 2.0, 5.0));
  float k = (band + wash) * n * uGF * uKGround;
  return vec4(vec3(0.3, 0.85, 0.15) * k * 0.6, k * 0.22);
}`;

export class RingSlot {
  readonly group = new THREE.Group();
  readonly air: NovaRing;
  readonly ride: ParticleBatch;
  readonly F = { uFace: { value: 0 }, uHalf: { value: Math.PI } };
  readonly A = { uFade: { value: 0 }, uClock: { value: 0 }, ...this.F, ...KR.u };
  readonly P = { uC: { value: new THREE.Vector3() }, uFront: { value: 0 }, uFade: { value: 0 }, uAge: { value: 0 }, uN: { value: 3 }, uLife: { value: 1 }, ...extrasUniforms(), ...this.F, ...KR.u };
  readonly G = { uGC: { value: new THREE.Vector2() }, uGR: { value: 1 }, uGF: { value: 0 }, uGFace: { value: 0 }, uGHalf: { value: Math.PI }, ...KR.u };
  readonly ground: GroundDecal;
  readonly hill: OnHill;
  private covered = '';
  constructor(seed: number, heightAt: HeightAt) {
    this.air = new NovaRing({ look: AIR, uniforms: this.A, columns: 256, soft: 0.15, order: 2 });
    this.ride = new ParticleBatch({ motion: RIDE_MOTION, look: RIDE_LOOK, cap: N_RIDE, uniforms: this.P, order: 5, soft: 0.1 });
    this.ride.u.uSeed.value = seed; this.ride.count = N_RIDE;
    this.ground = new GroundDecal({ look: RING_GROUND, uniforms: this.G, order: -1, step: 0.25 }, heightAt);
    this.air.mesh.name = 'life.ring'; this.ride.mesh.name = 'life.ring.leaves'; this.ground.mesh.name = 'life.ring.ground';
    this.group.add(this.ground.mesh, this.air.mesh, this.ride.mesh);
    this.hill = new OnHill(this.group);
  }
  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r + 0.6;
    this.ground.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }
  hide(): void { this.group.visible = false; }
  dispose(): void { this.air.dispose(); this.ride.dispose(); this.ground.dispose(); }
}

// ---- the spring ---------------------------------------------------------------------------------------------------

export const N_GRASS = 700, N_SPRING_MOTES = 60;

const GRASS_MOTION = /* glsl */ `
${KS.glsl}
${EXTRAS}
uniform vec3 uC; uniform float uR, uGrow, uFade, uTime, uN;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  if (k >= uN) return o;
  float a = rnd(k, 1.0) * 6.2831853, rr = sqrt(rnd(k, 2.0)) * uR * 0.95;
  // each blade grows in its own moment, the middle first; all of it wilts together as the spring runs out
  float gk = clamp(uGrow * 1.7 - rnd(k, 5.0) * 0.5 - rr / max(uR, 0.1) * 0.3, 0.0, 1.0);
  float edge = 1.0 - smoothstep(0.8, 1.0, rr / max(uR, 0.1));
  bool flower = rnd(k, 3.0) < 0.1 * uKFlowers;
  float h = (flower ? 0.4 + 0.2 * rnd(k, 4.0) : 0.2 + 0.32 * rnd(k, 4.0)) * uKHeight * gk * uFade * (0.55 + 0.45 * edge);
  if (h < 0.01) return o;
  o.alive = true;
  o.pos = uC + vec3(cos(a) * rr, 0.0, sin(a) * rr);
  o.size = h * 0.5;
  o.aspect = flower ? 0.6 : 0.22 + 0.1 * rnd(k, 6.0);
  o.rot = (sin(uTime * 1.6 + o.pos.x * 1.3 + o.pos.z * 0.9) * 0.22 + (rnd(k, 7.0) - 0.5) * 0.3) * uKSway;
  o.col = vec4(flower ? 1.0 : 0.0, gk * uFade, rnd(k, 8.0), 0.0);
  o.data = extraOf(k, 11.0);
  return o;
}`;

const GRASS_LOOK = /* glsl */ `
${KS.glsl}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  // upright: uv.y 0 at the base to 1 at the top
  if (col.x > 0.5) {
    // a flower of light on a thin stem: a five-petal head at the top
    vec2 q = vec2(uv.x, (uv.y - 0.78) * 3.2);
    float r = length(q), th = atan(q.y, q.x), pet = 0.55 + 0.45 * cos(th * 5.0);
    float head = 1.0 - smoothstep(0.45 * pet, 0.62 * pet + 0.12, r), stem = step(uv.y, 0.72) * (1.0 - smoothstep(0.06, 0.16, abs(uv.x)));
    vec3 petal = data.w > 0.5 ? data.xyz : vec3(1.6, 1.3, 0.55);
    vec3 c = head > 0.01 ? mix(vec3(1.7, 1.65, 1.2), petal, smoothstep(0.0, data.w > 0.5 ? 0.25 : 0.5, r)) : vec3(0.3, 0.7, 0.2);
    float m = max(head, stem * 0.8);
    float a = m * col.y;
    return vec4(c * a * uKGlow, a * 0.75);
  }
  // a blade: tapered to the tip, dark green at the root to glowing gold-green at the tip
  float w = 1.0 - uv.y, m = (1.0 - smoothstep(w * 0.4, w + 0.001, abs(uv.x))) * smoothstep(0.0, 0.05, uv.y);
  // a blade carrying an extra: green at the root, the extra's colour glowing up to the tip
  vec3 tip = data.w > 0.5 ? data.xyz * (1.0 + 0.35 * col.z) : mix(vec3(0.6, 1.25, 0.35), vec3(1.35, 1.35, 0.6), col.z);
  vec3 c = mix(vec3(0.12, 0.42, 0.1), tip, data.w > 0.5 ? smoothstep(0.0, 0.7, uv.y) : smoothstep(0.1, 0.95, uv.y));
  float a = m * col.y;
  return vec4(c * a * (0.6 + 0.4 * uKGlow), a * 0.8);
}`;

const SPRING_MOTES = /* glsl */ `
${KS.glsl}
${EXTRAS}
uniform vec3 uC; uniform float uR, uGrow, uFade, uTime;
Particle emitParticle(float k, float back) {
  Particle o = P0();
  if (k > 40.0 * uKGlow) return o;
  float per = 1.6 + rnd(k, 1.0), ph = fract(uTime / per + rnd(k, 2.0)), cyc = floor(uTime / per + rnd(k, 2.0));
  float a = rnd(k + cyc * 13.0, 3.0) * 6.2831853, rr = sqrt(rnd(k + cyc * 13.0, 4.0)) * uR * 0.9;
  o.alive = true;
  o.pos = uC + vec3(cos(a) * rr + sin(ph * 4.0 + k) * 0.08, 0.1 + ph * 1.5, sin(a) * rr);
  o.size = 0.035 + 0.03 * rnd(k, 5.0);
  o.col = vec4(rnd(k, 6.0), sin(3.14159 * ph) * uFade * min(1.0, uGrow * 1.5), 0.0, 0.0);
  o.data = extraOf(k + cyc * 13.0, 14.0);
  return o;
}`;

const MOTES_LOOK = (K: { glsl: string }) => /* glsl */ `
${K.glsl}
${MOTE}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  if (data.w < 0.5) return mote(uv, col.x, col.y * uKGlow);
  // a mote in an extra's colour, white at its core
  float r2 = dot(uv, uv), core = exp(-r2 * 14.0), halo = max(0.0, (exp(-r2 * 3.0) - 0.0498) / 0.9502), k = col.y * uKGlow;
  return vec4(mix(data.xyz, vec3(1.6, 1.55, 1.3), core * 0.4) * (halo * 0.95 + core * 0.6) * k, halo * 0.35 * k);
}`;

/** The meadow's ground: the paving tinted green under the grass, patchy, its edge broken. */
const MEADOW = /* glsl */ `
${KS.glsl}
uniform vec2 uMC; uniform float uMR, uMFade, uMGrow;
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uMC; float r = length(d) / max(uMR, 0.1);
  if (r > 1.15 || uMFade <= 0.0) return vec4(0.0);
  float edge = 1.0 - smoothstep(0.75, 1.0, r + (vnoise3(vec3(wp.xz * 2.0, 1.0)) - 0.5) * 0.3);
  float patchy = 0.55 + 0.45 * vnoise3(vec3(wp.xz * 1.4, 3.0));
  float m = edge * patchy * uMFade * clamp(uMGrow * 1.5, 0.0, 1.0);
  return vec4(vec3(0.16, 0.4, 0.1) * m * 0.55 + vec3(0.25, 0.5, 0.12) * m * 0.25 * uKGlow, m * 0.42);
}`;

export class SpringSlot {
  readonly group = new THREE.Group();
  readonly grass: ParticleBatch;
  readonly motes: ParticleBatch;
  readonly ground: GroundDecal;
  readonly P = {
    uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uGrow: { value: 0 }, uFade: { value: 0 }, uTime: { value: 0 }, uN: { value: 0 },
    ...extrasUniforms(),
    ...KS.u,
  };
  readonly D = { uMC: { value: new THREE.Vector2() }, uMR: { value: 1 }, uMFade: { value: 0 }, uMGrow: { value: 0 }, ...KS.u };
  readonly hill: OnHill;
  private covered = '';
  constructor(seed: number, heightAt: HeightAt) {
    this.grass = new ParticleBatch({ motion: GRASS_MOTION, look: GRASS_LOOK, cap: N_GRASS, uniforms: this.P, upright: true, order: 3, soft: 0.05 });
    this.motes = new ParticleBatch({ motion: SPRING_MOTES, look: MOTES_LOOK(KS), cap: N_SPRING_MOTES, uniforms: this.P, order: 5, soft: 0.1 });
    this.ground = new GroundDecal({ look: MEADOW, uniforms: this.D, order: -1, step: 0.25 }, heightAt);
    this.grass.u.uSeed.value = seed; this.motes.u.uSeed.value = seed + 7;
    this.grass.count = N_GRASS; this.motes.count = N_SPRING_MOTES;
    this.grass.mesh.name = 'life.spring'; this.motes.mesh.name = 'life.spring.motes'; this.ground.mesh.name = 'life.spring.ground';
    this.group.add(this.ground.mesh, this.grass.mesh, this.motes.mesh);
    this.hill = new OnHill(this.group);
  }
  cover(key: string, x: number, z: number, r: number): void {
    if (this.covered === key) return;
    this.covered = key; const p = r * 1.2 + 0.3;
    this.ground.cover({ x0: x - p, z0: z - p, x1: x + p, z1: z + p });
  }
  hide(): void { this.group.visible = false; }
  dispose(): void { this.grass.dispose(); this.motes.dispose(); this.ground.dispose(); }
}
