import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NOISE_TEX } from '../src/view3d/fx/glsl';
import { SIZE, noiseCube } from '../src/view3d/fx/noise-tex';

/** glsl.ts fxPcg, in whole numbers. */
const pcg = (v: bigint): bigint => {
  const M = 0xffffffffn, s = (v * 747796405n + 2891336453n) & M, w = (((s >> ((s >> 28n) + 4n)) ^ s) * 277803737n) & M;
  return (w >> 22n) ^ w;
};

describe('the flames\' noise texture', () => {
  it('holds the hash the shaders used to work out', () => {
    const d = noiseCube();
    expect(d.length).toBe(SIZE ** 3);
    for (const [x, y, z] of [[0, 0, 0], [1, 2, 3], [63, 0, 5], [17, 63, 63]]) {
      const h = pcg(BigInt(x + 32768) ^ pcg(BigInt(y + 32768) ^ pcg(BigInt(z + 32768))));
      expect(d[x + SIZE * (y + SIZE * z)]).toBe(Number(h >> 24n));
    }
  });

  it('is the noise of the bed under the flames too, which cools and glows by the same fields', () => {
    const src = readFileSync(fileURLToPath(new URL('../src/view3d/fx/fire-floor.ts', import.meta.url)), 'utf8');
    expect(src).toMatch(/look: BED, noise: NOISE_TEX, uniforms: \{[^}]*NOISE_U/);
    expect(src).not.toMatch(/\bNOISE\b/);
  });

  it('is read at the size it has', () => { expect(NOISE_TEX).toContain(`/ ${SIZE}.0`); });
});
