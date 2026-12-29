import { describe, expect, it } from 'vitest';
import { shoresOf } from '../src/world/kit-river';

/** A river 10 u wide between two lawns, a bridge over it; `on`: does the water run on under it? */
const scene = (on: boolean) => {
  const water = { h: -1, mat: 'water', polys: on ? [[[[10, 0], [20, 0], [20, 12], [20, 20], [20, 30], [10, 30], [10, 20], [10, 12]]]] : [[[[10, 0], [20, 0], [20, 12], [10, 12]]], [[[10, 20], [20, 20], [20, 30], [10, 30]]]] };
  const lawn = [[0, 0, 10, 12], [0, 20, 10, 30], [20, 0, 30, 12], [20, 20, 30, 30]].map(([a, b, c, d]) => [[[a, b], [c, b], [c, d], [a, d]]]);
  return [water, { h: 0, mat: 'meadow', polys: lawn }, { h: 0, mat: 'deck', polys: [[[[8, 12], [22, 12], [22, 20], [8, 20]]]] }];
};
const shores = (on: boolean) => { const floors = scene(on); return floors[0].polys.flatMap((p) => shoresOf(floors, floors[0], p, [30, 30], (m) => m === 'meadow', () => false)).flat(); };

describe('the shore under a bridge', () => {
  it('runs on where the water does, marked so that nothing grows through the planks', () => {
    const all = shores(true);
    expect(all.filter((s) => s.under).map((s) => [s.ax, s.top])).toEqual([[20, 0], [10, 0]]);
    expect(all.every((s) => s.top === 0)).toBe(true);
  });
  it('has no bank where the water stops at the bridge', () => {
    const all = shores(false);
    expect(all.some((s) => s.under)).toBe(false);
    expect(all.filter((s) => s.ay === s.by).every((s) => s.top === null)).toBe(true);
  });
});
