import { describe, expect, it } from 'vitest';
import { findTunable } from '@wizard-sim/sim';
import { SETS, inSet, withSet } from '../src/tune/sets';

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
      expect(inSet({ ...on, [Object.keys(s.set)[0]]: 0.123 }, s)).toBe(n - 1);
    }
  });
});
