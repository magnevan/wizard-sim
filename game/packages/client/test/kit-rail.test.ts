import { describe, expect, it } from 'vitest';
import { inset, joinRuns, postPoints, railRun, simplify, spans, type RailPt, type RailSeg } from '../src/world/kit-rail';

const seg = (a: [number, number], b: [number, number], out: [number, number], z = 0): RailSeg => ({ a, b, z, out });
const finite = (faces: { pts: number[][] }[]) => faces.every((f) => f.pts.every((p) => p.every(Number.isFinite)));

describe('railings as lines (kit-rail.ts)', () => {
  it('joins a straight wall of many edges into one run of one span', () => {
    // edges laid in either direction, out toward -y
    const segs = [seg([0, 0], [2, 0], [0, -1]), seg([4, 0], [2, 0], [0, -1]), seg([4, 0], [6, 0], [0, -1]), seg([8, 0], [6, 0], [0, -1])];
    const runs = joinRuns(segs);
    expect(runs.length).toBe(1);
    expect(runs[0].closed).toBe(false);
    expect(runs[0].pts.length).toBe(5);
    const s = simplify(runs[0].pts.map(([x, y]): RailPt => [x, y, 0]));
    expect(s.pts.length).toBe(2);
    expect(s.from).toEqual([0, 4]);
  });

  it('puts the out side on the right, so an inset moves in from the edge', () => {
    const runs = joinRuns([seg([0, 0], [2, 0], [0, -1]), seg([2, 0], [4, 0], [0, -1])]);
    const pts = inset(runs[0].pts.map(([x, y]): RailPt => [x, y, 0]), 0.15);
    expect(pts.every((p) => p[1] > 0.1)).toBe(true);
  });

  it('closes a loop and stops a run at a junction or a change of height', () => {
    const sq = [seg([0, 0], [2, 0], [0, -1]), seg([2, 0], [2, 2], [1, 0]), seg([2, 2], [0, 2], [0, 1]), seg([0, 2], [0, 0], [-1, 0])];
    const loop = joinRuns(sq);
    expect(loop.length).toBe(1);
    expect(loop[0].closed).toBe(true);
    const stepped = joinRuns([seg([0, 0], [2, 0], [0, -1], 0), seg([2, 0], [4, 0], [0, -1], 1)]);
    expect(stepped.length).toBe(2);
  });

  it('draws a long straight parapet in a handful of faces, with posts only at its ends', () => {
    const pts: RailPt[] = [[0, 0, 0], [30, 0, 0]];
    expect(postPoints(pts)).toEqual([0, 1]);
    const faces = railRun(pts, 'parapet').flat();
    expect(finite(faces)).toBe(true);
    expect(faces.length).toBeLessThan(60);
  });

  it('puts posts at corners and slope breaks but not on straight bends of a curve', () => {
    const bends: RailPt[] = [[0, 0, 0], [2, 0, 0], [2, 2, 0], [4, 2.1, 0]];
    expect(postPoints(bends)).toEqual([0, 1, 2, 3]);
    const curve: RailPt[] = [[0, 0, 0], [2, 0, 0], [4, 0.1, 0], [6, 0.2, 1]];
    expect(postPoints(curve)).toEqual([0, 2, 3]);
  });

  it('closes an end with no post, and leaves borrowed posts to their owner', () => {
    const pts: RailPt[] = [[0, 0, 0], [3, 0, 0]];
    const own = railRun(pts, 'parapet', { posts: [0, 1] }).flat().length;
    const lent = railRun(pts, 'parapet', { posts: [0, 1], borrowed: new Set([1]) }).flat().length;
    const none = railRun(pts, 'parapet', { posts: [] }).flat().length;
    expect(lent).toBeLessThan(own);
    expect(none).toBeLessThan(lent);
  });

  it('stands balusters upright along a sloped balustrade, about one per pitch', () => {
    const run = spans([0, 0, 2], [0, 4.8, 0], 2.4);
    expect(run.length).toBe(3);
    const faces = railRun(run, 'balustrade', { posts: [0, 1, 2] }).flat();
    expect(finite(faces)).toBe(true);
    // a baluster's sides carry their own normals; each is plumb (no z in them)
    const sides = faces.filter((f) => (f as { nor?: number[][] }).nor);
    expect(sides.length).toBeGreaterThan(20 * 6);
    expect(sides.every((f) => (f as { nor: number[][] }).nor.every((n) => n[2] === 0))).toBe(true);
  });

  it('splits a long run into pieces of about the asked length', () => {
    const pts: RailPt[] = Array.from({ length: 11 }, (_, i): RailPt => [i * 2, (i % 2) * 0.5, 0]);
    expect(railRun(pts, 'parapet', { piece: 6 }).length).toBeGreaterThan(2);
  });
});
