/**
 * The practice drum's prompts (sim drum.ts), grey-test simple: the next move for this seat as keys over a few words,
 * as the yard's are (yard-text.ts). The words are placeholders.
 */
import { DID, DRUM, DRUM_PHASE, DS, EL, MAX_SEATS, drumAt, type World } from '@wizard-sim/sim';
import { CONJURE, type YardPrompt } from './yard-text';

const BREAK = 'Get in under the arms and break it';
/** u from the drum's middle a Heavy reaches the brass. */
const HEAVY_NEAR = DRUM.core + 2.3;

export function drumPrompt(w: World, i: number): YardPrompt | undefined {
  const d = w.drum;
  if (!d || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const phase = d.state[DS.phase], did = d.did[i];
  if (phase === DRUM_PHASE.done) return undefined;
  if (w.seats.weapon[i] !== EL.sigil) return CONJURE;
  if (phase === DRUM_PHASE.calm) {
    if (!(did & (DID.strike | DID.sweep | DID.fold))) return { head: 'Strike', keys: [{ key: 'rmb' }] };
    if (!(did & DID.fold)) return { head: 'Sweep: both at once', keys: [{ key: 'shift' }, 'plus', { key: 'lmb' }] };
    return undefined;
  }
  const [cx, cy] = drumAt(w), near = Math.hypot(w.bodies.x[i] - cx, w.bodies.y[i] - cy) <= HEAVY_NEAR;
  if (phase === DRUM_PHASE.brake) return { head: 'The brake has it: hit the drum', keys: near ? [{ key: 'rmb' }] : [] };
  // standing at the brass once this burst's crack is landed: get ready to hop
  if (near && d.state[DS.cracked] & (1 << i)) return { head: 'Hop back', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] };
  return { head: near ? `Heavy (${Math.max(0, d.state[DS.need] - d.state[DS.cracks])} to go)` : BREAK, keys: near ? [{ key: 'rmb', hold: true }] : [] };
}
