import { expect, it } from 'vitest';
import type { groundFields } from '../src/world/kit-ground';
import { wildPlantSpots } from '../src/world/wild-plants';

type Fields = NonNullable<ReturnType<typeof groundFields>>;
/** A lawn 100 u square, 3 m up, its east half under trees, with a road through it (z 40 to 60) and a step 0.5 m down at z 90. */
function land(): Fields {
  const nx = 200, ny = 200, n = nx * ny, at = (f: (x: number, z: number) => number) => Float32Array.from({ length: n }, (_, q) => f((q % nx) / 2, Math.floor(q / nx) / 2));
  const road = (z: number) => Math.max(0, 40 - z, z - 60);
  return { nx, ny, x0: 0, y0: 0, lawn: at((_, z) => +(road(z) > 0)), walled: at(() => 0), soil: at(() => 0), dHard: at((_, z) => road(z)), dWear: at(() => 99), R: at(() => 0),
    houses: at((x, z) => +(x > 20 && x < 32 && z > 8 && z < 30)), top: at((_, z) => (z < 90 ? 3 : 2.5)), canopy: at((x) => (x > 50 ? 0.8 : 0)) } as unknown as Fields;
}

it('wild plants stand on the lawn, at its height, off the road and off a step', () => {
  const { roots, fans } = wildPlantSpots(land()), n = roots.length / 3;
  expect(n).toBeGreaterThan(40);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = roots.slice(i * 3), cell = fans[i * 3 + 2] < 0 ? -fans[i * 3 + 2] - 1 : fans[i * 3 + 2], row = cell % 8;
    expect(y).toBeCloseTo(z < 90 ? 5 : 2.5 / 0.6, 3);   // (u: the map's heights are metres)
    expect(z < 39 || z > 61).toBe(true);
    expect(x > 19 && x < 33 && z > 7 && z < 31).toBe(false);   // (nor in the house or against it)
    expect(Math.abs(z - 90)).toBeGreaterThan(0.9);
    if (Math.abs(x - 50) > 0.6) expect(row >= 4).toBe(x > 50);   // (the sheet's right half is the wood's)
  }
});

it('they stand in the same places every time', () => { expect(wildPlantSpots(land())).toEqual(wildPlantSpots(land())); });
