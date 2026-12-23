/** Flames on a body: a burn shows them, a scald (steam's burn) doesn't. */
import type { World } from '@wizard-sim/sim';

/** How much body i is in flames: 1, half for a small burn, 0 for none or a scald. */
export const flames = (w: World, i: number): number => {
  const b = w.bodies;
  return b.burn[i] > 0 && !b.scald[i] ? (b.burnPool[i] < 10 ? 0.5 : 1) : 0;
};
