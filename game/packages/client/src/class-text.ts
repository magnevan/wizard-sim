/** What the fight in the mine asks of the party (sim class.ts), in the few seconds in which it helps. */
import { CLASS_PHASE, KNOWS, classNow, moment, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

/** s each stands. */
const STANDS = 9;
const UP: YardPrompt = { head: 'Walk up to the crystal', keys: [] }, ROWS: YardPrompt = { head: 'He is safe behind his Shield. Break up a row before its turn', keys: [] }, NOW: YardPrompt = { head: 'His Shield is down', keys: [] };
const WEARS: YardPrompt = { head: "He won't stop sawing the crystal. Wear his Shield out", keys: [] }, HIDE: YardPrompt = { head: 'Get behind the chalk', keys: [] };

export function classPrompt(w: World): YardPrompt | undefined {
  const q = classNow(w);
  if (!q || moment(w)) return undefined;
  if (q.phase === CLASS_PHASE.waits) return w.trip ? undefined : UP;
  if (q.phase === CLASS_PHASE.all) return q.does === KNOWS.glow && q.t < 40 * 60 ? HIDE : undefined;
  if (q.phase === CLASS_PHASE.lesson) return !q.shield && q.hp > 0.85 ? NOW : q.t < STANDS * 60 ? ROWS : undefined;
  return q.phase === CLASS_PHASE.place && q.t < STANDS * 60 ? WEARS : undefined;
}
