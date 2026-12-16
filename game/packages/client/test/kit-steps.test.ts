import { describe, expect, test } from 'vitest';
import { smoothLine, stairProfile, stepLine, stepRunFaces, STEP } from '../src/lab/kit-steps';
import type { Pt } from '../src/lab/building/model';

const key = (p: number[]) => p.map((v) => Math.round(v * 1e4)).join(',');

describe('steps as runs', () => {
  test('the profile climbs tread by tread from the foot to the upper floor', () => {
    const { prof, n, rise } = stairProfile(0.5);
    expect(n).toBe(3);
    expect(rise).toBeCloseTo(0.5 / 3);
    expect(prof[0]).toEqual([-STEP.back, -STEP.under]);
    expect(prof[prof.length - 1][1]).toBeCloseTo(0.5 + STEP.proud);
    // never higher further out
    for (let j = 2; j + 1 < prof.length; j++) expect(prof[j + 1][1]).toBeGreaterThanOrEqual(prof[j][1] - 1e-9);
  });

  test('a bend is rounded, and the treads meet across every joint (no wedge, no overlap)', () => {
    // a chamfered corner traced in cells: 4 u east, a 1 u diagonal, 4 u south
    const pts: Pt[] = [[0, 0], [2, 0], [4, 0], [5, 1], [5, 3], [5, 5], [4, 6], [2, 6], [1, 7], [1, 9]];
    for (const dir of [pts, [...pts].reverse()]) {
      const faces = stepRunFaces({ pts: dir, closed: false, h: 0.5, low: 0 });
      const tops = faces.filter((f) => f.out[2] > 0.9 * Math.hypot(...f.out) && f.pts.every((p) => p[2] < 0.45));
      expect(tops.length).toBeGreaterThan(6);
      // each tread's top: every inside joint edge (a pair of corners) is shared by exactly two faces of that tread
      const byZ = new Map<number, typeof tops>();
      for (const f of tops) { const z = Math.round(f.pts[0][2] * 1000); byZ.set(z, [...(byZ.get(z) ?? []), f]); }
      const bad: string[] = [];
      for (const [z, fs] of byZ) {
        const edges = new Map<string, number>();
        for (const f of fs) for (let i = 0; i < f.pts.length; i++) { const a = key(f.pts[i]), b = key(f.pts[(i + 1) % f.pts.length]); const k = a < b ? a + '|' + b : b + '|' + a; edges.set(k, (edges.get(k) ?? 0) + 1); }
        // a strip of n quads has n - 1 inner joints, each shared twice
        const shared = [...edges.values()].filter((c) => c === 2).length;
        if (shared !== fs.length - 1) bad.push(`tread at ${z} mm: ${shared} joints shared for ${fs.length} pieces`);
        // and no quad folds over (its corners keep their turn)
        for (const f of fs) {
          const [a, b, c, d] = f.pts, cr = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
          const s = [cr(a, b, c), cr(b, c, d), cr(c, d, a), cr(d, a, b)];
          if (!(s.every((v) => v > -1e-9) || s.every((v) => v < 1e-9))) bad.push(`tread at ${z} mm folds`);
        }
      }
      expect(bad).toEqual([]);
    }
  });

  test('an open run ends in cheeks; a loop has none', () => {
    const open = stepRunFaces({ pts: [[0, 0], [6, 0]], closed: false, h: 0.5, low: 0 });
    const loop = stepRunFaces({ pts: [[0, 0], [6, 0], [6, 6], [0, 6]], closed: true, h: 0.5, low: 0 });
    const lip = (fs: typeof open) => fs.some((f) => f.pts.some((p) => p[2] > 0.5 + STEP.proud + STEP.lip / 2));
    expect(lip(open)).toBe(true);
    expect(lip(loop)).toBe(false);
    expect(open.some((f) => f.concave)).toBe(true);   // the cheeks' sides, the profile's ends closed
  });

  test('a chamfered corner, as edges are traced, rounds into a curve of small turns', () => {
    const r = smoothLine([[0, 0], [2.4, 0], [3, 0.6], [3, 3]], false);
    let worst = 0;
    for (let i = 1; i + 1 < r.length; i++) {
      const a = r[i - 1], b = r[i], c = r[i + 1], d0 = Math.atan2(b[1] - a[1], b[0] - a[0]), d1 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(d1 - d0), Math.cos(d1 - d0))));
    }
    expect(r.length).toBeGreaterThan(6);
    expect(worst).toBeLessThan(Math.PI / 10);
  });

  test('the line never runs in behind a jagged traced edge, so the upper floor never stands out over the steps', () => {
    // a traced edge (u), its lower floor on the left: a straight, two chamfer jogs, a straight
    const traced: Pt[] = [[0, 0], [2, 0], [4, 0], [5, 1], [7, 1], [8, 2], [10, 2], [12, 2]];
    const line = stepLine(traced, false, 0.75).map(([x, y]): Pt => [x / 0.6, y / 0.6]);
    let worst = 0;
    for (const p of line) {
      let best = Infinity, side = 0;
      for (let i = 0; i + 1 < traced.length; i++) {
        const a = traced[i], b = traced[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
        const d = Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
        // (behind: the upper side, the traced line's right as it runs)
        if (d < best) { best = d; side = dx * (p[1] - a[1]) - dy * (p[0] - a[0]) < 0 ? 1 : -1; }
      }
      if (side > 0) worst = Math.max(worst, best);
    }
    expect(worst * 0.6).toBeLessThan(0.06);
  });
});
