import { describe, expect, it } from 'vitest';
import { madeFor, setupOf, type FightRating } from '../src/challenge-run';
import { SESSION, sessionNext, sessionRated } from '../src/fight-session';
import { trialNamed } from '../src/trial-rules';

const rated = (k: number, more: Partial<FightRating> = {}): FightRating => {
  const f = SESSION.fights[k];
  return { id: f.id, setup: setupOf(f), at: '2027-02-01T10:00:00Z', looks: 3, hard: 3, fun: 3, words: '', knew: false, end: 'won', secs: 10, lost: 0, falls: 0, goes: 1, report: 'R-aaaa-bbbb', players: 1, seat: 0, trial: SESSION.rules, ...more };
};

describe('the fights for the next sitting', () => {
  it('are there, for one wizard, by a trial that is there', () => {
    expect(SESSION.fights.every((f) => f && madeFor(f) === 1)).toBe(true);
    expect(new Set(SESSION.fights).size).toBe(SESSION.fights.length);
    expect(trialNamed(SESSION.rules)).toBeDefined();
  });

  it('come one after the other, then those left out, until all are rated by its rules', () => {
    const f = SESSION.fights;
    expect(sessionNext([], null)).toBe(f[0]);
    expect(sessionNext([rated(0, { trial: undefined })], null)).toBe(f[0]);
    expect(sessionNext([rated(0)], f[0])).toBe(f[1]);
    expect(sessionNext([rated(2)], f[2])).toBe(f[3]);
    expect(sessionNext([rated(f.length - 1)], f[f.length - 1])).toBe(f[0]);
    expect(sessionNext(f.map((_, k) => rated(k)), f[0])).toBeUndefined();
    // rated before they were chosen: once more
    expect(sessionNext([rated(0, { at: '2027-01-02T03:20:00Z' })], null)).toBe(f[0]);
    // the rules picked in the hall count for its doors: what was rated by others is still to do
    expect(sessionNext([rated(0)], null, '')).toBe(f[0]);
    expect(sessionNext([rated(0, { trial: undefined })], null, '')).toBe(f[1]);
    expect(sessionRated([rated(0)], f[0], '')).toBeUndefined();
  });
});
