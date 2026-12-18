/**
 * The director's drill: walk B's ambush in miniature, staged anywhere (the Tools panel's "Director drill", tests). An
 * ally soldier set on by a scrum of goblins, more goblins busy at a spot nearby, 1 + 2n goblins in all for n wizards:
 *
 *   scrum (n + 1): fight the soldier. When a wizard comes within DRILL.peelAt of it, n of them (the one nearest each
 *     wizard first) peel off to fight the party.
 *   skulkers (n): busy at their spot until they've been in view DRILL.seenFor s, or one of them is hit; then they fight
 *     the party.
 *   If the soldier dies, the scrum has nobody to fight and goes for the nearest foe: the party.
 *
 * Its numbers are the drill's, not walk B's (those wait for its staging on the lawn).
 */
import { ARCH } from './archetypes';
import { groupHit, groupSeen, joinGroup, ORDER, peel, resetDirector, setOrder, wizardCount, wizardNearGroup, type Rule } from './director';
import { spawnAlly, spawnEnemy } from './spawn';
import { cosTurns, sinTurns } from './trig';
import type { World } from './world';

export const DRILL = {
  /** The groups. */
  scrum: 0, skulk: 1, party: 2,
  /** u from the scrum at which a wizard draws n of it off. */
  peelAt: 7,
  /** s in view before the skulkers turn on the party. */
  seenFor: 3,
  /** Where the skulkers keep busy, from the soldier (u). */
  skulkX: 9, skulkY: -5,
} as const;

/** The drill's rules, in order (Script.rules, or the dev drill's wrapped director). */
export const DRILL_RULES: readonly Rule[] = [
  {
    id: 'peel-off',
    when: (w) => wizardNearGroup(w, DRILL.scrum, DRILL.peelAt),
    then: (w) => { peel(w, DRILL.scrum, DRILL.party, wizardCount(w)); },
  },
  {
    id: 'skulkers-turn',
    when: (w) => groupSeen(w, DRILL.skulk, DRILL.seenFor) || groupHit(w, DRILL.skulk),
    then: (w) => setOrder(w, DRILL.skulk, ORDER.party),
  },
];

/** Stages the drill round (x, y), the soldier's spot, starting the director over. Returns the soldier's body, or -1. */
export function stageDrill(w: World, x: number, y: number): number {
  resetDirector(w);
  const n = Math.max(1, wizardCount(w));
  const soldier = spawnAlly(w, ARCH.soldier, x, y);
  if (soldier < 0) return -1;
  const sx = x + DRILL.skulkX, sy = y + DRILL.skulkY;
  setOrder(w, DRILL.scrum, ORDER.body, { body: soldier });
  setOrder(w, DRILL.skulk, ORDER.busy, { at: [sx, sy], face: 0.25 });
  setOrder(w, DRILL.party, ORDER.party);
  for (let k = 0; k <= n; k++) {
    const a = k / (n + 1), i = spawnEnemy(w, ARCH.swarmer, x + cosTurns(a) * 1.8, y + sinTurns(a) * 1.8);
    if (i >= 0) joinGroup(w, i, DRILL.scrum);
  }
  for (let k = 0; k < n; k++) {
    const i = spawnEnemy(w, ARCH.swarmer, sx + (k - (n - 1) / 2) * 1.3, sy - 0.6);
    if (i >= 0) joinGroup(w, i, DRILL.skulk);
  }
  return soldier;
}
