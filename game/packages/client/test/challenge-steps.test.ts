import { CHALLENGES as MADE, type Challenge } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { ratingText, setupOf, type FightRating } from '../src/challenge-run';
import { climb, climbText, kindsOf, nextStep, offered, wentAt } from '../src/challenge-steps';

/** As if none of the kinds were laid to rest. */
const CHALLENGES = MADE.map((f): Challenge => (f.step ? { ...f, step: { ...f.step, rest: undefined } } : f));
const kind = kindsOf(CHALLENGES)[0], first = kind.steps.findIndex((f) => f.step!.first) + 1;
const went = (n: number, end: FightRating['end'], over: Partial<FightRating> = {}): FightRating => ({ id: kind.steps[n - 1].id, setup: setupOf(kind.steps[n - 1]), at: '', looks: 0, hard: 3, fun: 3, words: '', knew: false, end, secs: 9, lost: 0, falls: 0, goes: 1, players: 1, seat: 0, report: '', ...over });

describe('the same fight in rising steps', () => {
  it('has every kind in whole steps from 1, with one to begin at', () => {
    for (const k of kindsOf(CHALLENGES)) {
      expect(k.steps.map((f) => f.step!.n)).toEqual(k.steps.map((_, i) => i + 1));
      expect(k.steps.filter((f) => f.step!.first)).toHaveLength(1);
    }
  });

  it('goes two up on a win and two down on a loss, then between them, until nothing is left between', () => {
    expect(climb([], kind).next).toBe(kind.steps[first - 1]);
    expect(climb([went(2, 'won')], kind)).toEqual({ won: 2, lost: 0, next: kind.steps[3] });
    expect(climb([went(4, 'lost')], kind)).toEqual({ won: 0, lost: 4, next: kind.steps[1] });
    expect(climb([went(2, 'won'), went(4, 'lost')], kind).next).toBe(kind.steps[2]);
    const done = [went(2, 'won'), went(4, 'lost'), went(3, 'won')];
    expect(climb(done, kind)).toEqual({ won: 3, lost: 4, next: null });
    expect(climbText(done, kind)).toBe('your edge: step 3 is won, step 4 is not');
  });

  it('ends at the last step won and at the first one lost', () => {
    const top = kind.steps.length;
    expect(climb([went(top, 'won')], kind).next).toBeNull();
    expect(climb([went(1, 'lost')], kind).next).toBeNull();
    // (a win on a second try stands, and a loss below a later win is forgotten)
    expect(climb([went(2, 'lost'), went(3, 'won')], kind)).toMatchObject({ won: 3, lost: 0 });
    expect(wentAt([went(2, 'lost'), went(2, 'won')], kind.steps[1])).toBe('won');
  });

  it('counts no go stopped, with a cheat on, by another number of players or of a fight changed since', () => {
    expect(climb([went(1, 'stopped'), went(2, 'won', { players: 2 }), went(3, 'lost', { cheats: true }), went(4, 'lost', { setup: 'gone' })], kind)).toMatchObject({ won: 0, lost: 0 });
  });

  it('climbs apart by each set of rules', () => {
    const all = [went(3, 'won'), went(3, 'lost', { trial: 'x' })];
    expect(climb(all, kind)).toMatchObject({ won: 3, lost: 0 });
    expect(climb(all, kind, 1, 'x')).toMatchObject({ won: 0, lost: 3, next: kind.steps[0] });
  });

  it('offers a kind to its edge, then the next kinds, and with friends goes on with the one they are at', () => {
    const kinds = kindsOf(CHALLENGES), done = (k: number): FightRating[] => [['won', 2], ['lost', 3]].map(([end, n]) => went(n as number, end as 'won', { id: kinds[k].steps[n as number - 1].id, setup: setupOf(kinds[k].steps[n as number - 1]) }));
    expect(nextStep(done(0), CHALLENGES, kinds[1])).toBe(kinds[1].steps[first - 1]);
    expect(nextStep(done(1), CHALLENGES, kinds[1])).toBe(kinds[2].steps[first - 1]);
    expect(nextStep([...done(1), ...done(2), ...done(3)], CHALLENGES, kinds[3])).toBe(kinds[0].steps[first - 1]);
    expect(nextStep([0, 1, 2, 3].flatMap(done), CHALLENGES, kinds[0])).toBeUndefined();
    expect(nextStep([], [], kinds[2], 2)).toBe(kinds[2].steps[first - 1]);
    expect(nextStep([], [], undefined, 2)).toBeUndefined();
  });

  it('offers no step of a kind laid to rest, not even to who has just fought one', () => {
    const crowd = kindsOf(MADE)[0];
    expect(offered(crowd)).toBe(false);
    expect(nextStep([], MADE, crowd)).toBeUndefined();
    expect(nextStep([], [...MADE.filter((f) => f.step?.of === crowd.of), ...CHALLENGES.filter((f) => f.step && f.step.of !== crowd.of)], crowd)?.step!.of).toBe(kindsOf(MADE)[1].of);
  });

  it('says in the report whether a lost fight could have been won', () => {
    expect(ratingText(went(3, 'lost', { could: 'no' }), kindsOf(MADE)[0].steps[2])).toContain('Could they have won it: No, it was too much');
    expect(ratingText(went(3, 'won'), kindsOf(MADE)[0].steps[2])).not.toContain('Could they');
  });
});
