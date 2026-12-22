/**
 * Graduation's prompts (sim teaching.ts), once the teacher has called: Walk, then Sigil, then Conjure, wherever they stand, each seat its
 * own until its lantern is lit, as keys over a word as the yard's are (yard-text.ts).
 */
import { EL, LESSON_PHASE, LESSON_SEAT, MAX_SEATS, QUEUE_MAX, TS, called, readyForRune, type World } from '@wizard-sim/sim';
import { WALK, type YardPrompt } from './yard-text';

const SIGIL: YardPrompt = { head: 'Sigil', keys: [{ key: 'sigil' }] };
const CONJURE_NOW: YardPrompt = { head: 'Conjure', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] };

export function teachPrompt(w: World, i: number): YardPrompt | undefined {
  const c = w.teach;
  if (!c || i < 0 || i >= MAX_SEATS || c.state[TS.phase] !== LESSON_PHASE.on) return undefined;
  const did = c.seat[i];
  if (!(did & LESSON_SEAT.in) || did & LESSON_SEAT.lit) return undefined;
  const s = w.seats, n = s.queueLen[i];
  for (let k = 0; k < n; k++) if (s.queue[i * QUEUE_MAX + k] === EL.sigil) return CONJURE_NOW;
  if (!called(w)) return undefined;
  return readyForRune(w, i) ? SIGIL : WALK;
}
