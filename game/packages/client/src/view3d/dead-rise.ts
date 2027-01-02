/**
 * The dead climbing out of the ground (sim trip.ts CLIMBS): the earth heaves and breaks, whoever it is comes up through it, stands
 * up, and leaves a ring of clods that sinks away. The sim has them down for as long as it takes; that they come from below is only here.
 * Out of water they come with drops and froth instead.
 * One that is there from one step to the next, and down, is climbing: whoever is knocked down stood there before.
 * why: design/2026-12-29-the-dead-climb-out
 */
import * as THREE from 'three';
import { KIND, MAX_BODIES, MAX_SEATS, SIM_HZ, alive, cellAt, type World } from '@wizard-sim/sim';
import { RISE } from '../art/live-pose';
import type { BodyFx } from './fx/infusion';
import { ParticleBatch } from './fx/particles';

/** The most drawn at once; clods and puffs of each; s that the clods lie there before they are gone. */
const MANY = 36, EACH = 26, LIES = 3.2;
/** Of its climb: the share before anything is seen of it, and by which it is out; u that it starts below the ground; and the stretch of the get-up it goes through (s of the clip): to the knee, from where it stands up as whoever was knocked down does (art/live-pose.ts).
 * `ice`: ticks in which one frozen on the way is brought up to lie on the ground. */
const UP = { from: 0.16, out: 0.82, deep: 2.1, clip: [RISE.from, RISE.knee], ice: 9 } as const;
/** Ticks in which one that is gone again was only foreseen, and leaves no clods. */
const FORESEEN = 12;

const EARTH = /* glsl */ `
uniform vec4 uAt[${MANY}];   // x, y, z, s since it began (below 0: none)
uniform vec3 uLen[${MANY}];   // s it takes, how broad whoever climbs is, 1 in water
Particle emitParticle(float k, float back) {
  float b = floor(k / ${EACH}.0), j = k - b * ${EACH}.0; int i = int(b); vec4 at = uAt[i]; Particle p = P0();
  float t = at.w - back, len = uLen[i].x, wide = uLen[i].y; if (at.w < 0.0) return p;
  float a = rnd(k, 1.0) * 6.2832;
  if (uLen[i].z > 0.5) { // drops thrown up as the head and the shoulders break the water, and froth round them
    float born = len * (0.14 + 0.5 * rnd(k, 3.0)), lasts = j > 15.5 ? 1.0 : 0.45 + 0.3 * rnd(k, 5.0), u = (t - born) / lasts; if (u < 0.0 || u > 1.0) return p;
    if (j > 15.5) { p.pos = at.xyz + vec3(cos(a) * (0.35 + 0.8 * u) * wide, 0.08, sin(a) * (0.35 + 0.8 * u) * wide); p.size = (0.22 + 0.3 * u) * wide; p.aspect = 1.7; p.col = vec4(0.55, 0.85, 0.82, 0.55 * smoothstep(0.0, 0.2, u) * (1.0 - u)); }
    else { p.pos = at.xyz + vec3(cos(a) * (0.3 + 0.8 * u) * wide, 4.0 * (0.4 + 0.9 * rnd(k, 7.0)) * u * (1.0 - u), sin(a) * (0.3 + 0.8 * u) * wide); p.size = 0.05 + 0.08 * rnd(k, 6.0); p.col = vec4(0.62, 0.93, 0.92, 0.9); }
    p.data = vec4(1.0, k, 0.0, 0.0); p.alive = true; return p;
  }
  if (j > 19.5) { // dust, as it breaks and as the shoulders come through
    float s = t - len * (0.12 + 0.4 * rnd(k, 2.0)), age = s / 0.9; if (age < 0.0 || age > 1.0) return p;
    p.pos = at.xyz + vec3(cos(a) * (0.3 + 0.9 * age), 0.25 + 0.6 * age, sin(a) * (0.3 + 0.9 * age)); p.size = (0.35 + 0.6 * age) * wide; p.rot = a;
    p.col = vec4(0.42, 0.29, 0.18, 0.5 * smoothstep(0.0, 0.15, age) * (1.0 - age)); p.data = vec4(1.0, k, 0.0, 0.0); p.alive = true; return p;
  }
  // clods: they swell up out of the ground, some are thrown, and all of them lie in a ring round the hole
  float s = t - len * (0.02 + 0.45 * rnd(k, 3.0)); if (s < 0.0) return p;
  float r = (0.4 + 0.45 * rnd(k, 4.0)) * wide, fly = 0.28 + 0.24 * rnd(k, 5.0), u = min(1.0, s / fly), gone = smoothstep(len + ${(LIES - 1).toFixed(1)}, len + ${LIES.toFixed(1)}, t);
  p.size = (0.1 + 0.15 * rnd(k, 6.0)) * (0.6 + 0.4 * wide) * smoothstep(0.0, 0.3, u);
  p.pos = at.xyz + vec3(cos(a) * r * mix(0.35, 1.0, u), 4.0 * (0.3 + 0.75 * rnd(k, 7.0)) * u * (1.0 - u) + p.size * (0.45 - 1.6 * gone), sin(a) * r * mix(0.35, 1.0, u));
  p.rot = a + 5.0 * u * (rnd(k, 8.0) - 0.5); p.aspect = 0.75 + 0.5 * rnd(k, 9.0); p.col = vec4(vec3(0.3, 0.135, 0.065) * (0.75 + 0.5 * rnd(k, 10.0)), 1.0); p.data = vec4(0.0, k, 0.0, 0.0); p.alive = gone < 1.0; p.rot *= 0.35; return p;
}`;
const EARTH_LOOK = /* glsl */ `
vec4 look(vec2 uv, vec4 col, vec4 data) {
  float n = vnoise3(vec3(uv * 1.7, data.y * 1.7)), r = length(uv);
  if (data.x > 0.5) { float a = (1.0 - smoothstep(0.15, 1.0, r + (n - 0.5) * 0.5)) * col.a; return vec4(col.rgb * a, a); }
  float a = (1.0 - smoothstep(0.72, 0.84, r + (n - 0.5) * 0.45)) * col.a, lit = 0.22 + 1.3 * smoothstep(-0.45, 0.8, uv.y * 0.7 - uv.x * 0.3 + (n - 0.5) * 1.3);
  return vec4(col.rgb * lit * a, a);
}`;

const smooth = (x: number): number => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
/** Of a climb that is `k` done (0 to 1): u below the ground, and s into the get-up. */
export function climbAt(k: number): { below: number; t: number } {
  const u = (k - UP.from) / (UP.out - UP.from);
  return { below: UP.deep * (1 - smooth(u)), t: UP.clip[0] + (UP.clip[1] - UP.clip[0]) * smooth((k - UP.from - 0.1) / (0.9 - UP.from)) };
}

interface Climb { x: number; y: number; from: number; len: number; wide: number; wet: boolean; /** The tick it was frozen at, if it was. */ ice?: number }

export class DeadRise {
  private readonly was = { kind: new Uint8Array(MAX_BODIES), arch: new Uint8Array(MAX_BODIES), up: new Uint8Array(MAX_BODIES) };
  /** Per body its climb, and those whose clods still lie there, the newest last. */
  private readonly on: (Climb | null)[] = Array.from({ length: MAX_BODIES }, () => null);
  private all: Climb[] = [];
  private def: World['def'] | null = null; private tick = -1;
  private readonly u = { uAt: { value: Array.from({ length: MANY }, () => new THREE.Vector4(0, 0, 0, -1)) }, uLen: { value: Array.from({ length: MANY }, () => new THREE.Vector3(1, 1, 0)) } };
  private readonly earth = new ParticleBatch({ motion: EARTH, look: EARTH_LOOK, uniforms: this.u, cap: MANY * EACH, soft: 0.08 });

  /** `parent`: the effects' scene. `later` gets the mesh whose program is to be made ahead (FirstUse.later). */
  constructor(parent: THREE.Object3D, later: (mesh: THREE.Mesh) => void) { this.earth.mesh.name = 'the dead rise'; this.earth.mesh.visible = false; parent.add(this.earth.mesh); later(this.earth.mesh); }

  /** After each shown step: who is there that wasn't, and down. */
  afterStep(w: World): void {
    const b = w.bodies, tick = w.clock[0], { kind, arch, up } = this.was, fresh = this.def !== w.def || tick < this.tick;
    if (fresh) { this.def = w.def; this.all = []; this.on.fill(null); }
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const here = b.kind[i] === KIND.enemy && alive(w, i);
      if (here && !fresh && b.down[i] > 0 && !(kind[i] === KIND.enemy && up[i] && arch[i] === b.arch[i])) { this.on[i] = { x: b.x[i], y: b.y[i], from: tick, len: b.down[i], wide: Math.max(0.9, b.r[i] / 0.5), wet: w.terrain.water[cellAt(w, b.x[i], b.y[i])] > 0 }; this.all.push(this.on[i]!); }
      else if (!here || b.down[i] <= 0) {
        const c = this.on[i];
        if (c && !here && tick - c.from < FORESEEN) this.all = this.all.filter((a) => a !== c);
        this.on[i] = null;
      } else if (this.on[i] && b.frozen[i] > 0) this.on[i]!.ice ??= tick;
      kind[i] = b.kind[i]; arch[i] = b.arch[i]; up[i] = here ? 1 : 0;
    }
    this.tick = tick;
    if (this.all.length) this.all = this.all.filter((c) => tick - c.from < c.len + LIES * SIM_HZ).slice(-MANY);
  }

  /** Body i as it climbs, `alpha` of a step past the last one; null for everybody else. */
  bodyFx(w: World, i: number, alpha: number): BodyFx | null {
    const c = this.on[i];
    if (!c) return null;
    const now = w.clock[0] + alpha, { below, t } = climbAt((now - c.from) / c.len), out = c.ice === undefined ? 1 : Math.max(0, 1 - (now - c.ice) / UP.ice);
    return { climbs: true, lift: -below * out, lean: 0, away: [1, 0], flash: 0, move: 'rise', t };
  }

  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): void {
    this.earth.mesh.visible = this.all.length > 0;
    if (!this.all.length) return;
    this.u.uAt.value.forEach((at, n) => {
      const c = this.all[n];
      if (!c) { at.w = -1; return; }
      at.set(c.x, ground(c.x, c.y).y, c.y, Math.max(0, w.clock[0] + alpha - c.from) / SIM_HZ); this.u.uLen.value[n].set(c.len / SIM_HZ, c.wide, c.wet ? 1 : 0);
    });
  }
}
