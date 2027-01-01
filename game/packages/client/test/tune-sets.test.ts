import { describe, expect, it } from 'vitest';
import { applyOverrides, findTunable, resetTuning } from '@wizard-sim/sim';
import { TODAY, rulesOn, trialNamed } from '../src/trial-rules';
import { NEW_COMBAT, SETS, inSet, othersOn, withSet } from '../src/tune/sets';

describe('the sets of changes to try together', () => {
  it('turn knobs that are there, within their sliders and away from the game\'s value', () => {
    const wrong = SETS.flatMap((s) => Object.entries(s.set)).filter(([id, v]) => { const k = findTunable(id); return !k || k.def === v || v < k.min || v > k.max; });
    expect(wrong).toEqual([]);
  });

  it('go on and off as one and leave every other knob alone', () => {
    for (const s of SETS) {
      const mine = { 'casting.concMax': 90 }, n = Object.keys(s.set).length, on = withSet(mine, s, true);
      expect(on).toEqual({ ...mine, ...s.set });
      expect([inSet(mine, s), inSet(on, s)]).toEqual([0, n]);
      expect(withSet(on, s, false)).toEqual(mine);
      // a fight rated with a set on is filed under the trial that is the same, never under one that turns only some of the same knobs
      applyOverrides(on); expect(rulesOn()).toBe(s === NEW_COMBAT ? trialNamed('new-combat-casters') : null); resetTuning(); expect(rulesOn()).toBe(TODAY);
      expect(inSet({ ...on, [Object.keys(s.set)[0]]: 0.123 }, s)).toBe(n - 1);
    }
  });

  it('can be on together, and turning one off leaves the other whole', () => {
    for (const a of SETS) for (const b of SETS) {
      if (a === b) continue;
      const clash = Object.keys(a.set).filter((id) => id in b.set && a.set[id] !== b.set[id]);
      expect(clash).toEqual([]);
      const both = withSet(withSet({ 'casting.concMax': 90 }, a, true), b, true);
      expect(othersOn(both, a)).toContain(b);
      expect(withSet(both, a, false)).toEqual({ 'casting.concMax': 90, ...b.set });
      expect(withSet(withSet(both, a, false), b, false)).toEqual({ 'casting.concMax': 90 });
      // also where a knob of the one that stays was turned further
      const own = Object.keys(b.set).find((id) => !(id in a.set))!, further = { ...both, [own]: findTunable(own)!.max };
      expect(withSet(further, a, false)).toEqual({ 'casting.concMax': 90, ...b.set, [own]: findTunable(own)!.max });
    }
  });
});
