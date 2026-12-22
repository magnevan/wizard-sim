/**
 * The practice drum's prompts (sim drum.ts), grey-test simple: the next move for this seat as keys over a few words,
 * as the yard's are (yard-text.ts). The words are placeholders.
 */
import { BOUT, BOUT_PHASE, BOUT_SEAT, BS, DID, DRUM, DRUM_PHASE, DS, EL, MAX_SEATS, STRAW_OUT, canBar, drumAt, drumOver, hopNow, inFront, lineBout, onFloor, practiceDrum, type World } from '@wizard-sim/sim';
import { CONJURE, type YardPrompt } from './yard-text';

const BREAK = 'Run in close to the drum';
/** u from the drum's middle a Heavy reaches the brass. */
const HEAVY_NEAR = DRUM.core + 2.3;

/** u from the sergeant within which an opening can still be walked to. */
const OPENING_NEAR = 5;

/**
 * The bout's move for seat i now (sim bout.ts): a word to wait while a blow is on its way, the hop's keys once a press
 * beats it (hopNow), the Heavy while she is open. Each stays away once it has worked.
 */
function boutPrompt(w: World, i: number): YardPrompt | undefined {
  const bt = w.bout!, st = bt.state, p = st[BS.phase], her = st[BS.her], b = w.bodies;
  const gap = Math.hypot(b.x[i] - b.x[her], b.y[i] - b.y[her]), mine = st[BS.target] === i;
  const coming = ((p === BOUT_PHASE.raise || p === BOUT_PHASE.swing) && (mine || gap <= BOUT.reach)) || (p === BOUT_PHASE.thrust && mine);
  if (coming && !(bt.seat[i] & BOUT_SEAT.hopOk)) {
    if (hopNow(w)) return { head: 'Hop back', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] };
    return { head: p === BOUT_PHASE.thrust ? 'Hop when she jabs' : 'Hop when it falls', keys: [] };
  }
  if (p === BOUT_PHASE.open && !(bt.seat[i] & BOUT_SEAT.heavyOk) && gap <= OPENING_NEAR) return { head: 'Heavy', keys: [{ key: 'rmb', hold: true }] };
  return undefined;
}

/** u past the straw's ring within which its own lessons are shown, not the line's. */
const STRAW_NEAR = 1.8;

/** The line's move for seat i (sim line-bout.ts): the blow's keys as in the bout, else where to stand. */
function linePrompt(w: World, i: number): YardPrompt | undefined {
  const st = w.bout!.state, p = st[BS.phase], mine = !(w.bout!.seat[i] & BOUT_SEAT.done);
  if (p === BOUT_PHASE.raise || p === BOUT_PHASE.swing || p === BOUT_PHASE.open) { const move = boutPrompt(w, i); if (move) return move; }
  if (!st[BS.show] && p !== BOUT_PHASE.back && p !== BOUT_PHASE.wait && p !== BOUT_PHASE.walk) return undefined;
  if (inFront(w, i)) return mine || canBar(w, i) ? undefined : { head: 'Let your friend stop her', keys: [] };
  return mine || canBar(w, i) ? { head: 'Stand in front of the chalk line', keys: [] } : undefined;
}

export function drumPrompt(w: World, i: number): YardPrompt | undefined {
  const d = w.drum;
  if (!d || i < 0 || i >= MAX_SEATS || !w.seats.active[i] || w.bodies.down[i] > 0) return undefined;
  // in a world of several places, only for a wizard on the yard's floor
  if (!practiceDrum(w) && (drumOver(w) || !onFloor(w, i))) return undefined;
  const phase = d.state[DS.phase], did = d.did[i];
  if (phase === DRUM_PHASE.done) return undefined;
  if (w.seats.weapon[i] !== EL.sigil) return CONJURE;
  if (phase === DRUM_PHASE.calm) {
    if (lineBout(w)) {
      // the straw's lessons only beside the straw
      const [cx, cy] = drumAt(w), r = Math.hypot(w.bodies.x[i] - cx, w.bodies.y[i] - cy);
      if (did & DID.fold || r > STRAW_OUT + STRAW_NEAR || w.bout!.state[BS.target] === i) return linePrompt(w, i);
    }
    // once she comes, the straw's lessons wait: a Strike or a Sweep only glances off her
    else if (w.bout!.state[BS.phase] !== BOUT_PHASE.wait) return boutPrompt(w, i);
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
