/** Every place where X is held at a machine (mending.ts), asked in turn: a new one adds its own `...Work` here and is drawn like the rest. */
import { basinWork } from './basin';
import { flameWork } from './flame';
import { doorsWork } from './harbor';
import { lampWork } from './lighthouse';
import { holdsUse, type Work } from './mending';
import { quarryWork } from './quarry';
import { MAX_SEATS, type World } from './world';

/** What seat i has their hands on, or null. */
export function workOf(w: World, i: number): Work | null {
  if (i >= MAX_SEATS || !w.seats.active[i] || !holdsUse(w, i)) return null;
  return flameWork(w, i) ?? basinWork(w, i) ?? doorsWork(w, i) ?? lampWork(w, i) ?? quarryWork(w, i);
}
