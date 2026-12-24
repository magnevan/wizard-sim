import { describe, expect, it } from 'vitest';
import type { World } from '@wizard-sim/sim';
import { puddleSheet } from '../src/view3d/fx/wet-ground';

/** As much of a world as the sheet reads: who is seated, and where they stand. */
const party = (at: [number, number][]): World => ({
  seats: { active: [1, 1, 1, 1].map((_, i) => (i < at.length ? 1 : 0)) },
  bodies: { x: at.map((p) => p[0]), y: at.map((p) => p[1]) },
}) as unknown as World;

describe('the puddle sheet', () => {
  it('is not drawn while the floor is dry', () => {
    expect(puddleSheet(party([[0, 0]]), null)).toBeNull();
  });
  it('covers a puddle near the party, snapped out', () => {
    expect(puddleSheet(party([[0, 0]]), { x0: 1.5, z0: -2.5, x1: 5, z1: 3 })).toEqual({ x0: 0, z0: -4, x1: 8, z1: 4 });
  });
  it('reaches 64 to 96 u from the party at most, however much of the map is wet', () => {
    const r = puddleSheet(party([[0, 0], [10, 0]]), { x0: -373, z0: -233, x1: 373, z1: 233 })!;
    expect(r).toEqual({ x0: -64, z0: -64, x1: 96, z1: 64 });
    // and it stays put while the party walks a few steps on
    expect(puddleSheet(party([[9, 5], [19, 5]]), { x0: -373, z0: -233, x1: 373, z1: 233 })).toEqual({ x0: -64, z0: -64, x1: 96, z1: 96 });
  });
  it('is not drawn for a puddle far from everyone', () => {
    expect(puddleSheet(party([[0, 0]]), { x0: 200, z0: 200, x1: 204, z1: 204 })).toBeNull();
  });
});
