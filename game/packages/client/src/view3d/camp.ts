/**
 * The infirmary's camp, drawn (sim camp.ts): the hurt on their cots, and the three who can walk. Read from w.inf alone,
 * so a late joiner sees them right and a rollback puts them back.
 *   - a sleeper lies on the cot while their body is at its foot; they prop themselves up as the light mends them, sit
 *     up well, and one in each row gets to their feet and sees to the next
 *   - the walking hurt sit on the ground, limp up to a wizard and stand round them; well, every other one sits down again
 */
import { CAMP, CAMP_IS, CP, CROWD, PATIENT, T, sleeperOf, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { AIMED, FLOOR_S, GROAN_S, LIMP_S, UP, aimedAt, mix, smooth, sway } from './patients';
import { COT_HIPS, COT_TILT, COT_TOP } from './townsfolk';

/** s to sit up mended, to get from the cot to the ground at its foot, and for the walkers to get up or sit down. */
const SIT_UP = 1.2, OFF_COT = 2, UP_S = CAMP_IS.getUp;
/** Length (s) of the `sleep` clip. */
const SLEEP_S = 1.7;

/** Sleeper body i's pose, as the body's own clip and its time (bodies.ts fx); null for anybody else. `alpha` is the way to the next step. */
export function campBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const k = sleeperOf(w, i);
  if (k < 0) return null;
  const p = CAMP[k], inf = w.inf!, ph = inf.campPhase[k], t = (inf.campT[k] + alpha) / 60, now = (w.clock[0] + alpha) / 60 + k * 1.37;
  const foot: [number, number] = [Math.cos(p.face * Math.PI * 2), Math.sin(p.face * Math.PI * 2)], glow = aimedAt.has(i) ? AIMED : 0;
  const play = (move: string, at: number, walk?: BodyFx['walk']): BodyFx => ({ lift: 0, lean: 0, away: foot, flash: glow, move, t: at, walk, props: [] });
  if (p.row === CROWD) {
    if (ph === CP.hurt) return play('standup', UP.sit + 0.1 * Math.sin(now * 1.9));
    if (ph === CP.round) {
      if (t < UP_S) return play('standup', mix(UP.sit, UP.feet, smooth(t / UP_S)));
      return Math.hypot(w.bodies.vx[i], w.bodies.vy[i]) > 0.3 ? play('limp', now % LIMP_S.limp, 'legs') : play('standup', sway(UP.feet - 0.35, UP.still, 1.6, now));
    }
    if (t < 0) return play('standup', mix(UP.feet, UP.sit, smooth(-t / UP_S)));
    const sat = smooth((t - CAMP_IS.thanks) / UP_S);
    if (k % 2 && sat > 0) return sat < 1 ? play('standup', mix(UP.feet, UP.sit, sat)) : play('floor', now % FLOOR_S);
    return play('standup', sway(UP.still, UP.end, 2.2, now), 'whole');
  }
  // on the cot: the body is CAMP_IS.foot from its middle, the hips a little short of it
  const cot = (fx: BodyFx, off = 0): BodyFx => {
    const back = (COT_HIPS - CAMP_IS.foot) * (1 - off);
    return { ...fx, off: [foot[0] * back, foot[1] * back], lift: COT_TOP * (1 - off), lean: COT_TILT * (1 - off) };
  };
  if (ph === CP.hurt) {
    const u = smooth((inf.campHealth[k] / w.bodies.maxHp[i] - CAMP_IS.rowHp) / (PATIENT.safe - CAMP_IS.rowHp));
    return cot(u > 0.02 ? play('standup', mix(UP.flat, UP.propped, u)) : k % 3 === 1 ? play('groan', now % GROAN_S) : play('sleep', now % SLEEP_S));
  }
  const up = smooth(t / SIT_UP);
  if (up < 1) return cot(play('standup', mix(UP.propped, UP.sit, up)));
  if (!p.stands) return cot(play('standup', sway(UP.sit, UP.sit + 0.5, 2.4 + (k % 3) * 0.4, now)));
  const off = smooth((t - SIT_UP) / OFF_COT);
  if (off < 1) return cot(play('standup', mix(UP.sit, UP.feet, off)), off);
  return inf.campT[k] < T(CAMP_IS.thanks) ? play('standup', sway(UP.still, UP.end, 2.2, now)) : play('standup', sway(UP.still, UP.end, 2.8, now), 'whole');
}
