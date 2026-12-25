/**
 * Hands on a machine: X held at a well that is to be steadied, or at the cold store's doors. Every such place counts who is
 * at work the same way (handsAt, handsOn; the doors alone don't slip back), and says who is, on what and how far it has come
 * (Work), so the client draws them all alike (client view3d/fx/mending.ts). Which places there are: mending-at.ts.
 * why: design/2026-12-24-mending-looks-like-work
 */
import { BTN, type PlayerInput } from './input';
import { EV, KIND, MAX_SEATS, type World } from './world';

/** What a wizard with their hands on a machine is doing: the part they work on (sim x, y), its element, and how far it has come, 0..1. */
export interface Work { x: number; y: number; el: number; k: number; /** By hand, not by light: the store's doors. */ haul?: boolean }

/** Can seat i work at all: a wizard on their feet, and free to move? */
export function canWork(w: World, i: number): boolean {
  const b = w.bodies;
  return w.seats.active[i] !== 0 && b.kind[i] === KIND.wizard && b.hp[i] > 0 && !b.downed[i] && !b.frozen[i] && !b.stun[i] && !b.down[i];
}
/** Who holds X at a machine this tick, a bit a seat: those who can work and are `at` it. */
export function handsAt(w: World, inputs: readonly PlayerInput[], at: (w: World, i: number) => boolean): number {
  let hands = 0;
  for (let i = 0; i < MAX_SEATS; i++) if (inputs[i] && inputs[i].buttons & BTN.use && canWork(w, i) && at(w, i)) hands |= 1 << i;
  return hands;
}
/** Ticks of work after one more tick with `hands` (handsAt) on it: each wizard adds one, and with nobody there it slips back at half that pace. */
export function handsOn(w: World, ticks: number, hands: number): number {
  if (!hands) return Math.max(0, ticks - (w.clock[0] & 1));
  for (let h = hands; h; h &= h - 1) ticks++;
  return ticks;
}

/** Tells the view that the machine at (x, y) has just come right, and under whose hands (handsAt). */
export const tellMended = (w: World, x: number, y: number, look: number, hands: number): void => { w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, look, hands, ev: EV.mended }); };

/** Did seat i hold X in the last step? */
export const holdsUse = (w: World, i: number): boolean => (w.seats.prevButtons[i] & BTN.use) !== 0;
