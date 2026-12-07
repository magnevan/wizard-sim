import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, shell, type Building, type Face, type Pt, type Volume } from '../src/lab/building/model';
import { cutOpenings, newOpenings, outline } from '../src/lab/building/openings';

// 10 m east–west by 6 m, walls to 8 m; wall 0 is the south one (y = 0), facing -y
const box = (id: string, x0 = 0, x1 = 10): Volume => ({ id, name: id, poly: [[x0, 0], [x1, 0], [x1, 6], [x0, 6]] as Pt[], base: 0, top: 8, roof: defaultRoof() });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, volumes });
/** A flat polygon's area, whichever way it faces. */
const area = (f: Face) => {
  let x = 0, y = 0, z = 0;
  f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length]; x += a[1] * b[2] - a[2] * b[1]; y += a[2] * b[0] - a[0] * b[2]; z += a[0] * b[1] - a[1] * b[0]; });
  return Math.hypot(x, y, z) / 2;
};
const shape2 = (p: [number, number][]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
const cut = (v: Volume, ...more: Volume[]) => { const d = doc(v, ...more); return cutOpenings(v, d, shell(v, 1, d.volumes).walls); };
const south = (fs: Face[]) => fs.filter((f) => f.pts.every((p) => Math.abs(p[1]) < 1e-9));

describe('building openings', () => {
  it('a volume without openings keeps its walls as they are', () => {
    const v = box('a'), walls = shell(v, 1).walls;
    expect(cutOpenings(v, doc(v), walls).walls).toBe(walls);
  });
  it('windows are cut out of the wall: what is left has the wall\'s area less the openings\'', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'window'), count: 2, walls: [0] }];
    const o = v.openings[0], r = cut(v), hole = shape2(outline(o, 0, 0));
    expect(south(r.walls).reduce((s, f) => s + area(f), 0)).toBeCloseTo(80 - 2 * hole, 4);
    // the other three walls are untouched
    expect(r.walls.filter((f) => !south([f]).length)).toHaveLength(3);
    // a pane per window, set back in the wall, centred on the two halves
    const glass = r.parts.find((p) => p.mat === 'glass')!;
    expect(glass.key).toBe('o:o1');
    expect(glass.faces).toHaveLength(2);
    expect(glass.faces.every((f) => f.pts.every((p) => Math.abs(p[1] - o.depth) < 1e-9))).toBe(true);
    expect(glass.faces.map((f) => +(Math.min(...f.pts.map((p) => p[0])) + o.width / 2).toFixed(2)).sort()).toEqual([2.5, 7.5]);
    expect(area(glass.faces[0])).toBeCloseTo(hole, 6);
    const all = [...r.walls, ...r.parts.flatMap((p) => p.faces)].flatMap((f) => [...f.pts.flat(), ...f.out]);
    expect(all.every(Number.isFinite)).toBe(true);
  });
  it('heads: flat, round and pointed, each as tall as asked', () => {
    const v = box('a'), o = { ...newOpenings(v, 'window'), width: 1.2, height: 2.6 };
    for (const head of ['flat', 'round', 'pointed'] as const) {
      const s = outline({ ...o, head }, 5, 1);
      expect(Math.max(...s.map((p) => p[1]))).toBeCloseTo(3.6, head === 'pointed' ? 2 : 6);
      expect(Math.min(...s.map((p) => p[0]))).toBeCloseTo(4.4); expect(Math.max(...s.map((p) => p[0]))).toBeCloseTo(5.6);
    }
  });
  it('one that does not fit, or faces into another volume, is left out', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], height: 9 }];
    expect(cut(v).parts).toHaveLength(0);
    v.openings[0].height = 2.6; v.openings[0].count = 2;
    // a neighbour standing against the east half of the south wall
    const n: Volume = { ...box('n'), poly: [[5, -4], [10, -4], [10, 0], [5, 0]] };
    expect(cut(v, n).parts.find((p) => p.mat === 'glass')!.faces).toHaveLength(1);
    v.openings[0].hidden = true;
    expect(cut(v).parts).toHaveLength(0);
  });
  it('a door stands on the floor and has a leaf, no sill; rows repeat windows up the wall', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'door'), walls: [0] }];
    const r = cut(v), leaf = r.parts.find((p) => p.mat === 'door')!;
    expect(Math.min(...leaf.faces[0].pts.map((p) => p[2]))).toBeCloseTo(0);
    expect(r.parts.some((p) => p.mat === 'glass')).toBe(false);
    v.openings = [{ ...newOpenings(v, 'window'), count: 2, walls: [0], rows: 2, every: 3.5, height: 2, sill: 1 }];
    expect(cut(v).parts.find((p) => p.mat === 'glass')!.faces).toHaveLength(4);
  });
});
