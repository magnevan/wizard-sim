/**
 * Which element's own Self a self cast draws. A mixed Self is each element's Self at once (Burn + Shock is Burn's flare
 * and Shock's bolts together), following the sim's selfHit (effects.ts):
 * - with Life in it, it's a heal and the other elements only ward the target, so Heal alone draws;
 * - Fire with Water is Scald (steam.ts), which takes Douse's place; Burn's flare stays, as it was when Scald was kept;
 * - Arcane is Attune on top of whatever else lands.
 */
import { EL, type SpellSpec } from '@wizard-sim/sim';

export function selfDraws(s: SpellSpec | null | undefined, el: number): boolean {
  if (!s || s.shape !== 'self' || !(s.counts[el - 1] > 0)) return false;
  if (s.counts[EL.life - 1] > 0) return el === EL.life;
  if (el === EL.water && s.scald) return false;
  return true;
}
