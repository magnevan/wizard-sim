import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BANK_LOW, bankMeshes, bankRuns, outcrops, scarpMeshes } from '../src/world/kit-meadow-bank';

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
  it('run on where one level lies in two floors', () => {
    const half = (x0: number, x1: number) => ({ ...HIGH, polys: [[[[x0, 0], [x1, 0], [x1, 20], [x0, 20]]]] });
    // (a floor between them may show no more than one point of edge)
    const runs = bankRuns([half(0, 9), half(9, 10), half(10, 20)], [], over(1.5));
    expect(runs).toHaveLength(1); expect(runs[0].pts[0]).toEqual(runs[0].pts[runs[0].pts.length - 1]);
  });
  it('stay low within a body\'s breadth of the edge, and face up', () => {
    const earth = new THREE.MeshBasicMaterial(), all = bankMeshes(bankRuns([HIGH], [], over(1.5)), new THREE.MeshBasicMaterial(), () => 1, earth);
    expect(all.every((m) => m.userData.noFade)).toBe(true); expect(all.some((m) => m.material === earth)).toBe(true);
    for (const m of all) m.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(10, 10, 20.5), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObjects(all)[0];
    expect(hit.point.y).toBeGreaterThan(0); expect(hit.point.y).toBeLessThan(0.8);
    expect(BANK_LOW.drop[1]).toBeLessThanOrEqual(2);   // (from there on compile.py lays a cliff: CLIFF_MIN)
  });
  it('on the pass, roll over whole, facing up enough to be drawn as ground, and have rock along them and nowhere else', () => {
    const runs = bankRuns([HIGH], [], over(1.5)), [roll] = scarpMeshes(runs, new THREE.MeshBasicMaterial(), () => 0.5, true), nor = roll.geometry.getAttribute('normal');
    // (steeper than this, the ground's material turns to plain grass)
    for (let i = 0; i < nor.count; i++) expect(nor.getY(i)).toBeGreaterThan(0.7);
    const crops = outcrops(runs, [0.93, -0.37]), all = crops.flatMap((c) => [...c.ledge, ...c.broken]);
    expect(crops.flatMap((c) => c.ledge).length).toBeGreaterThan(5);
    for (const s of all) { const out = Math.max(-s.x, s.x - 20, -s.y, s.y - 20); expect(out).toBeGreaterThan(-1.5); expect(out).toBeLessThan(4); }
    expect(outcrops(runs, [0.93, -0.37])).toEqual(crops);
  });
});
