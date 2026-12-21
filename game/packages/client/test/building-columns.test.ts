import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, raiseTops, shell, type Building, type Pt, type Volume } from '../src/world/building/model';
import { colonnade, columnsAt, newColonnade } from '../src/world/building/columns';
import { cutOpenings, newOpenings } from '../src/world/building/openings';
import { newCourse, newPiers, trim, trimParts } from '../src/world/building/trim';

// 6 m by 4 m, 5 m tall
const porch = (): Volume => ({ id: 'p', name: 'porch', poly: [[0, 0], [6, 0], [6, 4], [0, 4]] as Pt[], base: 0, top: 5, roof: defaultRoof(), colonnade: { ...newColonnade(), spacing: 2.4, width: 0.5, beam: 0.6 } });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, plinth: false, volumes });

describe('building columns', () => {
  it('columns stand along each wall, the corner ones shared', () => {
    const v = porch(), at = columnsAt(v, doc(v));
    // 6 m walls take two bays (three columns), 4 m walls one (the corners): six in all
    expect(at).toHaveLength(6);
    // each a little inside the footprint
    expect(at.every(({ c }) => c[0] > 0.2 && c[0] < 5.8 && c[1] > 0.2 && c[1] < 3.8)).toBe(true);
    v.colonnade!.walls = [0];
    expect(columnsAt(v, doc(v))).toHaveLength(3);
  });
  it('columns stand together at each stop where the wall has room, and an old paired porch reads as two at the ends', () => {
    const v = porch(); v.colonnade = { ...v.colonnade!, walls: [0], cluster: 2 };
    // three stops of two on the 6 m wall
    expect(columnsAt(v, doc(v))).toHaveLength(6);
    // stops at the ends only
    v.colonnade.spacing = 0;
    const xs = columnsAt(v, doc(v)).map(({ c }) => c[0]).sort((a, b) => a - b);
    expect(xs).toHaveLength(4); expect(xs[1] - xs[0]).toBeCloseTo(0.85); expect(xs[2] - xs[1]).toBeGreaterThan(2);
    v.colonnade = { ...newColonnade(), walls: [0], paired: true };
    expect(columnsAt(v, doc(v)).map(({ c }) => c[0]).sort((a, b) => a - b)).toEqual(xs);
    // a wall too short for pairs keeps one at each end
    v.colonnade = { ...newColonnade(), walls: [1], cluster: 2, spacing: 0, width: 0.9 };
    expect(columnsAt(v, doc(v))).toHaveLength(2);
  });
  it('a carved capital stays under the beam', () => {
    const v = porch(); v.colonnade = { ...v.colonnade!, capitals: true };
    const r = colonnade(v, doc(v), shell(v, 1).walls), pts = r.caps.flatMap((f) => f.pts);
    expect(pts.length).toBeGreaterThan(0);
    expect(pts.every((p) => p[0] > -1e-6 && p[0] < 6 + 1e-6 && p[1] > -1e-6 && p[1] < 4 + 1e-6)).toBe(true);
  });
  it('raising a top carries what stands on it', () => {
    const box = (id: string, base: number, top: number, s = 4): Volume => ({ id, name: id, poly: [[0, 0], [s, 0], [s, s], [0, s]] as Pt[], base, top, roof: defaultRoof() });
    const tower = box('t', 0, 10), lantern = box('l', 10, 13, 3), finial = box('f', 13, 14, 1), wing = box('w', 0, 8, 12), d = doc(tower, lantern, finial, wing);
    raiseTops(d, ['t', 'w'], 2);
    expect([tower.top, lantern.base, lantern.top, finial.base, finial.top, wing.top]).toEqual([12, 12, 15, 15, 16, 10]);
    // chosen together, the lantern still rides in place of growing
    raiseTops(d, ['t', 'l'], -1);
    expect([tower.top, lantern.base, lantern.top, finial.base]).toEqual([11, 11, 14, 14]);
  });
  it('the walls are open below the beam, with a ceiling under it', () => {
    const v = porch(), d = doc(v), r = colonnade(v, d, shell(v, 1).walls);
    expect(r.walls).toHaveLength(4);
    expect(Math.min(...r.walls.flatMap((f) => f.pts).map((p) => p[2]))).toBeCloseTo(4.4);
    expect(r.faces[0].pts.every((p) => Math.abs(p[2] - 4.4) < 1e-9)).toBe(true);
    // the columns run from the base to the beam
    const zs = r.faces.slice(1).flatMap((f) => f.pts).map((p) => p[2]);
    expect(Math.min(...zs)).toBeCloseTo(0); expect(Math.max(...zs)).toBeCloseTo(4.4);
    expect(r.faces.flatMap((f) => [...f.pts.flat(), ...f.out]).every(Number.isFinite)).toBe(true);
  });
  it('none stand inside another volume, and a wall behind a porch keeps its course and its door', () => {
    const v = porch(), hall: Volume = { id: 'h', name: 'hall', poly: [[-2, 3], [8, 3], [8, 9], [-2, 9]] as Pt[], base: 0, top: 8, roof: defaultRoof() };
    const d = doc(v, hall);
    // the porch's back row is inside the hall
    expect(columnsAt(v, d)).toHaveLength(3);
    hall.courses = [{ ...newCourse(hall, 'band'), at: 2, walls: [0] }];
    // the hall's south wall runs y = 3 from x = -2 to 8: the band is whole behind the open porch
    expect(trimParts(hall, d).find((p) => p.key.startsWith('c:'))!.faces.filter((f) => f.concave)).toHaveLength(2);
    hall.openings = [{ ...newOpenings(hall, 'door'), walls: [0] }];
    expect(cutOpenings(hall, d, shell(hall, 1, d.volumes).walls).parts.some((p) => p.mat === 'door')).toBe(true);
    // a solid neighbour there would cut the band and take the door away
    delete v.colonnade;
    expect(cutOpenings(hall, d, shell(hall, 1, d.volumes).walls).parts.some((p) => p.mat === 'door')).toBe(false);
  });
  it('a pilaster can carry a raised strip, and a window a panel under it', () => {
    const v: Volume = { id: 'a', name: 'a', poly: [[0, 0], [10, 0], [10, 6], [0, 6]] as Pt[], base: 0, top: 8, roof: defaultRoof() };
    v.piers = [{ ...newPiers(v, 'pilaster'), place: 'spaced', by: 'count', count: 1, width: 0.6, depth: 0.14, walls: [0] }];
    const plain = trim(v, doc(v)).length;
    v.piers[0].strip = true;
    const faces = trim(v, doc(v));
    expect(faces.length).toBe(plain + 5);
    expect(Math.min(...faces.flatMap((f) => f.pts).map((q) => q[1]))).toBeCloseTo(-0.17);
    v.piers = []; v.openings = [{ ...newOpenings(v, 'window'), count: 1, walls: [0], sill: 3, tracery: false, room: false }];
    const stone = () => cutOpenings(v, doc(v), shell(v, 1).walls).parts.find((p) => p.mat === 'wall')!.faces.length, before = stone();
    v.openings[0].panel = 1;
    // the apron (four slabs and four edges), the band at its foot (five faces) and the four sides of the reveal; and the painted panel itself
    expect(cutOpenings(v, doc(v), shell(v, 1).walls).parts.find((p) => p.mat === 'plaque')!.faces[0].uv).toHaveLength(4);
    expect(stone()).toBe(before + 17);
    // no room for one under a window near the ground
    v.openings[0].sill = 1;
    expect(stone()).toBe(before);
  });
});
