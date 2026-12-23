/** The sim waits out the infusion's picture before anybody can be hurt (WELL.land, stagger), so the two are kept in step here. */
import { expect, it } from 'vitest';
import { WELL } from '@wizard-sim/sim';
import { INF, realOf } from '../src/infusion-beats';

it("the battery's Fire lands in the sim as it does in the picture", () => {
  expect(WELL.stagger).toBe(INF.stagger);
  expect(WELL.land).toBeGreaterThanOrEqual(realOf(INF.land));
  expect(WELL.land).toBeLessThan(realOf(INF.land) + 0.1);
});
