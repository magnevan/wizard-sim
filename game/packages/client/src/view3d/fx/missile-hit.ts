/**
 * Where a rock carrying Fire, Frost, Water or Steam breaks, as a wave for the fluid (fluid-casts.ts) to draw. The rock's own
 * look keeps its flight, what it breaks into, its light and what it leaves on the floor.
 * why: code/2026-12-26-splashes-on-the-fluid
 */
import { SHAPES } from '@wizard-sim/sim';
import type { WaveIn } from './fluid-casts';
import { ringsOf } from './missile-fire';
import type { MissileRec } from './missile-look';

/** Runes of `els` rock `r` carries: the most of any one of them. */
export const carries = (r: MissileRec, ...els: number[]): number => r.n * Math.max(...els.map((e) => r.share[e - 1]));

/** Shown a wave and its age (s): true if the fluid draws it. */
export type FluidTakes = (v: WaveIn, age: number) => boolean;

export class HitWaves {
  /** Set by the owner; null: every hit is painted. */
  takes: FluidTakes | null = null;
  private readonly waves = new WeakMap<MissileRec, WaveIn>();

  /** Rock `r` broke `imp` s ago (less than 0: it flies) carrying `hot` runes of the element: true if the fluid draws the splash. */
  drawn(r: MissileRec, imp: number, hot: number): boolean {
    if (!this.takes || imp < 0) return false;
    const tick = Math.round(r.end * 60);
    // (from its flight, as its own look draws it: a rock swept away ends without the sim saying where)
    const fl = r.end - r.t0, x = r.x0 + r.vx * fl, y = r.z0 + r.vz * fl;
    let v = this.waves.get(r);
    // (a rollback can end the same rock elsewhere)
    if (!v || v.rec.tick !== tick) {
      const reach = ringsOf(r)[2], on = (SHAPES.splashAhead * reach) / (Math.hypot(r.vx, r.vz) || 1);
      this.waves.set(r, v = {
        rec: { tick, who: r.owner, x: x + r.vx * on, y: y + r.vz * on, r: reach, seed: r.seed, path: [], hot: Math.min(5, Math.max(1, Math.round(hot))) },
        face: Math.atan2(r.vz, r.vx), half: Math.PI, ring: false,
      });
    }
    return this.takes(v, imp);
  }
}
