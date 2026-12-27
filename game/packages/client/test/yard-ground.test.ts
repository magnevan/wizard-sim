/** The marks people leave on the ground where they live (world/yard-ground.ts). */
import { describe, expect, it } from 'vitest';
import { wallFlowers, yardMarks } from '../src/world/yard-ground';

const g = { nx: 40, ny: 40, x0: 0, y0: 0, cell: 0.5 }, still = (): number => 0.6;
const thing = (p: string, x: number, y: number) => ({ p, x, y, r: 0.5, sd: (a: number, b: number) => Math.hypot(a - x, b - y) - 0.5 });
const at = (m: Float32Array, x: number, y: number): number => m[Math.floor(y * 2) * g.nx + Math.floor(x * 2)];

describe('a yard\'s ground', () => {
  it('is wet at a well, ashen at a fire, strewn under a dummy, and nothing goes far', () => {
    const m = yardMarks([thing('dress.draw-well', 5, 5), thing('dress.cauldron', 14, 5), thing('dress.training-dummy', 5, 14), thing('dress.barrel', 14, 14)], g, still);
    expect(at(m.wet, 6, 5)).toBeGreaterThan(0.5); expect(at(m.wet, 10, 5)).toBe(0);
    expect(at(m.ash, 14.8, 5)).toBeGreaterThan(0.5); expect(at(m.ash, 6, 5)).toBe(0);
    expect(at(m.straw, 5.8, 14)).toBeGreaterThan(0.3);
    for (const k of [m.wet, m.ash, m.straw]) expect(at(k, 14.8, 14)).toBe(0);
  });
  it('has flowers along a wall, but not where feet go', () => {
    const FL = new Float32Array(1600), FI = new Uint8Array(1600), worn = new Uint8Array(1600), used: string[] = ['pink'];
    for (let q = 0; q < 1600; q++) if (q % 40 < 20) worn[q] = 255;
    wallFlowers({ ...g, worn, blocks: [[[5, 8], [15, 8], [15, 12], [5, 12]]], FL, FI, used }, still);
    expect(at(FL, 13, 12.3)).toBeGreaterThan(0.3); expect(at(FL, 7, 12.3)).toBe(0); expect(at(FL, 13, 18)).toBe(0);
    expect(used).toEqual(['pink', 'white', 'yellow', 'lavender']);
  });
});
