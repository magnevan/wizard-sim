/** Sigil's orbitals and motes. Only strikes outlive their sim state. */
import { DEVICE, EL, EV, MAX_DEVICES, MAX_SEATS, STRUCT, type World } from '@wizard-sim/sim';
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
const polar = (x: number, h: number, z: number, r: number, a: number): Point => [x + r * Math.cos(a), h, z + r * Math.sin(a)];
function offset(B: Batch, [x, h, z]: Point, u: number, v: number): Point {
  const r = B.right,
    s = B.up;
  return [x + r.x * u + s.x * v, h + r.y * u + s.y * v, z + r.z * u + s.z * v];
}

const steps = 32,
  duration = 0.27;
const point = (): Point => [0, 0, 0];
const amber: RGB = [4, 1.85, 0.18],
  smoke: RGB = [0.14, 0.033, 0.015],
  rose: RGB = [0.61, 0.003, 0.19];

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
  const [rim, core] = cores[el] ?? cores[EL.steam],
    electric = el === EL.lightning,
    water = el === EL.water,
    fire = el === EL.fire,
    pink = el === EL.arcane;
  const seed = id * 2.39 + s.owner * 0.91 + s.born * 0.17,
    age = s.time - s.born / 60;
  const hot = fire ? amber : core,
    ink = pink ? rose : rim;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps,
      t = age - duration * f,
      a = seed + (id % 2 ? -1 : 1) * (5.6 + 0.31 * id) * t + 0.35 * Math.sin(3 * t + seed),
      r = R * (1.19 + 0.17 * Math.cos(2 * a + seed + t)),
      jitter = electric && i ? 0.037 * Math.sin(i * 71.3 + Math.floor(age * 22) * 13 + seed) : 0;
    const c = s.centres[i],
      prev = i ? s.centres[i - 1] : c,
      blend = (s.remainder * steps) / duration;
    const p = path[i];
    p[0] = (i ? c[0] + (prev[0] - c[0]) * blend : s.x) + r * Math.cos(a) + jitter;
    p[1] = h + 0.86 * Math.sin(a + seed * 1.7 + 1.8 * t) + 0.24 * Math.sin(2 * a - 2.3 * t) + jitter;
    p[2] = (i ? c[2] + (prev[2] - c[2]) * blend : s.z) + r * Math.sin(a) - jitter;
  }
  const head = s.heads[id];
  let left = point(),
    right = point(),
    alpha = 0;
  for (let i = 0; i <= steps; i++) {
    const p = path[i],
      a = path[Math.max(0, i - 1)],
      b = path[Math.min(steps, i + 1)],
      f = i / steps,
      u = 1 - f;
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      R = B.right,
      U = B.up;
    const x = dx * R.x + dy * R.y + dz * R.z,
      y = dx * U.x + dy * U.y + dz * U.z;
    const w = ((electric ? 0.017 : 0.014) * (1 - f * 0.86)) / Math.max(0.001, Math.hypot(x, y));
    const l = offset(B, p, -y * w, x * w),
      r = offset(B, p, y * w, -x * w),
      power = light * u * unit((age - f * duration) * 12);
    if (i) B.quad(B.glowBuf, left, right, r, l, hot, alpha, hot, power * 0.83);
    left = l;
    right = r;
    alpha = power * 0.83;
    const wave = Math.sin(13 * f + seed + age * 9);
    B.blob(B.tintBuf, ...p, 0.088 + 0.04 * f, ink, power * 0.65);
    B.blob(B.glowBuf, ...p, 0.155, rim, power * 0.28);
    if (i % 2 === 0) {
      const q = offset(
        B,
        p,
        f * 0.13 * wave,
        f * (fire ? 0.19 : 0.11) * Math.cos(f * 9 + age * 7 + seed) + (fire ? f * 0.16 : 0),
      );
      B.blob(B.tintBuf, ...q, 0.064 + f * 0.16, fire ? smoke : ink, power * (fire ? 0.58 : 0.23));
      const j = seed + i * 17 + age * 5;
      const dust = offset(B, p, 0.2 * f * Math.cos(j), 0.26 * f * Math.sin(j * 1.7));
      B.blob(B.glowBuf, ...dust, water ? 0.023 : 0.017, hot, power);
    }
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

  draw(w: World, B: Batch, t: number, at: (i: number) => [number, number], palette: (el: number) => Pal, standin: boolean) {
    if (standin) return;
    const d = w.devices,
      light = K.uKOrbit.v;
    for (let k = 0; k < MAX_DEVICES; k++) {
      let s = this.swarms[k];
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
        s = this.swarms[k] = new Swarm(d.born[k], owner, d.look[k], count, x, z, t);
      s.follow(x, z, t);
      s.lastTick = w.clock[0];
      s.count = count;
      const el = steamCore(w, k) ? EL.steam : d.look[k];
      for (let i = 0; i < count; i++) trail(B, this.path, s, s.order[i], h, el, light * unit((s.time - s.born / 60) * 10));
    }
    for (let i = 0; i < MAX_SEATS; i++) {
      const n = w.seats.motes[i];
      if (!n || !w.seats.active[i] || !w.bodies.kind[i]) continue;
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
        p: Point = [start[0] + (s.x2 - start[0]) * u, start[1] + (end[1] - start[1]) * u, start[2] + (s.z2 - start[2]) * u];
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
