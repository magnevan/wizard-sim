import { describe, expect, it } from 'vitest';
import { expand, footings, newFeature } from '../src/world/building/features';
import { blank, defaultRoof, pushEdge, wound, type Building, type Pt, type Volume } from '../src/world/building/model';
import { wallsAlong, wingRects, wings } from '../src/world/building/wings';

const L: Pt[] = [[0, 0], [14, 0], [14, 5], [5, 5], [5, 13], [0, 13]];
const vol = (poly: Pt[], more: Partial<Volume> = {}): Volume => ({ id: 'v', name: 'range', poly, base: 0, top: 8, roof: { ...defaultRoof(), kind: 'gable', axis: 'x', pitch: 45 }, ...more });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, volumes });
const box = (q: Pt[]) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((x) => Math.round(x * 1e3) / 1e3); };

describe('wings', () => {
  it('a convex outline needs none; one bending at another angle gets none', () => {
    expect(wingRects([[0, 0], [4, 0], [4, 3], [0, 3]])).toBeNull();
    expect(wingRects([[0, 0], [6, 0], [6, 4], [3, 2], [0, 4]])).toBeNull();
  });
  it('an L is two overlapping wings, each the whole length of its arm', () => {
    expect(wingRects(L)!.map(box).sort()).toEqual([[0, 0, 14, 5], [0, 0, 5, 13]].sort());
  });
  it('a T, a U and a notched range take the fewest of their largest rectangles', () => {
    const T: Pt[] = [[0, 0], [12, 0], [12, 4], [8, 4], [8, 10], [4, 10], [4, 4], [0, 4]];
    expect(wingRects(T)!.map(box).sort()).toEqual([[0, 0, 12, 4], [4, 0, 8, 10]].sort());
    const U: Pt[] = [[0, 0], [12, 0], [12, 10], [8, 10], [8, 4], [4, 4], [4, 10], [0, 10]];
    expect(wingRects(U)).toHaveLength(3);
    const notch: Pt[] = [[0, 0], [14, 0], [14, 6], [9, 6], [9, 4.5], [5, 4.5], [5, 6], [0, 6]];
    expect(wingRects(notch)!.map(box).sort()).toEqual([[0, 0, 14, 4.5], [0, 0, 5, 6], [9, 0, 14, 6]].sort());
  });
  it('a turned L still splits, in its own frame', () => {
    const c = Math.cos(0.5), s = Math.sin(0.5), turned = L.map(([x, y]): Pt => [x * c - y * s, x * s + y * c]), r = wingRects(turned)!;
    expect(r).toHaveLength(2);
    expect(r.map((q) => Math.round(Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[1][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[1][0])))).sort((a, b) => a - b)).toEqual([65, 70]);
  });
  it('each wing roofs along its own length and keeps the walls it shares with the outline', () => {
    const v = vol(L, { openings: [{ id: 'o1', name: 'w', kind: 'window', walls: [0], count: 3, width: 1, height: 2, sill: 1, head: 'flat', depth: 0.3, frame: 0.06, mullions: 0 }] }), ws = wings(v)!;
    const long = ws.find((w) => box(w.poly)[2] === 14)!, arm = ws.find((w) => box(w.poly)[3] === 13)!;
    expect(long.roof.axis).toBe('x'); expect(arm.roof.axis).toBe('y');
    // wall 0 (y = 0, x 0..14) lies along the long wing's south wall only... and along the arm's for x 0..5
    expect(wallsAlong(long.poly, L).filter((w) => w === 0)).toHaveLength(1);
    expect(long.openings?.[0].walls).toHaveLength(1);
    expect(ws.every((w) => w.of === 'v' && w.id.startsWith('v~wing~'))).toBe(true);
  });
  it('expand draws the wings in the volume\'s place, a porch\'s door moved onto the wing that holds it', () => {
    const f = { ...newFeature(vol(L), 'porch', 1), wall: 2, at: 0.5 } as ReturnType<typeof newFeature>, d = expand(doc(vol(L, { features: [f] })));
    expect(d.volumes.some((v) => v.id === 'v')).toBe(false);
    const door = d.volumes.flatMap((v) => (v.openings ?? []).filter((o) => o.kind === 'door').map((o) => ({ v, o })));
    expect(door).toHaveLength(1);
    // wall 2 runs (14,5) -> (5,5): its middle, x 9.5, is on the long wing's north wall
    const w = wound(door[0].v.poly), k = door[0].o.walls![0], a = w[k], b = w[(k + 1) % w.length];
    expect(a[1]).toBeCloseTo(5); expect(b[1]).toBeCloseTo(5);
    expect((a[0] + b[0]) / 2 + (door[0].o.shift ?? 0) * (b[0] > a[0] ? 1 : -1)).toBeCloseTo(9.5);
  });
  it('a wing takes its volume\'s footing', () => {
    const d = expand(doc(vol(L)));
    expect(footings(d, { v: 1.2 }).map((x) => x.base)).toEqual([-1.2, -1.2]);
  });
  it('an L\'s walls can still be pushed, but not so far that two cross', () => {
    expect(pushEdge(L, 2, [0, 2])).not.toBeNull();
    expect(pushEdge(L, 3, [-2, 0])).not.toBeNull();
    expect(pushEdge(L, 1, [-20, 0])).toBeNull();
  });
});
