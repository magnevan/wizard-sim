/** Friendly fire: how much of what one of the party does lands on another of it (FRIENDLY), and of an enemy wizard's spells on those beside him. why: code/2026-12-28-friendly-fire-in-three */
import { FRIENDLY } from './config';
import { isRival, TEAM, type World } from './world';

type Shares = Readonly<Pick<typeof FRIENDLY, 'damage' | 'push' | 'control'>>;
const WHOLE: Shares = { damage: 1, push: 1, control: 1 };

/** The shares of a hit by body `src` that land on body `t`: FRIENDLY's between two of the party, all of it for anyone else, yourself too. */
export function friendShare(w: World, src: number, t: number): Shares {
  const team = w.bodies.team;
  return src >= 0 && src !== t && team[src] === team[t] && (team[src] === TEAM.players || isRival(w, src)) ? FRIENDLY : WHOLE;
}

/** Is body `t` somebody that harm by `src` which picks its own target passes over? One of the party, for another of it, while friendly fire is off: lightning goes on to an enemy instead of being spent on a friend it can't hurt. */
export function spared(w: World, src: number, t: number): boolean {
  return !(FRIENDLY.damage || FRIENDLY.push || FRIENDLY.control) && src !== t && friendShare(w, src, t) === FRIENDLY;
}

/** Every body `src`'s lightning passes over, for a jump's skip list; empty while friendly fire is on. */
export function sparedBy(w: World, src: number): number[] {
  const out: number[] = [], kind = w.bodies.kind;
  for (let i = 0; i < kind.length; i++) if (spared(w, src, i)) out.push(i);
  return out;
}
