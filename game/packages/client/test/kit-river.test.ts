import { describe, expect, it } from 'vitest';
import { setLand } from '../src/world/land-look';
import { currentAt, easeShores, reachAt, riverDress, riverMesh, riverSystem, setCurrent, shoresOf, type RiverFloor } from '../src/world/kit-river';

const lawn = (m: string) => m === 'meadow', size = [80, 80];
/** A river 8 u wide that comes in at the left edge, turns a right angle and leaves at the bottom one. */
const bend: number[][] = [[0, 20], [48, 20], [48, 80], [40, 80], [40, 28], [0, 28]];
const water = (ring: number[][], h = -0.9): RiverFloor => ({ h, mat: 'water', polys: [[ring]] });
const at = (a: Float32Array, x: number, y: number) => a[y * 81 + x];

describe('rivers of open country', () => {
  it('runs along its own bends, at an even pace, and never through its banks', () => {
    const w = riverSystem([water(bend)], size, lawn);
    // which end it leaves by is a draw here (both alike), so the way is read from the first stretch
    const way = Math.sign(at(w.along, 20, 24) - at(w.along, 10, 24));
    expect(way).not.toBe(0);
    expect(Math.sign(at(w.along, 44, 60) - at(w.along, 44, 40))).toBe(way);   // round the corner it goes on, down the other leg
    expect(Math.abs(at(w.along, 10, 24) - at(w.along, 10, 22))).toBeLessThan(0.1);   // across the first leg nothing runs
    expect(at(w.speed, 10, 24)).toBeCloseTo(at(w.speed, 44, 60), 1);
    expect(at(w.speed, 10, 24)).toBeGreaterThan(0.6);
    // the same water passes every cut across it
    const cut = (a: number, b: number) => Math.abs(a - b);
    expect(cut(at(w.across, 10, 20), at(w.across, 10, 28))).toBeCloseTo(cut(at(w.across, 40, 60), at(w.across, 48, 60)), 2);
  });

  it('runs from the high shelf to the low one, and a pool by itself stands still', () => {
    const up: number[][] = [[0, 20], [40, 20], [40, 26], [0, 26]], down: number[][] = [[40, 20], [80, 20], [80, 26], [40, 26]], pool: number[][] = [[20, 50], [36, 50], [36, 66], [20, 66]];
    const w = riverSystem([water(up, 0.6), water(down, -0.9), water(pool)], size, lawn);
    expect(at(w.along, 60, 23)).toBeGreaterThan(at(w.along, 20, 23));
    expect(at(w.speed, 28, 58)).toBe(0);
  });

  it('tells the sound where water runs, where it stands, and that a scene without rivers has none', () => {
    const river = riverSystem([water(bend), water([[60, 50], [76, 50], [76, 66], [60, 66]])], size, lawn);
    setCurrent(river);
    expect(currentAt(10.5, 24.5)).toBeGreaterThan(0.5);
    expect(currentAt(68, 58)).toBe(0);
    expect(currentAt(10, 50)).toBe(0);
    expect(currentAt(-3, 500)).toBe(0);
    setCurrent(null);
    expect(currentAt(10.5, 24.5)).toBe(0);
  });

  it('rounds a shore in every floor that shares it, and leaves the map\'s edge, held points and falls alone', () => {
    const zig: number[][] = [[0, 20], [10, 20], [12, 22], [14, 22], [16, 20], [40, 20], [40, 40], [0, 40]], land: number[][] = [[0, 0], [40, 0], [40, 20], [16, 20], [14, 22], [12, 22], [10, 20], [0, 20]];
    const floors = [water(zig), { h: 0, mat: 'meadow', polys: [[land]] }, water([[40, 20], [60, 20], [60, 40], [40, 40]], -2.4)];
    const [a, b] = easeShores(floors, size, (x, y) => x === 16 && y === 20, lawn), ring = a.polys[0][0], other = b.polys[0][0];
    expect(ring[3]).not.toEqual([14, 22]);
    for (const i of [1, 2, 3]) expect(other).toContainEqual(ring[i]);
    expect(ring[4]).toEqual([16, 20]); expect(ring[0]).toEqual([0, 20]); expect(ring[5]).toEqual([40, 20]);
    expect(floors[0].polys[0][0][3]).toEqual([14, 22]);   // (the scene's own data is left as it was)
  });

  it('leaves a puddle its size, and takes a corner of the map cut off by water', () => {
    const puddle: number[][] = [[20, 20], [21, 19], [22, 20], [21, 21]], corner: number[][] = [[0, 0], [1, 0], [0, 1]], f = [water(puddle), water(corner), { h: 0, mat: 'meadow', polys: [[puddle], [corner]] }];
    const eased = easeShores(f, size, () => false, lawn), w = riverSystem(eased, size, lawn);
    expect(eased[0].polys[0][0]).toEqual(puddle);
    for (const q of [0, 1]) { const shores = shoresOf(eased, eased[q], eased[q].polys[0], size, lawn, () => false); expect(() => riverDress(w, shores, -0.9)).not.toThrow(); expect(riverMesh(w, q, eased[q].polys[0], shores, 0, { value: 0 }).children.length).toBeGreaterThan(0); }
  });

  it('gives a bank to a lawn just over the water only, and leaves the water most of its width', () => {
    const f = water(bend), low: RiverFloor = { h: 0, mat: 'meadow', polys: [[[[0, 0], [48, 0], [48, 20], [0, 20]]]] }, cliff: RiverFloor = { h: 4, mat: 'meadow', polys: [[[[0, 28], [40, 28], [40, 80], [0, 80]]]] };
    low.polys[0][0] = [[0, 0], [48, 0], [48, 20], [0, 20]];
    const shores = shoresOf([f, low, cliff], f, f.polys[0], size, lawn, () => false).flat();
    expect(shores.filter((s) => s.top !== null).map((s) => [s.ay, s.by, s.top])).toEqual([[20, 20, 0]]);
    expect(shores.find((s) => s.top !== null)!.ny).toBe(1);   // out over the water
    expect(shores.some((s) => s.ax === 0 && s.bx === 0)).toBe(false);   // none along the map's edge
    const w = riverSystem([f, low, cliff], size, lawn);
    for (let x = 1; x < 40; x++) expect(reachAt(w, x, 20)).toBeLessThan(4 * 0.5);
  });

  it('grows reeds along its shores and lilies only on still, wide water; on the mountain pass neither', () => {
    const pond: number[][] = [[10, 10], [70, 10], [70, 70], [10, 70]], land: number[][] = [[0, 0], [80, 0], [80, 80], [0, 80]], f = [water(pond), { h: 0, mat: 'meadow', polys: [[land, pond]] }];
    const plants = () => riverDress(riverSystem(f, size, lawn), shoresOf(f, f[0], f[0].polys[0], size, lawn, () => false), -0.9).plants;
    const grown = plants();
    expect(grown.some((p) => p.cell < 4)).toBe(true);
    for (const p of grown) { const out = Math.min(p.x - 10, 70 - p.x, p.y - 10, 70 - p.y); expect(out).toBeGreaterThan(0); expect(out).toBeLessThan(p.cell > 5 ? 7 : 4); }
    setLand('pass');
    try { expect(plants().filter((p) => p.cell !== 5 && p.cell !== 2)).toEqual([]); } finally { setLand(); }
  });
});
