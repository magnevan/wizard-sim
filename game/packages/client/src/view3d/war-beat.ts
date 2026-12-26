import { AI, ARCH, ARCHETYPES, T, beater, type World } from '@wizard-sim/sim';

/** s since whoever beats war drum d last struck it, or Infinity. The picture and the sound go by it. */
export function sinceBeat(w: World, d: number): number {
  const i = beater(w, d);
  return i >= 0 && w.bodies.ai[i] === AI.cooldown ? w.bodies.aiT[i] / T(1) : Infinity;
}
/** s that a blow's wave runs out over the ground: no longer than the goblin's rest after it, when `sinceBeat` ends. */
export const BEAT_WAVE = ARCHETYPES[ARCH.swarmer].cooldown;
