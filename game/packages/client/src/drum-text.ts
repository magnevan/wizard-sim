/**
 * The prompts of the sergeant's lesson in the guards' yard (sim yard-lesson.ts, drum.ts): one at a time, for this seat by
 * what it has done, as keys over a few words, as the yard's are (yard-text.ts).
 */
import { BIND, BOUT_PHASE, BOUT_SEAT, BS, DID, DRUM, DRUM_PHASE, DS, EL, MAX_SEATS, T, atHer, bindingSlots, canHop, drumAt, drumOver, freeBindings, hopNow, hopsOf, lineBegun, onFloor, practiceDrum, type World } from '@wizard-sim/sim';
import { CONJURE, type YardPrompt } from './yard-text';

const HOP: YardPrompt = { head: 'Hop back', keys: [{ key: 'shift' }, 'plus', { key: 'rmb' }] };
const STRIKE: YardPrompt = { head: 'Strike a goblin', keys: [{ key: 'rmb' }] };
const SWEEP: YardPrompt = { head: 'Sweep: both at once', keys: [{ key: 'shift' }, 'plus', { key: 'lmb' }] };
const HEAVY: YardPrompt = { head: 'Heavy: hit the drum', keys: [{ key: 'rmb', hold: true }] };
const RUN_IN: YardPrompt = { head: 'Run in close to the drum', keys: [] };
const LET_GO: YardPrompt = { head: 'Sigil is in use: tap twice to let it go', keys: [{ key: 'sigil' }, 'then', { key: 'sigil' }] };
const COMING_BACK: YardPrompt = { head: 'Sigil is coming back', keys: [] };
/** u from the drum's middle a Heavy reaches the brass. */
const HEAVY_NEAR = DRUM.core + 2.3;

/** The blade's keys; with every Binding in another Sigil spell (a snare, Haste), how to get one back first. */
function bladePrompt(w: World, i: number): YardPrompt {
  if (w.seats.weapon[i] || freeBindings(w, i) >= 1) return CONJURE;
  return bindingSlots(w, i).some(([kind]) => kind === BIND.cooling) ? COMING_BACK : LET_GO;
}

/** Up to the sergeant, then out from under her maul: the hop's keys from the moment it goes up, still till a press beats it (hopNow). */
function hopPrompt(w: World, i: number): YardPrompt | undefined {
  const bt = w.bout!, p = bt.state[BS.phase];
  if (!canHop(w, i) || !lineBegun(w, 'comeHere')) return undefined;
  const up = p === BOUT_PHASE.raise, falls = p === BOUT_PHASE.swing;
  if ((up && atHer(w, i)) || (falls && bt.seat[i] & BOUT_SEAT.under)) {
    if (bt.seat[i] & BOUT_SEAT.dodged) return undefined; // (this one is answered)
    if (hopNow(w)) return { ...HOP, press: 'now' };
    return { ...HOP, head: w.seats.hopCd[i] > 0 ? 'Wait for it to fall' : 'When it falls', press: 'soon' }; // (hopped already)
  }
  if (atHer(w, i)) return undefined; // the maul is on its way up, or back
  return { head: hopsOf(w, i) ? 'Once more: walk up to the sergeant' : 'Walk up to the sergeant', keys: [] };
}

/** Is seat i being asked to hop now or in a moment? The view marks on the ground where it would land (view3d/hop-mark.ts). */
export const hopAsked = (w: World, i: number): boolean => drumPrompt(w, i)?.keys === HOP.keys;

export function drumPrompt(w: World, i: number): YardPrompt | undefined {
  const d = w.drum;
  if (!d || i < 0 || i >= MAX_SEATS || !w.seats.active[i] || w.bodies.down[i] > 0) return undefined;
  // in a world of several places, only for a wizard on the yard's floor
  if (!practiceDrum(w) && (drumOver(w) || !onFloor(w, i))) return undefined;
  const st = d.state, did = d.did[i], blade = w.seats.weapon[i] === EL.sigil;
  switch (st[DS.phase]) {
    case DRUM_PHASE.calm:
      if (!lineBegun(w, 'dangerous')) return undefined;
      if (did & DID.fold) return st[DS.swept] < T(DRUM.sweptFor) ? undefined : blade ? SWEEP : bladePrompt(w, i); // (a friend is slow: anybody's next one will do)
      if (!blade) return bladePrompt(w, i);
      return did & DID.strike ? SWEEP : STRIKE;
    case DRUM_PHASE.wild: case DRUM_PHASE.brake: {
      if (st[DS.cracked] & (1 << i)) return undefined; // theirs has landed: the next is after the burst
      if (!blade) return bladePrompt(w, i);
      const [cx, cy] = drumAt(w);
      if (Math.hypot(w.bodies.x[i] - cx, w.bodies.y[i] - cy) > HEAVY_NEAR) return RUN_IN;
      return st[DS.phase] === DRUM_PHASE.brake ? { head: 'Hit the drum', keys: [{ key: 'rmb' }] } : HEAVY;
    }
    case DRUM_PHASE.split: return hopPrompt(w, i);
    default: return undefined; // it breaks loose: nothing to do but look; and once she is done
  }
}
