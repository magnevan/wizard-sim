/**
 * Every place where X is held at a machine (mending.ts), asked in turn: a new one adds its own `...Work` to WORKS and is
 * drawn like the rest. Its X reaches 1.2 u or more past where a wizard stands who touches it, on every side
 * (test/x-reach.test.ts). why: code/2026-12-25-x-reaches-past-the-touch
 */
import { basinWork } from './basin';
import { flameWork } from './flame';
import { doorsWork } from './harbor';
import { lampWork } from './lighthouse';
import { holdsUse, type Work } from './mending';
import { quarryWork } from './quarry';
import { MAX_SEATS, type World } from './world';

export const WORKS = [flameWork, basinWork, doorsWork, lampWork, quarryWork] as const;

/** The machine seat i could put their hands on from where they stand, holding X or not, and how far its work has come; or null. */
export function machineNear(w: World, i: number): Work | null {
  if (i >= MAX_SEATS || !w.seats.active[i]) return null;
  for (const work of WORKS) { const found = work(w, i); if (found) return found; }
  return null;
}
/** What seat i has their hands on, or null. */
export const workOf = (w: World, i: number): Work | null => (i < MAX_SEATS && holdsUse(w, i) ? machineNear(w, i) : null);
