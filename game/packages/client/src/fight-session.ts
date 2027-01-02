/**
 * The fights chosen for the player's next sitting, all by the same rules: they wait behind the hall's small doors, and after each the next is offered.
 * Chosen to differ from each other, not to be compared with older ratings. why: design/2027-01-01-new-combat-as-one-switch
 */
import { NEXT_UP, type Challenge } from '@wizard-sim/sim';
import { setupOf, type FightRating } from './challenge-run';

export const SESSION = {
  name: 'The next play session: New combat',
  says: 'Six different fights, about half an hour with the ratings. The first is the goblin crowd once more, now that nobody runs off when you turn towards them, and in most of the others more keep coming. They also wait behind the six small doors. The hall begins with the new rules on. Pick others above and they count behind every door.',
  /** The trial they are meant for (trial-rules.ts), which the hall begins with. */
  rules: 'new-combat-casters',
  /** ISO time. Ratings from before don't count for it: those who surround you still ran from you then. why: design/2027-01-02-who-surrounds-never-turns-away */
  since: '2027-01-02T04:00:00Z',
  fights: NEXT_UP,
};

/** The same rules but for what casters do and how long extra Cold lasts: near enough, in a fight without casters, not to ask for it again. */
const BEFORE = 'new-combat', CASTERS = ['shaman', 'cult priest', 'necromancer'];
const byRules = (r: FightRating, f: Challenge, rules: string): boolean => (r.trial ?? '') === rules || (rules === SESSION.rules && r.trial === BEFORE && !f.groups.some((g) => g.who.some(([who]) => CASTERS.includes(who))));

/** The newest rating given by these rules and so many players; for a fight of the session by its own rules, since it was set up. */
export const sessionRated = (all: readonly FightRating[], f: Challenge, rules = SESSION.rules, players = 1): FightRating | undefined =>
  all.filter((r) => r.id === f.id && byRules(r, f, rules) && r.setup === setupOf(f) && r.players === players && !r.cheats && !(rules === SESSION.rules && SESSION.fights.includes(f) && r.at < SESSION.since)).at(-1);

/** The next of them still to rate: after the one just fought, or else the first. Undefined: all are. */
export function sessionNext(all: readonly FightRating[], last: Challenge | null, rules = SESSION.rules): Challenge | undefined {
  const open = SESSION.fights.filter((f) => !sessionRated(all, f, rules)), at = last ? SESSION.fights.indexOf(last) : -1;
  return open.find((f) => SESSION.fights.indexOf(f) > at) ?? open[0];
}
