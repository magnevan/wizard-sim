import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, shell, type Building, type Face, type Pt, type Volume } from '../src/world/building/model';
import { cutOpenings, newOpenings, outline, placedOpenings } from '../src/world/building/openings';
import { newCourse, newPiers, trimParts } from '../src/world/building/trim';

// 10 m east–west by 6 m, walls to 8 m; wall 0 is the south one (y = 0), facing -y
const box = (id: string, x0 = 0, x1 = 10): Volume => ({ id, name: id, poly: [[x0, 0], [x1, 0], [x1, 6], [x0, 6]] as Pt[], base: 0, top: 8, roof: defaultRoof() });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, plinth: false, volumes });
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
  it('a course stops either side of a window in its way, and runs on under one above it', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], width: 1.2, height: 2.6, sill: 1.2, hood: false }];
    v.courses = [{ ...newCourse(v, 'band'), at: 2, walls: [0] }];
    const d = doc(v), xs = () => trimParts(v, d).find((p) => p.key.startsWith('c:'))!.faces.flatMap((f) => f.pts).filter((q) => q[1] < 0).map((q) => q[0]);
    // the window takes 4.4 to 5.6 m of the wall: nothing of the course in between
    expect(xs().some((x) => x > 4.41 && x < 5.59)).toBe(false);
    expect(xs().some((x) => Math.abs(x - 4.4) < 0.01)).toBe(true);
    expect(xs().some((x) => Math.abs(x - 5.6) < 0.01)).toBe(true);
    // with a hood moulding it stops that much further off
    v.openings[0].hood = true;
    expect(Math.max(...xs().filter((x) => x < 5))).toBeCloseTo(4.4 - 0.14, 2);
    // the one wall's course has an end at each corner; cut by the window, two more
    const ends = () => trimParts(v, d).find((p) => p.key.startsWith('c:'))!.faces.filter((f) => f.concave).length;
    expect(ends()).toBe(4);
    // told to run across, or sitting under the window's foot, it is whole
    v.courses[0].cross = true;
    expect(ends()).toBe(2);
    v.courses[0].cross = false; v.courses[0].at = 0.8;
    expect(ends()).toBe(2);
  });
  it('windows keep clear of piers, and can be spread a bay at a time between them', () => {
    const v = box('a'); v.piers = [{ ...newPiers(v, 'pilaster'), place: 'spaced', by: 'count', count: 1, width: 0.6, to: 0 }];
    v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], width: 1.2 }];
    const d = doc(v), on = () => placedOpenings(v, d, shell(v, 1).walls)[0].map((p) => +(p.shape[0][0] + 0.6).toFixed(2));
    // one in the middle of the wall would stand across the pilaster there
    expect(on()).toEqual([]);
    v.openings[0].place = 'bays';
    // the bays are 0 to 4.7 and 5.3 to 10
    expect(on()).toEqual([2.35, 7.65]);
    v.openings[0].count = 2;
    expect(on()).toHaveLength(4);
  });
  it('a door keeps its place over a window it would overlap, whichever comes first in the file', () => {
    const v = box('a');
    v.openings = [{ ...newOpenings(v, 'window'), id: 'w', count: 1, walls: [0], width: 1.2, sill: 1 }, { ...newOpenings(v, 'door'), id: 'd', count: 1, walls: [0], width: 1.4, sill: 0, shift: 0.4 }];
    const kinds = () => placedOpenings(v, doc(v), shell(v, 1).walls)[0].map((p) => p.o.id);
    expect(kinds()).toEqual(['d']);
    v.openings.reverse();
    expect(kinds()).toEqual(['d']);
  });
  it('an opening is left out when another volume stands over its side, not only its middle', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], width: 1.2, sill: 1, hood: false }];
    // a tower 0.6 m out from the wall, its edge at x 5.4: over the window's right side (4.4 to 5.6) but clear of its middle
    const tower = (x0: number): Volume => ({ id: 't', name: 't', poly: [[x0, -1], [x0 + 2, -1], [x0 + 2, 0.5], [x0, 0.5]] as Pt[], base: 0, top: 10, roof: defaultRoof() });
    const n = (t: Volume) => { const d = doc(v, t); return placedOpenings(v, d, shell(v, 1, d.volumes).walls)[0].length; };
    expect(n(tower(5.4))).toBe(0);
    expect(n(tower(6.2))).toBe(1);
  });
  it('a course that tops out at a window\'s foot is its sill: the window adds none of its own', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], sill: 1.2, hood: true, tracery: false, room: false }];
    // the window's own sill stands 16 cm out of the wall, just under its foot and the feet of its surround
    const own = () => cut(v).parts.find((p) => p.mat === 'wall')!.faces.filter((f) => f.pts.every((p) => Math.abs(p[1] + 0.16) < 1e-9)).length;
    expect(own()).toBe(1);
    const c = newCourse(v, 'sill'), h = Math.max(...trimParts({ ...v, courses: [{ ...c, at: 0 }] }, doc(v)).flatMap((p) => p.faces).flatMap((f) => f.pts).map((q) => q[2]));
    v.courses = [{ ...c, from: 'base', at: 1.2 - h }];
    expect(own()).toBe(0);
    // a course elsewhere on the wall leaves it alone
    v.courses[0].at = 3;
    expect(own()).toBe(1);
  });
  it('tracery gives each light its own arch; a lit room stands behind the pane', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], mullions: 1, tracery: false, room: false }];
    const o = v.openings[0], frame = () => cut(v).parts.find((p) => p.mat === 'frame')!.faces, top = (fs: Face[]) => Math.max(...fs.flatMap((f) => f.pts).map((p) => p[2]));
    const plain = frame().length;
    o.tracery = true;
    expect(frame().length).toBeGreaterThan(plain + 30);
    // nothing of it leaves the opening
    expect(top(frame())).toBeLessThanOrEqual(o.sill + o.height + 0.03);
    expect(frame().flatMap((f) => f.pts).every((p) => p[0] > 5 - o.width / 2 - 0.03 && p[0] < 5 + o.width / 2 + 0.03)).toBe(true);
    // without a mullion, or under a flat head, there is none
    o.mullions = 0; const bare = frame().length; o.tracery = false;
    expect(frame().length).toBe(bare);
    o.room = true;
    const room = cut(v).parts.find((p) => p.mat === 'room')!;
    expect(room.faces).toHaveLength(1);
    expect(room.faces[0].pts.every((p) => Math.abs(p[1] - (o.depth + 1.1)) < 1e-9)).toBe(true);
    expect(cut(v).parts.some((p) => p.mat === 'shelf')).toBe(true);
  });
  it('a door stands on the floor and has a leaf, no sill; rows repeat windows up the wall', () => {
    const v = box('a'); v.openings = [{ ...newOpenings(v, 'door'), walls: [0] }];
    const r = cut(v), leaf = r.parts.find((p) => p.mat === 'door')!;
    expect(Math.min(...leaf.faces[0].pts.map((p) => p[2]))).toBeCloseTo(0);
    expect(r.parts.some((p) => p.mat === 'glass')).toBe(false);
    // it stands behind a step: nothing of it lies level with the ground, where the two would flicker
    const flat = r.parts.filter((p) => p.mat !== 'door').flatMap((p) => p.faces).filter((f) => Math.abs(f.out[2]) > 0.9 && f.pts.every((q) => Math.abs(q[2] - v.base) < 1e-6));
    expect(flat.filter((f) => f.out[2] > 0)).toHaveLength(0);
    v.openings = [{ ...newOpenings(v, 'window'), count: 2, walls: [0], rows: 2, every: 3.5, height: 2, sill: 1 }];
    expect(cut(v).parts.find((p) => p.mat === 'glass')!.faces).toHaveLength(4);
  });
});
