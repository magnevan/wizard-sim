import { afterEach, describe, expect, it } from 'vitest';
import { CHALLENGES, applyOverrides, findTunable, overrides, resetTuning } from '@wizard-sim/sim';
import { byTrial, ratingText, setupOf, standing, type FightRating } from '../src/challenge-run';
import { ownTuning } from '../src/tune-io';
import { TODAY, TRIALS, dropTrial, playBy, rulesOn } from '../src/trial-rules';
import { SETS } from '../src/tune/sets';

describe('the switch between today\'s rules and the trials', () => {
  afterEach(() => { dropTrial(); resetTuning(); });

  it('each trial has an id and a set of its own, of knobs that are there and turned from the game\'s value', () => {
    const wrong = TRIALS.filter((t) => !/^[a-z0-9-]{1,40}$/.test(t.id) || !Object.keys(t.set).length || Object.entries(t.set).some(([id, v]) => { const k = findTunable(id); return !k || k.def === v; }));
    expect(wrong.map((t) => t.id)).toEqual([]);
    expect(new Set(TRIALS.map((t) => t.id)).size).toBe(TRIALS.length);
    expect(new Set(TRIALS.map((t) => JSON.stringify(Object.entries(t.set).sort()))).size).toBe(TRIALS.length);
  });

  it('turns exactly the knobs of the trial, from any other, and leaves the player\'s own alone', () => {
    applyOverrides({ 'casting.concMax': 90 });
    for (const t of [...TRIALS, TODAY, ...[...TRIALS].reverse(), TODAY]) {
      playBy(t);
      expect(rulesOn()).toBe(t);
      expect(overrides()).toEqual({ 'casting.concMax': 90, ...t.set });
    }
    applyOverrides({ 'casting.blinkPerU': 1 });
    expect(rulesOn()).toBeNull();
  });

  it('is never saved as the player\'s own, and put back it leaves what they had', () => {
    applyOverrides({ 'casting.blinkStops': 1, 'casting.concMax': 90 });
    const mine = overrides(), both = TRIALS.find((t) => t.id === 'blink-both')!;
    for (const t of [both, TODAY, both]) { playBy(t); expect(ownTuning()).toEqual(mine); }
    expect(dropTrial()).toBe(true);
    expect(overrides()).toEqual(mine); expect(dropTrial()).toBe(false);
    // a knob they turn themselves meanwhile is theirs
    playBy(both); applyOverrides({ 'casting.blinkPerU': 4 });
    expect(ownTuning()).toEqual({ ...mine, 'casting.blinkPerU': 4 });
    dropTrial();
    expect(overrides()).toEqual({ ...mine, 'casting.blinkPerU': 4 });
  });

  it('puts the panel\'s sets aside, so that the rating is filed under the trial, and brings them back', () => {
    const side = SETS.find((s) => s.name === 'Side by side')!;
    applyOverrides(side.set);
    for (const t of [TRIALS[0], TODAY]) { playBy(t); expect(rulesOn()).toBe(t); expect(ownTuning()).toEqual(side.set); }
    dropTrial();
    expect(overrides()).toEqual(side.set);
  });

  it('a rating given with a trial says so, and is not held against the guess', () => {
    const f = CHALLENGES[0], r: FightRating = { id: f.id, setup: setupOf(f), at: '', looks: 3, hard: 4, fun: 3, words: '', knew: false, end: 'won', secs: 10, lost: 0, falls: 0, goes: 1, report: 'R-aaaa-bbbb', players: 1, seat: 0, trial: 'blink-far' };
    expect(standing([r], f)).toBeUndefined(); expect(byTrial([r], f)).toBe(r);
    expect(ratingText(r, f)).toContain('WITH TRIAL RULES: Long Blinks cost more (blink-far)');
  });
});
