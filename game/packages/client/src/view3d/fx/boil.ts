/**
 * A puddle boiling into steam (docs/reference/spell-concepts/steam/puddle-boil-1.jpg, panels 1 to 3; sim EV.boil), one
 * quick run of three moments over the water that went:
 *
 * 1. fire licks round the water's edge from the caster's side while big bubbles swell up in it and burst;
 * 2. the whole rim is thrown up in a crown of spray and beads, steam climbing from the middle;
 * 3. the steam rolls out thick over the damp stone: the sim's cloud, drawn by zone-fog.ts, which waits for STEAM_AT.
 *
 * The sim takes the water and makes its cloud at once; only the drawing takes this long. A pure function of the record
 * and the clock, kept per tick and cut back on a rewind. why: code/2026-12-22-dispel-boil-full
 */
import * as THREE from 'three';
import { EV, type World } from '@wizard-sim/sim';
import { GroundDecal, type HeightAt } from './decal';
import { OnHill } from './lean';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { SlotPool } from './ring-shape';
import { TickList } from './tick-list';

/** When (s) the crown goes up, how long it stands, and how long it all lasts. */
const BOIL = { crown: 0.32, crownFor: 0.5, life: 1.0 };
/** When (s after the boil) its cloud starts to roll out. */
export const STEAM_AT = 0.24;
/** Boils drawn at once. */
const MAX_BOILS = 4;

/** The water that went (its middle and radius), and which way its caster stood (radians, from the middle; the flames start there). */
interface Boil { tick: number; x: number; y: number; r: number; from: number; cx: number; cy: number }

const COMMON = /* glsl */ `
uniform float uAge, uR, uFrom;
uniform vec3 uC;
// the water's ragged edge
float edgeAt(float th) { return uR * (0.98 + 0.03 * sin(th * 2.0 + uC.x) + 0.035 * sin(th * 5.0 + uC.z * 2.0) + 0.025 * sin(th * 11.0 + uC.x * 3.0)); }
`;

/** The water as it boils off: pale and churning, drawn back to its middle as the crown goes up. */
const FILM = /* glsl */ `
${COMMON}
vec4 decal(vec3 wp) {
  vec2 d = wp.xz - uC.xz; float rr = length(d), th = atan(d.y, d.x), R = edgeAt(th);
  if (rr > R + 0.3) return vec4(0.0);
  float gone = smoothstep(${BOIL.crown.toFixed(2)}, ${(BOIL.crown + 0.4).toFixed(2)}, uAge);
  float k = (1.0 - smoothstep(R - 0.12, R, rr)) * (1.0 - gone);
  float damp = (1.0 - smoothstep(R - 0.1, R + 0.3, rr)) * (1.0 - smoothstep(0.7, 1.0, uAge));
  float churn = fbm3(vec3(wp.xz * 2.6, uAge * 7.0)), froth = smoothstep(0.52, 0.66, churn) * smoothstep(0.0, 0.25, uAge);
  float rim = smoothstep(R - 0.3, R - 0.12, rr) * k;
  vec3 c = mix(vec3(0.15, 0.36, 0.44), vec3(0.95, 1.0, 1.0), max(froth * 0.75, rim * 0.8));
  float a = k * mix(0.6, 0.85, max(froth, rim));
  return vec4(c * a, a) + vec4(0.02, 0.016, 0.012, 1.0) * damp * 0.28 * (1.0 - a);
}`;

/** On the floor, upright: the flames round the edge (kind 0), the crown's jets (kind 1). */
const N_FLAMES = 46, N_JETS = 34;
const STANDING = /* glsl */ `
${COMMON}
Particle emitParticle(float k, float back) {
  Particle o = P0();
  float a = uAge - back;
  if (k < ${N_FLAMES}.0) {
    // each flame lights as the fire runs round to it, both ways from the caster's side, and dies as the crown falls
    float side = (k + rnd(k, 1.0)) / ${N_FLAMES}.0 * 2.0 - 1.0, th = uFrom + side * 3.14159;
    float t = a - abs(side) * 0.26, live = ${(BOIL.crown + 0.32).toFixed(2)} - abs(side) * 0.26 + 0.12 * rnd(k, 2.0);
    if (t < 0.0 || t > live) return o;
    float q = t / live, s = sin(min(1.0, q * 2.2) * 1.5708) * (1.0 - q * q * q);
    o.alive = true;
    o.pos = uC + vec3(cos(th), 0.0, sin(th)) * (edgeAt(th) + 0.02 + 0.12 * (rnd(k, 3.0) - 0.4));
    o.size = (0.3 + 0.34 * rnd(k, 4.0)) * s * (0.85 + 0.15 * sin(a * 40.0 + k * 3.0)); o.aspect = 0.62;
    o.rot = 0.3 * sin(a * 13.0 + k * 1.7);
    o.col = vec4(0.0, q, rnd(k, 5.0), min(1.0, t / 0.04));
    return o;
  }
  // a jet of the crown: thrown up from the rim and out, falling back
  float j = k - ${N_FLAMES}.0, th = (j + rnd(k, 1.0) * 0.8) / ${N_JETS}.0 * 6.2831853;
  float t = a - ${BOIL.crown.toFixed(2)} - 0.07 * rnd(k, 2.0), T = ${BOIL.crownFor.toFixed(2)} * (0.7 + 0.3 * rnd(k, 3.0));
  if (t < 0.0 || t > T) return o;
  float q = t / T, h = 1.0 - pow(2.0 * min(1.0, q * 0.9 + 0.12) - 1.0, 2.0);
  o.alive = true;
  o.pos = uC + vec3(cos(th), 0.0, sin(th)) * (edgeAt(th) * 0.94 + 0.35 * q);
  o.size = (0.26 + 0.42 * rnd(k, 4.0)) * h * (0.8 + 0.18 * uR); o.aspect = 0.62 + 0.3 * rnd(k, 6.0);
  o.rot = cos(th) * 0.5;
  o.col = vec4(1.0, q, rnd(k, 5.0), 1.0 - smoothstep(0.75, 1.0, q));
  return o;
}`;
const STANDING_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float y = uv.y;
  if (col.x < 0.5) {
    // a tongue of flame: round at its foot, licking to a point
    float w = mix(0.95, 0.04, smoothstep(0.05, 1.0, y)) * smoothstep(-0.08, 0.12, y);
    float e = 1.0 - smoothstep(w * 0.45, w, abs(uv.x + 0.22 * sin(y * 5.0 + col.z * 6.28 - col.y * 9.0) * y));
    float a = e * (1.0 - smoothstep(0.8, 1.0, y)) * col.w;
    return vec4(fireRamp(0.24 + 0.45 * y + 0.3 * (1.0 - e) + 0.15 * col.z) * a, a * 0.9);
  }
  // a jet of water: a broad foot narrowing to a neck, a bead at its tip; white at the edges, clear in its body
  float neck = mix(0.95, 0.13, pow(clamp(y / 0.8, 0.0, 1.0), 0.75)), bead = 0.26 * sqrt(max(0.0, 1.0 - pow((y - 0.84) / 0.14, 2.0)));
  float bend = 0.18 * sin(y * 4.0 + col.z * 6.28), w = max(y < 0.86 ? neck : 0.0, bead), x = abs(uv.x - bend * y);
  if (w <= 0.01) return vec4(0.0);
  float in1 = 1.0 - smoothstep(w * 0.8, w, x), rim = smoothstep(w * 0.35, w * 0.85, x);
  float a = in1 * mix(0.5, 0.95, rim) * smoothstep(0.0, 0.1, y) * col.w;
  return vec4(mix(vec3(0.5, 0.72, 0.74), vec3(1.3, 1.32, 1.28), max(rim, y * 0.6)) * a, a);
}`;

/** In the air: the bubbles (kind 0), their burst rings (1), the crown's beads (2). */
const N_BUBBLES = 34, N_BEADS = 60;
const BITS = /* glsl */ `
${COMMON}
Particle emitParticle(float k, float back) {
  Particle o = P0();
  float a = uAge - back;
  if (k < ${N_BUBBLES}.0) {
    // a bubble swells out of the water, stands a moment and pops; they come faster and bigger until the crown
    float born = pow(rnd(k, 1.0), 0.8) * ${(BOIL.crown + 0.06).toFixed(2)}, T = 0.12 + 0.14 * rnd(k, 2.0), t = a - born;
    if (t < 0.0 || t > T + 0.05) return o;
    float th = rnd(k, 3.0) * 6.2831853, rr = edgeAt(th) * 0.82 * sqrt(rnd(k, 4.0));
    float big = (k < 6.0 ? 0.34 : 0.1 + 0.15 * rnd(k, 5.0)) * (0.7 + 0.18 * uR), q = min(1.0, t / T);
    o.alive = true;
    o.pos = uC + vec3(cos(th) * rr, 0.03 + big * 0.25 * q, sin(th) * rr);
    float pop = max(0.0, t - T) / 0.05;
    o.size = big * (pop > 0.0 ? 1.0 + 0.5 * pop : sqrt(q)); o.col = vec4(pop > 0.0 ? 1.0 : 0.0, 0.0, 0.0, (1.0 - pop) * (1.0 - smoothstep(0.3, 0.4, a)));   // (gone as the steam covers them)
    return o;
  }
  // a bead thrown off the crown, falling
  float t = a - ${BOIL.crown.toFixed(2)} - 0.08 * rnd(k, 1.0), T = 0.42 + 0.22 * rnd(k, 2.0);
  if (t < 0.0 || t > T) return o;
  float th = rnd(k, 3.0) * 6.2831853, d = edgeAt(th) * 0.95 + (0.6 + 1.7 * rnd(k, 4.0)) * t;
  float y = 0.15 + (2.6 + 2.6 * rnd(k, 5.0)) * t - 8.0 * t * t;
  if (y < 0.02) return o;
  o.alive = true;
  o.pos = uC + vec3(cos(th) * d, y, sin(th) * d);
  o.size = 0.045 + 0.075 * rnd(k, 6.0) * rnd(k, 7.0); o.stretch = 0.018;
  o.col = vec4(2.0, 0.0, 0.0, 1.0 - smoothstep(0.8, 1.0, t / T));
  return o;
}`;
const BITS_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r = length(uv), s = col.w;
  if (r > 1.0) return vec4(0.0);
  if (col.x < 0.5) {
    // a bubble: a clear dome, its rim bright, a glint high on one side and the fire's warmth low on the other
    float rim = smoothstep(0.7, 0.95, r) * (1.0 - smoothstep(0.96, 1.0, r)), glint = 1.0 - smoothstep(0.1, 0.2, length((uv - vec2(-0.36, 0.42)) * vec2(1.0, 1.5)));
    float warm = smoothstep(0.35, 0.85, r) * smoothstep(-0.1, -0.8, uv.y);
    float a = (0.24 + 0.7 * rim + glint * 0.7) * s;
    vec3 c = mix(vec3(0.55, 0.78, 0.78), vec3(1.35, 1.35, 1.3), clamp(rim + glint, 0.0, 1.0));
    return vec4((c + vec3(0.9, 0.42, 0.1) * warm * 0.7) * min(a, 1.0), min(a, 1.0));
  }
  if (col.x < 1.5) { float a = smoothstep(0.72, 0.86, r) * (1.0 - smoothstep(0.9, 1.0, r)) * s * 0.8; return vec4(vec3(1.2) * a, a); }
  float a = (1.0 - smoothstep(0.75, 1.0, r)) * s;
  return vec4(mix(vec3(0.55, 0.78, 0.82), vec3(1.5), 1.0 - smoothstep(0.0, 0.7, length(uv - vec2(-0.2, 0.25)))) * a, a * 0.9);
}`;

class Slot {
  readonly group = new THREE.Group();
  private readonly U = { uAge: { value: 0 }, uR: { value: 1 }, uFrom: { value: 0 }, uC: { value: new THREE.Vector3() } };
  private readonly film: GroundDecal;
  private readonly standing: ParticleBatch;
  private readonly bits: ParticleBatch;
  private readonly hill: OnHill;
  private covered = '';

  constructor(seed: number) {
    this.film = new GroundDecal({ look: FILM, uniforms: this.U, order: -1, step: 0.25 });
    this.standing = new ParticleBatch({ motion: STANDING, look: STANDING_LOOK, uniforms: this.U, cap: N_FLAMES + N_JETS, upright: true, soft: 0.05, order: 3 });
    this.bits = new ParticleBatch({ motion: BITS, look: BITS_LOOK, uniforms: this.U, cap: N_BUBBLES + N_BEADS, soft: 0.03, order: 4 });
    this.standing.u.uSeed.value = seed; this.bits.u.uSeed.value = seed + 3;
    this.film.mesh.name = 'boil.water'; this.standing.mesh.name = 'boil.rim'; this.bits.mesh.name = 'boil.bits';
    this.group.add(this.film.mesh, this.standing.mesh, this.bits.mesh);
    this.hill = new OnHill(this.group);
  }

  draw(b: Boil, age: number, heightAt: HeightAt): void {
    const key = `${b.tick}:${b.x}:${b.y}`, p = b.r * 1.2 + 0.4;
    this.group.visible = true;
    this.U.uAge.value = age; this.U.uR.value = b.r; this.U.uFrom.value = b.from; this.U.uC.value.set(b.x, heightAt(b.x, b.y), b.y);
    this.hill.lay(heightAt, b.x, b.y, b.r);
    if (this.covered !== key) { this.covered = key; this.film.heightAt = heightAt; this.film.cover({ x0: b.x - p, z0: b.y - p, x1: b.x + p, z1: b.y + p }); }
  }

  hide(): void { this.group.visible = false; }
  dispose(): void { this.film.dispose(); this.standing.dispose(); this.bits.dispose(); }
}

/** Every puddle boiling now. */
export class BoilFx {
  readonly group = new THREE.Group();
  private readonly list = new TickList<Boil>((b) => b, () => BOIL.life + 0.1);
  private readonly slots = new SlotPool(this.group, (i) => new Slot(401 + i * 19), MAX_BOILS);

  constructor(private readonly heightAt: HeightAt) { this.slots.at(0).hide(); }   // one made up front: its shaders compile in the stage's warm-up

  afterStep(w: World): void {
    const tick = w.clock[0], b = w.bodies;
    for (const e of w.events) {
      if (e.ev !== EV.boil || this.list.some((o) => o.tick === tick && o.cx === e.x && o.cy === e.y)) continue;
      const x = e.x2 ?? e.x, y = e.y2 ?? e.y, src = e.who >= 0 && b.kind[e.who] ? e.who : -1;
      this.list.push({ tick, x, y, r: Math.max(0.5, e.r2 ?? e.amount ?? 1), from: src < 0 ? 0 : Math.atan2(b.y[src] - y, b.x[src] - x), cx: e.x, cy: e.y });
    }
    if (this.list.length) this.list.prune(tick);
  }

  rewind(tick: number): void { this.list.rewind(tick); }
  reset(): void { this.list.reset(); this.slots.hideFrom(0); }

  /** When (s, the sim clock) the cloud a boil left at (x, y) starts to roll out, or null if no boil just made it. */
  steamFrom(x: number, y: number): number | null {
    const b = this.list.items.find((o) => o.cx === x && o.cy === y);
    return b ? b.tick / 60 + STEAM_AT : null;
  }

  /** Draw at time t (s, the sim clock). */
  update(t: number, lights: SpellLights | null): void {
    const live = this.list.items.filter((b) => t >= b.tick / 60 && t < b.tick / 60 + BOIL.life).slice(-MAX_BOILS);
    this.slots.each(live.length, (s, i) => {
      const b = live[i], age = t - b.tick / 60;
      s.draw(b, age, this.heightAt);
      lights?.add(b.x, this.heightAt(b.x, b.y) + 0.5, b.y, 0xff9a40, 2.2 * Math.max(0, 1 - age / 0.7), b.r + 2);
    });
  }

  dispose(): void { this.slots.dispose(); }
}
