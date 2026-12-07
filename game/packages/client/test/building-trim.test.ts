import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, type Building, type Pt, type Volume } from '../src/lab/building/model';
import { courseRows, newCourse, newPiers, pierTiers, setLibrary, trim, trimParts } from '../src/lab/building/trim';

const box = (id: string, x0: number, x1: number): Volume => ({ id, name: id, poly: [[x0, 0], [x1, 0], [x1, 6], [x0, 6]] as Pt[], base: 0, top: 8, roof: defaultRoof() });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, volumes });
const pts = (v: Volume, d: Building) => trim(v, d).flatMap((f) => f.pts);

describe('building stonework', () => {
  it('a plinth runs all the way round, standing out by its profile and no further', () => {
    const v = box('a', 0, 10); v.courses = [newCourse(v, 'plinth')];
    const p = pts(v, doc(v));
    expect(p.length).toBeGreaterThan(0);
    expect(Math.min(...p.map((q) => q[0]))).toBeCloseTo(-0.16);
    expect(Math.max(...p.map((q) => q[0]))).toBeCloseTo(10.16);
    expect(Math.max(...p.map((q) => q[2]))).toBeCloseTo(0.84);
    // closed: no cut ends
    expect(trim(v, doc(v)).some((f) => f.concave)).toBe(false);
  });
  it('a cornice hangs from the wall top', () => {
    const v = box('a', 0, 10); v.courses = [newCourse(v, 'cornice')];
    const z = pts(v, doc(v)).map((q) => q[2]);
    expect(Math.max(...z)).toBeCloseTo(8);
    expect(Math.min(...z)).toBeCloseTo(8 - 0.56);
  });
  it('stops where a neighbour stands, a little way inside it', () => {
    const a = box('a', 0, 10), b = box('b', 10, 16); a.courses = [newCourse(a, 'plinth')];
    const d = doc(a, b), p = pts(a, d);
    // nothing of a's plinth along the shared wall beyond the short run into the neighbour
    expect(Math.max(...p.map((q) => q[0]))).toBeLessThanOrEqual(10.09);
    expect(trim(a, d).filter((f) => f.concave)).toHaveLength(2);
    // a neighbour that ends below the course doesn't cut it
    b.top = 0.2;
    expect(Math.max(...pts(a, d).map((q) => q[0]))).toBeCloseTo(10.16);
  });
  it('pilasters stand at the corners and along the walls, and a wrapping course goes round them', () => {
    const v = box('a', 0, 10); v.piers = [{ ...newPiers(v, 'pilaster'), place: 'corners', depth: 0.2 }];
    const d = doc(v);
    expect(trim(v, d)).toHaveLength(8 * 5);
    expect(Math.min(...pts(v, d).map((q) => q[1]))).toBeCloseTo(-0.2);
    v.courses = [{ ...newCourse(v, 'band'), wrap: true }];
    expect(Math.min(...pts(v, d).map((q) => q[1]))).toBeCloseTo(-0.29);
    v.piers = [];
    expect(Math.min(...pts(v, d).map((q) => q[1]))).toBeCloseTo(-0.09);
  });
  it('a volume wearing a style gets the style\'s stonework, not its own', () => {
    const a = box('a', 0, 10), b = box('b', 20, 30); a.courses = [newCourse(a, 'cornice')];
    const d = doc(a, b); d.styles = { plain: { courses: [newCourse({}, 'plinth')] } };
    a.style = b.style = 'plain';
    for (const v of [a, b]) expect(Math.max(...pts(v, d).map((q) => q[2]))).toBeCloseTo(0.84);
    // a style that is gone leaves the volume with its own
    a.style = 'missing';
    expect(Math.max(...pts(a, d).map((q) => q[2]))).toBeCloseTo(8);
  });
  it('a moulding comes from the building, then the shared library, then the built-in ones', () => {
    const v = box('a', 0, 10); v.courses = [{ ...newCourse(v, 'band'), profile: 'fat' }];
    const d = doc(v), reach = () => -Math.min(...pts(v, d).map((q) => q[1]));
    const unknown = reach();
    setLibrary({ fat: { pts: [[0, 0], [0.5, 0], [0.5, 0.2], [0, 0.2]] } });
    expect(reach()).toBeCloseTo(0.5);
    d.profiles = { fat: { pts: [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]] } };
    expect(reach()).toBeCloseTo(0.3);
    setLibrary({}); delete d.profiles;
    expect(reach()).toBeCloseTo(unknown);
  });
  it('a course repeats up the wall, and rows that leave the wall are dropped', () => {
    const v = box('a', 0, 10), c = { ...newCourse(v, 'band'), at: 2, repeat: 4, every: 2.5 };
    expect(courseRows(c, v, doc(v))).toEqual([2, 4.5, 7]);
    expect(courseRows({ ...c, from: 'top', at: 0 }, v, doc(v))[1]).toBeCloseTo(8 - 0.22 - 2.5);
  });
  it('a course or pier set keeps to the walls it names, and a hidden one makes nothing', () => {
    const v = box('a', 0, 10); v.courses = [{ ...newCourse(v, 'band'), walls: [0] }];
    const d = doc(v), p = pts(v, d);
    // wall 0 faces north (y = 0): nothing reaches the south wall at y = 6
    expect(Math.max(...p.map((q) => q[1]))).toBeLessThan(0.01);
    expect(Math.min(...p.map((q) => q[0]))).toBeGreaterThanOrEqual(-1e-9);
    v.courses[0].hidden = true;
    expect(trim(v, d)).toHaveLength(0);
    v.courses = []; v.piers = [{ ...newPiers(v, 'pilaster'), place: 'spaced', by: 'count', count: 1, walls: [0] }];
    const q = pts(v, d).filter((o) => o[1] < -0.01);
    expect(trim(v, d)).toHaveLength(5);
    expect((Math.min(...q.map((o) => o[0])) + Math.max(...q.map((o) => o[0]))) / 2).toBeCloseTo(5);
  });
  it('piers stop a set height above the base, and under a sloping eave', () => {
    const v = box('a', 0, 10); v.piers = [{ ...newPiers(v, 'pilaster'), place: 'corners', to: 3, toFrom: 'base' }];
    const d = doc(v), top = () => Math.max(...pts(v, d).map((q) => q[2]));
    expect(top()).toBeCloseTo(3);
    v.piers[0] = { ...v.piers[0], to: 0, toFrom: 'top', depth: 0.2 };
    v.roof = { ...defaultRoof(), kind: 'hip', pitch: 45, thick: 0.25 };
    expect(top()).toBeCloseTo(8 - 0.2 - 0.25);
    // on a gable end the roof's edge overhangs the corner pier too: it stops under the slab there
    v.roof = { ...defaultRoof(), kind: 'gable', axis: 'x', pitch: 45, thick: 0.25, verge: 0.4 };
    v.piers[0].walls = [1];
    const end = pts(v, d).filter((q) => q[0] > 10.01);
    expect(Math.max(...end.map((q) => q[2]))).toBeLessThanOrEqual(8 - 0.25 + 1e-9);
  });
  it('a buttress on the diagonal stands on the corner, along the line that halves it', () => {
    const v = box('a', 0, 10); v.piers = [{ ...newPiers(v, 'buttress'), place: 'corners', corner: 'diagonal', depth: 1, width: 0.8 }];
    const p = pts(v, doc(v));
    // four corners, three stages, five faces each
    expect(trim(v, doc(v))).toHaveLength(4 * 3 * 5);
    // the one at (0, 0) reaches 1 m out along the diagonal, as far west as north
    const far = Math.SQRT1_2 * (1 + 0.4);
    expect(Math.min(...p.map((q) => q[0]))).toBeCloseTo(-far);
    expect(Math.min(...p.map((q) => q[1]))).toBeCloseTo(-far);
  });
  it('a buttress\'s stages overlap, so no gap shows between them, and it has an underside', () => {
    const v = box('a', 0, 10); v.piers = [{ ...newPiers(v, 'buttress'), place: 'spaced', spacing: 5, depth: 1, to: 0, from: 1, steps: 3 }];
    const faces = trim(v, doc(v)).filter((f) => f.pts.every((q) => q[1] < 0.01)), fronts = faces.filter((f) => Math.abs(f.out[1] + 1) < 1e-9 && f.out[2] === 0);
    expect(fronts).toHaveLength(3);
    const zs = fronts.map((f) => [Math.min(...f.pts.map((q) => q[2])), Math.max(...f.pts.map((q) => q[2]))]).sort((a, b) => a[0] - b[0]);
    // each stage's face starts below where the one under it ends
    expect(zs[1][0]).toBeLessThan(zs[0][1]);
    expect(zs[2][0]).toBeLessThan(zs[1][1]);
    expect(trim(v, doc(v)).some((f) => f.out[2] === -1 && f.pts.every((q) => Math.abs(q[2] - 1) < 1e-9))).toBe(true);
  });
  it('a buttress\'s sections can be set one by one, the last running to the top', () => {
    const v = box('a', 0, 10), b = { ...newPiers(v, 'buttress'), place: 'spaced' as const, spacing: 5, depth: 1, to: 0, tiers: [{ top: 2, depth: 1 }, { top: 5, depth: 0.6 }, { top: 0, depth: 0.2 }] };
    expect(pierTiers(b, 8).map((t) => t.top)).toEqual([2, 5, 8]);
    v.piers = [b]; v.roof = { ...defaultRoof(), eave: 0 };
    const p = pts(v, doc(v)).filter((q) => q[1] < -0.01);
    expect(Math.min(...p.filter((q) => q[2] > 5.5).map((q) => q[1]))).toBeCloseTo(-0.2);
    expect(Math.max(...pts(v, doc(v)).map((q) => q[2]))).toBeCloseTo(8);
    // the top section ends flat unless asked to slope: its face then stops short of its top
    const faceTop = () => Math.max(...pts(v, doc(v)).filter((q) => q[1] < -0.19).map((q) => q[2]));
    expect(faceTop()).toBeCloseTo(8);
    v.piers[0].topSlope = true;
    expect(faceTop()).toBeLessThan(7.9);
    // without its own sections, three of them from the taper
    expect(pierTiers({ ...b, tiers: undefined, steps: 3, taper: 0.3 }, 9).map((t) => t.depth)).toEqual([1, 0.65, 0.3]);
  });
  it('a wrapping course goes round a buttress on the diagonal', () => {
    const v = box('a', 0, 10); v.piers = [{ ...newPiers(v, 'buttress'), place: 'corners', corner: 'diagonal', depth: 1, width: 0.8, steps: 1 }];
    v.courses = [{ ...newCourse(v, 'band'), at: 1, wrap: true }];
    const d = doc(v), course = () => trimParts(v, d).find((o) => o.key.startsWith('c:'))!.faces.flatMap((f) => f.pts);
    // the buttress's face corners are 0.99 m west of the wall; the course stands out past them
    expect(Math.min(...course().map((q) => q[0]))).toBeLessThan(-1.02);
    expect(Math.min(...course().map((q) => q[0]))).toBeGreaterThan(-1.2);
    expect(trimParts(v, d).find((o) => o.key.startsWith('c:'))!.faces.some((f) => f.concave)).toBe(false);
    v.courses[0].wrap = false;
    expect(Math.min(...course().map((q) => q[0]))).toBeCloseTo(-0.09);
  });
  it('a buttress steps back part way up', () => {
    const v = box('a', 0, 10); v.piers = [{ ...newPiers(v, 'buttress'), place: 'spaced', spacing: 5, depth: 1, to: 0, steps: 2, taper: 0.55 }];
    const p = pts(v, doc(v)).filter((q) => q[1] < -0.01);
    expect(Math.min(...p.filter((q) => q[2] < 3).map((q) => q[1]))).toBeCloseTo(-1);
    expect(Math.min(...p.filter((q) => q[2] > 6).map((q) => q[1]))).toBeCloseTo(-0.55);
  });
});
