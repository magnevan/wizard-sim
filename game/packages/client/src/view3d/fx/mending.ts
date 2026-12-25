/**
 * Mending: what a wizard with X held at a machine looks like, the same at every one (sim mending-at.ts workOf). They turn to it, plant
 * their feet and work with both hands, harder as it comes; two threads of light in the machine's element run from their
 * hands into the part, thin at first and thick at the end; and as it is done they shove it home and rock back on their
 * heels. The store's doors are hauled to: leaning back, heave by heave, on the same light, pale and drawn taut to the leaf's edge.
 * The machine's own answer (vessels lighting, shields swinging up) is in its own view.
 *
 * How far it has come is the sim's. Kept here: only how far each wizard has eased into it, and the last shove, by its tick.
 * why: design/2026-12-24-mending-looks-like-work
 */
import * as THREE from 'three';
import { EL, EV, MAX_SEATS, workOf, type SimEvent, type Work, type World } from '@wizard-sim/sim';
import { BeamStrip } from './beam-strip';
import type { BodyFx } from './infusion';
import type { SpellLights } from './lights';
import { ParticleBatch } from './particles';
import { TickList } from './tick-list';

/** s to ease in and out; heaves a second at the light and at the doors. */
const IN = 0.12, OUT = 0.2, WORKS = 1.5, HAULS = 0.85;
/** The shove as it is done: s it drives forward, and s until they stand easy again; and s the part flares. */
const SHOVE = 0.16, DONE = 0.62, FLARE = 0.6;
/** Motes a wizard sends, and motes flung off the part as it comes right; and u the threads are drawn nearer at the part, past the well's rim. */
const MOTES = 44, BURST = 90, PULL = 2.6;
/** Per element: its light, how high its part is over the well's foot (u), how jagged its threads run (0..1), and how far they wind apart (of the most). */
interface Look { col: number; up: number; jag: number; wind: number }
const LOOKS: Readonly<Record<number, Look>> = {
  [EL.shield]: { col: 0xffc65a, up: 1.5, jag: 0, wind: 1 },
  [EL.water]: { col: 0x2f9dff, up: 1.7, jag: 0, wind: 1 },
  [EL.earth]: { col: 0xff8a24, up: 2.7, jag: 0.25, wind: 1 },
  [EL.lightning]: { col: 0x8a5cff, up: 1.5, jag: 1, wind: 1 },
};
/** The light a door is hauled by: no element's, and drawn taut. */
const PULL_BY: Look = { col: 0xc9d4e6, up: 1.5, jag: 0, wind: 0.3 };
const lookOf = (work: Work): Look => (work.haul ? PULL_BY : LOOKS[work.el] ?? LOOKS[EL.shield]);

/** Two threads that wind round each other from the hands (along 0) to the part, meeting there, with light running down them. */
const THREADS = /* glsl */ `
uniform vec3 uCol; uniform float uTime, uK, uJag, uWind;
vec4 look(float along, float across, float len) {
  float u = along / len, body = smoothstep(-0.12, 0.05, along) * smoothstep(len + 0.12, len - 0.05, along), wide = uWind * (0.3 * sin(3.14159 * clamp(u, 0.0, 1.0)) + 0.04);
  float ink = 0.0, hot = 0.0, thick = 0.05 + 0.06 * uK;
  for (int j = 0; j < 2; j++) {
    float s = float(j) * 3.14159, c = wide * sin(along * 1.9 - uTime * 7.0 + s);
    c += uJag * 0.32 * (vnoise3(vec3(along * 5.0, floor(uTime * 18.0) * 3.7, s)) - 0.5) * smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.8, u);
    float d = abs(across - c), run = 0.75 + 0.9 * smoothstep(0.45, 0.75, vnoise3(vec3(along * 1.6 - uTime * 10.0, s, uTime * 0.7)));
    ink += exp(-d * d / (thick * thick * 5.0)) * run; hot += exp(-d * d / (thick * thick * 0.6)) * run;
  }
  float haze = exp(-across * across / 0.09) * 0.22;
  vec3 c = uCol * (min(ink, 1.6) * 1.25 + haze) + mix(uCol, vec3(1.0), 0.45) * min(hot, 1.5) * 0.7;
  // (it covers a little, or it drowns on sunlit stone)
  return vec4(c, min(0.8, 0.7 * ink)) * body * (0.6 + 0.5 * uK);
}`;
/** Motes that ride along and gather round the part, more of them as it comes. */
const MOTION = /* glsl */ `
uniform vec3 uFrom[${MAX_SEATS}], uTo[${MAX_SEATS}], uCols[${MAX_SEATS}]; uniform vec4 uOn[${MAX_SEATS}]; uniform vec4 uBurst; uniform vec3 uBurstCol; uniform float uTime;
Particle emitParticle(float slot, float back) {
  if (slot >= ${MOTES * MAX_SEATS}.0) {
    // it comes right: flung out and up all round, and falling as they die
    Particle q = P0(); float s = uBurst.w - back, life = 0.45 + 0.5 * rnd(slot, 1.0), turn = rnd(slot, 2.0) * 6.2832, fast = 3.0 + 5.0 * rnd(slot, 3.0);
    if (s < 0.0 || s >= life) return q;
    float far = 0.5 + fast * (1.0 - exp(-3.0 * s)) / 3.0;
    q.pos = uBurst.xyz + vec3(cos(turn) * far, (2.5 + 4.0 * rnd(slot, 4.0)) * s - 5.0 * s * s, sin(turn) * far);
    q.alive = true; q.size = 0.06 + 0.07 * rnd(slot, 5.0); q.stretch = 0.08;
    q.col = vec4(uBurstCol * 2.6, 0.35) * (1.0 - s / life);
    return q;
  }
  int s = int(slot) / ${MOTES}; float t = uTime - back, k = uOn[s].x, on = uOn[s].y, a;
  Particle p = P0();
  if (on <= 0.0 || rnd(slot, 1.0) > 0.45 + 0.55 * k) return p;
  float turn = rnd(slot, 2.0) * 6.2832; vec3 way = uTo[s] - uFrom[s]; vec3 side = normalize(cross(way, vec3(0.0, 1.0, 0.0)));
  if (rnd(slot, 3.0) < 0.6) {
    a = fract(t * (0.9 + 0.7 * rnd(slot, 4.0)) + rnd(slot, 5.0));
    float r = 0.42 * sin(3.14159 * a) * (0.5 + rnd(slot, 6.0));
    p.pos = uFrom[s] + way * a + side * cos(turn + a * 7.0) * r + vec3(0.0, sin(turn + a * 7.0) * r, 0.0);
  } else {
    a = fract(t * (0.7 + 0.4 * rnd(slot, 4.0)) + rnd(slot, 5.0));
    float r = (1.5 + 0.5 * rnd(slot, 6.0)) * (1.0 - a * a);
    p.pos = uTo[s] + vec3(cos(turn + a * 4.0) * r, (rnd(slot, 7.0) - 0.4) * 1.6 * (1.0 - a), sin(turn + a * 4.0) * r);
  }
  p.alive = true; p.size = (0.06 + 0.07 * rnd(slot, 8.0)) * (0.8 + 0.5 * k); p.stretch = 0.02;
  p.col = vec4(uCols[s] * (1.5 + 1.2 * step(0.75, rnd(slot, 9.0))), 0.35) * min(1.0, a * 6.0) * (1.0 - a * a) * on;
  return p;
}`;
const MOTE = /* glsl */ `vec4 look(vec2 uv, vec4 col, vec4 data) { float r = dot(uv, uv); return r > 1.0 ? vec4(0.0) : col * exp(-r * 3.0); }`;

/** One seat at work: how far eased in (0..1), what on, and since when it runs (s of sim time). */
interface Hands { on: number; work: Work | null; at: number }
/** Somebody's work is done: who had their hands on it, a bit a seat. */
interface Done { tick: number; x: number; y: number; el: number; who: number }

export class Mending {
  readonly group = new THREE.Group();
  private hands: Hands[] = Array.from({ length: MAX_SEATS }, () => ({ on: 0, work: null, at: 0 }));
  private done = new TickList<Done>((r) => r, () => DONE + 0.5);
  private threads: BeamStrip[] = [];
  private motes: ParticleBatch;
  private col = new THREE.Color();
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();

  constructor() {
    for (let i = 0; i < MAX_SEATS; i++) {
      const s = new BeamStrip({ look: THREADS, uniforms: { uCol: { value: new THREE.Color() }, uTime: { value: 0 }, uK: { value: 0 }, uJag: { value: 0 }, uWind: { value: 1 } }, order: 6, pull: PULL });
      s.mesh.name = 'mending.threads'; s.mesh.visible = false;
      this.threads.push(s); this.group.add(s.mesh);
    }
    const v3 = () => Array.from({ length: MAX_SEATS }, () => new THREE.Vector3());
    this.motes = new ParticleBatch({ cap: MOTES * MAX_SEATS + BURST, motion: MOTION, look: MOTE, order: 7, uniforms: { uFrom: { value: v3() }, uTo: { value: v3() }, uCols: { value: v3() }, uOn: { value: Array.from({ length: MAX_SEATS }, () => new THREE.Vector4()) }, uBurst: { value: new THREE.Vector4(0, 0, 0, -1) }, uBurstCol: { value: new THREE.Vector3() }, uTime: { value: 0 } } });
    this.motes.mesh.name = 'mending.motes'; this.motes.mesh.visible = false;
    this.group.add(this.motes.mesh);
  }

  /** After each sim step: a machine has come right, and under whose hands. */
  afterStep(w: World): void {
    const tick = w.clock[0];
    for (const e of w.events as SimEvent[]) {
      if (e.ev !== EV.mended || this.done.some((r) => r.tick === tick)) continue;
      this.done.push({ tick, x: e.x, y: e.y, el: e.look ?? 0, who: e.hands ?? 0 });
    }
    this.done.prune(tick);
  }
  rewind(tick: number): void { this.done.rewind(tick); }
  reset(): void { this.done.reset(); for (const h of this.hands) { h.on = 0; h.work = null; } }

  /** s since seat i's work was done, and on what, while they still shove. */
  private shove(i: number, t: number): { s: number; r: Done } | null {
    for (const r of this.done.items) { const s = t - r.tick / 60; if (r.who & (1 << i) && s >= 0 && s < DONE) return { s, r }; }
    return null;
  }

  /** What it does to seat i's body, facing `face` (rad) and drawn at (x, y), at sim time `t` (s). Before update(). */
  bodyFx(w: World, i: number, t: number, x: number, y: number): BodyFx | null {
    if (i >= MAX_SEATS) return null;
    const face = w.bodies.face[i] * Math.PI * 2, h = this.hands[i], work = workOf(w, i), end = this.shove(i, t);
    const pose = (to: { x: number; y: number }, lean: number, stoop: number, reach: BodyFx['reach']): BodyFx => {
      const a = Math.atan2(to.y - y, to.x - x), turn = Math.atan2(Math.sin(a - face), Math.cos(a - face));
      return { lift: 0, flash: 0, move: 'cast', t: 2.1, walk: 'legs', turn, lean, away: [Math.cos(a), Math.sin(a)], stoop, reach };
    };
    if (end) {
      const { s, r } = end, push = s < SHOVE ? Math.sin((s / SHOVE) * Math.PI / 2) : Math.max(0, 1 - (s - SHOVE) / 0.12), back = s < SHOVE ? 0 : Math.sin(Math.min(1, (s - SHOVE) / (DONE - SHOVE)) * Math.PI);
      return pose(r, 0.34 * push - 0.26 * back, 0.35 * push, [1 - 0.3 * back, 1 - 0.3 * back, 0.1 + 0.9 * back, 0.35 + 0.5 * back]);
    }
    if (!work) return null;
    const s = t - h.at;
    if (work.haul) {
      // a long pull, then a quick reach forward for the next
      const u = (s * HAULS) % 1, pull = u < 0.65 ? Math.sin((u / 0.65) * Math.PI / 2) : 1 - (u - 0.65) / 0.35;
      return pose(work, 0.14 - 0.68 * pull, 0.45 - 0.35 * pull, [1 - 0.3 * pull, 1 - 0.3 * pull, -0.1 + 0.35 * pull, 0.18]);
    }
    // push after push, leaning in further as it comes, and shaking with it at the end
    const beat = Math.sin(s * WORKS * Math.PI * 2), k = work.k, shake = 0.02 * k * k * Math.sin(s * 47);
    return pose(work, 0.1 + 0.1 * k + 0.13 * beat + shake, 0.1 + 0.14 * k + 0.14 * beat, [1, 1, 0.6 - 0.45 * beat, 0.75 - 0.25 * beat]);
  }

  /** The light, each frame: `handAt` is a wizard's open hand as drawn (the other has the staff), `height` the ground's. True while there is anything to draw. */
  update(w: World, t: number, height: (x: number, y: number) => number, lights: SpellLights, handAt: ((i: number) => readonly [number, number, number] | null) | undefined): boolean {
    const u = this.motes.u;
    let any = false;
    for (let i = 0; i < MAX_SEATS; i++) {
      const h = this.hands[i], work = workOf(w, i), end = this.shove(i, t), dt = Math.min(0.1, Math.max(0, t - (this.last ?? t)));
      if (work && !h.on) h.at = t;
      if (work) h.work = work;
      h.on = work ? Math.min(1, h.on + dt / IN) : end && end.s < SHOVE ? 1 : Math.max(0, h.on - dt / OUT);
      if (!h.on) h.work = null;
      const at = h.on > 0 && h.work ? handAt?.(i) : null, strip = this.threads[i], on = (u.uOn.value as THREE.Vector4[])[i];
      strip.mesh.visible = !!at; on.set(0, 0, 0, 0);
      if (!at || !h.work) continue;
      any = true;
      const look = lookOf(h.work), k = end ? 1 : h.work.k, burst = end ? 1.6 - end.s / SHOVE : 1;
      this.from.set(at[0], at[1], at[2]); this.to.set(h.work.x, height(h.work.x, h.work.y) + look.up, h.work.y);
      this.col.set(look.col);
      const s = strip.u;
      strip.set(this.from, this.to, 0.75, 0.15);
      (s.uCol.value as THREE.Color).copy(this.col); s.uTime.value = t; s.uK.value = k * burst; s.uJag.value = look.jag; s.uWind.value = look.wind; s.uOpacity.value = h.on; s.uSeed.value = i * 7 + 3;
      (u.uFrom.value as THREE.Vector3[])[i].copy(this.from); (u.uTo.value as THREE.Vector3[])[i].copy(this.to);
      (u.uCols.value as THREE.Vector3[])[i].set(this.col.r, this.col.g, this.col.b); on.set(k, h.on, 0, 0);
      const flick = 0.85 + 0.15 * Math.sin(t * 23 + i);
      lights.add(this.to.x, this.to.y + 0.4, this.to.z, this.col, h.on * (5 + 16 * k) * flick * burst, 7);
      lights.add(at[0], at[1], at[2], this.col, h.on * (2 + 3 * k) * flick, 3.5);
    }
    // and as it comes right the part flares once, and throws off its light
    const burst = u.uBurst.value as THREE.Vector4; burst.w = -1;
    for (const r of this.done.items) {
      const s = t - r.tick / 60, look = LOOKS[r.el];
      if (!look || s < 0 || s >= DONE + 0.4) continue;
      const y = height(r.x, r.y) + look.up; this.col.set(look.col);
      any = true; burst.set(r.x, y, r.y, s); (u.uBurstCol.value as THREE.Vector3).set(this.col.r, this.col.g, this.col.b);
      if (s < FLARE) lights.add(r.x, y + 0.6, r.y, this.col, 90 * (1 - s / FLARE) ** 2, 12);
    }
    u.uTime.value = t;
    this.motes.mesh.visible = any;
    this.last = t;
    return any;
  }
  private last: number | undefined;

  dispose(): void { for (const s of this.threads) s.dispose(); this.motes.dispose(); }
}
