/**
 * The tide stone (config.ts TIDE), a thing to try out: a wizard who turns it on hurts enemies less and controls them more, with Water and Cold.
 * It starts turned off. A click on its chip (input.ts TIDE_CLICK) turns it after a few seconds, also in a fight; another click before that calls it off.
 * why: design/2026-12-31-the-tide-stone
 */
import { T, TIDE } from './config';
import { KIND, MAX_SEATS, type World } from './world';

/** Does the match have the stone? */
export const tideHere = (): boolean => TIDE.on > 0;
/** Is seat `i`'s stone turned on, and working? */
export const tideOn = (w: World, i: number): boolean => tideHere() && i >= 0 && i < MAX_SEATS && w.seats.tide[i] === 1;
/** The share left, 1 to 0, of the wait until seat `i`'s stone turns; 0: it isn't turning. */
export const tideTurning = (w: World, i: number): number => (tideHere() ? Math.min(1, w.seats.tideT[i] / Math.max(1, T(TIDE.turns))) : 0);

/** What seat `i`'s stone makes of its harm to body `t`, and of the hold its Water and Cold get on it: 1 unless it is on and `t` an enemy. */
export const tideHarm = (w: World, i: number, t: number): number => (tideOn(w, i) && w.bodies.kind[t] === KIND.enemy ? TIDE.harm : 1);
export const tideMore = (w: World, i: number, t: number): number => (tideOn(w, i) && w.bodies.kind[t] === KIND.enemy ? TIDE.more : 1);

/** Seat `i` clicked its stone. */
export function turnTide(w: World, i: number): void { if (tideHere()) w.seats.tideT[i] = w.seats.tideT[i] ? 0 : Math.max(1, T(TIDE.turns)); }

/** A tick of seat `i`'s stone. With the trial turned off every stone goes back to off. */
export function tickTide(w: World, i: number): void {
  const s = w.seats;
  if (!tideHere()) { s.tide[i] = s.tideT[i] = 0; return; }
  if (s.tideT[i] > 0 && --s.tideT[i] === 0) s.tide[i] = 1 - s.tide[i];
}
