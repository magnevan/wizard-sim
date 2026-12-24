/**
 * The soldier on the lawn (sim ambush.ts), drawn from w.ambush alone: he jumps as a wizard's Life first reaches him, sits
 * where he fell until healed, and
 * bows to the party in thanks once the goblins are down. Fighting, walking and running are the body's own.
 */
import { AMBUSH, AMBUSH_PHASE, AS, ATAG, KIND, T, soldierFallen, soldierOff, type World } from '@wizard-sim/sim';
import { SIT } from './flame';
import type { BodyFx } from './fx/infusion';
import { smooth } from './patients';
import { hops } from './wayside';

/** The guard's `wave`: from its start to its height, where he bows with the sword raised (s of the clip), and back; past there he turns away. `up` s each way, `hold` s at the top, `after` s from his thanks. */
const BOW = { from: 0.3, to: 1.33, up: 0.6, hold: 0.8, after: 0.3 }, BOW_S = 2 * BOW.up + BOW.hold;

/** The soldier's own pose, or null: he moves as any body does. `alpha` is the way to the next step. */
export function lawnSoldierFx(w: World, i: number, alpha = 0): BodyFx | null {
  if (!w.ambush || w.ambush.tag[i] !== ATAG.soldier || w.bodies.kind[i] !== KIND.ally) return null;
  const st = w.ambush.state, now = w.clock[0] + alpha, pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0 };
  if (soldierFallen(w) && (st[AS.rising] > 0 || st[AS.sat] > T(SIT.down))) {
    const up = st[AS.rising] > 0 ? 1 - st[AS.rising] / T(AMBUSH.rises) : 0;
    return { ...pose, props: [], move: 'rise', t: SIT.at + (SIT.knee - SIT.at) * up + (1 - up) * SIT.sway * Math.sin((now / 60) * Math.PI * 2 * SIT.breaths) };
  }
  if (st[AS.healed]) pose.lift = hops((now - st[AS.healed]) / 60, 1);
  const t = (now - st[AS.thanks]) / 60 - BOW.after;
  if (st[AS.phase] === AMBUSH_PHASE.over && st[AS.thanks] && !soldierOff(w) && t > 0 && t < BOW_S) {
    pose.move = 'wave';
    pose.t = BOW.from + (BOW.to - BOW.from) * smooth(Math.min(t, BOW_S - t) / BOW.up);
  }
  return pose.lift || pose.move ? pose : null;
}
