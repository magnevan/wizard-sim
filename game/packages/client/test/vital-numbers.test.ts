import { describe, expect, it } from 'vitest';
import { Gain, shownHp } from '../src/vital-numbers';

describe('the numbers beside the rune keys', () => {
  it('say 1 while any health is left and 0 while you are down', () => { expect([100, 99.2, 0.1, 0, -30].map(shownHp)).toEqual([100, 100, 1, 0, 0]); });

  it('show what a maximum went up by for a few seconds, and nothing for the first one seen', () => {
    const g = new Gain();
    expect(g.step(100, 0)).toBe(false);
    expect(g.step(150, 0.1)).toBe(true); expect(g.by).toBe(50);
    expect(g.step(150, 3)).toBe(true); expect(g.step(150, 2)).toBe(false);
    expect(g.step(100, 0.1)).toBe(false); expect(g.step(100, 0.1)).toBe(false);
  });

  it('take a gain back when the maximum drops, and wait with it while the screen is dark', () => {
    const g = new Gain(); g.step(100, 0);
    expect(g.step(140, 0.1, true)).toBe(true); expect(g.step(140, 60, true)).toBe(true);
    expect(g.step(140, 1)).toBe(true); expect(g.step(100, 0.1)).toBe(false);
    g.forget(); expect(g.step(200, 0.1)).toBe(false);
  });
});
