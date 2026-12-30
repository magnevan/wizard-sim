import { ARCHETYPES, type World } from '@wizard-sim/sim';

/** How much of what it holds enemy j's guard has stopped, 0 to 1. */
export function wornOf(w: World, j: number): number {
  const g = ARCHETYPES[w.bodies.arch[j]].guard;
  return g ? Math.min(1, w.bodies.grabHp[j] / g.holds) : 0;
}
