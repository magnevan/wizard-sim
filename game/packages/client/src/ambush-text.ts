/**
 * Walk B's ambush's prompts (sim ambush.ts): heal yourself when hurt, and the soldier's thanks once the last goblin
 * falls. Healing him has no prompt: the infirmary has just taught it.
 * why: design/2026-12-22-no-prompt-for-a-taught-cast The words are placeholders: the real lines come from the script stage, after the blockout
 * (docs/campaign/README.md, stage 5).
 */
import { AMBUSH_PHASE, AS, EL, MAX_SEATS, ambushThanks, inAmbush, runeMax, type World } from '@wizard-sim/sim';
import { HEAL, HURT, type BatteryPrompt } from './battery-text';

export const THANKS: BatteryPrompt = { head: 'Soldier: "Thank you, wizards!"', keys: [] };
/** s the thanks shows. */
const THANKS_FOR = 5;

/** What seat i should see now, or nothing. */
export function ambushPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.ambush || i < 0 || i >= MAX_SEATS || !inAmbush(w, i)) return undefined;
  if (ambushThanks(w, THANKS_FOR)) return THANKS;
  if (w.ambush.state[AS.phase] !== AMBUSH_PHASE.fight || runeMax(w, i, EL.life) <= 0) return undefined;
  return w.bodies.hp[i] < HURT * w.bodies.maxHp[i] ? HEAL : undefined;
}
