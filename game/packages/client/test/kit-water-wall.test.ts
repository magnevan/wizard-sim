import { expect, it } from 'vitest';
import { cliffStretches } from '../src/world/kit-cliff';
import { WATER_WALL, waterWalls } from '../src/world/kit-water-wall';

const water = { mat: 'water', h: -1, polys: [[[[0, 0], [2, 0], [4, 0], [4, 2], [4, 4], [0, 4]]]] };
const ground = (h: number, ring: number[][]) => ({ mat: 'meadow', h, polys: [[ring]] });
const none = () => false;

it('walls in water that stands high over the ground beside it, one face for each height of ground, the ground on its right', () => {
  const walls = waterWalls([water, ground(-4, [[4, 0], [6, 0], [6, 2], [4, 2]]), ground(-7, [[4, 2], [6, 2], [6, 4], [4, 4]])], none);
  expect(walls.map(({ low, h }) => [low, h]).sort()).toEqual([[-4, -1 + WATER_WALL.rim], [-7, -1 + WATER_WALL.rim]].sort());
  for (const { pts } of walls) {
    const [[ax, ay], [bx, by]] = pts;
    expect((ax + bx) / 2 - (by - ay)).toBeGreaterThan(4);   // (the drop's side of a line is (-dy, dx), as a cliff face has it)
  }
});

it('takes a run of edges round the ring\'s seam as one, whichever way the ring goes', () => {
  const low = ground(-5, [[0, 0], [0, 4], [-3, 4], [-3, 0]]), top = ground(-5, [[0, 0], [2, 0], [2, -3], [0, -3]]);
  for (const ring of [water.polys[0][0], [...water.polys[0][0]].reverse()]) {
    const walls = waterWalls([{ ...water, polys: [[ring]] }, low, top], none);
    expect(walls).toHaveLength(1);
    expect(walls[0].pts).toHaveLength(3);
  }
});

it('leaves alone a low bank, an edge with something built on it, lower water (that is a fall), and ground above', () => {
  const beside = [[4, 0], [6, 0], [6, 2], [4, 2]];
  expect(waterWalls([water, ground(-2.5, beside)], none)).toEqual([]);
  expect(waterWalls([water, ground(-5, beside)], () => true)).toEqual([]);
  expect(waterWalls([water, { mat: 'water', h: -5, polys: [[beside]] }], none)).toEqual([]);
  expect(waterWalls([water, ground(0, beside)], none)).toEqual([]);
});

it('walls in water all round a hole of low ground, in two faces that can both be laid', () => {
  const hole = [[1, 1], [1, 2], [2, 2], [2, 1]];
  const walls = waterWalls([{ ...water, polys: [[water.polys[0][0], hole]] }, ground(-5, hole)], none);
  expect(walls).toHaveLength(2);
  expect(walls[0].pts.at(-1)).toEqual(walls[1].pts[0]);
  expect(walls[1].pts.at(-1)).toEqual(walls[0].pts[0]);
  for (const { pts } of walls) {
    expect(cliffStretches(pts, true).length).toBeGreaterThan(0);
    const [[ax, ay], [bx, by]] = pts, x = (ax + bx) / 2 - (by - ay) / 2, y = (ay + by) / 2 + (bx - ax) / 2;
    expect(x > 1 && x < 2 && y > 1 && y < 2).toBe(true);
  }
});
