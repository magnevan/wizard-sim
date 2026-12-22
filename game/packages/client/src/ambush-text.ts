/**
 * Walk B's ambush's prompts (sim ambush.ts): heal yourself when hurt, heal the soldier when he is, and his thanks once
 * the last goblin falls. The words are placeholders: the real lines come from the script stage, after the blockout
 * (docs/campaign/README.md, stage 5).
 */
import { AMBUSH_PHASE, AS, EL, MAX_SEATS, ambushSoldier, ambushThanks, inAmbush, runeMax, type World } from '@wizard-sim/sim';
import { HEAL, HURT, type BatteryPrompt } from './battery-text';

export const HEAL_SOLDIER: BatteryPrompt = { head: 'Heal the soldier', keys: [{ key: 'life' }, 'then', { key: 'rmb', hold: true }] };
export const THANKS: BatteryPrompt = { head: 'Soldier: "Thank you, wizards!"', keys: [] };
/** s the thanks shows. */
const THANKS_FOR = 5;

/** What seat i should see now, or nothing. */
export function ambushPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.ambush || i < 0 || i >= MAX_SEATS || !inAmbush(w, i)) return undefined;
  if (ambushThanks(w, THANKS_FOR)) return THANKS;
  if (w.ambush.state[AS.phase] !== AMBUSH_PHASE.fight || runeMax(w, i, EL.life) <= 0) return undefined;
  const b = w.bodies, s = ambushSoldier(w);
  if (b.hp[i] < HURT * b.maxHp[i]) return HEAL;
  return s >= 0 && b.hp[s] < HURT * b.maxHp[s] ? HEAL_SOLDIER : undefined;
}
