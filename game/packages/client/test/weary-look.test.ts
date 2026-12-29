import { describe, expect, it } from 'vitest';
import { TIRED, type World } from '@wizard-sim/sim';
import { WearyLook } from '../src/view3d/weary-look';

const at = (k: number | null) => ({ tired: k === null ? null : { k: new Float64Array([k]) } }) as unknown as World;

describe('the tired edges', () => {
  it('are there at once on the first frame, then creep to the next stretch', () => {
    const l = new WearyLook();
    expect(l.update(at(TIRED.from), 0, 1000)).toBe(1);
    const next = l.update(at(TIRED.exhausted), 0, 1100);
    expect(next).toBeGreaterThan(1); expect(next).toBeLessThan(1.1);
    expect(l.update(at(TIRED.exhausted), 0, 9000)).toBe(2);
    expect(l.update(at(0), 0, 9100)).toBeGreaterThan(1.9);
    expect(l.update(at(0), 0, 20000)).toBe(0);
  });
  it('are nowhere but on the roads', () => {
    const l = new WearyLook();
    l.update(at(1), 0, 0);
    expect(l.update(at(null), 0, 10)).toBe(0);
  });
});
