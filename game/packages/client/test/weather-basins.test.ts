import { DataUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { basins } from '../src/view3d/fx/weather';

const N = 20;
/** How much water gathers in each cell of the ground `h` (u, by cell). */
const gathers = (h: (i: number, j: number) => number): ((i: number, j: number) => number) => {
  const out = new Uint16Array(N * N * 2);
  basins(Float32Array.from({ length: N * N }, (_, k) => h(k % N, Math.floor(k / N))), out, N, 1.7);
  return (i, j) => DataUtils.fromHalfFloat(out[(j * N + i) * 2 + 1]);
};

describe('where rain gathers', () => {
  it('in a hollow more than on the flat, and not on the rise beside it', () => {
    const g = gathers((i, j) => -0.4 * Math.exp(-((i - 6) ** 2 + (j - 6) ** 2) / 6) + 0.4 * Math.exp(-((i - 13) ** 2 + (j - 13) ** 2) / 6));
    expect(g(6, 6)).toBeGreaterThan(g(17, 3) + 0.2); expect(g(13, 13)).toBeLessThan(g(17, 3) - 0.2);
  });
  it('not on a hillside', () => { expect(gathers((i) => i * 0.8)(10, 10)).toBeLessThan(-1); });
});
