import { CHALLENGES } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { setupOf, type FightRating } from '../src/challenge-run';
import { climb, climbText, kindsOf, wentAt } from '../src/challenge-steps';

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

  it('counts no go stopped, by trial rules, or with a cheat on', () => {
    expect(climb([went(1, 'stopped'), went(2, 'won', { trial: 'x' }), went(3, 'lost', { cheats: true })], kind)).toMatchObject({ won: 0, lost: 0 });
  });
});
