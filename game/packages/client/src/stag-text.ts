/** What the old stones ask of a seat (sim stag.ts): take the antlers, and give them back once the stag kneels. */
import { STAG_PHASE, THING, byStag, inReach, stagPhase, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const X = [{ key: 'x' }] as const;
const TAKE: YardPrompt = { head: 'Take the antlers', keys: [...X] }, GIVE: YardPrompt = { head: 'Give the stag its antlers', keys: [...X] };

export function stagPrompt(w: World, i: number): YardPrompt | undefined {
  if (i < 0 || !w.seats.active[i] || !w.stag || stagPhase(w) === STAG_PHASE.over) return undefined;
  if (byStag(w, i)) return GIVE;
  return inReach(w, i)?.kind === THING.antlers ? TAKE : undefined;
}
