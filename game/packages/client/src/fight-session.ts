/**
 * The fights chosen for the player's next sitting, all by the same rules: they stand on top of the fights room's list, and after each the room offers the next.
 * Chosen to differ from each other, not to be compared with older ratings. why: design/2027-01-01-new-combat-as-one-switch
 */
import { NEXT_UP, type Challenge } from '@wizard-sim/sim';
import { setupOf, type FightRating } from './challenge-run';

export const SESSION = {
  name: 'The next play session: New combat',
  says: 'Six different fights, about half an hour with the ratings. These buttons turn the new rules on, whatever is picked below. Try to win some of them up close.',
  /** The trial they are fought by (trial-rules.ts). */
  rules: 'new-combat-casters',
  fights: NEXT_UP,
};

/** The same rules but for what casters do and how long extra Cold lasts: near enough, in a fight without casters, not to ask for it again. */
const BEFORE = 'new-combat', CASTERS = ['shaman', 'cult priest', 'necromancer'];
const byRules = (r: FightRating, f: Challenge): boolean => r.trial === SESSION.rules || (r.trial === BEFORE && !f.groups.some((g) => g.who.some(([who]) => CASTERS.includes(who))));

/** Rated alone by the session's rules. */
export const sessionRated = (all: readonly FightRating[], f: Challenge): FightRating | undefined =>
  all.filter((r) => r.id === f.id && byRules(r, f) && r.setup === setupOf(f) && r.players === 1 && !r.cheats).at(-1);

/** The next of them still to rate: after the one just fought, or else the first. Undefined: all are. */
export function sessionNext(all: readonly FightRating[], last: Challenge | null): Challenge | undefined {
  const open = SESSION.fights.filter((f) => !sessionRated(all, f)), at = last ? SESSION.fights.indexOf(last) : -1;
  return open.find((f) => SESSION.fights.indexOf(f) > at) ?? open[0];
}
