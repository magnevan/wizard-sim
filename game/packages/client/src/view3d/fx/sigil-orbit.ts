/** Sigil's orbitals and motes. Only strikes outlive their sim state. */
import { DEVICE, EL, EV, MAX_DEVICES, MAX_SEATS, STRUCT, workAdd, type World, inSeat } from '@wizard-sim/sim';
import { orbitKnobs as K } from './knobs3d';
import { devicePayload, steamCore } from './device-events';
import type { Batch, RGB } from './standins-batch';
import type { Pal } from './standins';
import { cores } from './sigil-elements';
import { TickList } from './tick-list';

type Point = [number, number, number];
const TAU = Math.PI * 2,
  R = STRUCT.orbitRadius,
  H = 1.38;
const violet: RGB = [0.658, 0, 1],
  lilac: RGB = [1, 0.68, 1];
const unit = (v: number) => Math.max(0, Math.min(1, v));
const polar = (x: number, h: number, z: number, r: number, a: number): Point => [
  x + r * Math.cos(a),
  h,
  z + r * Math.sin(a),
];
function offset(B: Batch, [x, h, z]: Point, u: number, v: number, out = scratch): Point {
  const r = B.right,
    s = B.up;
  out[0] = x + r.x * u + s.x * v;
  out[1] = h + r.y * u + s.y * v;
  out[2] = z + r.z * u + s.z * v;
  return out;
}

const steps = 32,
  duration = 0.27;
const point = (): Point => [0, 0, 0];
// Batch copies vertices immediately, so both strands and all heads reuse these.
const scratch = point();
const fork = Array.from({ length: 6 }, point);
const strandPoints = Array.from({ length: steps + 1 }, point);
const wake: Point[] = [], strand: Point[] = [];
const electricRim: RGB = [0.09, 0.15, 1], electricHot: RGB = [4, 4, 5];
const amber: RGB = [4, 1.85, 0.18],
  smoke: RGB = [0.14, 0.033, 0.015],
  rose: RGB = [0.24, 0.001, 0.084];

class Swarm {
  time: number;
  lastTick = -1;
  vx = 0;
  vz = 0;
  heads = Array.from({ length: 4 }, point);
  order = [0, 1, 2, 3];
  // Centre samples at fixed intervals, shared by all the heads.
  centres = Array.from({ length: steps + 1 }, point);
  remainder = 0;
  constructor(
    readonly slot: number,
    readonly born: number,
    readonly owner: number,
    readonly look: number,
    public count: number,
    public x: number,
    public z: number,
    time: number,
  ) {
    this.time = time;
    for (const c of this.centres) {
      c[0] = x;
      c[2] = z;
    }
  }
  follow(x: number, z: number, t: number) {
    // Exact critically damped step. Replayed ticks don't integrate the spring.
    const dt = Math.max(0, t - this.time);
    if (!dt) return;
    this.time = t;
    const decay = Math.exp(-12 * dt),
      dx = this.x - x,
      dz = this.z - z,
      ax = this.vx + 12 * dx,
      az = this.vz + 12 * dz;
    this.vx = (this.vx - 12 * dt * ax) * decay;
    this.vz = (this.vz - 12 * dt * az) * decay;
    const nx = x + (dx + dt * ax) * decay,
      nz = z + (dz + dt * az) * decay;
    const interval = duration / steps;
    this.remainder += dt;
    const n = Math.floor(this.remainder / interval);
    this.remainder -= n * interval;
    for (let i = steps; i >= 0; i--) {
      const c = this.centres[i];
      if (i >= n) {
        const old = this.centres[i - n];
        c[0] = old[0];
        c[2] = old[2];
      } else {
        const f = (this.remainder + i * interval) / dt;
        c[0] = nx + (this.x - nx) * f;
        c[2] = nz + (this.z - nz) * f;
      }
    }
    this.x = nx;
    this.z = nz;
  }
}

function trail(B: Batch, path: Point[], s: Swarm, id: number, h: number, el: number, light: number) {
  const [base, core] = cores[el] ?? cores[EL.steam],
    electric = el === EL.lightning,
    water = el === EL.water,
    fire = el === EL.fire,
    pink = el === EL.arcane;
  const seed = id * 2.39 + s.owner * 0.91 + s.born * 0.17 + s.slot * 1.73 + el * 0.73,
    age = s.time - s.born / 60;
  const rim: RGB = electric ? electricRim : base,
    hot: RGB = electric ? electricHot : fire ? amber : core,
    ink = pink ? rose : rim;
  wake.length = strand.length = 1 + Math.floor(unit(age / duration) * steps);
  for (let i = 0; i < wake.length; i++) {
    const f = i / steps,
      t = age - duration * f,
      phase = 3 * t + seed,
      snap = Math.tanh(5 * Math.sin(13 * t + seed)),
      swing = electric ? 0.11 * snap : water ? 0.18 * Math.sin(phase) : 0.35 * Math.sin(phase),
      a = seed + (id % 2 ? -1 : 1) * ((electric ? 7 : 5.6) + 0.31 * id) * t + swing,
      pulse = pink ? 0.29 * Math.sin(7 * t + seed) + 0.09 * Math.sin(17 * t - seed) : electric ? 0.12 * snap : 0,
      r = R * (1.19 + pulse + 0.17 * Math.cos(2 * a + seed + t)),
      lift = fire ? 0.38 * Math.sin(phase * 1.6) + 0.046 * Math.sin(43 * t + seed) : water ? 0.2 * Math.sin(phase) : 0,
      jitter = electric && i ? 0.046 * Math.sin(i * i * 71.3 + Math.floor(age * 18) * 13 + seed) : 0;
    const c = s.centres[i],
      prev = i ? s.centres[i - 1] : c,
      blend = (s.remainder * steps) / duration;
    const p = wake[i] = path[i];
    p[0] = (i ? c[0] + (prev[0] - c[0]) * blend : s.x) + r * Math.cos(a) + jitter;
    p[1] = h + lift + 0.78 * Math.sin(a + seed * 1.7 + 1.8 * t) + 0.24 * Math.sin(2 * a - 2.3 * t) + jitter;
    p[2] = (i ? c[2] + (prev[2] - c[2]) * blend : s.z) + r * Math.sin(a) - jitter;
  }
  const head = s.heads[id];
  // Trim the newborn wake before drawing the layered, tapered ribbons.
  B.ribbon(B.veilBuf, wake, electric ? 0.38 : 0.54, ink, light * 0.92, rim, 0, 0.12);
  B.ribbon(B.glowBuf, wake, pink ? 0.085 : 0.07, ink, light * 0.84, rim, 0, 0.008);
  if (!pink) B.ribbon(B.glowBuf, wake, electric ? 0.041 : 0.032, hot, light, hot, 0.05 * light, 0.004);

  if (!electric) {
    for (let sign = -1; sign <= 1; sign += 2) {
      for (let i = 0; i < wake.length; i++) {
        const f = i / steps,
          phase = seed + age * 8 + f * 11 + sign;
        const spread = sign * (0.018 + f * (pink ? 0.23 : 0.13));
        strand[i] = offset(B, wake[i], spread * Math.sin(phase), spread * Math.cos(phase * 0.8), strandPoints[i]);
      }
      B.ribbon(B.glowBuf, strand, pink ? 0.026 : 0.016, hot, light * (pink ? 0.95 : 0.68), rim, 0, 0.004);
    }
  }
  for (let i = 2; i < wake.length; i++) {
    const p = wake[i],
      f = i / steps,
      power = light * Math.sin(Math.PI * f);
    if (pink && i % 3) continue;
    if (electric) {
      if (i % 9 === 5) {
        const j = seed + i + Math.floor(age * 18) * 3.7;
        fork[0] = p;
        for (let k = 1; k <= 5; k++)
          offset(
            B,
            p,
            0.09 * k * Math.cos(j) + 0.04 * Math.sin(k * j),
            0.09 * k * Math.sin(j) + 0.04 * Math.cos(k * j),
            fork[k],
          );
        B.ribbon(B.veilBuf, fork, 0.13, rim, power, rim, 0, 0.02);
        B.ribbon(B.glowBuf, fork, 0.024, hot, power, hot, 0, 0.003);
      }
      continue;
    }
    const j = seed + i * 17 + age * 5;
    if (fire && i % 2 === 0) {
      const haze = offset(B, p, 0.09 * f * Math.sin(j), f * (0.22 + 0.1 * Math.cos(j)));
      B.blob(B.tintBuf, ...haze, 0.11 + 0.23 * f, smoke, power * f * 0.18);
    }
    const dust = offset(
      B,
      p,
      0.29 * f * Math.cos(j),
      0.32 * f * Math.sin(j * 1.7) + (fire ? 0.32 : water ? -0.46 : 0) * f * f,
    );
    const size = (water ? 0.026 : 0.021) * (0.75 + 0.36 * Math.sin(i * 12.9));
    B.blob(B.tintBuf, ...dust, size * 2, ink, power * 0.85);
    B.blob(B.glowBuf, ...dust, size, hot, power, 0.35);
  }
  for (let k = 0; k < 3; k++) head[k] = path[0][k];
  B.blob(B.glowBuf, ...head, 0.21, rim, light * 0.63);
  B.blob(B.tintBuf, ...head, water ? 0.059 : 0.048, rim, light, 0.7);
  B.blob(B.glowBuf, ...head, 0.037, hot, light * 1.6, 0.4);
  B.blob(B.glowBuf, ...offset(B, head, -0.012, 0.014), 0.021, lilac, light * 1.7);
}
interface Strike {
  owner: number;
  look: number;
  start?: Point;
  tick: number;
  x: number;
  z: number;
  x2: number;
  z2: number;
  el: number;
}
export class SigilOrbit {
  private readonly strikes = new TickList<Strike>(
    (s) => s,
    () => 0.7,
  );

  // A replay can re-emit a strike whose head has already disappeared.
  private replay: Strike[] = [];
  private readonly swarms = new Array<Swarm | undefined>(MAX_DEVICES);
  private readonly path = Array.from({ length: steps + 1 }, point);
  dispose() {}
  rewind(tick: number) {
    this.replay = this.strikes.items.filter((s) => s.start && s.tick > tick);
    this.strikes.rewind(tick);
  }
  reset() {
    this.rewind(-1);
    this.replay = [];
    this.swarms.fill(undefined);
  }

  afterStep(w: World) {
    const tick = w.clock[0];
    if (this.strikes.items.at(-1)?.tick === tick) this.rewind(tick - 1);
    for (const e of w.events)
      if (e.ev === EV.orbital && e.kind === 'zap') {
        const look = e.look ?? EL.lightning;
        const match = this.replay.findIndex(
          (s) => s.tick === tick && s.owner === e.who && s.look === look && s.x === e.x && s.z === e.y,
        );
        this.strikes.push({
          start: match < 0 ? undefined : this.replay.splice(match, 1)[0].start,
          tick,
          owner: e.who,
          look,
          x: e.x,
          z: e.y,
          x2: e.x2 ?? e.x,
          z2: e.y2 ?? e.y,
          el: devicePayload(e)?.scald ? EL.steam : (e.look ?? EL.lightning),
        });
      }
    if (tick % 30 === 0) {
      this.strikes.prune(tick);
    }
  }

  draw(
    w: World,
    B: Batch,
    t: number,
    at: (i: number) => [number, number],
    palette: (el: number) => Pal,
    standin: boolean,
  ) {
    if (standin) return;
    const d = w.devices,
      light = K.uKOrbit.v;
    let heads = 0;
    for (let k = 0; k < MAX_DEVICES; k++) {
      let s = this.swarms[k];
      if (s && t < s.time - 0.25) s = this.swarms[k] = undefined;
      const active = d.type[k] === DEVICE.orbital;
      const count = active ? d.charges[k] : 0;
      // Consume the nearest last-rendered head without rephasing the survivors.
      if (s && count < s.count) {
        for (const zap of this.strikes.items) {
          if (count >= s.count) break;
          if (zap.start || zap.owner !== s.owner || zap.look !== s.look || zap.tick <= s.lastTick) continue;
          let nearest = 0,
            best = Infinity;
          for (let i = 0; i < s.count; i++) {
            const p = s.heads[s.order[i]],
              dist = Math.hypot(p[0] - zap.x, p[2] - zap.z);
            if (dist < best) {
              nearest = i;
              best = dist;
            }
          }
          const id = s.order[nearest];
          zap.start = [...s.heads[id]];
          s.order[nearest] = s.order[--s.count];
          s.order[s.count] = id;
        }
      }
      if (!active) {
        this.swarms[k] = undefined;
        continue;
      }
      const owner = d.owner[k];
      if (owner < 0 || !w.bodies.kind[owner]) continue;
      const [x, z] = at(owner),
        h = B.ground(x, z) + H;
      if (!s || s.born !== d.born[k] || s.owner !== owner || s.look !== d.look[k] || Math.hypot(s.x - x, s.z - z) > 4)
        s = this.swarms[k] = new Swarm(k, d.born[k], owner, d.look[k], count, x, z, t);
      s.follow(x, z, t);
      s.lastTick = w.clock[0];
      s.count = count;
      heads += count;
      const el = steamCore(w, k) ? EL.steam : d.look[k];
      for (let i = 0; i < count; i++)
        trail(B, this.path, s, s.order[i], h, el, light * unit((s.time - s.born / 60) * 10));
    }
    workAdd('sigil.orbit', heads);
    for (let i = 0; i < MAX_SEATS; i++) {
      const n = w.seats.motes[i];
      if (!n || !inSeat(w, i) || !w.bodies.kind[i]) continue;
      const [x, z] = at(i),
        h = B.ground(x, z) + 1.85,
        a = t * 1.8;
      for (let p = 0; p < n; p++) {
        const angle = a + (TAU * p) / n;
        const center = polar(x, h, z, 1.04, angle);
        B.blob(B.tintBuf, ...center, 0.14, violet, K.uKMotes.v);
        B.blob(B.glowBuf, ...center, 0.26, violet, K.uKMotes.v * 0.72);
        B.blob(B.glowBuf, ...center, 0.082, lilac, K.uKMotes.v * 2);
      }
    }
    for (const s of this.strikes.items) {
      const age = t - s.tick / 60;
      if (age < 0 || age >= 0.24) continue;
      const start: Point = s.start ?? [s.x, B.ground(s.x, s.z) + H, s.z],
        end: Point = [s.x2, B.ground(s.x2, s.z2) + 1, s.z2];
      const u = unit(age / 0.07),
        p: Point = [
          start[0] + (s.x2 - start[0]) * u,
          start[1] + (end[1] - start[1]) * u,
          start[2] + (s.z2 - start[2]) * u,
        ];
      const power = light * (1 - age / 0.24),
        [mid, hot] = cores[s.el] ?? [palette(s.el).mid, palette(s.el).light];
      B.ribbon(B.glowBuf, [start, p], 0.16, mid, 0, hot, power, 0.04);
      B.blob(B.glowBuf, ...p, 0.36, mid, power * 1.6);
      B.blob(B.glowBuf, ...p, 0.14, hot, power * 3);
      for (let j = 0; j < 7; j++) {
        const a = j * 2.7,
          r = u * (0.26 + 0.25 * (j % 3));
        B.ribbon(B.glowBuf, [p, offset(B, p, r * Math.cos(a), r * Math.sin(a))], 0.072, hot, 2 * power, mid, power, 0);
      }
    }
  }
}
