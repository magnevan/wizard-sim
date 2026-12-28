import { describe, expect, it } from 'vitest';
import { TURF_STONES, turfStones } from '../src/world/turf-stones';

// a worn road 10 cells wide down the middle of a meadow, and a house at its side
const nx = 200, ny = 400, col = (q: number): number => q % nx, row = (q: number): number => Math.floor(q / nx);
const worn = (q: number): boolean => col(q) >= 95 && col(q) < 105, house = (q: number): boolean => col(q) >= 105 && row(q) < 100;
const lay = () => turfStones({ nx, ny, cell: 0.5, turf: (q) => !worn(q) && !house(q), worn, free: (q) => !house(q) });

describe('stones along the turf', () => {
  it('lie at its edge in clumps, white first and some of them flint', () => {
    const all = lay();
    expect(all.length).toBeGreaterThan(20); expect(all.length).toBeLessThan(200);
    for (const { x, r } of all) { expect(Math.min(Math.abs(x - 47.5), Math.abs(x - 52.5))).toBeLessThan(2.2); expect(r).toBeLessThanOrEqual(TURF_STONES.half[1]); }
    const dark = all.filter((s) => s.flint).length; expect(dark).toBeGreaterThan(0); expect(dark).toBeLessThan(all.length / 2);
  });
  it('lie the same each time, and none where nothing may lie', () => { const all = lay(); expect(all).toEqual(lay()); expect(all.some((s) => s.y < 50 && s.x + s.r > 52.5)).toBe(false); });
  it('lie nowhere without a worn way', () => { expect(turfStones({ nx, ny, cell: 0.5, turf: () => true, worn: () => false, free: () => true })).toEqual([]); });
});
