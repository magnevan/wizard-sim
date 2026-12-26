import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BANK_LOW, bankMeshes, bankRuns } from '../src/world/kit-meadow-bank';

/** A meadow 20 u across, 1.5 m over the one round it. */
const HIGH = { h: 1.5, mat: 'meadow', polys: [[[[0, 0], [20, 0], [20, 20], [0, 20]]]] };
const over = (drop: number) => (x: number, y: number) => (x > 0 && y > 0 && x < 20 && y < 20 ? 1.5 : 1.5 - drop);

describe('the grassy banks along a country scene\'s low steps', () => {
  it('run all round a low shelf, whichever way its ring runs', () => {
    for (const ring of [HIGH.polys[0][0], [...HIGH.polys[0][0]].reverse()]) {
      const runs = bankRuns([{ ...HIGH, polys: [[ring]] }], [], over(1.5));
      expect(runs).toHaveLength(1);
      for (const p of runs[0].pts) { expect(p.drop).toBeCloseTo(1.5); expect((p.x - 10) * p.ox + (p.y - 10) * p.oy).toBeGreaterThan(0); }
    }
  });
  it('leave out a cliff, level ground and a ramp\'s head', () => {
    expect(bankRuns([HIGH], [], over(3))).toHaveLength(0);
    expect(bankRuns([HIGH], [], over(0))).toHaveLength(0);
    const [run, ...more] = bankRuns([HIGH], [{ x: 6, y: 20, x2: 14, y2: 20, dx: 0, dy: 1, len: 14 }], over(1.5));
    expect(more).toHaveLength(0);
    expect(run.pts.some((p) => p.y > 19.9 && p.x > 7.5 && p.x < 12.5)).toBe(false);
  });
  it('stay low within a body\'s breadth of the edge, and face up', () => {
    const [m] = bankMeshes(bankRuns([HIGH], [], over(1.5)), new THREE.MeshBasicMaterial(), () => 1);
    m.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(10, 10, 20.5), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObject(m)[0];
    expect(hit.point.y).toBeGreaterThan(0); expect(hit.point.y).toBeLessThan(0.8);
    expect(BANK_LOW.drop[1]).toBeLessThanOrEqual(2);   // (from there on compile.py lays a cliff: CLIFF_MIN)
  });
});
