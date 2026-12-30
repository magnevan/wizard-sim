/** The furrow a land of the long furrow is dealt with (old-furrow.ts): how tall its ferns stand by how long ago the ox passed, and that a tall one hides no stretch of it. */
import { describe, expect, it } from 'vitest';
import { covers, oldFern } from '../src/view3d/old-furrow';

describe('the old furrow', () => {
  it('is bare by the bell, to the knee further back, over a head beyond that and tallest at the farm', () => {
    expect(oldFern(0)).toBe(0); expect(oldFern(0.32)).toBeGreaterThan(0.8); expect(oldFern(0.32)).toBeLessThan(1.3); expect(oldFern(0.75)).toBeGreaterThan(3); expect(oldFern(1)).toBeGreaterThan(oldFern(0.75) + 1);
    for (let k = 0; k < 1; k += 0.05) expect(oldFern(k + 0.05)).toBeGreaterThanOrEqual(oldFern(k));
  });
  it('knows a tall one that would hide the road from the camera in the south', () => {
    const road = [[-2, 0], [0, 0], [2, 0]] as const;
    expect(covers(0, 3, 3.8, road)).toBe(true);
    expect(covers(0, -3, 3.8, road)).toBe(false);
    expect(covers(0, 6, 3.8, road)).toBe(false);
    expect(covers(6, 3, 3.8, road)).toBe(false);
  });
});
