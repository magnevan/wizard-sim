/**
 * The height a projectile flies at: one smooth line over the ground along its flight, not the floor under it at each
 * moment (which jumps with every stair). It follows a stair or a ramp as a slope, goes straight over a ditch or a low
 * thing it passes, and comes down gradually past an edge. The sim is flat, so this is only how a shot is drawn.
 * why: code/2026-12-24-smooth-lines-over-the-ground
 */
import { PF, type World } from '@wizard-sim/sim';
import type { HeightAt } from './decal';

/** u: the spacing the ground is read at (the scene's own grid), how far a flight is read when nothing says, and the smoothing's reach to each side. */
const STEP = 0.25, FAR = 32, REACH = 6 * STEP;
/** u: ground that changes this much between two reads is a ledge or a wall, not a stair. */
const LEDGE = 1.2;
/** u down a u of flight, past an edge: just steeper than the game's stairs (0.5), so a shot down a stair keeps to it. u up a u where the ground rises faster. */
const DOWN = 0.6, UP = 2;
/** A turning shard's path is read anew as it turns, so only this far ahead (u). */
const TURN_FAR = 5;

/** Raised-cosine weights over ±REACH: a stair's 0.5 u treads cancel out exactly. */
const N = Math.round(REACH / STEP);
const KERNEL = Array.from({ length: 2 * N + 1 }, (_, i) => (1 + Math.cos((Math.PI * (i - N)) / (N + 1))) / (2 * N + 2));

/** A flight in a straight line from where it left: a missile record (missile-look.ts) is one. */
export interface Flight { x0: number; z0: number; vx: number; vz: number }

/** The smooth ground line under a straight flight: `at(d)`, d u after its start. */
export class AirPath {
  private readonly y: Float64Array;

  /** From (x, z) along the unit vector (ux, uz), read `far` u on. `level`: the height it already flew over, if it was flying. */
  constructor(ground: HeightAt, x: number, z: number, ux: number, uz: number, far: number, level = ground(x, z)) {
    const n = Math.ceil(far / STEP) + 1, g = new Float64Array(n + 2 * N);   // N reads behind the start, N past the end
    for (let i = 0; i < g.length; i++) { const d = (i - N) * STEP; g[i] = ground(x + ux * d, z + uz * d); }
    // behind the start only a stair counts: a wall at the caster's back says nothing of the flight
    if (Math.abs(g[N] - level) > LEDGE) g[N] = level;
    for (let i = N - 1; i >= 0; i--) if (Math.abs(g[i] - g[i + 1]) > LEDGE) g[i] = g[i + 1];
    bridge(g, N);
    for (let i = N + 1; i < g.length; i++) g[i] = Math.max(g[i - 1] - DOWN * STEP, Math.min(g[i - 1] + UP * STEP, g[i]));
    this.y = new Float64Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k <= 2 * N; k++) s += g[i + k] * KERNEL[k]; this.y[i] = s; }
  }

  at(d: number): number {
    const last = this.y.length - 1, f = Math.max(0, Math.min(last, d / STEP)), i = Math.min(last - 1, Math.floor(f));
    return this.y[i] + (this.y[i + 1] - this.y[i]) * (f - i);
  }
}

/** Ground that falls or rises at a ledge and comes back to where it was (a ditch, a low wall, an arch overhead) is crossed in a straight line. */
function bridge(g: Float64Array, from: number): void {
  for (let i = from; i < g.length - 1; i++) {
    if (Math.abs(g[i + 1] - g[i]) <= LEDGE) continue;
    let j = i + 2;
    while (j < g.length && Math.abs(g[j] - g[i]) > LEDGE) j++;
    if (j >= g.length) continue;
    for (let k = i + 1; k < j; k++) g[k] = g[i] + ((g[j] - g[i]) * (k - i)) / (j - i);
    i = j - 1;
  }
}

interface Track { x: number; z: number; ux: number; uz: number; far: number; path: AirPath }

/** Every projectile's flight height. One for the game, shared by all that draw missiles. */
export class AirPaths {
  private readonly byFlight = new WeakMap<Flight, AirPath>();
  private readonly slots: (Track | null)[] = [];

  constructor(private readonly ground: HeightAt) {}

  /** The ground's line under flight `r`, s seconds after it left. */
  under(r: Flight, s: number): number {
    const sp = Math.hypot(r.vx, r.vz) || 1;
    let p = this.byFlight.get(r);
    if (!p) this.byFlight.set(r, (p = new AirPath(this.ground, r.x0, r.z0, r.vx / sp, r.vz / sp, FAR)));
    return p.at(s * sp);
  }

  /** The ground's line under the missile now in slot j of the sim, `ahead` s past this step. A shard still turning gets a new line as it turns. */
  slot(w: World, j: number, ahead = 0): number {
    const m = w.missiles, sp = Math.hypot(m.vx[j], m.vy[j]) || 1, ux = m.vx[j] / sp, uz = m.vy[j] / sp, x = m.x[j], z = m.y[j];
    let t = this.slots[j] ?? null, d = t ? (x - t.x) * t.ux + (z - t.z) * t.uz : 0;
    const off = t ? Math.abs((x - t.x) * t.uz - (z - t.z) * t.ux) : Infinity;
    if (!t || d < -0.05 || off > 0.05 || ux * t.ux + uz * t.uz < 0.99999 || d + sp * ahead > t.far) {
      // on from where the same missile was, or a new one in its slot
      const on = t && d > -0.05 && d < 1.5 && off < 1.5, turning = (!!(m.flags[j] & PF.arc) && m.arcL[j] > 0) || (t !== null && on && ux * t.ux + uz * t.uz < 0.99999);
      const far = turning ? TURN_FAR : Math.min(FAR, (sp * m.life[j]) / 60 + 1);
      t = this.slots[j] = { x, z, ux, uz, far, path: new AirPath(this.ground, x, z, ux, uz, far, on ? t!.path.at(d) : undefined) };
      d = 0;
    }
    return t.path.at(d + sp * ahead);
  }

  /** Forget the slots (another world, another scene). */
  reset(): void { this.slots.length = 0; }
}
