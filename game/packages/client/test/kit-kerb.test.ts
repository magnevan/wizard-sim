/** The kerb round a dark town's houses (world/kit-kerb.ts). */
import { describe, expect, it } from 'vitest';
import { KERB, kerbs } from '../src/world/kit-kerb';

const square = [[0, 0], [10, 0], [10, 8], [0, 8]] as const, L = [[0, 0], [10, 0], [10, 5], [5, 5], [5, 10], [0, 10]] as const;
const off = (x: number, y: number, pl: readonly (readonly number[])[]): number => Math.min(...pl.map((a, i) => { const b = pl[(i + 1) % pl.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); }));
const inside = (x: number, y: number): boolean => x > 0 && x < 10 && y > 0 && y < 8;

describe('a kerb round a house', () => {
  it('goes round it a step out, whichever way its outline runs, with a stone gone here and there', () => {
    for (const pl of [square, [...square].reverse()]) {
      const k = kerbs([pl], undefined, () => true);
      expect(k.length).toBeGreaterThan(20); expect(k.length).toBeLessThan(44 / KERB.long[0]);
      for (const { x, y } of k) { expect(inside(x, y)).toBe(false); expect(Math.abs(off(x, y, pl) - KERB.out)).toBeLessThan(0.2); }
    }
  });
  it('follows an inner corner without coming near the wall', () => { for (const { x, y } of kerbs([L], undefined, () => true)) expect(off(x, y, L)).toBeGreaterThan(KERB.out - 0.2); });
  it('leaves the door open, and ground that is not free', () => {
    const k = kerbs([square], [square[2], square[3]], (x) => x > 0);
    expect(k.some(({ x, y }) => Math.hypot(x - 5, y - 8) < KERB.door)).toBe(false); expect(k.every(({ x }) => x > 0)).toBe(true);
  });
  it('does not run between two parts of one house', () => { expect(kerbs([square, [[10, 0], [16, 0], [16, 8], [10, 8]]], undefined, () => true).some(({ x, y }) => x > 1 && x < 15 && y > 0.5 && y < 7.5)).toBe(false); });
});
