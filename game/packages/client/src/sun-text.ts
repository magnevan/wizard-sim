/** What the pit asks of the party (sim sun.ts), in the few seconds in which it helps. */
import { SUN_PHASE, moment, sunNow, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

/** s each stands. */
const STANDS = 9;
const UP: YardPrompt = { head: 'Walk up to the pit', keys: [] }, LIGHT: YardPrompt = { head: 'Nothing hurts him in the light. Break the mirrors, or put up a wall where it falls', keys: [] }, EDGE: YardPrompt = { head: 'He has only the light of the pit now', keys: [] };

export function sunPrompt(w: World): YardPrompt | undefined {
  const q = sunNow(w);
  if (!q || moment(w)) return undefined;
  if (q.phase === SUN_PHASE.waits) return w.trip ? undefined : UP;
  if (q.t > STANDS * 60) return undefined;
  return q.phase === SUN_PHASE.light ? LIGHT : q.phase === SUN_PHASE.edge ? EDGE : undefined;
}
