/**
 * Hands on a machine: X held at a well that is to be steadied, or at the cold store's doors. Every such place counts the
 * same way (handsOn) and says who is at work there, on what and how far it has come (Work), so the client draws them all
 * alike (client view3d/fx/mending.ts). Which places there are: mending-at.ts. why: design/2026-12-24-mending-looks-like-work
 */
import { BTN } from './input';
import { EV, type World } from './world';

/** What a wizard with their hands on a machine is doing: the part they work on (sim x, y), its element, and how far it has come, 0..1. */
export interface Work { x: number; y: number; el: number; k: number; /** By hand, not by light: the store's doors. */ haul?: boolean }

/** Ticks of work after one more tick with `n` wizards at it: each adds one, and with nobody there it slips back at half that pace. */
export const handsOn = (w: World, ticks: number, n: number): number => (n ? ticks + n : Math.max(0, ticks - (w.clock[0] & 1)));

/** Tells the view that the machine at (x, y) has just come right under somebody's hands. */
export const tellMended = (w: World, x: number, y: number, look: number): void => { w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x, y, look, ev: EV.mended }); };

/** Did seat i hold X in the last step? */
export const holdsUse = (w: World, i: number): boolean => (w.seats.prevButtons[i] & BTN.use) !== 0;
