/** Friendly fire: how much of what one of the party does lands on another of it (FRIENDLY). why: code/2026-12-28-friendly-fire-in-three */
import { FRIENDLY } from './config';
import { TEAM, type World } from './world';

const WHOLE: Readonly<typeof FRIENDLY> = { damage: 1, push: 1, control: 1 };

/** The shares of a hit by body `src` that land on body `t`: FRIENDLY's between two of the party, all of it for anyone else, yourself too. */
export function friendShare(w: World, src: number, t: number): Readonly<typeof FRIENDLY> {
  const team = w.bodies.team;
  return src >= 0 && src !== t && team[src] === TEAM.players && team[t] === TEAM.players ? FRIENDLY : WHOLE;
}
