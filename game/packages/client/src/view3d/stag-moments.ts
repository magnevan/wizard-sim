/**
 * The white stag's three moments, while everybody else stands still (sim moment.ts, stag.ts). It gets up and calls, black smoke rolls out
 * from it over the ground, and out in the wood pairs of eyes open: the wolves. It rears and strikes the ground, cracks of pale light run
 * to every stone, and all but the two carved ones are cracked by it: from now on those break. And with its antlers back it rises, a warm
 * light runs out from it, and where that passes the lamps catch and the others turn from smoke to living animals.
 *
 * Here: when each part of it happens, how the stag itself moves (made of its bones over whatever move it is in, view3d/stag.ts), and
 * what is seen on the ground and in the air. Cut short, or over, what is left of it dies away by itself.
 * why: design/2026-12-29-the-fight-stands-still
 */
import * as THREE from 'three';
import { MOMENT, MOMENTS, SIM_HZ, deerNow, markerOf, moment, stonesNow, type World } from '@wizard-sim/sim';
import { GroundDecal } from './fx/decal';
import type { Glow } from './fx/lights';
import { ParticleBatch } from './fx/particles';
import { sceneX, sceneZ } from './scene-map';

/** s into each: its head goes back and the smoke rolls out, u/s that this goes; it rears, its hooves come down, u/s that the cracks run; its antlers light up, it gets up, the light runs out, u/s that this goes. */
export const STAG_AT = {
  calls: { head: 1.25, smoke: 1.65, runs: 9, down: 3.7 },
  strikes: { rears: 1.2, lands: 2.05, runs: 21 },
  whole: { glows: 0.35, up: 1, light: 2.5, runs: 9.5 },
} as const;
export type StagActs = { name: keyof typeof STAG_AT; t: number };
/** Which of them is on, and how far along (s), `more` steps past the last one. */
export function stagActs(w: World, more: number): StagActs | undefined {
  const m = moment(w);
  return m && (m.name === 'calls' || m.name === 'strikes' || m.name === 'whole') ? { name: m.name, t: m.t + more / SIM_HZ } : undefined;
}
const clamp = (k: number): number => Math.max(0, Math.min(1, k));
const smooth = (a: number, b: number, x: number): number => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
/** Has the light come as far as `d` u from the stag? */
export const litAt = (a: StagActs | undefined, d: number): boolean => a?.name !== 'whole' || a.t > STAG_AT.whole.light + d / STAG_AT.whole.runs;
/** 0 to 1 and back: how hard a stone `d` u from the blow is shaken now. */
export function shaken(a: StagActs | undefined, d: number): number {
  const s = a?.name === 'strikes' ? a.t - STAG_AT.strikes.lands - d / STAG_AT.strikes.runs : -1;
  return s < 0 ? 0 : Math.exp(-s * 3.2);
}

/** Turns some of its bones about its left-to-right axis through one of them, `by` rad (its front goes up when negative), and undoes it before the next move is worked out. */
export class BonePose {
  private readonly was = new Map<THREE.Object3D, { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3 }>();
  private readonly bones = new Map<string, THREE.Object3D>();
  constructor(private readonly root: THREE.Object3D) { root.traverse((o) => { if ((o as THREE.Bone).isBone) this.bones.set(o.name, o); }); }
  undo(): void { for (const [o, { p, q, s }] of this.was) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); } this.was.clear(); }
  /** From the bone's own axes to its root's. */
  private at(o: THREE.Object3D): THREE.Matrix4 { const m = new THREE.Matrix4(); for (let q: THREE.Object3D | null = o; q && q !== this.root; q = q.parent) { q.updateMatrix(); m.premultiply(q.matrix); } return m; }
  swing(names: readonly string[], about: string, by: number): void {
    const pivot = this.bones.get(about);
    if (!pivot || Math.abs(by) < 1e-4) return;
    const c = new THREE.Vector3().setFromMatrixPosition(this.at(pivot)), turn = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z).multiply(new THREE.Matrix4().makeRotationX(by)).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
    for (const name of names) {
      const o = this.bones.get(name);
      if (!o) continue;
      if (!this.was.has(o)) this.was.set(o, { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });
      this.at(o.parent!).invert().multiply(turn).multiply(this.at(o)).decompose(o.position, o.quaternion, o.scale);
    }
  }
}
const FORE = (side: string): string[] => ['a', 'b', 'c', 'd'].map((n) => `fore${side}${n}`), HIND = ['L', 'R'].flatMap((side) => ['a', 'b', 'c', 'd'].map((n) => `hind${side}${n}`));
/** How the stag holds itself in one of its moments, over the move it is in. */
export function poseStag(p: BonePose, a: StagActs): void {
  const { t } = a;
  if (a.name === 'calls') {
    const at = STAG_AT.calls, up = smooth(at.head, at.smoke + 0.05, t) * (1 - smooth(at.down, at.down + 0.5, t)), shakes = up * (Math.sin(t * 41) * 0.018 + Math.sin(t * 5.3) * 0.03);
    // (its chest sinks first, as it draws breath)
    const breath = smooth(at.head - 0.25, at.head + 0.05, t) * (1 - smooth(at.head + 0.05, at.smoke, t));
    p.swing(['neck'], 'neck', 0.3 * breath - 0.42 * up + shakes); p.swing(['head'], 'head', -0.62 * up + shakes);
  } else if (a.name === 'strikes') {
    const at = STAG_AT.strikes, down = clamp((t - at.lands + 0.2) / 0.2), up = smooth(at.rears, at.rears + 0.62, t) * (1 - down * down), jolt = t > at.lands ? Math.exp(-(t - at.lands) * 6) * Math.cos((t - at.lands) * 16) : 0;
    const paws = Math.sin((t - at.rears) * 11) * 0.16 * up;
    p.swing(['body'], 'hindLa', -0.78 * up + 0.1 * jolt); p.swing(HIND, 'hindLa', 0.7 * up - 0.1 * jolt);
    for (const [side, by] of [['L', 1], ['R', -1]] as const) { p.swing(FORE(side), `fore${side}a`, (-0.55 + paws * by) * up); p.swing(FORE(side).slice(2), `fore${side}c`, (1.25 + paws * by) * up); }
    p.swing(['neck'], 'neck', 0.38 * up + 0.34 * jolt); p.swing(['head'], 'head', 0.25 * up);
  } else {
    const at = STAG_AT.whole, up = smooth(at.light - 0.45, at.light + 0.1, t) * (1 - smooth(at.light + 1.5, at.light + 2.3, t));
    p.swing(['neck'], 'neck', -0.3 * up); p.swing(['head'], 'head', -0.18 * up);
  }
}

/** 0 to 1: how much thinner its smoke is as it calls, so that its head is seen against the ground. */
export const headShows = (a: StagActs | undefined): number => a?.name === 'calls' ? 0.42 * smooth(0, 0.5, a.t) * (1 - smooth(MOMENTS.calls.s - 0.9, MOMENTS.calls.s - 0.1, a.t)) : 0;

/** s in which what is left dies away once the moment is over; u from the stag that the sheet on the ground reaches; and u from the middle of the stones, and how many, the eyes are. */
const DIES = 1.8, REACH = 27, EYES = { pairs: 13, far: 17.5, up: 0.95 } as const;
const STONES = 12, MODE = { calls: 0, strikes: 1, whole: 2 } as const;
const WHEN = /* glsl */ `uniform float uT; uniform int uMode; uniform vec3 uHim, uHit; uniform vec2 uLean; uniform vec4 uStones[${STONES}]; uniform vec4 uEyes[${EYES.pairs}];
const float SMOKE = ${STAG_AT.calls.smoke.toFixed(2)}, SMOKE_V = ${STAG_AT.calls.runs.toFixed(1)}, LANDS = ${STAG_AT.strikes.lands.toFixed(2)}, CRACK_V = ${STAG_AT.strikes.runs.toFixed(1)}, LIGHT = ${STAG_AT.whole.light.toFixed(2)}, LIGHT_V = ${STAG_AT.whole.runs.toFixed(1)};
float floorAt(vec2 q) { return uHim.y + dot(uLean, q - uHim.xz); }`;
const GROUND = `${WHEN}
vec4 decal(vec3 wp) {
  vec2 h = wp.xz - uHim.xz; float d = length(h), edge = 1.0 - smoothstep(${(REACH - 6).toFixed(1)}, ${(REACH - 0.5).toFixed(1)}, d);
  if (edge <= 0.0) return vec4(0.0);
  float n = fbm3(vec3(wp.xz * 0.42, uT * 0.35)), fine = vnoise3(vec3(wp.xz * 2.3, 3.0 + uT * 0.6));
  if (uMode == 0) { // smoke over the ground, in tongues, thin where it has gone by
    float s = uT - SMOKE; if (s < 0.0) return vec4(0.0);
    float R = SMOKE_V * s + 1.0, tongue = fbm3(vec3(h / max(d, 0.1) * 4.0, d * 0.16 - uT * 0.5)), x = d - R + (tongue * 6.5 - 3.2) * smoothstep(1.0, 7.0, R);
    float front = exp(-x * x * (x > 0.0 ? 2.2 : 0.10)), wake = step(x, 0.0) * exp(x * 0.1) * 0.8;
    float a = max(front * 0.95, wake * (0.45 + 0.55 * smoothstep(0.25, 0.75, n * 0.8 + fine * 0.2))) * edge * smoothstep(0.0, 0.25, s);
    return vec4(vec3(0.022, 0.028, 0.042) * front * smoothstep(0.35, 0.95, n) * edge + vec3(0.003, 0.004, 0.007) * a, a);
  }
  if (uMode == 1) { // a crack to each stone
    float s = uT - LANDS; if (s < 0.0) return vec4(0.0);
    vec2 q = wp.xz - uHit.xz; float reach = CRACK_V * s, line = 0.0, soft = 0.0, dark = 0.0;
    for (int i = 0; i < ${STONES}; i++) {
      vec4 st = uStones[i]; if (st.w <= 0.0) continue;
      vec2 to = st.xy - uHit.xz; float len = length(to); to /= len;
      float along = dot(q, to), side = q.x * -to.y + q.y * to.x, k = float(i);
      if (along < 0.0 || along > min(len, reach)) continue;
      float ends = smoothstep(0.0, 1.2, along) * smoothstep(0.0, 1.5, len - along);
      float bend = ends * (2.6 * (vnoise3(vec3(along * 0.45, k * 7.3, 1.0)) - 0.5) + 0.9 * (vnoise3(vec3(along * 1.9, k * 5.1, 2.0)) - 0.5));
      float w = 0.13 * (1.0 - 0.5 * along / len) * (0.5 + 1.0 * vnoise3(vec3(along * 2.4, k, 4.0))) * smoothstep(0.0, 2.2, reach - along), off = abs(side - bend) / max(w, 0.004), tip = exp(-max(0.0, reach - along) * 0.5), old = st.z;
      // (a fork off it now and then, a short way out)
      float cell = along * 0.31 + k * 0.37, at = fract(cell), thin = w * 0.7 * (1.0 - at / 0.7) * step(0.35, rnd(k, floor(cell) + 9.0));
      if (thin > 0.004) off = min(off, abs(side - bend - (rnd(k, floor(cell)) > 0.5 ? 1.0 : -1.0) * at * 1.6) / thin);
      // it cools behind the front, except to the two that hold
      float heat = mix(max(tip, exp(-max(0.0, s - along / CRACK_V) * 0.9)), 1.0, old * 0.6);
      line = max(line, (1.0 - smoothstep(0.05, 0.5, off)) * heat); soft = max(soft, exp(-pow(side - bend, 2.0) * 3.0) * heat * smoothstep(0.0, 2.2, reach - along)); dark = max(dark, 1.0 - smoothstep(0.7, 2.3, off));
    }
    float r = length(q), ring = exp(-pow((r - 6.0 * (1.0 - exp(-s * 4.0))) * 1.3, 2.0)) * exp(-s * 3.4) * smoothstep(0.35, 0.75, n);
    vec3 c = vec3(0.36, 0.48, 0.78) * line * 0.75 + vec3(0.05, 0.085, 0.18) * soft * 0.6 + vec3(0.12, 0.14, 0.19) * ring;
    return vec4(c, max(dark * 0.88, ring * 0.3)) * edge;
  }
  float s = uT - LIGHT, pool = exp(-d * d * 0.09) * smoothstep(0.3, 1.2, uT) * (0.55 + 0.45 * smoothstep(1.2, LIGHT, uT));
  vec3 c = vec3(1.0, 0.8, 0.5) * pool * 0.2;
  if (s > 0.0) { // light over the grass, in streaks, with a glow left behind it
    float R = LIGHT_V * s, tongue = fbm3(vec3(h / max(d, 0.1) * 5.0, d * 0.12)), x = d - R + tongue * 5.0 - 2.5;
    float front = exp(-x * x * (x > 0.0 ? 2.5 : 0.3)) * (0.45 + 0.55 * smoothstep(0.3, 0.7, n)), wake = step(x, 0.0) * exp(x * 0.16) * (0.35 + 0.65 * smoothstep(0.35, 0.7, n));
    c += (vec3(1.0, 0.74, 0.38) * front * 0.2 + vec3(0.75, 0.56, 0.28) * wake * 0.13) * edge;
  }
  return vec4(c, 0.0);
}`;
/** Smoke that billows where it rolls; clods and dust from under its hooves and at the foot of each stone; motes that rise out of the grass in the light. */
const BITS = 150;
const AIR = `${WHEN}
Particle emitParticle(float k, float back) {
  Particle p = P0(); float a = rnd(k, 1.0) * 6.2832;
  if (uMode == 0) {
    float r = 1.0 + 19.0 * pow(rnd(k, 2.0), 0.7), s = uT - SMOKE - r / SMOKE_V, life = 0.9 + 0.9 * rnd(k, 3.0), age = s / life; if (age < 0.0 || age >= 1.0) return p;
    vec2 u = vec2(cos(a), sin(a)); p.pos.xz = uHim.xz + u * (r + 1.8 * (1.0 - exp(-s * 2.0))); p.pos.y = floorAt(p.pos.xz) + 0.35 + 0.9 * age;
    p.size = (0.8 + 0.9 * rnd(k, 4.0)) * (0.55 + 0.8 * age); p.rot = a + age * (rnd(k, 5.0) - 0.5) * 1.6; p.col = vec4(vec3(0.012, 0.014, 0.02), 0.62 * smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.35, 1.0, age))); p.data = vec4(0.0, k, age, 0.0);
  } else if (uMode == 1) {
    float n = mod(k, ${(STONES + 5).toFixed(1)}); bool his = n >= ${STONES.toFixed(1)}; vec4 st = his ? vec4(uHit.x, uHit.z, 0.0, 1.0) : uStones[int(n)]; if (st.w <= 0.0) return p;
    float s = uT - back - LANDS - length(st.xy - uHit.xz) / CRACK_V - 0.05 * rnd(k, 6.0); bool clod = rnd(k, 7.0) > 0.45; float life = clod ? 0.75 : 1.2 + 0.7 * rnd(k, 3.0), age = s / life; if (age < 0.0 || age >= 1.0) return p;
    float v = his ? 3.6 : 1.7, r = his ? 0.3 : 1.0; vec2 u = vec2(cos(a), sin(a));
    if (clod) { p.pos.xz = st.xy + u * (r + v * (0.4 + 0.6 * rnd(k, 4.0)) * s); p.pos.y = floorAt(st.xy) + 0.1 + (his ? 4.5 : 3.0) * (0.5 + 0.5 * rnd(k, 5.0)) * s - 8.0 * s * s; p.size = 0.05 + 0.09 * rnd(k, 8.0); p.rot = a + s * 9.0; p.col = vec4(0.05, 0.04, 0.03, step(floorAt(st.xy), p.pos.y)); p.data = vec4(1.0, k, age, 0.0); }
    else { p.pos.xz = st.xy + u * (r + v * (1.0 - exp(-s * 2.5)) * 0.8); p.pos.y = floorAt(st.xy) + 0.35 + 0.5 * age; p.size = (0.6 + 0.6 * rnd(k, 8.0)) * (0.5 + 0.9 * age); p.rot = a; p.col = vec4(0.17, 0.18, 0.2, 0.4 * smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.25, 1.0, age))); p.data = vec4(0.0, k, age, 0.0); }
  } else {
    bool near = k < 34.0; float r = near ? 0.5 + 1.6 * rnd(k, 2.0) : 18.0 * sqrt(rnd(k, 2.0)), s = near ? uT - 0.3 - 2.6 * rnd(k, 6.0) : uT - LIGHT - r / LIGHT_V - 0.5 * rnd(k, 6.0), life = 1.5 + 1.3 * rnd(k, 3.0), age = s / life; if (age < 0.0 || age >= 1.0) return p;
    p.pos.xz = uHim.xz + vec2(cos(a), sin(a)) * r + vec2(sin(s * 1.7 + k), cos(s * 1.3 + k * 2.0)) * 0.28; p.pos.y = floorAt(p.pos.xz) + 0.15 + (0.7 + 1.1 * rnd(k, 4.0)) * s; p.size = 0.05 + 0.06 * rnd(k, 5.0);
    p.col = vec4(vec3(1.5, 1.2, 0.75), smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.5, 1.0, age)) * (0.75 + 0.25 * sin(s * 7.0 + k))); p.data = vec4(2.0, k, age, 0.0);
  }
  p.alive = true; return p;
}`;
const AIR_LOOK = `vec4 look(vec2 uv, vec4 col, vec4 data) {
  float r = length(uv);
  if (data.x > 1.5) { float g = exp(-r * r * 7.0) + 0.5 * exp(-r * r * 40.0); g *= 1.0 - smoothstep(0.8, 1.0, r); return vec4(col.rgb * g * col.a, 0.0); }
  if (data.x > 0.5) { float a = (1.0 - smoothstep(0.6, 0.9, r + 0.25 * sin(atan(uv.y, uv.x) * 3.0 + data.y))) * col.a; return vec4(col.rgb * a, a); }
  float n = fbm3(vec3(uv * 1.7 + data.y * 3.7, data.z * 1.3)), a = (1.0 - smoothstep(0.25, 1.0, r + (n - 0.5) * 1.1)) * col.a;
  return vec4(col.rgb * (0.7 + 0.8 * n) * a, a); }`;
/** Pairs of eyes low in the dark, pale as the smoke wolves' own, that open one after another, blink now and then, and shut again. */
const LOOKS = `${WHEN}
Particle emitParticle(float k, float back) {
  Particle p = P0(); if (uMode != 0) return p;
  float n = floor(k / 2.0), s = uT - uEyes[int(n)].w; if (s < 0.0) return p;
  float blink = 1.0 - smoothstep(0.05, 0.0, abs(fract(s * 0.42 + rnd(n, 2.0)) - 0.5)) * step(0.6, s);
  p.pos = uEyes[int(n)].xyz + vec3((mod(k, 2.0) - 0.5) * 0.34, 0.03 * sin(s * 1.8 + n), 0.0); p.size = 0.3; p.aspect = 1.0;
  p.col = vec4(1.0, 0.95, 0.8, smoothstep(0.0, 0.18, s)); p.data = vec4(blink * smoothstep(0.0, 0.25, s), 0.0, 0.0, 0.0); p.alive = true; return p;
}`;
const EYE_LOOK = `vec4 look(vec2 uv, vec4 col, vec4 data) {
  float slit = max(data.x, 0.04), r = length(vec2(uv.x, uv.y / slit)), dot0 = 1.0 - smoothstep(0.24, 0.36, r), halo = exp(-dot(uv, uv) * 7.0) * 0.3 * slit * (1.0 - smoothstep(0.7, 1.0, length(uv)));
  return vec4(col.rgb * (dot0 * 1.5 + halo) * col.a, dot0 * 0.9 * col.a); }`;

export class StagMagic {
  private readonly u = {
    uT: { value: 0 }, uMode: { value: 0 }, uHim: { value: new THREE.Vector3() }, uHit: { value: new THREE.Vector3() }, uLean: { value: new THREE.Vector2() },
    uStones: { value: Array.from({ length: STONES }, () => new THREE.Vector4()) }, uEyes: { value: Array.from({ length: EYES.pairs }, () => new THREE.Vector4()) },
  };
  private readonly floor = new GroundDecal({ look: GROUND, uniforms: this.u, step: 1, lift: 0.05 });
  private readonly parts = [
    new ParticleBatch({ motion: AIR, look: AIR_LOOK, uniforms: this.u, cap: BITS, soft: 0.6, order: 2 }),
    new ParticleBatch({ motion: LOOKS, look: EYE_LOOK, uniforms: this.u, cap: EYES.pairs * 2, soft: 0.05, order: 3 }),
  ];
  private t = -1; private over = 0; private name: StagActs['name'] = 'calls'; private def: World['def'] | null = null;

  /** `parent`: the effects' scene. `later` gets each mesh whose program is to be made ahead (FirstUse.later). */
  constructor(parent: THREE.Object3D, later: (mesh: THREE.Mesh) => void) {
    for (const [i, m] of [this.floor.mesh, ...this.parts.map((p) => p.mesh)].entries()) { m.name = `stag magic ${i}`; m.visible = false; parent.add(m); later(m); }
  }

  private begin(w: World, name: StagActs['name'], ground: (x: number, y: number) => THREE.Vector3): void {
    const u = this.u, high = (gx: number, gy: number): number => ground(gx, gy).y, { x, y, face } = deerNow(w, 0), a = face * Math.PI * 2, mid = markerOf(w.def, 'stag') ?? { x, y };
    this.name = name; u.uMode.value = MODE[name]; u.uHim.value.set(x, high(x, y), y);
    const hx = x + Math.cos(a) * 1.1, hy = y + Math.sin(a) * 1.1; u.uHit.value.set(hx, high(hx, hy), hy);
    u.uLean.value.set((high(x + 4, y) - high(x - 4, y)) / 8, (high(x, y + 4) - high(x, y - 4)) / 8);
    for (const q of u.uStones.value) q.w = 0;
    stonesNow(w).forEach((s, n) => { if (!s.broken) u.uStones.value[n]?.set(s.x, s.y, +s.old, 1); });
    u.uEyes.value.forEach((e, n) => { const to = ((n + 0.3 * Math.sin(n * 5.1)) / EYES.pairs) * Math.PI * 2, far = EYES.far + 1.8 * Math.sin(n * 3.7), ex = mid.x + Math.cos(to) * far, ey = mid.y + Math.sin(to) * far * 0.8; e.set(ex, high(ex, ey) + EYES.up, ey, STAG_AT.calls.smoke + Math.hypot(ex - x, ey - y) / STAG_AT.calls.runs * 0.55 + 0.5 * Math.abs(Math.sin(n * 2.3))); });
    this.floor.heightAt = high; this.floor.cover({ x0: x - REACH, z0: y - REACH, x1: x + REACH, z1: y + REACH });
  }

  /** `dt` real s, `more` steps past the last one; `ground` as the sim's x and y lie in the scene. */
  sync(w: World, dt: number, more: number, ground: (x: number, y: number) => THREE.Vector3, glow: Glow): void {
    const a = stagActs(w, more), u = this.u;
    if (this.def !== w.def) { this.def = w.def; this.t = -1; this.floor.forget(); }
    if (a) { if (this.t < 0 || a.t < this.t || this.over || a.name !== this.name) this.begin(w, a.name, ground); this.t = a.t; this.over = 0; }
    else if (this.t >= 0 && !this.over && this.t < MOMENT.pass * 0.9) this.t = -1;   // (it was only foreseen, and didn't come)
    // (cut short, the light that heals them runs out all the same)
    else if (this.t >= 0) { this.t = (this.over || this.name !== 'whole' ? this.t : Math.max(this.t, STAG_AT.whole.light)) + dt; this.over += Math.max(dt, 1e-3); }
    const left = this.t < 0 ? 0 : 1 - smooth(0.15, 1, this.over / DIES);
    if (left <= 0) { this.t = -1; this.over = 0; }
    this.floor.mesh.visible = left > 0; this.floor.u.uOpacity.value = left;
    for (const p of this.parts) { p.mesh.visible = left > 0; p.u.uOpacity.value = left; }
    this.parts[1].mesh.visible &&= this.name === 'calls';
    if (left <= 0) return;
    u.uT.value = this.t;
    const h = this.name === 'strikes' ? u.uHit.value : u.uHim.value, k = this.name === 'strikes' ? smooth(STAG_AT.strikes.lands - 0.02, STAG_AT.strikes.lands + 0.03, this.t) * (0.3 + Math.exp(-(this.t - STAG_AT.strikes.lands) * 3)) : this.name === 'whole' ? smooth(STAG_AT.whole.glows, 1.4, this.t) : 0;
    if (k > 0) glow(new THREE.Vector3(sceneX(h.x), h.y + (this.name === 'whole' ? 2.6 : 0.7), sceneZ(h.z)), this.name === 'whole' ? '#ffdca0' : '#a8c4ff', (this.name === 'whole' ? 26 : 12) * k * left, 13, 2);
  }
}
