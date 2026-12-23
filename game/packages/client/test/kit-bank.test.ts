import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SLOPE, bankSide, bankStones } from '../src/world/kit-bank';
import { millWheel } from '../src/world/kit-wheel';

const SQUARE = [[0, 0], [8, 0], [8, 8], [0, 8]], no = () => false;

describe('a low bank', () => {
  it('leans out from the lawn and never in under it, on every side', () => {
    for (const ring of [SQUARE, [...SQUARE].reverse()]) {
      const { pos } = bankSide([ring], 0, -2, no, no);
      let far = 0;
      for (let i = 0; i < pos.length; i += 3) {
        const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], inside = Math.min(x, 8 - x, z, 8 - z);
        expect(inside).toBeLessThan(1e-6);
        if (y === 0) expect(inside).toBeCloseTo(0);
        far = Math.max(far, -inside);
      }
      expect(far).toBeGreaterThan(SLOPE.out * 0.8); expect(far).toBeLessThan(SLOPE.out + SLOPE.rough);
    }
  });
  it('faces out, whichever way its outline runs', () => {
    for (const ring of [SQUARE, [...SQUARE].reverse()]) {
      const { pos, index } = bankSide([ring], 0, -2, no, no), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
      const n = g.getAttribute('normal');
      let out = 0;
      for (let i = 0; i < n.count; i++) if (n.getX(i) * (pos[i * 3] - 4) + n.getZ(i) * (pos[i * 3 + 2] - 4) > 0) out++;
      expect(out / n.count).toBeGreaterThan(0.95);
    }
  });
  it('stays upright behind a wall, and leaves out an edge that is drawn otherwise', () => {
    const north = (_ax: number, ay: number, _bx: number, by: number) => ay === 0 && by === 0;
    const { pos } = bankSide([SQUARE], 0, -2, no, north);
    for (let i = 0; i < pos.length; i += 3) if (pos[i] > 0.01 && pos[i] < 7.99) expect(pos[i + 2]).toBeGreaterThan(-1e-6);
    expect(bankSide([SQUARE], 0, -2, north, no).index.length).toBeLessThan(bankSide([SQUARE], 0, -2, no, no).index.length);
  });
  it('has boulders only along lawns, in the water, clear of paving', () => {
    const water = { h: -1.2, mat: 'water', polys: [[[[0, 0], [60, 0], [60, 8], [0, 8]]]] }, lawn = { h: 0, mat: 'lawn', polys: [[[[0, -9], [60, -9], [60, 0], [0, 0]]]] };
    const stones = bankStones([water, lawn], (m) => m === 'lawn');
    expect(stones.length).toBeGreaterThan(5);
    for (const s of stones) { expect(s.y).toBeGreaterThan(0); expect(s.y).toBeLessThan(2); }
    expect(bankStones([water, { ...lawn, mat: 'road' }], (m) => m === 'lawn')).toEqual([]);
  });
});

it("a mill's wheel turns about its axle, its paddles in the water", () => {
  const g = millWheel({ r: 2.35, width: 1, axle: 1.75, back: 3, rpm: 3 }, 1, new THREE.MeshBasicMaterial()), wheel = g.children.find((o) => o.name.startsWith('spin'))!;
  expect(wheel.userData).toEqual({ axis: [0, 0, 1], rpm: 3 });
  expect(new THREE.Box3().setFromObject(wheel).min.y).toBeLessThan(0);
});
