/** The lighthouse's lightning (view3d/harbor-rock.ts): when it falls, and that it never comes down where wizards fight or wait. */
import { describe, expect, it } from 'vitest';
import { BAY, inBox, thinFrom } from '@wizard-sim/sim';
import { STRUCK, bolt } from '../src/view3d/harbor-rock';

describe('the lighthouse\'s bolts', () => {
  it('come down well clear of the bay\'s ice, the quay and the rock\'s dry top', () => {
    for (const [x, y] of STRUCK) {
      const near = Array.from({ length: 9 }, (_, i) => x - 4 + i).some((ex) => y - thinFrom(ex) < 5);
      expect(near, `${x},${y} by the ice`).toBe(false);
      expect(BAY.land.some(([x0, y0, x1, y1]) => inBox([x0 - 3, y0 - 3, x1 + 3, y1 + 3], x, y)), `${x},${y} by the quay`).toBe(false);
      expect(inBox(BAY.top, x, y) && y < 60, `${x},${y} on the dry top`).toBe(false);
    }
  });
  it('fall one after another, from the clock alone', () => {
    for (let n = 1; n < 200; n++) { expect(bolt(n).at).toBeGreaterThan(bolt(n - 1).at); expect(STRUCK[bolt(n).spot]).toBeDefined(); }
    expect(bolt(57)).toEqual(bolt(57));
  });
});
