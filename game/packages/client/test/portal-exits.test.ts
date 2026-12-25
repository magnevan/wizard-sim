import { describe, expect, it } from 'vitest';
import { RIFT, type World } from '@wizard-sim/sim';
import { riftAt } from '../src/view3d/enemy-magic';

/** Two portals 30 u apart, and nothing at the other places for one. */
const two = (from: number): World => ({ magic: { x: [0, 30, 0, 0], y: [0, 0, 0, 0], st: [RIFT.open, RIFT.open, RIFT.none, RIFT.none], from: [from] } }) as unknown as World;

describe('who comes out of which portal', () => {
  it('goes by where he comes out, whichever portal counts him as its own', () => {
    for (const from of [0, 1, 2]) expect(riftAt(two(from), 29.5, 0.4)).toBe(1);
  });
  it('is no portal where there is none', () => {
    const w = two(0); w.magic!.st.fill(RIFT.none);
    expect(riftAt(w, 0, 0)).toBe(-1);
  });
});
