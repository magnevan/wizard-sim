/** What the slope before the fort asks of the party (sim sledge.ts), in the few seconds in which it helps. */
import { SLEDGE, SLEDGE_PHASE, moment, warNow, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

/** s each stands. */
const STANDS = 9;
/** s into the first round after which somebody who has done nothing to his ice yet is told of it. */
const UNTOUCHED = 12;
const UP: YardPrompt = { head: 'Walk up the slope', keys: [] }, ICE: YardPrompt = { head: 'He is behind his ice. Make a hole in it', keys: [] }, COAT: YardPrompt = { head: 'He wears the last of the ice. Melt it, and stop the buckets', keys: [] };

export function sledgePrompt(w: World): YardPrompt | undefined {
  const q = warNow(w);
  if (!q || moment(w)) return undefined;
  if (q.phase === SLEDGE_PHASE.waits) return w.trip ? undefined : UP; // (on a land the captain says it)
  if (q.phase === SLEDGE_PHASE.lines && q.t > UNTOUCHED * 60 && q.t <= (UNTOUCHED + STANDS) * 60 && q.ice.slice(0, 3).every((e) => !e.open && !e.broken && e.thick > SLEDGE.ice - 0.05)) return ICE;
  if (q.t > STANDS * 60) return undefined;
  return q.phase === SLEDGE_PHASE.wagon ? ICE : q.phase === SLEDGE_PHASE.foot ? COAT : undefined;
}
