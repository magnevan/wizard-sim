import { describe, expect, it } from 'vitest';
import { coursesOf, isPlinth } from '../src/world/building/trim';
import { MASON, runFaces, runVolume, wallRuns, type WallEnd, type WallSeg } from '../src/world/kit-masonry';

// The retaining walls (kit-masonry.ts): plain sections joined into runs, each built as one wall of the building system.
// A wall along y = 10 from x 0 to 6 (u), turning down to y = 16 at x 6; the lower floor on its left (+y, then -x).
const seg = (x: number, y: number, x2: number, y2: number, h = 6, low = 0): WallSeg => ({ x, y, x2, y2, h, low });
const L = [seg(0, 10, 2, 10), seg(2, 10, 4, 10), seg(4, 10, 6, 10), seg(6, 10, 6, 12), seg(6, 12, 6, 14), seg(6, 14, 6, 16)];

describe('masonry walls (kit-masonry.ts)', () => {
  it('joins sections of one drop end to end into one run, in any order', () => {
    const runs = wallRuns([...L].reverse());
    expect(runs).toHaveLength(1);
    expect(runs[0].pts).toEqual([[0, 10], [2, 10], [4, 10], [6, 10], [6, 12], [6, 14], [6, 16]]);
    expect(runs[0].closed).toBe(false);
  });
  it('keeps walls of another drop apart', () => {
    expect(wallRuns([...L, seg(10, 0, 12, 0, 3, 0)])).toHaveLength(2);
  });
  it('closes a loop round an island', () => {
    const sq = [seg(0, 0, 0, 4), seg(0, 4, 4, 4), seg(4, 4, 4, 0), seg(4, 0, 0, 0)];
    expect(wallRuns(sq).map((r) => r.closed)).toEqual([true]);
  });
  it('builds a run as a face, plinth, cornice and buttresses, its face toward the lower floor', () => {
    const f = runFaces(wallRuns(L)[0])!;
    expect(f.trim.length).toBeGreaterThan(20);
    // the face of the first stretch (along y = 6 m, standing MASON.front out from it) looks toward +y, the lower floor
    const front = f.wall.filter((w) => w.pts.every((p) => Math.abs(p[1] - 6 - MASON.front) < 1e-6));
    expect(front.length).toBeGreaterThanOrEqual(1);
    expect(front.every((w) => w.out[1] > 0.9)).toBe(true);
    expect([...f.wall, ...f.trim].every((x) => x.pts.flat().every(Number.isFinite))).toBe(true);
  });
  it("cuts an open end given a line to end on (a ramp head's) on that line, held MASON.endClear back off it", () => {
    // a straight wall along y = 10 from x 0 to 6 u (0 to 3.6 m), ending at x 6 on a line at 45 degrees to it
    const r = { pts: [[0, 10], [6, 10]] as [number, number][], closed: false, h: 3, low: 0 };
    const end: WallEnd = { way: [Math.SQRT1_2, Math.SQRT1_2], back: [-Math.SQRT1_2, Math.SQRT1_2] };
    // how far each corner stands past the line (metres, along its normal away from the wall)
    const past = (f: ReturnType<typeof runFaces>) => Math.max(...[...f!.wall, ...f!.trim, ...f!.plinth].flatMap((w) => w.pts.map((p) => ((p[0] - 3.6) - (p[1] - 6)) * Math.SQRT1_2)));
    expect(past(runFaces(r))).toBeGreaterThan(0.1);   // square, its back corner crosses the line
    const cut = past(runFaces(r, false, [null, end]));
    expect(cut).toBeLessThanOrEqual(-MASON.endClear + 0.05);   // (less the courses' small wrap round the end)
  });
  it('stands no buttress on a low wall', () => {
    const low = runFaces(wallRuns(L.map((s) => ({ ...s, h: 0.8 })))[0])!, tall = runFaces(wallRuns(L)[0])!;
    expect(low.trim.length).toBeLessThan(tall.trim.length);
  });
});

describe('masonry plinth', () => {
  it("stands on the lower floor in the buildings' plinth stone, with no default plinth buried under it", () => {
    const f = runFaces(wallRuns(L)[0])!;
    expect(f.plinth.length).toBeGreaterThan(0);
    // from the lower floor (0) up its profile, never into the footing
    const z = f.plinth.flatMap((x) => x.pts.map((p) => p[2]));
    expect(Math.min(...z)).toBeGreaterThan(-1e-6);
    expect(f.plinth.every((x) => x.alt)).toBe(true);
    const r = wallRuns(L)[0], made = runVolume(r.pts, r.closed, r.h - r.low)!;
    expect(coursesOf(made.v, made.doc).filter(isPlinth)).toHaveLength(0);
  });
});
