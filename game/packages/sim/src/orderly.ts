/**
 * The orderly from the infirmary, at the drum (drum.ts): who brings a wizard back. She stands at the
 * south-west edge of the floor and is no body, so nothing can hurt, hit, push or aim at her, and nothing counts her.
 *
 *   LIT    while the drum is calm: a wizard within ORDERLY.reach of her heals, empty to full in ORDERLY.fill s.
 *   DIM    while it is loose: the same, but in ORDERLY.dimFill s.
 *   AWAY   once it has split she runs to the old soldier who lies hurt and kneels by him with it: nobody else heals.
 *   OUT    as the sergeant's lesson ends it flickers out.
 *
 * Where she is after the split is worked out from the drum's clocks (orderlyPlace), nothing kept. why: code/2026-12-22-orderly-goes-to-him
 *
 * Whatever her lamp does, a wizard who faints lies DRUM.faint s with next to no health, then gets up where they fell with
 * ORDERLY.raise of it, less than her light would have given them, so falling is never the quick way to heal. Her state is in w.drum, and all of it runs inside step(). why: code/2026-12-22-drum-orderly
 */
import { T } from './config';
import { DRUM, DRUM_PHASE, DS, drumAt, drumParty, drumStopped, practiceDrum } from './drum';
import { EL } from './elements';
import { len } from './geom';
import { onFloor } from './bout';
import { PT } from './patients';
import { OLD } from './patients-roster';
import { markerOf } from './room';
import { EV, MAX_SEATS, type World } from './world';
import { yardLaid } from './yard-lesson';

export const ORDERLY = {
  /** u from the drum's middle: where she stands. */
  x: -8.5, y: 7.25,
  /** u round her that heals (the circle on the ground), and s from empty to full in it: lit, and dim. */
  reach: 3, fill: 3, dimFill: 10,
  /** Share of full health a fainted wizard gets up with. */
  raise: 0.5,
  /** s the line to a wizard she has got up stays. */
  pulse: 0.8,
  /** s after the drum splits that she sets off, once the silence is over; u/s she runs; u from the drum's middle she passes south of it, clear of the straw. */
  setOff: 2, run: 6.5, round: 8.6,
  /** u from the old soldier that she kneels, on his way to the drum and nearer the camera. */
  besideX: -2, besideY: 0.6,
  /** s after the lesson, and once she is there, that her lamp starts to flicker, that it takes to go out, and that she speaks. */
  flicker: 1, dying: 1.2, speak: 2.4,
  /** hp a fainted wizard lies with. */
  fainted: 1,
} as const;

/** The room's `orderly` marker, else her place by the drum. */
export const orderlyAt = (w: World): [number, number] => {
  const m = markerOf(w.def, 'orderly'), [x, y] = drumAt(w);
  return m ? [m.x, m.y] : [x + ORDERLY.x, y + ORDERLY.y];
};
/** Where she is, u she has run, s since she knelt by the old soldier (negative: still to come) and the way she faces (an angle, atan2) if on her way or there. */
export interface OrderlyPlace { x: number; y: number; gone: number; knelt: number; dx: number; dy: number }
/** She is at her place until the drum has split, then on her way to the old soldier and by him, until he is carried down to the well. */
export function orderlyPlace(w: World): OrderlyPlace {
  const [x, y] = orderlyAt(w), st = w.drum!.state, here = { x, y, gone: 0, knelt: -Infinity, dx: 0, dy: 0 };
  if (!drumStopped(w) || !yardLaid(w) || (w.inf && w.inf.phase[OLD] !== PT.away)) return here;
  const [cx, cy] = drumAt(w), [bx, by] = w.bout!.at, way = [[x, y], [cx, cy + ORDERLY.round], [bx + ORDERLY.besideX, by + ORDERLY.besideY]];
  let left = Math.max(0, st[DS.split] / 60 - ORDERLY.setOff) * ORDERLY.run, gone = 0;
  for (let k = 1; k < way.length; k++) {
    const dx = way[k][0] - way[k - 1][0], dy = way[k][1] - way[k - 1][1], d = len(dx, dy);
    if (left < d) return { x: way[k - 1][0] + (dx / d) * left, y: way[k - 1][1] + (dy / d) * left, gone: gone + left, knelt: -Infinity, dx, dy };
    left -= d; gone += d;
  }
  const [ex, ey] = way[way.length - 1];
  return { x: ex, y: ey, gone, knelt: left / ORDERLY.run, dx: bx - ex, dy: by - ey };
}
/** s since her lamp had nothing more to wait for, the lesson over and her by the old soldier (negative: not yet). */
export function lampSpent(w: World): number {
  const st = w.drum!.state;
  return st[DS.phase] === DRUM_PHASE.done ? Math.min(st[DS.t] / 60, orderlyPlace(w).knelt) : -Infinity;
}
/** Does she speak up by the old soldier now: her lamp is out? */
export const orderlySpeaks = (w: World): boolean => lampSpent(w) >= ORDERLY.speak;
/** Her lamp: 1 lit, 0 out, and between them (how fast it heals beside lit) while the drum is loose. */
export const orderlyLight = (w: World): number => {
  const p = w.drum!.state[DS.phase];
  return p === DRUM_PHASE.calm || p === DRUM_PHASE.split ? 1 : p === DRUM_PHASE.done ? 0 : ORDERLY.fill / ORDERLY.dimFill;
};

/** Each tick, after the drum: the faints run out and the light heals. */
export function tickOrderly(w: World): void {
  const d = w.drum!, b = w.bodies, [ox, oy] = orderlyAt(w), light = orderlyPlace(w).gone > 0 ? 0 : orderlyLight(w), party = drumParty(w);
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
