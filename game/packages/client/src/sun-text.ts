/** What the pit asks of the party (sim sun.ts), in the few seconds in which it helps. */
import { HOLDS, SUN_PHASE, concMax, moment, sunNow, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

/** s each stands. */
const STANDS = 9;
const DRAG: YardPrompt['keys'] = [{ key: 'shield' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }];
const UP: YardPrompt = { head: 'Walk up to the pit', keys: [] }, LIGHT: YardPrompt = { head: 'Nothing hurts him in the light. Break the mirrors, or put up a wall where it falls', keys: [] }, EDGE: YardPrompt = { head: 'He has only the light of the pit now', keys: [] };
const BLOCK: YardPrompt = { head: 'Drag out a Shield between a mirror and him', keys: DRAG }, TAKE: YardPrompt = { head: 'Drag out a Shield between him and the pit', keys: DRAG };

/** For seat `i`: how to block the light is only for one who has Shield. */
export function sunPrompt(w: World, i: number): YardPrompt | undefined {
  const q = sunNow(w);
  if (!q || moment(w)) return undefined;
  if (q.phase === SUN_PHASE.waits) return w.trip ? undefined : UP;
  const shield = concMax(w, i) > 0, s = q.t / 60;
  if (q.phase === SUN_PHASE.light) return s <= STANDS ? LIGHT : s <= 2 * STANDS && shield ? BLOCK : undefined;
  if (q.phase !== SUN_PHASE.edge) return undefined;
  return shield && q.holds === HOLDS.on ? TAKE : s <= STANDS ? EDGE : undefined;
}
