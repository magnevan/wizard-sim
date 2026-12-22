/**
 * The teaching court's prompts (sim teaching.ts): Walk, then Sigil, then Conjure, each seat its own, as keys over a word
 * as the yard's are (yard-text.ts). The words are placeholders.
 */
import { EL, LESSON_PHASE, LESSON_SEAT, MAX_SEATS, QUEUE_MAX, TS, type World } from '@wizard-sim/sim';
import { WALK, type YardPrompt } from './yard-text';

const SIGIL: YardPrompt = { head: 'Sigil', keys: [{ key: 'sigil' }] };
const CONJURE_NOW: YardPrompt = { head: 'Conjure', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] };

export function teachPrompt(w: World, i: number): YardPrompt | undefined {
  const c = w.teach;
  if (!c || i < 0 || i >= MAX_SEATS || c.state[TS.phase] !== LESSON_PHASE.on) return undefined;
  const did = c.seat[i];
  if (!(did & LESSON_SEAT.in) || did & LESSON_SEAT.lit) return undefined;
  if (!(did & LESSON_SEAT.walked)) return WALK;
  const s = w.seats, n = s.queueLen[i];
  for (let k = 0; k < n; k++) if (s.queue[i * QUEUE_MAX + k] === EL.sigil) return CONJURE_NOW;
  return SIGIL;
}
