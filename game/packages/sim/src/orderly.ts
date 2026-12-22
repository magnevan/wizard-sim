/**
 * The orderly from the infirmary in the drum room (drum.ts), in grey: who brings a wizard back. She stands at the
 * south-west edge of the floor and is no body, so nothing can hurt, hit, push or aim at her, and nothing counts her.
 *
 *   LIT    while the drum is calm or stopped: a wizard within ORDERLY.reach of her heals, empty to full in ORDERLY.fill s.
 *   DARK   from the moment it breaks loose until it stops: no healing near her.
 *
 * Lit or dark, a wizard who faints lies DRUM.faint s with next to no health, then she gets them up whole, wherever they
 * fell. Her state is in w.drum, and all of it runs inside step(). why: code/2026-12-22-drum-orderly
 */
import { T } from './config';
import { DRUM, DRUM_PHASE, DS, drumAt, drumParty } from './drum';
import { EL } from './elements';
import { len } from './geom';
import { EV, MAX_SEATS, type World } from './world';

export const ORDERLY = {
  /** u from the drum's middle: where she stands. */
  x: -8.5, y: 7.25,
  /** u round her that heals while she is lit (the circle on the ground), and s from empty to full in it. */
  reach: 3, fill: 3,
  /** s the line to a wizard she has got up stays. */
  pulse: 0.8,
  /** hp a fainted wizard lies with. */
  fainted: 1,
} as const;

export const orderlyAt = (w: World): [number, number] => { const [x, y] = drumAt(w); return [x + ORDERLY.x, y + ORDERLY.y]; };
/** Her light: out while the drum is loose. */
export const orderlyLit = (w: World): boolean => { const p = w.drum!.state[DS.phase]; return p === DRUM_PHASE.calm || p === DRUM_PHASE.done; };

/** Each tick, after the drum: the faints run out and the light heals. */
export function tickOrderly(w: World): void {
  const d = w.drum!, b = w.bodies, [ox, oy] = orderlyAt(w), isLit = orderlyLit(w), party = drumParty(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!party.includes(i)) { d.faintT[i] = d.raiseT[i] = 0; continue; }
    if (d.raiseT[i] > 0) d.raiseT[i]--;
    if (d.faintT[i] > 0) {
      if (--d.faintT[i] > 0) continue;
      b.hp[i] = b.maxHp[i];
      if (!isLit) continue;
      d.raiseT[i] = T(ORDERLY.pulse);
      w.events.push({ tick: w.clock[0], kind: 'heal', who: i, src: -1, x: b.x[i], y: b.y[i], amount: b.maxHp[i] - ORDERLY.fainted, look: EL.life });
    } else if (isLit && b.hp[i] > 0 && b.hp[i] < b.maxHp[i] && len(b.x[i] - ox, b.y[i] - oy) <= ORDERLY.reach) {
      b.hp[i] = Math.min(b.maxHp[i], b.hp[i] + b.maxHp[i] / T(ORDERLY.fill));
    }
  }
}

/** Last in the step: a wizard who fainted lies where they fell (the core has just filled their hp, as in the yard). */
export function lateOrderly(w: World): void {
  const b = w.bodies, d = w.drum!;
  for (const e of w.events) {
    if (e.kind !== 'fizzle' || e.ev !== EV.downed || e.who < 0 || e.who >= MAX_SEATS) continue;
    d.faintT[e.who] = b.down[e.who] = Math.max(b.down[e.who], T(DRUM.faint));
    b.hp[e.who] = ORDERLY.fainted;
  }
}
