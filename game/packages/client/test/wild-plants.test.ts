import { expect, it } from 'vitest';
import type { groundFields } from '../src/world/kit-ground';
import { furrowLines } from '../src/view3d/furrow-line';
import { setPloughed, wildPlantSpots } from '../src/world/wild-plants';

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

it('no tall plant stands just down the screen from a path, where it would hide it', () => {
  const F = land();
  F.dWear = Float32Array.from({ length: F.nx * F.ny }, (_, q) => Math.abs(Math.floor(q / F.nx) / 2 - 20) - 0.8);   // (a path along z = 20)
  const { roots, fans } = wildPlantSpots(F), close = [...Array(roots.length / 3).keys()].filter((i) => roots[i * 3 + 2] > 20 && roots[i * 3 + 2] < 21.9);
  for (const i of close) expect(fans[i * 3 + 1]).toBeLessThanOrEqual(1);
  const all = wildPlantSpots(land()); // (and there are some there without the path)
  expect([...Array(all.roots.length / 3).keys()].some((i) => all.roots[i * 3 + 2] > 21 && all.roots[i * 3 + 2] < 21.9 && all.fans[i * 3 + 1] > 1)).toBe(true);
});

it('small flowers stand along a house\'s wall, not in it and not where feet go', () => {
  const F = land(), wild = wildPlantSpots(F).roots.length;
  F.dBuilt = Float32Array.from({ length: F.nx * F.ny }, (_, q) => { const x = (q % F.nx) / 2, z = Math.floor(q / F.nx) / 2; return Math.hypot(Math.max(0, 20 - x, x - 32), Math.max(0, 8 - z, z - 30)); });
  const { roots, fans } = wildPlantSpots(F), low = fans.slice(wild).filter((_, i) => i % 3 === 1);
  expect(low.length).toBeGreaterThan(5); expect(Math.max(...low)).toBeLessThan(1.7);
  for (let i = wild; i < roots.length; i += 3) { const x = roots[i], z = roots[i + 2]; expect(x > 20.4 && x < 31.6 && z > 8.4 && z < 29.6).toBe(false); expect(x > 17 && x < 35 && z > 5 && z < 33).toBe(true); }
  F.R.fill(1);
  expect(wildPlantSpots(F).roots.length).toBe(0);
});

it('they stand in the same places every time', () => { expect(wildPlantSpots(land())).toEqual(wildPlantSpots(land())); });

it('nothing wild stands where the ox has walked over the land', () => {
  // (the markers count from the room's middle, the plants from its corner)
  const near = (): number => { const { roots } = wildPlantSpots(land()); return [...Array(roots.length / 3).keys()].filter((i) => Math.abs(roots[i * 3 + 2] - 20) < 4).length; };
  expect(near()).toBeGreaterThan(0);
  setPloughed(furrowLines({ w: 100, h: 100, markers: Array.from({ length: 21 }, (_, n) => ({ id: `furrow-${n}`, x: n * 6 - 60, y: -30 })) }));
  expect(near()).toBe(0);
  setPloughed([]);
});
