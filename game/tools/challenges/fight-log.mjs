/**
 * What happened to one made fight, in order: when it was made and guessed, its ratings, the notes on it, and the changes to the game that touch
 * it. Pure, so it can be tested; log.mjs reads the files and git. A change is a decision record with `fights:` (docs/decisions/README.md).
 */

/** Changes to the player's side: they touch every fight. */
export const PLAYER_TAGS = ['spells', 'shields', 'runes'];

/** What a fight answers to in a record's `fights:`: its id, its place, who is in it, and `rocks` if walls or hedges were set there. */
export const tagsOf = (f) => new Set([f.id, f.place, ...(f.rocks || f.thorns ? ['rocks'] : []), ...PLAYER_TAGS, ...f.groups.flatMap((g) => g.who.map(([who]) => who))]);

const time = (at) => Date.parse(at);
/** (a day alone has no hour: it goes before all else that day) */
const byTime = (a, b) => time(a.at) - time(b.at) || a.order - b.order;

/**
 * `changes`: { id, line, tags, at, commit }, `at` being when it reached main. `has(build, change)`: whether that build has the change, or null if nobody can say (then the times decide).
 * Returns the entries oldest first. Those with a build carry `since`, the changes touching this fight that it didn't have yet.
 */
export function fightLog(f, made, { ratings = [], notes = [], changes = [], has = () => null }) {
  const tags = tagsOf(f), mine = changes.filter((c) => c.tags.some((t) => tags.has(t))).sort((a, b) => time(a.at) - time(b.at));
  const since = (build, at) => mine.filter((c) => !((build ? has(build, c) : null) ?? time(c.at) <= time(at)));
  return [
    { kind: 'made', at: made.made, by: made.by, guess: f.guess, order: 0 },
    ...mine.map((c) => ({ kind: 'change', at: c.at, change: c, order: 1 })),
    ...ratings.filter((r) => r.id === f.id).map((r) => ({ kind: 'rating', at: r.at, rating: r, since: since(r.commit, r.at), order: 2 })),
    ...notes.filter((n) => n.fight === f.id).map((n) => ({ kind: 'note', at: n.at, note: n, since: since(n.build, n.at), order: 3 })),
  ].filter((e) => e.kind !== 'change' || time(e.at) >= time(made.made)).sort(byTime);
}
