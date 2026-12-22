import { describe, expect, it } from 'vitest';
import { FRIEZE } from '../src/world/building/frieze';
import { PORTAL } from '../src/world/building/portal';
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

describe('a carved portal (building/portal.ts)', () => {
  // a straight wall 24 m long along y = 6 m, its lower floor toward +y
  const pts = Array.from({ length: 21 }, (_, i): [number, number] => [i * 2, 10]), run = (h: number) => ({ pts, closed: false, h, low: 0 });
  const mid = (f: { pts: number[][] }[]) => { const x = f.flatMap((q) => q.pts.map((p) => p[0])); return (Math.min(...x) + Math.max(...x)) / 2; };
  it('stands in the bay nearest its point, out of the face, its picture whole', () => {
    const f = runFaces(run(8.5), false, [null, null], { door: true, portal: { at: [20, 10], design: 'sun' } })!;
    // field and laurel a side, medallion, leaf
    expect(f.art).toHaveLength(6);
    expect(f.art.every((q) => q.uv!.length === q.pts.length && q.uv!.flat().every((v) => v >= 0 && v <= 1))).toBe(true);
    expect(Math.abs(mid(f.art) - 12)).toBeLessThan(MASON.spacing / 2);
    expect(Math.max(...f.art.flatMap((q) => q.pts.map((p) => p[1])))).toBeCloseTo(6 + MASON.front + (PORTAL.proud + 0.04) * ((24 / 5 - 0.9 - 0.2) / (2 * PORTAL.half)), 1);
    // it takes the place of a plain door there, and clears the bay's piers
    const w = f.art.flatMap((q) => q.pts.map((p) => p[0])), plain = f.door.flatMap((q) => q.pts.map((p) => p[0]));
    expect(plain.every((x) => x < Math.min(...w) || x > Math.max(...w))).toBe(true);
  });
  it('is scaled down whole on a lower wall, and left out where not even its smallest fits', () => {
    const top = (h: number) => { const f = runFaces(run(h), false, [null, null], { door: true, portal: { at: [20, 10], design: 'sun' } })!; return f.art.length ? Math.max(...f.art.flatMap((q) => q.pts.map((p) => p[2]))) : 0; };
    // (these bays take it at about four fifths of its size)
    const bay = (24 / 5 - 0.9 - 0.2) / (2 * PORTAL.half);
    expect(top(4.5) / top(8.5)).toBeCloseTo((4.5 - 0.6) / PORTAL.top / bay, 1);
    expect(top(4.5)).toBeLessThan(3.9);
    expect(top(4)).toBe(0);
  });
});

describe('a carved band (building/frieze.ts)', () => {
  // a straight wall 24 m long along y = 6 m, its lower floor toward +y (so its left, seen from the foot, is at x 0)
  const pts = Array.from({ length: 21 }, (_, i): [number, number] => [i * 2, 10]), run = (h: number) => ({ pts, closed: false, h, low: 0 });
  const panels = (h: number, plain = true) => runFaces(run(h), plain, [null, null], { door: true, climb: true, frieze: 'spells' })!;
  const x = (f: { pts: number[][] }) => f.pts.reduce((n, p) => n + p[0], 0) / f.pts.length;
  it('puts a panel in each bay between the pilasters, left to right, none of its picture used twice', () => {
    const f = panels(4.25);
    expect(f.art).toHaveLength(Math.round(24 / MASON.spacing));
    expect(f.picture).toBe('frieze-spells');
    for (let i = 1; i < f.art.length; i++) expect(x(f.art[i])).toBeGreaterThan(x(f.art[i - 1]));
    // each picture upright and unmirrored: u grows to the viewer's right, v upward
    for (const q of f.art) { expect(q.uv![1][0]).toBeGreaterThan(q.uv![0][0]); expect(q.pts[1][0]).toBeGreaterThan(q.pts[0][0]); expect(q.uv![2][1]).toBeGreaterThan(q.uv![1][1]); expect(q.pts[2][2]).toBeGreaterThan(q.pts[1][2]); }
    expect(new Set(f.art.map((q) => q.uv!.flat().join())).size).toBe(f.art.length);
    expect(f.art.every((q) => q.pts.every((p) => Math.abs(p[1] - 6 - MASON.front - FRIEZE.art) < 1e-6))).toBe(true);
  });
  it('takes the place of blind arches, doors and climbers', () => {
    const f = panels(6, false);
    expect(f.art.length).toBeGreaterThan(2);
    expect(f.door).toHaveLength(0);
    expect(f.climb).toHaveLength(0);
  });
  it('is left out where the wall is too low for it', () => {
    expect(panels(3.6).art.length).toBeGreaterThan(0);
    expect(panels(3).art).toHaveLength(0);
  });
});
