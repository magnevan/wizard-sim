/**
 * Graduation's prompt (sim teaching.ts), once the teacher has called: up to your lantern, each seat its own until it is lit,
 * as keys over a few words as the yard's are (yard-text.ts).
 */
import { LESSON_PHASE, LESSON_SEAT, MAX_SEATS, TS, called, type World } from '@wizard-sim/sim';
import { WALK, type YardPrompt } from './yard-text';

const TO_LANTERN: YardPrompt = { ...WALK, head: 'Walk up to your lantern' };

export function teachPrompt(w: World, i: number): YardPrompt | undefined {
  const c = w.teach;
  if (!c || i < 0 || i >= MAX_SEATS || c.state[TS.phase] !== LESSON_PHASE.on || !called(w)) return undefined;
  return c.seat[i] & LESSON_SEAT.in && !(c.seat[i] & LESSON_SEAT.lit) ? TO_LANTERN : undefined;
}
