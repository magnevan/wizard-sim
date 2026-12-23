import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SLOPE, bankFringe, bankSide, bankStones } from '../src/world/kit-bank';
import { millWheel } from '../src/world/kit-wheel';

const SQUARE = [[0, 0], [8, 0], [8, 8], [0, 8]], low = () => -2, free = () => false;

describe('a low bank', () => {
  it('leans out from the lawn and never in under it, on every side', () => {
    for (const ring of [SQUARE, [...SQUARE].reverse()]) {
      const { pos } = bankSide([ring], 0, -3, low, free);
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
      const { pos, index } = bankSide([ring], 0, -3, low, free), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
      const n = g.getAttribute('normal');
      let out = 0;
      for (let i = 0; i < n.count; i++) if (n.getX(i) * (pos[i * 3] - 4) + n.getZ(i) * (pos[i * 3 + 2] - 4) > 0) out++;
      expect(out / n.count).toBeGreaterThan(0.9);
    }
  });
  it('leaves out an edge with no lower ground beside it, and leans nowhere at a pinned corner', () => {
    const north = (_ax: number, ay: number, _bx: number, by: number) => (ay === 0 && by === 0 ? null : -2);
    const { pos } = bankSide([SQUARE], 0, -3, north, (x, y) => x === 0 && y === 0);
    for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] <= 1e-6) expect(Math.abs(pos[i]) < 1e-6 || pos[i] > 7.9).toBe(true);
  });
  it('has boulders only along lawns, in the water, clear of paving', () => {
    const water = { h: -1.2, mat: 'water', polys: [[[[0, 0], [60, 0], [60, 8], [0, 8]]]] }, lawn = { h: 0, mat: 'lawn', polys: [[[[0, -9], [60, -9], [60, 0], [0, 0]]]] };
    const stones = bankStones([water, lawn], (m) => m === 'lawn');
    expect(stones.length).toBeGreaterThan(5);
    for (const s of stones) { expect(s.y).toBeGreaterThan(0); expect(s.y).toBeLessThan(2); }
    for (const t of bankFringe([water, lawn], (m) => m === 'lawn')) { expect(t.h === 0 ? t.y < 0 : t.y > 0 && t.h > water.h).toBe(true); expect(t.ny).toBeCloseTo(1); }
    expect(bankStones([water, { ...lawn, mat: 'road' }], (m) => m === 'lawn')).toEqual([]);
    expect(bankStones([water, { ...lawn, h: 3 }], (m) => m === 'lawn')).toEqual([]);
  });
});

it("a mill's wheel turns about its axle, its paddles in the water", () => {
  const g = millWheel({ r: 2.35, width: 1, axle: 1.75, back: 3, rpm: 3 }, 1, new THREE.MeshBasicMaterial()), wheel = g.children.find((o) => o.name.startsWith('spin'))!;
  expect(wheel.userData).toEqual({ axis: [0, 0, 1], rpm: 3 });
  expect(new THREE.Box3().setFromObject(wheel).min.y).toBeLessThan(0);
});
