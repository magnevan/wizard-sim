/**
 * Whether a wizard is fighting: for RUNES.fightFor seconds after they and an enemy last hit each other (also a blow that armour, a guard, their own wall or their ward on a friend meets), or
 * after they healed a friend who was fighting. Runes in the queue come back only then (structures.ts poolCap), and Concentration comes back slower (cast.ts). A turret's hits are its owner's. It is not
 * quiet.ts's question: an enemy who stands near and hasn't been met is no fight, or a queue could be filled up again beside a camp.
 * why: design/2026-12-30-queued-runes-come-back-in-a-fight, design/2026-12-30-one-test-for-a-fight
 */
import { drillBody, standsBy } from './archetypes';
import { RUNES, T } from './config';
import { isRival, KIND, MAX_SEATS, type World } from './world';

const wizard = (w: World, i: number): boolean => i >= 0 && i < MAX_SEATS && w.bodies.kind[i] === KIND.wizard;
/** An enemy who fights: not one that only stands there to be hit. */
export const foe = (w: World, i: number): boolean => i >= 0 && w.bodies.kind[i] === KIND.enemy && !drillBody(w.bodies.arch[i]) && !standsBy(w.bodies.arch[i]);

/** Is seat `i` in a fight now? */
export const fighting = (w: World, i: number): boolean => w.seats.fought[i] > 0 && w.clock[0] - w.seats.fought[i] + 1 < T(RUNES.fightFor);

/** Body `src` hits body `t`, whatever stops the blow: if one is a wizard and the other an enemy who fights, that wizard is fighting. */
export function metInFight(w: World, src: number, t: number): void {
  if (wizard(w, src) ? foe(w, t) : wizard(w, t) && foe(w, src)) w.seats.fought[wizard(w, src) ? src : t] = w.clock[0] + 1;
  for (const [i, j] of [[src, t], [t, src]]) if (isRival(w, i) && j >= 0 && w.bodies.team[i] !== w.bodies.team[j]) w.seats.fought[i] = w.clock[0] + 1;
}

/** Body `src` heals body `t`: whoever heals a friend in a fight is in it as long as that friend is. */
export function healedInFight(w: World, src: number, t: number): void {
  if (src !== t && wizard(w, src) && wizard(w, t) && fighting(w, t)) w.seats.fought[src] = Math.max(w.seats.fought[src], w.seats.fought[t]);
}
