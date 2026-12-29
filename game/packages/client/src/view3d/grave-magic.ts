/**
 * The necromancer's magic while everybody stands still (sim moment.ts). Calling his next dead: his shovel splits the ground, which
 * darkens round it and glows green in the cracks; souls come up out of the graves and are drawn into his lantern, which grows brighter
 * with each; and as he brings it down, a wave runs out over the ground, every grave it passes flares up, and so does the ground where
 * each of the dead then stands. With nobody left to call, a few dim souls rise, never reach him and go out grey, his lantern sinks
 * with them, and only then burns up once more. All of it follows from how far along the moment is, and dies away by itself once that
 * is over; cut short, the call goes straight to the wave.
 * why: design/2026-12-29-the-fight-stands-still
 */
import * as THREE from 'three';
import { MOMENT, bonds, markerOf, moment, SIM_HZ, type World } from '@wizard-sim/sim';
import { CALL, isHis } from '../call-times';
import { GroundDecal } from './fx/decal';
import type { Glow } from './fx/lights';
import { ParticleBatch } from './fx/particles';
import { sceneX, sceneZ, simX, simY } from './scene-map';

/** s in which what is left of it dies away once the moment is over. */
const DIES = 1.4;
/** u from him that the sheet on the ground reaches. */
const REACH = 24;
/** The graves that have a heap of earth (places.mjs barrow), and the most of the dead that a flare is drawn under. */
const GRAVES = 4, RISERS = 12;
const N = { souls: 46, flames: 10 + GRAVES * 5 + RISERS * 3, sparks: 70 } as const;
/** The y of a grave the land doesn't have. */
const NONE = -1000;

/** Linear light: the green of what holds the dead up (bonds.ts), which only adds; on sunlit sand it needs the dark under it to show. */
const COLOR = /* glsl */ `
const vec3 DEEP = vec3(0.0, 0.14, 0.07), DIM = vec3(0.012, 0.5, 0.22), BRIGHT = vec3(0.09, 1.15, 0.5), HOT = vec3(0.75, 2.2, 1.35);
vec3 soulRamp(float h) { return h < 0.5 ? mix(DEEP, DIM, h * 2.0) : h < 0.85 ? mix(DIM, BRIGHT, (h - 0.5) / 0.35) : mix(BRIGHT, HOT, (h - 0.85) / 0.15); }`;
const WHEN = /* glsl */ `uniform float uT, uFail; uniform vec3 uLamp, uHit, uHim; uniform vec3 uGraves[${GRAVES}]; uniform vec4 uRisers[${RISERS}]; uniform vec2 uLean;
float floorAt(vec2 q) { return uHim.y + dot(uLean, q - uHim.xz); }
const float STRIKE = ${CALL.strike.toFixed(2)}, FIRST = ${CALL.first.toFixed(2)}, LAST = ${CALL.last.toFixed(2)}, DOWN = ${CALL.down.toFixed(2)};
float reach(float t) { float s = max(0.0, t - DOWN); return 30.0 * s + 14.0 * s * s; }`;

const GROUND = `${COLOR}${WHEN}
vec4 decal(vec3 wp) {
  vec2 q = wp.xz - uHit.xz, h = wp.xz - uHim.xz; float d = length(q), dh = length(h), t = uT;
  if (dh > ${(REACH - 0.5).toFixed(1)}) return vec4(0.0);
  float n = fbm3(vec3(wp.xz * 0.55, t * 0.25)), fine = vnoise3(vec3(wp.xz * 2.6, 3.0));
  if (uFail > 0.5) {
    float dark = smoothstep(0.2, 1.0, t) * (1.0 - smoothstep(2.0, 8.0, dh + n * 3.0)) * 0.6;
    float pool = exp(-dh * dh * 0.6) * (0.35 * smoothstep(0.1, 0.6, t) * (1.0 - smoothstep(1.2, 2.0, t)) + 0.9 * smoothstep(2.2, 2.5, t));
    return vec4(DIM * pool * 0.7 + vec3(0.004, 0.012, 0.01) * dark, dark);
  }
  float on = smoothstep(STRIKE, STRIKE + 0.12, t), since = t - STRIKE;
  // the light goes out of the ground round the blade
  float dark = on * (1.0 - smoothstep(0.25, 1.0, (d + (n - 0.5) * 4.0) / (2.0 + 9.0 * smoothstep(0.0, 0.9, since)))) * (1.0 - 0.7 * smoothstep(DOWN, DOWN + 0.5, t)) * 0.78;
  // cracks from the blade outwards, each forking once
  float far = 6.4 * (1.0 - exp(-since * 5.0)), crack = 0.0, a = atan(q.y, q.x);
  for (int i = 0; i < 9; i++) {
    float k = float(i), to = (k + 0.7 * rnd(k, 3.0)) * 0.698, len = far * (0.5 + 0.5 * rnd(k, 5.0));
    float bend = 0.42 * (vnoise3(vec3(d * 1.1, k * 7.3, 1.0)) - 0.5) + 0.1 * (vnoise3(vec3(d * 4.0, k * 5.1, 2.0)) - 0.5);
    for (int f = 0; f < 2; f++) {
      float off = a - to - bend - (f == 1 ? 0.34 * smoothstep(0.35, 1.0, d / len) * (rnd(k, 9.0) > 0.5 ? 1.0 : -1.0) : 0.0); off = atan(sin(off), cos(off));
      float w = 0.13 * (1.0 - d / max(len, 0.01)) + 0.015, s = abs(off) * d;
      if (d < len && cos(off) > 0.0) crack = max(crack, 0.95 * (1.0 - smoothstep(w * 0.2, w, s)) * (1.0 - 0.45 * d / len) + 0.34 * exp(-s * s * 9.0) * (1.0 - d / len));
    }
  }
  crack *= on * (0.8 + 0.2 * sin(t * 21.0 + d * 3.0));
  // the blow itself
  float r1 = 7.5 * (1.0 - exp(-since * 4.5)), ring = on * exp(-pow((d - r1) * 1.6, 2.0)) * exp(-since * 3.6) * smoothstep(0.3, 0.75, n);
  // the wave: light that licks outwards over the ground in tongues, torn open in places, not a ring that hits you
  float R = reach(t), run = step(DOWN, t), gone = 1.0 - smoothstep(13.0, ${REACH.toFixed(1)}, R), tongue = fbm3(vec3(h / max(dh, 0.1) * 5.0, dh * 0.12)), x = dh - R + tongue * 5.0 - 2.5;
  float front = run * gone * exp(-x * x * (x > 0.0 ? 2.5 : 0.35)) * smoothstep(0.32, 0.62, fine * 0.4 + tongue * 0.65), wake = run * gone * step(x, 0.0) * exp(x * 0.42) * smoothstep(0.35, 0.75, fine * 0.5 + n * 0.6);
  float heat = clamp(crack, 0.0, 1.0);
  vec3 c = soulRamp(heat) * heat * 1.3 + BRIGHT * ring * 0.4 + soulRamp(front * 0.72) * front * (0.5 + 0.5 * fine) + DIM * wake * 0.8;
  float a2 = max(max(dark, heat * 0.85), max(front * 0.6, wake * 0.6));
  return vec4(c + vec3(0.003, 0.012, 0.009) * dark, a2);
}`;

const SOUL = `${COLOR}${WHEN}
Particle emitParticle(float k, float back) {
  float born = mix(FIRST, LAST, uFail > 0.5 ? rnd(k, 1.0) * 0.45 - 0.45 : pow(rnd(k, 1.0), 0.8)), life = uFail > 0.5 ? 1.5 : 0.72 + 0.3 * rnd(k, 2.0);
  float age = (uT - back - born) / life; if (back > 0.0) age = max(age, 0.0);
  if (age < 0.0 || age >= 1.0) return P0();
  // two in three come out of the graves, the rest out of the ground round him
  float g = mod(k, 3.0) < 2.0 && uFail < 0.5 ? floor(rnd(k, 3.0) * ${GRAVES}.0) : -1.0, a = rnd(k, 4.0) * 6.2832, r = 2.2 + 3.6 * rnd(k, 5.0);
  vec3 from = uHim + vec3(cos(a), 0.0, sin(a) * 0.8) * r; from.y = floorAt(from.xz); if (g >= 0.0 && uGraves[int(g)].y > ${(NONE / 2).toFixed(1)}) from = uGraves[int(g)] + vec3(rnd(k, 6.0) - 0.5, 0.0, rnd(k, 7.0) - 0.5) * 1.6;
  Particle p = P0(); p.alive = true;
  float side = rnd(k, 8.0) > 0.5 ? 1.0 : -1.0, high = 1.0 + 1.3 * rnd(k, 9.0);
  if (uFail > 0.5) {
    if (k > 6.5) return P0();
    float up = smoothstep(0.0, 0.5, age), fall = smoothstep(0.55, 1.0, age);
    p.pos = mix(from, vec3(uHim.x, from.y, uHim.z), 0.32 * up) + vec3(0.12 * sin(age * 7.0 + k), high * 1.1 * up + 0.4 + 0.25 * age, 0.0);
    p.size = 0.5 + 0.2 * rnd(k, 11.0); p.stretch = 0.002; p.aspect = 0.42;
    p.col = vec4(mix(BRIGHT * 0.75, vec3(0.05, 0.06, 0.06), smoothstep(0.35, 0.65, age)), 0.8 * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.7, 1.0, age))); p.data = vec4(uT, k, 0.0, 0.0); return p;
  }
  float e = smoothstep(0.12, 1.0, age); e *= e * (1.6 - 0.6 * e);
  vec3 up = from + vec3(0.0, 0.2 + high * smoothstep(0.0, 0.45, age), 0.0), to = uLamp - up, across = normalize(cross(to, vec3(0.0, 1.0, 0.0)) + 1e-4);
  p.pos = up + to * e + across * side * sin(e * 3.1416) * (0.7 + 0.9 * rnd(k, 10.0)) + vec3(0.0, sin(e * 3.1416) * 0.7, 0.0);
  p.size = (0.42 + 0.36 * rnd(k, 11.0)) * (1.0 - 0.6 * e); p.stretch = 0.02; p.aspect = 0.4 - 0.14 * e;
  p.col = vec4(mix(BRIGHT, HOT, 0.8 * e), smoothstep(0.0, 0.1, age)); p.data = vec4(uT, k, 0.0, 0.0);
  return p;
}`;
/** A soul, head first: a face hardly there, no two alike, and a long tail that waves and tears. */
const SOUL_LOOK = `vec4 look(vec2 uv, vec4 col, vec4 data) {
  float y = uv.y, back = clamp((0.45 - y) / 1.45, 0.0, 1.0), x = uv.x + 0.4 * back * sin(back * 5.0 - data.x * 9.0 + data.y);
  float w = y > 0.45 ? 0.78 * sqrt(max(0.0, 1.0 - pow((y - 0.45) / 0.5, 2.0))) : 0.78 * (1.0 - pow(back, 1.4) * 0.92), e = abs(x) / max(w, 0.01);
  float torn = vnoise3(vec3(x * 3.0, y * 4.0 - data.x * 5.0, data.y)), body = (1.0 - smoothstep(0.1, 1.0, e)) * (1.0 - smoothstep(0.05, 0.75, back * (0.45 + torn)));
  float eyes = 1.0 - smoothstep(0.3, 1.1, length(vec2((abs(x + 0.08 * sin(data.y * 2.0)) - 0.25) / 0.15, (y - 0.5) / (0.1 + 0.07 * fract(data.y * 0.37))))), mouth = 1.0 - smoothstep(0.3, 1.1, length(vec2(x / 0.13, (y - 0.12) / (0.1 + 0.12 * fract(data.y * 0.61)))));
  float hollow = max(eyes, mouth), a = body * col.a, rim = 1.0 - smoothstep(0.0, 0.5, e);
  return vec4(col.rgb * a * (0.6 + 0.35 * rim + 0.4 * torn) * (1.0 - 0.7 * hollow), a * (0.42 + 0.25 * hollow)); }`;

const FLAME = `${COLOR}${WHEN}
Particle emitParticle(float k, float back) {
  Particle p = P0(); float g = k - 10.0, t = uT - back;
  if (uFail > 0.5) return p;
  if (g < 0.0) { // round the blade
    float s = t - STRIKE - 0.05 * rnd(k, 1.0); if (s < 0.0) return p;
    float a = rnd(k, 2.0) * 6.2832, r = 0.25 + 0.75 * rnd(k, 3.0);
    p.pos = uHit + vec3(cos(a) * r, 0.0, sin(a) * r); p.size = (0.3 + 0.4 * rnd(k, 4.0)) * (1.0 + 1.1 * exp(-s * 5.0)) * smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(DOWN, DOWN + 0.5, t));
  } else if (g >= ${(GRAVES * 5).toFixed(1)}) { // under each of the dead as it stands there
    g -= ${(GRAVES * 5).toFixed(1)}; vec4 at = uRisers[int(floor(g / 3.0))]; float s = t - at.w; if (at.w <= 0.0 || s < 0.0) return p;
    p.pos = at.xyz + vec3((mod(g, 3.0) - 1.0) * 0.45, 0.0, (rnd(k, 6.0) - 0.4) * 0.5); p.size = (1.2 + 0.7 * rnd(k, 7.0)) * smoothstep(0.0, 0.06, s) * exp(-s * 2.2);
  } else { // out of each grave as the wave passes
    int i = int(floor(g / 5.0)); vec3 at = uGraves[i]; if (at.y < ${(NONE / 2).toFixed(1)}) return p; float d = length(at.xz - uHim.xz), hit = DOWN + (sqrt(900.0 + 56.0 * d) - 30.0) / 28.0, s = t - hit - 0.04 * mod(g, 5.0);
    if (s < 0.0) return p;
    p.pos = at + vec3((rnd(k, 5.0) - 0.5) * 1.5, 0.0, (rnd(k, 6.0) - 0.5) * 1.1); p.size = (1.5 + 0.9 * rnd(k, 7.0)) * smoothstep(0.0, 0.1, s) * exp(-s * 1.3);
  }
  p.alive = p.size > 0.02; p.aspect = 0.42; p.rot = 0.12 * sin(t * 5.0 + k); p.col = vec4(1.0); p.data = vec4(t, k, 0.0, 0.0); return p;
}`;
const FLAME_LOOK = `${COLOR}
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float y = uv.y, n = fbm3(vec3(uv.x * 1.6 + data.y * 3.1, y * 2.2 - data.x * 3.4, data.y));
  float w = 0.9 * sqrt(max(0.0, 1.0 - y)) * smoothstep(-0.1, 0.18, y), x = abs(uv.x + (n - 0.5) * 0.9 * y) / max(w, 0.01);
  float b = 1.0 - smoothstep(0.35, 1.0, x + (n - 0.45) * 1.1 * y), h = b * (1.05 - 0.75 * y) * (1.0 - 0.35 * x);
  return vec4(soulRamp(clamp(h, 0.0, 1.0)) * b, b * 0.55 * (1.0 - 0.6 * y)); }`;

const SPARK = `${COLOR}${WHEN}
Particle emitParticle(float k, float back) {
  Particle p = P0(); if (uFail > 0.5) return p;
  bool late = mod(k, 2.0) > 0.5; float s = uT - (late ? DOWN : STRIKE) - 0.03 * rnd(k, 1.0), life = 0.45 + 0.45 * rnd(k, 2.0), age = s / life; if (age < 0.0 || age >= 1.0) return p;
  s = max(0.0, s - back);
  float a = rnd(k, 3.0) * 6.2832, v = 2.0 + 4.5 * rnd(k, 4.0);
  vec3 from = late ? uLamp : uHit + vec3(0.0, 0.1, 0.0);
  p.pos = from + vec3(cos(a) * v * s, (2.5 + 4.0 * rnd(k, 5.0)) * s - 7.0 * s * s, sin(a) * v * s); p.pos.y = max(p.pos.y, floorAt(p.pos.xz) + 0.05);
  p.size = 0.055; p.stretch = 0.05; p.col = vec4(mix(HOT, DIM, age), 1.0 - age * age); p.alive = true; return p;
}`;
const SPARK_LOOK = 'vec4 look(vec2 uv, vec4 col, vec4 data) { float r = 1.0 - length(uv); r = smoothstep(0.0, 0.7, r); return vec4(col.rgb * r * col.a, r * col.a * 0.7); }';

/** The lantern's own light: a round glow, and rays that turn slowly. `uPower` is how bright, 1 with all the souls in it. */
const LAMP = `uniform vec3 uLamp; uniform float uPower;
Particle emitParticle(float k, float back) { Particle p = P0(); if (uPower <= 0.01) return p; p.alive = true; p.pos = uLamp; p.size = 0.5 + 1.5 * uPower; p.col = vec4(min(1.15, 0.35 + 0.7 * uPower)); return p; }`;
const LAMP_LOOK = `${COLOR} uniform float uT;
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r = length(uv), a = atan(uv.y, uv.x), edge = 1.0 - smoothstep(0.5, 1.0, r);
  float rays = 0.5 + 0.5 * sin(a * 7.0 + uT * 1.7) * sin(a * 4.0 - uT * 1.1 + 1.0), core = exp(-r * r * 30.0), halo = exp(-r * 4.2), ray = rays * exp(-r * 3.0) * 0.5;
  float all = (core + halo * 0.7 + ray * 0.6) * edge;
  return vec4((HOT * core * 1.4 + BRIGHT * halo * 0.55 + DIM * ray) * edge * col.a, min(0.75, all * 0.7) * min(1.0, col.a)); }`;

const smooth = (a: number, b: number, x: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** How bright the lantern is, t s in. */
export function lampPower(fail: boolean, t: number): number {
  const flick = 0.88 + 0.08 * Math.sin(t * 31) + 0.04 * Math.sin(t * 53);
  if (fail) return flick * (0.42 * smooth(0.1, 0.5, t) * (1 - 0.85 * smooth(1, 1.9, t)) + 0.75 * smooth(2.15, 2.4, t) * (1 - 0.6 * smooth(2.5, 3, t)));
  return flick * (0.12 * smooth(0.2, 0.7, t) + 0.88 * smooth(CALL.first + 0.4, CALL.last + 0.6, t) + 0.35 * smooth(CALL.down - 0.12, CALL.down, t) * (1 - smooth(CALL.down, CALL.down + 0.4, t))) * (1 - 0.8 * smooth(CALL.down + 0.05, CALL.down + 0.6, t));
}

/** Where the magic goes on from once the moment is over, t s in: a call cut short goes straight to its wave, since the dead come all the same. */
export const afterwards = (fail: boolean, t: number): number => (fail ? t : Math.max(t, CALL.down));

export class GraveMagic {
  private readonly u = {
    uT: { value: 0 }, uFail: { value: 0 }, uPower: { value: 0 }, uLamp: { value: new THREE.Vector3() }, uHit: { value: new THREE.Vector3() }, uHim: { value: new THREE.Vector3() },
    uGraves: { value: Array.from({ length: GRAVES }, () => new THREE.Vector3()) }, uRisers: { value: Array.from({ length: RISERS }, () => new THREE.Vector4()) }, uLean: { value: new THREE.Vector2() },
  };
  private readonly floor = new GroundDecal({ look: GROUND, uniforms: this.u, step: 1, lift: 0.05 });
  private readonly parts = [
    new ParticleBatch({ motion: FLAME, look: FLAME_LOOK, uniforms: this.u, cap: N.flames, upright: true, order: 1 }),
    new ParticleBatch({ motion: SOUL, look: SOUL_LOOK, uniforms: this.u, cap: N.souls, order: 2 }),
    new ParticleBatch({ motion: SPARK, look: SPARK_LOOK, uniforms: this.u, cap: N.sparks, order: 3 }),
    new ParticleBatch({ motion: LAMP, look: LAMP_LOOK, uniforms: this.u, cap: 1, soft: 0.6, order: 4 }),
  ];
  /** s into the last moment, and s since it was over; who acted in it, where, and who stood for him already. */
  private t = -1; private over = 0; private by = -1; private def: World['def'] | null = null; private stood = new Set<number>(); private rose = 0;

  /** `parent`: the effects' scene. `later` gets each mesh whose program is to be made ahead (FirstUse.later). */
  constructor(parent: THREE.Object3D, later: (mesh: THREE.Mesh) => void) {
    this.floor.mesh.name = 'grave magic, ground'; parent.add(this.floor.mesh); later(this.floor.mesh);
    for (const [i, p] of this.parts.entries()) { p.mesh.name = `grave magic ${i}`; p.mesh.visible = false; parent.add(p.mesh); later(p.mesh); }
  }

  /** Him at x, y, and the graves round him. */
  private begin(w: World, x: number, y: number, fail: boolean, ground: (x: number, y: number) => THREE.Vector3): void {
    const u = this.u, high = (gx: number, gy: number): number => ground(gx, gy).y, mid = markerOf(w.def, 'barrow');
    u.uFail.value = fail ? 1 : 0; u.uHim.value.set(x, high(x, y), y); u.uHit.value.copy(u.uHim.value); u.uLamp.value.set(x, high(x, y) + 1.5, y);
    u.uLean.value.set((high(x + 4, y) - high(x - 4, y)) / 8, (high(x, y + 4) - high(x, y - 4)) / 8);
    this.floor.heightAt = high; this.floor.cover({ x0: x - REACH, z0: y - REACH, x1: x + REACH, z1: y + REACH });
    u.uGraves.value.forEach((g, i) => {
      const at = markerOf(w.def, `barrow-grave-${i}`);
      if (!at || !mid) { g.set(x, NONE, y); return; }
      // (the marker keeps the spot free for whoever rises; the heap lies a little on round the ring and further out, places.mjs)
      const a = Math.atan2(at.y - mid.y, at.x - mid.x) + 0.03 * 2 * Math.PI, d = Math.hypot(at.x - mid.x, at.y - mid.y) + 0.6, gx = mid.x + Math.cos(a) * d, gy = mid.y + Math.sin(a) * d;
      g.set(gx, high(gx, gy), gy);
    });
    for (const at of u.uRisers.value) at.w = 0;
    this.rose = 0; this.stood = new Set(bonds(w).map(([, j]) => j));
  }

  /** `dt` real s and `more` steps past the last one; `held`: where a thing in somebody's hands is drawn (scene u); `ground` as the sim's x and y lie in the scene. */
  sync(w: World, dt: number, more: number, held: (i: number, name: string) => THREE.Vector3 | null, ground: (x: number, y: number) => THREE.Vector3, glow: Glow): void {
    const now = moment(w), m = now && isHis(now.name) ? now : undefined, u = this.u;
    if (this.def !== w.def) { this.def = w.def; this.t = -1; this.floor.forget(); }
    if (m) {
      const t = m.t + more / SIM_HZ;
      if (this.t < 0 || t < this.t || this.over) this.begin(w, w.bodies.x[m.by], w.bodies.y[m.by], m.name === 'alone', ground);
      const blade = t < CALL.strike + 0.08 ? held(m.by, 'shovel') : null;
      if (blade) { const bx = simX(blade.x), by = simY(blade.z); u.uHit.value.set(bx, ground(bx, by).y, by); }
      this.t = t; this.over = 0; this.by = m.by;
    } else if (this.t >= 0 && !this.over && this.t < MOMENT.pass * 0.9) this.t = -1;   // (nobody can have gone on so soon: it was only foreseen, and didn't come)
    else if (this.t >= 0) {
      this.t = afterwards(u.uFail.value > 0, this.over ? this.t + dt : this.t); this.over += Math.max(dt, 1e-3);
      if (!u.uFail.value) for (const [, j] of bonds(w)) if (!this.stood.has(j) && this.rose < RISERS) {
        this.stood.add(j); const x = w.bodies.x[j], y = w.bodies.y[j]; u.uRisers.value[this.rose++].set(x, ground(x, y).y, y, this.t);
      }
    }
    const left = this.t < 0 ? 0 : 1 - smooth(0.4, 1, this.over / DIES);
    if (left <= 0) { this.t = -1; this.over = 0; }
    this.floor.mesh.visible = left > 0; this.floor.u.uOpacity.value = left;
    for (const p of this.parts) { p.mesh.visible = left > 0; p.u.uOpacity.value = left; }
    if (left <= 0) return;
    const lamp = held(this.by, 'grave-lantern'); if (lamp) u.uLamp.value.set(simX(lamp.x), lamp.y, simY(lamp.z));
    u.uT.value = this.t; u.uPower.value = lampPower(u.uFail.value > 0, this.t);
    const l = u.uLamp.value, h = u.uHit.value, hit = u.uFail.value ? 0 : smooth(CALL.strike, CALL.strike + 0.05, this.t) * (0.25 + Math.exp(-(this.t - CALL.strike) * 4));
    glow(new THREE.Vector3(sceneX(l.x), l.y, sceneZ(l.z)), '#52ffa0', 34 * u.uPower.value * left, 14, 2); glow(new THREE.Vector3(sceneX(h.x), h.y + 0.7, sceneZ(h.z)), '#38ff90', 16 * hit * left, 9, 2);
  }
}
