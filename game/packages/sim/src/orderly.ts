/**
 * The orderly from the infirmary in the drum room (drum.ts), in grey: who brings a wizard back. She stands at the
 * south-west edge of the floor and is no body, so nothing can hurt, hit, push or aim at her, and nothing counts her.
 *
 *   LIT    while the drum is calm: a wizard within ORDERLY.reach of her heals, empty to full in ORDERLY.fill s.
 *   DIM    while it is loose: the same, but in ORDERLY.dimFill s.
 *   OUT    once it has stopped: her lamp is spent, and nobody heals.
 *
 * Whatever her lamp does, a wizard who faints lies DRUM.faint s with next to no health, then gets up where they fell with
 * ORDERLY.raise of it, less than her light would have given them, so falling is never the quick way to heal. Her state is in w.drum, and all of it runs inside step(). why: code/2026-12-22-drum-orderly
 */
import { T } from './config';
import { DRUM, DRUM_PHASE, DS, drumAt, drumParty, practiceDrum } from './drum';
import { EL } from './elements';
import { len } from './geom';
import { onFloor } from './bout';
import { markerOf } from './room';
import { EV, MAX_SEATS, type World } from './world';

export const ORDERLY = {
  /** u from the drum's middle: where she stands. */
  x: -8.5, y: 7.25,
  /** u round her that heals (the circle on the ground), and s from empty to full in it: lit, and dim. */
  reach: 3, fill: 3, dimFill: 10,
  /** Share of full health a fainted wizard gets up with. */
  raise: 0.5,
  /** s the line to a wizard she has got up stays. */
  pulse: 0.8,
  /** hp a fainted wizard lies with. */
  fainted: 1,
} as const;

/** The room's `orderly` marker, else her place by the drum. */
export const orderlyAt = (w: World): [number, number] => {
  const m = markerOf(w.def, 'orderly'), [x, y] = drumAt(w);
  return m ? [m.x, m.y] : [x + ORDERLY.x, y + ORDERLY.y];
};
/** Her lamp: 1 lit, 0 out, and between them (how fast it heals beside lit) while the drum is loose. */
export const orderlyLight = (w: World): number => {
  const p = w.drum!.state[DS.phase];
  return p === DRUM_PHASE.calm ? 1 : p === DRUM_PHASE.done ? 0 : ORDERLY.fill / ORDERLY.dimFill;
};

/** Each tick, after the drum: the faints run out and the light heals. */
export function tickOrderly(w: World): void {
  const d = w.drum!, b = w.bodies, [ox, oy] = orderlyAt(w), light = orderlyLight(w), party = drumParty(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!party.includes(i)) { d.faintT[i] = d.raiseT[i] = 0; continue; }
    if (d.raiseT[i] > 0) d.raiseT[i]--;
    if (d.faintT[i] > 0) {
      if (--d.faintT[i] > 0) continue;
      b.hp[i] = b.maxHp[i] * ORDERLY.raise;
      if (!light) continue;
      d.raiseT[i] = T(ORDERLY.pulse);
      w.events.push({ tick: w.clock[0], kind: 'heal', who: i, src: -1, x: b.x[i], y: b.y[i], amount: b.hp[i] - ORDERLY.fainted, look: EL.life });
    } else if (light && b.hp[i] > 0 && b.hp[i] < b.maxHp[i] && len(b.x[i] - ox, b.y[i] - oy) <= ORDERLY.reach) {
      b.hp[i] = Math.min(b.maxHp[i], b.hp[i] + light * b.maxHp[i] / T(ORDERLY.fill));
    }
  }
}

/** Last in the step: a wizard who fainted lies where they fell (the core has just filled their hp, as in the yard). */
export function lateOrderly(w: World): void {
  const b = w.bodies, d = w.drum!;
  for (const e of w.events) {
    if (e.kind !== 'fizzle' || e.ev !== EV.downed || e.who < 0 || e.who >= MAX_SEATS) continue;
    if (!practiceDrum(w) && !onFloor(w, e.who)) continue; // hers only on the yard's floor
    d.faintT[e.who] = b.down[e.who] = Math.max(b.down[e.who], T(DRUM.faint));
    b.hp[e.who] = ORDERLY.fainted;
  }
}
