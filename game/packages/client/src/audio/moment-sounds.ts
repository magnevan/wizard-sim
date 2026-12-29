/**
 * What the necromancer does while everybody stands still (sim moment.ts): the shovel in the earth, the breaths of those he calls,
 * the one breath out as his wave runs to the graves; or, with nobody left, a breath that runs out and his lantern catching once more.
 * Each is one recording timed to the picture (view3d/grave-magic.ts), so it starts with the moment, and fades when that is cut short:
 * then only the wave is heard, as it is seen. Pure, as the set pieces are.
 * why: design/2026-12-29-the-fight-stands-still
 */
import { MOMENT, MOMENTS, moment, type World } from '@wizard-sim/sim';
import { CALL, isHis } from '../call-times';
import { composeGraveWave, composeMoment } from './recipes';
import type { Beat, Hum } from './set-pieces';

/** s in at which one no longer starts (somebody joined in the middle), before the end from which it counts as seen out, that the recording rings on after it, and in before which nobody can have gone on. */
const M = { late: 0.4, end: 0.1, rings: 1.2, foreseen: MOMENT.pass * 0.9 } as const;

export class MomentSounds {
  /** The one that sounds: which of them it is, how far along it is (s), and how long since it was over. */
  private on: { n: number; fail: boolean; from: number; t: number; s: number; over: number; x: number; y: number } | null = null;
  private n = 0;

  reset(): void { this.on = null; }

  /** After each shown step, `dt` s after the last one. */
  step(w: World, dt: number): Beat[] {
    const now = moment(w), m = now && isHis(now.name) ? now : undefined, was = this.on;
    if (m) {
      if (was && !was.over && m.t >= was.t) { was.t = m.t; return []; }
      // (a replay that begins it a step or two later goes on with the same sound)
      if (was && !was.over && was.t - m.t < M.late && m.s === was.s) { was.t = m.t; return []; }
      this.on = m.t < M.late ? { n: this.n++, fail: m.name === 'alone', from: m.t, t: m.t, s: MOMENTS[m.name].s, over: 0, x: w.bodies.x[m.by], y: w.bodies.y[m.by] } : null;
      return [];
    }
    if (!was) return [];
    // (a call whose wave runs already is heard out; one that was only foreseen, and didn't come, is dropped without a wave)
    const cut = !was.over && was.t < (was.fail ? was.s - M.end : CALL.down);
    if (cut || (was.over += dt) > M.rings) this.on = null;
    return cut && !was.fail && was.t >= M.foreseen ? [{ x: was.x, y: was.y, make: composeGraveWave }] : [];
  }

  /** The recording, for as long as it is wanted. It can't be picked up in the middle: once a stalled link has silenced it, the rest is silent. */
  hums(): Hum[] {
    const o = this.on;
    return o ? [{ id: `moment:${o.n % 4}|${o.fail ? 'alone' : 'call'}`, x: o.x, y: o.y, gain: 1, plan: () => (o.t - o.from > M.late ? { ...composeMoment(o.fail, 0), layers: [] } : composeMoment(o.fail, o.t)) }] : [];
  }
}
