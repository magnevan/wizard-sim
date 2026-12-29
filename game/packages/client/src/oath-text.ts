/** What the room of the oath asks (sim oath.ts): the way over the bridge, and that the round is won. */
import { OATH_PHASE, ROW_PHASE, oathNow, rowPhase, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const ROW: YardPrompt = { head: 'Break the row, or wade round it', keys: [] }, ON: YardPrompt = { head: 'Follow the white path up to the hollow', keys: [] }, OUT: YardPrompt = { head: 'Nobody holds him: he starts over with new doors', keys: [] }, WON: YardPrompt = { head: 'The first round is won', keys: [] };

export function oathPrompt(w: World): YardPrompt | undefined {
  const now = oathNow(w);
  if (now?.phase === OATH_PHASE.won) return WON;
  if (now?.phase === OATH_PHASE.through) return OUT;
  if (now?.phase !== OATH_PHASE.waits) return undefined;
  return rowPhase(w) === ROW_PHASE.walks ? ROW : rowPhase(w) === ROW_PHASE.over ? ON : undefined;
}
