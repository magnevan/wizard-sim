// A knot answers every blow (view3d/vine-knots.ts, world/overgrowth.ts knotVines).
import { describe, expect, it } from 'vitest';
import { createWorld, lineKnots, NO_INPUT, roadGroups, roadKnots, step, wellKnots } from '@wizard-sim/sim';
import { Bitten } from '../src/view3d/vine-knots';
import { OVER_MAX } from '../src/world/foliage';
import { knotVines, thicketVines } from '../src/world/overgrowth';

/** How much of a vine stands at a level, as OVER_STAND has it for a lag below 0. */
const stands = (lag: number, level: number) => { const t = Math.min(1, Math.max(0, (level + lag + 0.25) / 0.25)); return t * t * (3 - 2 * t); };

describe('a vine knot', () => {
  it('loses one whole loop at each of three blows', () => {
    const loops = knotVines([0, 0, 0], 5, 1, 0.85).map((v) => v.lag);
    expect(loops).toHaveLength(3);
    [1, 2 / 3, 1 / 3, 0].forEach((level, cut) => expect(loops.map((lag) => Math.round(stands(lag, level) * 100) / 100)).toEqual([0, 1, 2].map((k) => (k < cut ? 0 : 1))));
  });

  it('is the only thing that grows with a knot\'s look, in a group of its own', () => {
    expect(knotVines([0, 0, 0], 5, 1, 0.85).every((v) => v.live && v.group === 5)).toBe(true);
    const clump = thicketVines([[0, 0, 0], [1, 0, 0]], 1, 0.5, [[[0, 0, -2], [0, 0, 0]]], 0.3, undefined, [3, 4]);
    expect(clump.filter((v) => v.live).map((v) => v.group)).toEqual([3, 3, 4, 4]);
    expect(clump.filter((v) => !v.live)).toHaveLength(1);
  });

  it('says it was bitten once a blow, and nothing when it is new or grows back', () => {
    const b = new Bitten();
    expect([1, 1, 2 / 3, 2 / 3, 1, 1 / 3].map((left) => b.by('a', left))).toEqual([false, false, true, false, false, true]);
    b.reset();
    expect(b.by('a', 0)).toBe(false);
  });

  it('has room for every knot of the opening among the overgrowth groups', () => {
    const w = createWorld(1, 1, { room: 'opening' });
    step(w, [NO_INPUT]);
    const thorns = roadGroups(w.def).map((g, k) => (g.id === 'straw' ? 0 : roadKnots(w, k).length + 1)).reduce((a, n) => a + n, 0);
    // the well and its five lines, the road's loose runners
    expect(thorns + wellKnots(w).length + lineKnots(w).length + 6 + 1).toBeLessThanOrEqual(OVER_MAX);
  });
});
