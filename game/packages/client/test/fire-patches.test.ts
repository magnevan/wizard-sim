// Floor fire's patches (view3d/fx/fire-floor.ts): each stands on its own ground.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { patchesOf } from '../src/view3d/fx/fire-floor';

const GW = 200, CELL = 0.5;
/** Burning cells with their middles in the discs [x, z, r], on ground `h`. */
function burning(discs: [number, number, number][], h: (x: number, z: number) => number) {
  const data: number[] = [];
  for (let c = 0; c < GW * GW; c++) {
    const x = ((c % GW) + 0.5) * CELL, z = (Math.floor(c / GW) + 0.5) * CELL;
    if (discs.some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) data.push(c, 1, 0, h(x, z));
  }
  return patchesOf({ burning: { image: { data: new Float32Array(data) } } as unknown as THREE.DataTexture, count: data.length / 4, dims: new THREE.Vector4(0, 0, CELL, 0), gridSize: new THREE.Vector2(GW, GW) });
}

describe('the patches floor fire is drawn in', () => {
  it('two fires at different heights each stand on their own', () => {
    const p = burning([[10, 10, 2], [10, 40, 1]], (_, z) => (z < 25 ? 6.7 : 0));
    expect(p.map((q) => +q.y.toFixed(2))).toEqual([6.7, 0]);
    expect(p[0].z1).toBeLessThan(p[1].z0);
  });
  it('one long fire down a slope is one patch that leans with it', () => {
    const p = burning([[10, 10, 2], [10, 13, 2], [10, 16, 2]], (_, z) => 8 - 0.2 * z);
    expect(p.length).toBe(1);
    expect(p[0].leanZ).toBeCloseTo(-0.2, 3); expect(p[0].leanX).toBeCloseTo(0, 3);
    expect(p[0].y).toBeCloseTo(8 - 0.1 * (p[0].z0 + p[0].z1), 2);
  });
  it('one spilling over an edge stands on the level most of it lies on', () => {
    const [q] = burning([[10, 10, 2]], (x) => (x < 11 ? 5 : 0));
    expect([+q.y.toFixed(2), +q.leanX.toFixed(2)]).toEqual([5, 0]);
  });
  it('no two boxes overlap: a flame in both would be drawn twice', () => {
    const ring = Array.from({ length: 40 }, (_, i): [number, number, number] => [40 + 12 * Math.cos(i / 6.366), 40 + 12 * Math.sin(i / 6.366), 1]);
    expect(burning([...ring, [40, 40, 1]], () => 0).length).toBe(1);
    const rows = burning(Array.from({ length: 12 }, (_, i): [number, number, number] => [10 + 12 * (i % 6), i < 6 ? 20 : 40, 0.8 + 0.1 * i]), () => 0);
    rows.forEach((a, i) => rows.slice(i + 1).forEach((b) => expect(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1).toBe(false)));
  });
  it('more fires than there are volumes still all have one', () => {
    const p = burning(Array.from({ length: 14 }, (_, i): [number, number, number] => [5 + 7 * i, 20, 1]), () => 0);
    expect(p.length).toBeLessThanOrEqual(10);
    expect(Math.max(...p.map((q) => q.x1))).toBeGreaterThan(90); expect(Math.min(...p.map((q) => q.x0))).toBeLessThan(6);
  });
});
