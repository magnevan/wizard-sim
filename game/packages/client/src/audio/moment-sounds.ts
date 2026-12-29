/**
 * What the necromancer does while everybody stands still (sim moment.ts): the shovel in the earth, the breaths of those he calls,
 * the one breath out as his wave runs to the graves; or, with nobody left, a breath that runs out and his lantern catching once more.
 * Each is one recording timed to the picture (view3d/grave-magic.ts), so it starts with the moment, and fades when that is cut short:
 * then only the wave is heard, as it is seen. Pure, as the set pieces are.
 * why: design/2026-12-29-the-fight-stands-still
 */
import { MOMENTS, moment, type World } from '@wizard-sim/sim';
import { composeGraveWave, composeMoment } from './recipes';
import type { Beat, Hum } from './set-pieces';

/** s in at which one no longer starts (somebody joined in the middle), before the end from which it counts as seen out, and that the recording rings on after it. */
const M = { late: 0.4, end: 0.1, rings: 1.2 } as const;

export class MomentSounds {
  /** The one that sounds: which of them it is, how far along it is (s), and how long since it was over. */
  private on: { n: number; fail: boolean; from: number; t: number; s: number; over: number; x: number; y: number } | null = null;
  private n = 0;

  reset(): void { this.on = null; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    const m = moment(w), was = this.on;
    if (m) {
      if (was && !was.over && m.t >= was.t) { was.t = m.t; return []; }
      // (a replay that begins it a step or two later goes on with the same sound)
      if (was && !was.over && was.t - m.t < M.late && m.s === was.s) { was.t = m.t; return []; }
      this.on = m.t < M.late ? { n: this.n++, fail: m.name === 'alone', from: m.t, t: m.t, s: MOMENTS[m.name].s, over: 0, x: w.bodies.x[m.by], y: w.bodies.y[m.by] } : null;
      return [];
    }
    if (!was) return [];
    const cut = !was.over && was.t < was.s - M.end;
    if (cut || (was.over += dt) > M.rings) this.on = null;
    return cut && !was.fail ? [{ x: was.x, y: was.y, make: composeGraveWave }] : [];
  }

  /** The recording, for as long as it is wanted. */
  hums(): Hum[] {
    const o = this.on;
    return o ? [{ id: `moment:${o.n % 4}|${o.fail ? 'alone' : 'call'}`, x: o.x, y: o.y, gain: 1, plan: () => composeMoment(o.fail, o.from) }] : [];
  }
}
