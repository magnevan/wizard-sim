/**
 * The practice drum's prompts (sim drum.ts), grey-test simple: the next move for this seat as keys over a few words,
 * as the yard's are (yard-text.ts). The words are placeholders.
 */
import { BOUT, BOUT_PHASE, BOUT_SEAT, BS, DID, DRUM, DRUM_PHASE, DS, EL, MAX_SEATS, STRAW_OUT, canBar, drumAt, drumOver, hopNow, inFront, onFloor, practiceDrum, type World } from '@wizard-sim/sim';
import { CONJURE, type YardPrompt } from './yard-text';

const HOP: YardPrompt = { head: 'Hop back', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] };
const BREAK = 'Run in close to the drum';
/** u from the drum's middle a Heavy reaches the brass. */
const HEAVY_NEAR = DRUM.core + 2.3;

/** u from the sergeant within which an opening can still be walked to. */
const OPENING_NEAR = 5;

/**
 * The answer to her blow for seat i now (sim line-bout.ts): the hop's keys, dimmed while a blow is on its way, to be read before
 * they are needed, and lit once a press beats it (hopNow); the Heavy while she is open. Each stays away once it has worked.
 */
function boutPrompt(w: World, i: number): YardPrompt | undefined {
  const bt = w.bout!, st = bt.state, p = st[BS.phase], her = st[BS.her], b = w.bodies;
  const gap = Math.hypot(b.x[i] - b.x[her], b.y[i] - b.y[her]), mine = st[BS.target] === i;
  const coming = (p === BOUT_PHASE.raise || p === BOUT_PHASE.swing) && (mine || gap <= BOUT.reach);
  if (coming && !(bt.seat[i] & (BOUT_SEAT.hopOk | BOUT_SEAT.dodged))) { // (this one is answered)
    const early = w.seats.hopCd[i] > 0; // hopped already
    return hopNow(w) ? { ...HOP, press: 'now' } : { ...HOP, head: early ? 'Wait for it to fall' : 'When it falls', press: 'soon' };
  }
  if (p === BOUT_PHASE.open && !(bt.seat[i] & BOUT_SEAT.heavyOk) && gap <= OPENING_NEAR) return { head: 'Heavy', keys: [{ key: 'rmb', hold: true }] };
  return undefined;
}

/** u past the straw's ring within which its own lessons are shown, not the line's. */
const STRAW_NEAR = 1.8;

/** Is there another wizard, up and in the yard, who can stop her now? */
function friendCanBar(w: World, i: number): boolean {
  for (let j = 0; j < MAX_SEATS; j++) if (j !== i && w.seats.active[j] && canBar(w, j)) return true;
  return false;
}

/** Where seat i should stand while she comes for the line (sim line-bout.ts). */
function linePrompt(w: World, i: number): YardPrompt | undefined {
  const st = w.bout!.state, p = st[BS.phase], mine = !(w.bout!.seat[i] & BOUT_SEAT.done);
  if (!st[BS.show] && p !== BOUT_PHASE.back && p !== BOUT_PHASE.wait && p !== BOUT_PHASE.walk) return undefined;
  if (inFront(w, i)) return mine || canBar(w, i) || !friendCanBar(w, i) ? undefined : { head: 'Let your friend stop her', keys: [] };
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
    // her blows first (the show's are not for them), then the straw's lessons beside the straw, else the line's
    const move = w.bout!.state[BS.show] ? undefined : boutPrompt(w, i);
    if (move) return move;
    const [cx, cy] = drumAt(w), r = Math.hypot(w.bodies.x[i] - cx, w.bodies.y[i] - cy);
    if (did & DID.fold || r > STRAW_OUT + STRAW_NEAR) return linePrompt(w, i);
    if (!(did & (DID.strike | DID.sweep | DID.fold))) return { head: 'Strike', keys: [{ key: 'rmb' }] };
    if (!(did & DID.fold)) return { head: 'Sweep: both at once', keys: [{ key: 'shift' }, 'plus', { key: 'lmb' }] };
    return undefined;
  }
  const [cx, cy] = drumAt(w), near = Math.hypot(w.bodies.x[i] - cx, w.bodies.y[i] - cy) <= HEAVY_NEAR;
  if (phase === DRUM_PHASE.brake) return { head: 'The brake has it: hit the drum', keys: near ? [{ key: 'rmb' }] : [] };
  // standing at the brass once this burst's crack is landed: get ready to hop
  if (near && d.state[DS.cracked] & (1 << i)) return HOP;
  return { head: near ? `Heavy (${Math.max(0, d.state[DS.need] - d.state[DS.cracks])} to go)` : BREAK, keys: near ? [{ key: 'rmb', hold: true }] : [] };
}
