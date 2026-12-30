/**
 * What happened to one made fight, in order: when it was made and guessed, its ratings, the notes on it, and the changes to the game that
 * touch it. For the fights room (challenge-panel.ts) and for agents (tools/challenges/log.mjs). It only sorts what it is given.
 * why: design/2026-12-30-old-notes-stay-beside-what-changed
 */
import type { Challenge, Guess, Round } from '@wizard-sim/sim';
import type { FightRating } from './challenge-run';

/** A change to the game that fights feel: a decision record with `fights:` in its head (docs/decisions/README.md). `at`: when it reached main; `commit`: with what, null before that. */
export interface FightChange { id: string; line: string; tags: string[]; at: string; commit: string | null }
/** `report`: the report a note from the game came with. `build`: the commit it is about, where that is known, and `built`: when that commit reached main. */
export interface FightNote { fight: string; at: string; by: string; words: string; build?: string; built?: string; report?: string }
export type KeptRating = FightRating & { commit?: string; built?: string };

type Kinds = { kind: 'made'; by: string; guess: Guess } | { kind: 'change'; change: FightChange } | { kind: 'rating'; rating: KeptRating; since: FightChange[] } | { kind: 'note'; note: FightNote; since: FightChange[] };
export type LogEntry = { at: string } & Kinds;

/** Changes to the player's side: they touch every fight. */
export const PLAYER_TAGS = ['spells', 'shields', 'runes'];

/** What a fight answers to in a record's `fights:`: its id, its place, who is in it, and `rocks` if walls or hedges were set there. */
export const tagsOf = (f: Challenge): Set<string> => new Set([f.id, f.place, ...(f.rocks || f.thorns ? ['rocks'] : []), ...PLAYER_TAGS, ...f.groups.flatMap((g) => g.who.map(([who]) => who))]);

const RANK = { made: 0, change: 1, rating: 2, note: 3 };

/**
 * Oldest first. Ratings and notes carry `since`, the changes touching this fight that their build didn't have yet.
 * `has`: whether a build has a change, or null if nobody can say. Then the build's time decides, or without that the rating's own.
 */
export function fightLog(f: Challenge, made: Round, { ratings = [], notes = [], changes = [], has = () => null }: {
  ratings?: readonly KeptRating[]; notes?: readonly FightNote[]; changes?: readonly FightChange[]; has?: (build: string, c: FightChange) => boolean | null;
}): LogEntry[] {
  const time = (at: string): number => Date.parse(at), tags = tagsOf(f);
  const mine = changes.filter((c) => time(c.at) >= time(made.made) && c.tags.some((t) => tags.has(t)));
  const since = (build: string | undefined, at: string): FightChange[] => mine.filter((c) => !((build ? has(build, c) : null) ?? time(c.at) <= time(at)));
  const all: LogEntry[] = [
    { kind: 'made', at: made.made, by: made.by, guess: f.guess },
    ...mine.map((change): LogEntry => ({ kind: 'change', at: change.at, change })),
    ...ratings.filter((r) => r.id === f.id).map((rating): LogEntry => ({ kind: 'rating', at: rating.at, rating, since: since(rating.commit, rating.built ?? rating.at) })),
    ...notes.filter((n) => n.fight === f.id).map((note): LogEntry => ({ kind: 'note', at: note.at, note, since: since(note.build, note.built ?? note.at) })),
  ];
  return all.sort((a, b) => time(a.at) - time(b.at) || RANK[a.kind] - RANK[b.kind]);
}

/** What is kept on this machine and what is in the repo, each once: of one that came in a report the page's own copy is the newer, and the repo's may know its build. */
export function together<X extends { report?: string }>(repo: readonly X[], here: readonly X[]): X[] {
  const own = new Set(here.map((x) => x.report)), kept = new Map(repo.filter((x) => x.report).map((x) => [x.report, x]));
  return [...repo.filter((x) => !x.report || !own.has(x.report)), ...here.map((x) => ({ ...(x.report ? kept.get(x.report) : {}), ...x }))];
}
