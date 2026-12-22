/**
 * The infirmary's two north tents, as places that heal (patients.ts has the hurt, infirmary.ts the lines). Each stands
 * dark until the well is free and the knots on the line that feeds it are cut. Then its healing station mends whoever lies
 * on a cot there or sits by it, in TENTS.cure s, by itself, and any wizard at it, whose hands the thorns have hurt. Spots are u from the well.
 */
import { T } from './config';
import { len } from './geom';
import { lineLit } from './infirmary';
import { PATIENTS } from './patients-roster';
import { MAX_SEATS, alive, type World } from './world';

export const TENTS = {
  /** s from passed out to well again. */
  cure: 6,
  /** u round the station that mends a wizard standing there too, at the same pace. */
  reach: 4,
  /** s one of the bunch sits before they make for a lit tent, if nobody is healing them. */
  untended: 3,
  /** The tents: their healing station, the line that feeds it, the first seat by it, and the way there from the bunch. */
  at: [
    { id: 'n1', line: 'tents-nw', station: [-10.6, -12.6], seat: [-11.6, -9.2], way: [[-4, 7], [-6.2, 2.6], [-6.4, -3.4]] },
    { id: 'n2', line: 'tents-ne', station: [10.6, -12.3], seat: [11.8, -9], way: [[12, 5], [12, -3]] },
  ],
} as const;

/** Does tent t (TENTS.at's index) mend whoever is in it now? */
export const stationOn = (w: World, t: number): boolean => t >= 0 && lineLit(w, TENTS.at[t].line);
export const stationAt = (t: number): readonly [number, number] => TENTS.at[t].station;
/** The lit stations mend the wizards beside them. `x`, `y`: the well. */
export function mendAtTents(w: World, x: number, y: number): void {
  const b = w.bodies;
  for (let t = 0; t < TENTS.at.length; t++) {
    if (!stationOn(w, t)) continue;
    const [sx, sy] = stationAt(t);
    for (let i = 0; i < MAX_SEATS; i++) {
      if (w.seats.active[i] && alive(w, i) && len(b.x[i] - x - sx, b.y[i] - y - sy) < TENTS.reach) b.hp[i] = Math.min(b.maxHp[i], b.hp[i] + b.maxHp[i] / T(TENTS.cure));
    }
  }
}

/** Where patient k sits by tent t: three rows of three, by their place in the roster. */
export function tentSeat(k: number, t: number): readonly [number, number] {
  const [x, y] = TENTS.at[t].seat, n = (k - 4) % 9;
  return [x + (n % 3) * 2, y + ((n / 3) | 0) * 1.9];
}
const WAYS = TENTS.at.map((tent, t) => PATIENTS.map((_, k): readonly (readonly [number, number])[] => [...tent.way, tentSeat(k, t)]));
/** Their way there from the bunch. */
export const tentWay = (k: number, t: number): readonly (readonly [number, number])[] => WAYS[t][k];
