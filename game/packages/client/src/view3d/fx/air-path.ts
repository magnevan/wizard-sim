/**
 * The height a projectile flies at: one smooth line over the ground along its flight, not the floor under it at each
 * moment (which jumps with every stair). It follows a stair or a ramp as a slope, goes straight over a ditch or a low
 * thing it passes, and comes down gradually past an edge. The sim is flat, so this is only how a shot is drawn.
 * why: code/2026-12-24-smooth-lines-over-the-ground
 */
import { MAX_MISSILES, PF, type World } from '@wizard-sim/sim';
import type { HeightAt } from './decal';

/** u: the spacing the ground is read at (the scene's own grid), how far a flight is read when nothing says, and the smoothing's reach to each side. */
const STEP = 0.25, FAR = 32, REACH = 6 * STEP;
/** u: ground that changes this much between two reads is a ledge or a wall, not a stair. */
const LEDGE = 1.2;
/** u down a u of flight, past an edge: just steeper than the game's stairs (0.5), so a shot down a stair keeps to it. u up a u where the ground rises faster. */
const DOWN = 0.6, UP = 2;
/** u: a rise (a low wall) and a dip (a ditch) no wider than these are crossed in a straight line; a wider terrace or court is ground the shot follows. */
const OVER = 4, ACROSS = 10;
/** A turning shard's path is read anew as it turns, so only this far ahead (u): enough to see a ditch's far side before it reaches the near one. */
const TURN_FAR = ACROSS + 2;
/** Ticks a missile's earlier lines are kept for a rollback to go back to; and within how many ticks a missile near where one was is still that one, though a pierce or a parry changed its owner or how long it has left. */
const KEEP = 120, SOON = 6;

/** Raised-cosine weights over ±REACH: a stair's 0.5 u treads cancel out exactly. */
const N = Math.round(REACH / STEP);
const KERNEL = Array.from({ length: 2 * N + 1 }, (_, i) => (1 + Math.cos((Math.PI * (i - N)) / (N + 1))) / (2 * N + 2));

/** A flight in a straight line from where it left: a missile record (missile-look.ts) is one. */
export interface Flight { x0: number; z0: number; vx: number; vz: number }

/** The smooth ground line under a straight flight: `at(d)`, d u after its start. */
export class AirPath {
  /** The line before it is smoothed, from N steps behind the start, and after, from the start. */
  private readonly raw: Float64Array;
  private readonly y: Float64Array;

  /** From (x, z) along the unit vector (ux, uz), read `far` u on. `from`: the line the same missile flew until now, and how far along it (u). */
  constructor(ground: HeightAt, x: number, z: number, ux: number, uz: number, far: number, from?: { path: AirPath; d: number }) {
    const n = Math.ceil(far / STEP) + 1, g = this.raw = new Float64Array(n + 2 * N);   // N reads behind the start, N past the end
    for (let i = from ? N + 1 : 0; i < g.length; i++) { const d = (i - N) * STEP; g[i] = ground(x + ux * d, z + uz * d); }
    if (from) for (let i = 0; i <= N; i++) g[i] = lerpAt(from.path.raw, from.d / STEP + i);
    // behind the start only a stair counts: a wall at the caster's back says nothing of the flight
    else for (let i = N - 1; i >= 0; i--) if (Math.abs(g[i] - g[i + 1]) > LEDGE) g[i] = g[i + 1];
    bridge(g, N);
    for (let i = N + 1; i < g.length; i++) g[i] = Math.max(g[i - 1] - DOWN * STEP, Math.min(g[i - 1] + UP * STEP, g[i]));
    this.y = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k <= 2 * N; k++) s += g[i + k] * KERNEL[k]; this.y[i] = s; }
    // the ground ahead of a new heading differs: ease over from the height it was at
    const off = from ? from.path.at(from.d) - this.y[0] : 0;
    for (let i = 0; i < N && i < n; i++) this.y[i] += off * (1 - i / N);
  }

  at(d: number): number {
    return lerpAt(this.y, d / STEP);
  }
}

/** Array `a` at position f between its entries, held at its ends. */
function lerpAt(a: Float64Array, f: number): number {
  const last = a.length - 1, c = Math.max(0, Math.min(last, f)), i = Math.min(last - 1, Math.floor(c));
  return a[i] + (a[i + 1] - a[i]) * (c - i);
}

/** Ground that falls or rises at a ledge and comes back to where it was (a ditch, a low wall, an arch overhead) is crossed in a straight line. */
function bridge(g: Float64Array, from: number): void {
  for (let i = from; i < g.length - 1; i++) {
    if (Math.abs(g[i + 1] - g[i]) <= LEDGE) continue;
    const end = Math.min(g.length, i + 2 + (g[i + 1] > g[i] ? OVER : ACROSS) / STEP);
    let j = i + 2;
    while (j < end && Math.abs(g[j] - g[i]) > LEDGE) j++;
    if (j >= end) continue;
    for (let k = i + 1; k < j; k++) g[k] = g[i] + ((g[j] - g[i]) * (k - i)) / (j - i);
    i = j - 1;
  }
}

/** A straight stretch of a missile's flight: where and at which tick it began, its heading, how far its line is read. */
interface Leg { tick: number; x: number; z: number; ux: number; uz: number; far: number; path: AirPath }
/** One missile's flight: its legs, where it was seen at each tick, its top speed, and the tick it would run out (a later missile in the slot has another). */
interface Track { legs: Leg[]; seen: { tick: number; x: number; z: number }[]; sp: number; ends: number }

/** Every projectile's flight height. One for the game, shared by all that draw missiles. */
export class AirPaths {
  private readonly byFlight = new WeakMap<Flight, AirPath>();
  private readonly slots: (Track | null)[] = new Array<Track | null>(MAX_MISSILES).fill(null);

  constructor(private readonly ground: HeightAt) {}

  /** The ground's line under flight `r`, s seconds after it left. */
  under(r: Flight, s: number): number {
    const sp = Math.hypot(r.vx, r.vz) || 1;
    let p = this.byFlight.get(r);
    if (!p) this.byFlight.set(r, (p = new AirPath(this.ground, r.x0, r.z0, r.vx / sp, r.vz / sp, FAR)));
    return p.at(s * sp);
  }

  /** The ground's line under the missile now in slot j of the sim, `ahead` s past this step. A shard still turning gets a new leg as it turns. */
  slot(w: World, j: number, ahead = 0): number {
    const m = w.missiles, sp = Math.hypot(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp, uz = m.vy[j] / sp, x = m.x[j], z = m.y[j];
    const tick = w.clock[0], { legs } = this.track(w, j, sp);
    let l: Leg | undefined = legs[legs.length - 1], d = l ? (x - l.x) * l.ux + (z - l.z) * l.uz : 0;
    const off = l ? Math.abs((x - l.x) * l.uz - (z - l.z) * l.ux) : 0, turned = !!l && ux * l.ux + uz * l.uz < 0.99999;
    if (!l || d < -0.05 || off > 0.05 || turned || d + sp * ahead > l.far) {
      const turning = turned || (!!(m.flags[j] & PF.arc) && m.arcL[j] > 0), far = turning ? TURN_FAR : Math.min(FAR, (sp * m.life[j]) / 60 + 1);
      l = { tick, x, z, ux, uz, far, path: new AirPath(this.ground, x, z, ux, uz, far, l && { path: l.path, d: Math.max(0, d) }) };
      legs.push(l);
      while (legs.length > 1 && legs[1].tick < tick - KEEP) legs.shift();
      d = 0;
    }
    return l.path.at(d + sp * ahead);
  }

  /** The flight of the missile now in slot j, cut back to this tick after a rollback; a new one if another missile was there. */
  private track(w: World, j: number, speed: number): Track {
    const m = w.missiles, tick = w.clock[0], x = m.x[j], z = m.y[j], ends = tick + m.life[j];
    let t = this.slots[j];
    if (t) {
      const { legs, seen } = t, sp = Math.max(t.sp, speed);
      while (seen.length && seen[seen.length - 1].tick > tick) seen.pop();
      while (legs.length && legs[legs.length - 1].tick > tick) legs.pop();
      const was = seen[seen.length - 1], since = was ? tick - was.tick : 0;
      if (!was || Math.hypot(x - was.x, z - was.z) > ((since + 1) * sp) / 60 + 0.5 || (t.ends !== ends && since > SOON)) t = null;
      else { t.sp = sp; t.ends = ends; }
    }
    t ??= this.slots[j] = { legs: [], seen: [], sp: speed, ends };
    if (t.seen[t.seen.length - 1]?.tick !== tick) t.seen.push({ tick, x, z });
    if (t.seen.length > KEEP) t.seen.shift();
    return t;
  }

  /** Forget the slots (another world, another scene). */
  reset(): void { this.slots.fill(null); }
}
