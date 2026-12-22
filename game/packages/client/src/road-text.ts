/**
 * The straw goblins' prompts by the tipped cart (sim road.ts): Strike beside one, then Sweep at the pair, each seat its
 * own, as keys over a word as the yard's are (yard-text.ts). The words are placeholders.
 */
import { ARCH, EL, KIND, MAX_BODIES, MAX_SEATS, STRAW_DID, strawDid, sweepSpan, type World } from '@wizard-sim/sim';
import type { YardPrompt } from './yard-text';

/** u from a standing goblin that brings the Strike's prompt up (the Sweep's waits for two within its reach). */
const NEAR = 7;
const STRIKE: YardPrompt = { head: 'Strike', keys: [{ key: 'rmb' }] };
const SWEEP: YardPrompt = { head: 'Sweep: both at once', keys: [{ key: 'shift' }, 'plus', { key: 'lmb' }] };

export function roadPrompt(w: World, i: number): YardPrompt | undefined {
  if (!w.road || i < 0 || i >= MAX_SEATS || w.seats.weapon[i] !== EL.sigil) return undefined;
  const b = w.bodies, span = sweepSpan(w, i);
  // `caught`: how many a Sweep swung from here would take
  let near = 0, caught = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    if (b.kind[j] !== KIND.enemy || b.arch[j] !== ARCH.loose) continue;
    const d = Math.hypot(b.x[j] - b.x[i], b.y[j] - b.y[i]);
    if (d < NEAR) near++;
    if (d <= span + b.r[j]) caught++;
  }
  const did = strawDid(w, i);
  if (near && !(did & STRAW_DID.strike)) return STRIKE;
  return caught > 1 && !(did & STRAW_DID.sweep) ? SWEEP : undefined;
}
