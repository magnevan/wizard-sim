import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BANK_LOW, bankMeshes, bankRuns, bankTufts, outcrops } from '../src/world/kit-meadow-bank';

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
  it('run on from a step down the open sides of its ramp', () => {
    const ramp = { x: 6, y: 20, x2: 14, y2: 20, dx: 0, dy: 1, len: 14, h: HIGH.h, low: HIGH.h - 1.5, open: [0.6, 0.6] };
    const runs = bankRuns([HIGH], [ramp], over(1.5), true, [ramp]);
    expect(runs).toHaveLength(1);
    const side = runs[0].pts.filter((p) => p.h !== undefined), foot = side.filter((p) => p.y > 32);
    expect(foot.some((p) => p.x < 6)).toBe(true); expect(foot.some((p) => p.x > 14)).toBe(true);
    for (const p of side) expect(p.h! - p.drop).toBeCloseTo(HIGH.h - 1.5);
    // (what lies at the foot lies on the ground all the way down)
    const lie: number[] = [], mat = new THREE.MeshBasicMaterial(); bankMeshes(runs, mat, () => 1, mat, (_x, _y, h) => { lie.push(h); return true; });
    for (const h of [...lie, ...bankTufts(runs, () => 1).filter((t) => t.h < HIGH.h - 1.5 + 0.001).map((t) => t.h)]) expect(h).toBeCloseTo(HIGH.h - 1.5);
    expect(runs[0].pts.some((p) => p.y > 19.9 && p.y < 20.05 && p.x > 7.5 && p.x < 12.5)).toBe(false);
  });
  it('run on where one level lies in two floors', () => {
    const half = (x0: number, x1: number) => ({ ...HIGH, polys: [[[[x0, 0], [x1, 0], [x1, 20], [x0, 20]]]] });
    // (a floor between them may show no more than one point of edge)
    const runs = bankRuns([half(0, 9), half(9, 10), half(10, 20)], [], over(1.5));
    expect(runs).toHaveLength(1); expect(runs[0].pts[0]).toEqual(runs[0].pts[runs[0].pts.length - 1]);
  });
  it('have grass hanging well down over the earth, and never to the ground', () => {
    const grass = new THREE.MeshBasicMaterial(), runs = bankRuns([HIGH], [], over(1.5)), U = 1 / 0.6;
    const low = (hung: Parameters<typeof bankMeshes>[5]) => { let y = Infinity; for (const m of bankMeshes(runs, grass, () => 1, new THREE.MeshBasicMaterial(), undefined, hung)) if (m.material === grass) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) if (p.getY(i) > (HIGH.h - 1.5 + 0.2) * U) y = Math.min(y, p.getY(i)); } return HIGH.h * U - y; };
    expect(low(true)).toBeGreaterThan(1.5 * U * 0.45); expect(low(true)).toBeLessThan(1.5 * U * 0.8);
    expect(low(false)).toBeLessThan(1.5 * U * 0.3);
    expect(low((x) => x > 100)).toBeCloseTo(low(false));   // (none where the ground's map isn't green)
  });
  it('stay low within a body\'s breadth of the edge, and face up', () => {
    const earth = new THREE.MeshBasicMaterial(), all = bankMeshes(bankRuns([HIGH], [], over(1.5)), new THREE.MeshBasicMaterial(), () => 1, earth);
    expect(all.every((m) => m.userData.noFade)).toBe(true); expect(all.some((m) => m.material === earth)).toBe(true);
    for (const m of all) m.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(10, 10, 20.5), new THREE.Vector3(0, -1, 0)), hit = ray.intersectObjects(all)[0];
    expect(hit.point.y).toBeGreaterThan(0); expect(hit.point.y).toBeLessThan(0.8);
    expect(BANK_LOW.drop[1]).toBeLessThanOrEqual(2);   // (from there on compile.py lays a cliff: CLIFF_MIN)
  });
  it('on the pass, have beds of rock close along them, clear of a loose end, the same every time', () => {
    const way = [0.93, -0.37] as const, ledges = (ramps: Parameters<typeof bankRuns>[1]) => outcrops(bankRuns([HIGH], ramps, over(1.5)), way).flatMap((c) => c.ledge);
    const all = ledges([]);
    expect(all.length).toBeGreaterThan(5);
    for (const s of all) { const out = Math.max(-s.x, s.x - 20, -s.y, s.y - 20); expect(out).toBeGreaterThan(-1); expect(out).toBeLessThan(2); }
    expect(ledges([])).toEqual(all);
    // (a ramp's way up stays open)
    const beside = ledges([{ x: 6, y: 20, x2: 14, y2: 20, dx: 0, dy: 1, len: 14 }]);
    expect(beside.length).toBeGreaterThan(3);
    expect(beside.some((s) => s.y > 19 && s.x > 4 && s.x < 16)).toBe(false);
  });
});
