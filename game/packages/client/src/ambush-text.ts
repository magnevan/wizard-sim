/**
 * Walk B's ambush's prompt (sim ambush.ts): heal yourself when hurt. Healing the soldier has no prompt, the infirmary has
 * just taught it, and his thanks are a spoken line (sim lines.ts).
 * why: design/2026-12-22-no-prompt-for-a-taught-cast
 */
import { AMBUSH_PHASE, AS, EL, MAX_SEATS, USED, inAmbush, normalHp, runeMax, type World } from '@wizard-sim/sim';
import { HEAL, HURT, type BatteryPrompt } from './battery-text';

/** What seat i should see now, or nothing. */
export function ambushPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.ambush || i < 0 || i >= MAX_SEATS || !inAmbush(w, i)) return undefined;
  if (w.ambush.state[AS.phase] !== AMBUSH_PHASE.fight || runeMax(w, i, EL.life) <= 0) return undefined;
  return w.bodies.hp[i] < HURT * normalHp(w, i) && !(w.seats.used[i] & USED.healSelf) ? HEAL : undefined;
}
