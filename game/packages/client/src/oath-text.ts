/** What the room of the oath asks (sim oath.ts): the way over the bridge, and what each later round turns on. */
import { OATH_PHASE, ROW_PHASE, SIM_HZ, oathNow, rowPhase, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const ROW: YardPrompt = { head: 'Break the row, or wade round it', keys: [] }, ON: YardPrompt = { head: 'Follow the white path up to the hollow', keys: [] }, OUT: YardPrompt = { head: 'Nobody holds him: he starts over with new doors', keys: [] }, DRUMS: YardPrompt = { head: 'Fell both drummers: without their drums the army stops', keys: [] }, BACK: YardPrompt = { head: 'Nothing gets through the door. Hurt him from behind', keys: [] }, GOES: YardPrompt = { head: 'His back is bare. Finish him', keys: [] };
/** s that a line of these stands once its phase has begun. */
const SHOWS = 9;

export function oathPrompt(w: World): YardPrompt | undefined {
  const now = oathNow(w);
  if (now && now.t < SHOWS * SIM_HZ) { if (now.phase === OATH_PHASE.march) return DRUMS; if (now.phase === OATH_PHASE.door) return BACK; if (now.phase === OATH_PHASE.goes) return GOES; }
  if (now?.phase === OATH_PHASE.through) return OUT;
  if (now?.phase !== OATH_PHASE.waits) return undefined;
  return rowPhase(w) === ROW_PHASE.walks ? ROW : rowPhase(w) === ROW_PHASE.over ? ON : undefined;
}
