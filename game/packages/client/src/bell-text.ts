/** What the room of the supper bell says at the edge of the screen (sim bell.ts): only where to go, and that it is won. The rest shows itself. */
import { BELL_PHASE, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

const GO: YardPrompt = { head: 'The Cook is behind that wall', keys: [] }, WON: YardPrompt = { head: 'The kitchen is closed', keys: [] };

export function bellPrompt(w: World): YardPrompt | undefined {
  const p = w.bell?.state[0];
  return p === BELL_PHASE.waits ? GO : p === BELL_PHASE.won ? WON : undefined;
}
