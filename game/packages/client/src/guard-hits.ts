/** What an enemy's shield or wheel (sim jobs.ts) does to a hit, as the picture and the sound both ask it. */
import { ARCHETYPES, HIT_KIND, KIND, MAX_SEATS, guardMeets, type SimEvent, type World } from '@wizard-sim/sim';

/** Was this hit only what an enemy's guard let through? Asked in the step it happened. */
export function blunted(w: World, e: SimEvent): boolean {
  const b = w.bodies, i = e.who, src = e.src ?? -1;
  if (e.kind !== 'hit' || e.dot || i < MAX_SEATS || src < 0 || b.kind[i] !== KIND.enemy) return false;
  const how = b.lastKind[i];
  return (how === HIT_KIND.missile || how === HIT_KIND.channel) && guardMeets(w, i, b.x[i] - b.x[src], b.y[i] - b.y[src]);
}

/** How much of what it holds enemy j's guard has stopped, 0 to 1. */
export function wornOf(w: World, j: number): number {
  const g = ARCHETYPES[w.bodies.arch[j]].guard;
  return g ? Math.min(1, w.bodies.grabHp[j] / g.holds) : 0;
}
