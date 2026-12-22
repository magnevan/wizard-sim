import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { arcadeBays, newArcade, newPassage, passageCuts, walkSolids, withArches } from '../src/world/building/arcade';
import { blank, defaultRoof, shell, wound, type Building, type Pt, type Volume } from '../src/world/building/model';
import { cutOpenings } from '../src/world/building/openings';
import { rangeOf, type RangeOpts } from '../src/world/building/range';
import { newCourse, trimParts } from '../src/world/building/trim';

// a cloister walk 12 m by 3.6 m, 4 m to the eaves, open to the north (wall 0) and the west (wall 3)
const walk = (): Volume => ({ id: 'a', name: 'walk', poly: [[0, 0], [12, 0], [12, 3.6], [0, 3.6]] as Pt[], base: 0, top: 4, roof: { ...defaultRoof(), kind: 'shed', edge: 0, pitch: 22 }, arcade: { ...newArcade(), walls: [0, 3] } });
// a gatehouse 5 m by 3 m, 7 m tall, a passage through from north to south
const gate = (): Volume => ({ id: 'g', name: 'gate', poly: [[0, 0], [5, 0], [5, 3], [0, 3]] as Pt[], base: 0, top: 7, roof: { ...defaultRoof(), kind: 'gable', axis: 'y', pitch: 50 }, passages: [{ ...newPassage({} as Volume), width: 3, height: 4 }] });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, volumes });
const finite = (fs: { pts: number[][]; out: number[] }[]) => fs.flatMap((f) => [...f.pts.flat(), ...f.out]).every(Number.isFinite);

describe('building arcades', () => {
  it('arches stand evenly between piers on the arcaded walls, clear of the corners', () => {
    const v = walk(), bays = arcadeBays(v, doc(v));
    const north = bays.filter((b) => b.wall === 0), west = bays.filter((b) => b.wall === 3);
    // 12 m less two end piers of 0.75 m is 10.5 m: four arches of 2.175 m with three 0.6 m piers
    expect(north).toHaveLength(4); expect(west).toHaveLength(1);
    expect(north[0].t0).toBeCloseTo(0.75); expect(north[3].t1).toBeCloseTo(11.25);
    for (let k = 1; k < north.length; k++) expect(north[k].t0 - north[k - 1].t1).toBeCloseTo(0.6);
    // each crown stays 0.2 m under the wall top
    expect(bays.every((b) => b.zs + (b.t1 - b.t0) / 2 <= 3.8 + 1e-9)).toBe(true);
    // a wall too low for an arch to spring 0.8 m up stays shut
    v.top = 1.6; expect(arcadeBays(v, doc(v))).toHaveLength(0);
  });
  it('the walls are cut through, with inner walls, soffits and no face crossing an arch', () => {
    const v = walk(), d = doc(v), s = shell(v, 1, d.volumes), r = withArches(v, d, cutOpenings(v, d, s.walls));
    expect(finite(r.walls) && r.parts.every((p) => finite(p.faces))).toBe(true);
    // no wall face has a point inside an arch's opening (a hair in from its edges)
    const bays = arcadeBays(v, d);
    const inside = (p: number[]) => bays.some((b) => {
      const t = b.wall === 0 ? p[0] : 3.6 - p[1], into = b.wall === 0 ? p[1] : p[0], w = b.t1 - b.t0, tc = (b.t0 + b.t1) / 2;
      return into > -1e-6 && into < 0.6 + 1e-6 && t > b.t0 + 0.02 && t < b.t1 - 0.02 && p[2] > 0.02 && p[2] < b.zs + Math.sqrt(Math.max(0, (w / 2) ** 2 - (t - tc) ** 2)) - 0.02;
    });
    const mids = r.walls.map((f) => [0, 1, 2].map((k) => f.pts.reduce((a, p) => a + p[k], 0) / f.pts.length));
    expect(mids.filter(inside)).toEqual([]);
    // inner walls face inward, 0.6 m in
    expect(r.walls.some((f) => f.out[1] > 0.99 && f.pts.every((p) => Math.abs(p[1] - 0.6) < 1e-6))).toBe(true);
    expect(r.parts.find((p) => p.key === 'a:arcade')!.faces.length).toBeGreaterThan(20);
  });
  it('a plinth stops at the arches', () => {
    const v = walk(); v.courses = [newCourse(v, 'plinth')];
    const north = trimParts(v, doc(v)).find((p) => p.key.startsWith('c:'))!.faces.flatMap((f) => f.pts).filter((p) => Math.abs(p[1]) < 0.3);
    const b = arcadeBays(v, doc(v)).find((x) => x.wall === 0)!;
    expect(north.some((p) => p[0] > b.t0 + 0.05 && p[0] < b.t1 - 0.05)).toBe(false);
  });
  it('only the piers and the shut walls stand in the way', () => {
    const v = walk(), solid = walkSolids(v, doc(v))!;
    const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0) / 2);
    const total = solid.reduce((s, p) => s + area(p), 0);
    // the ring of walls 0.6 m thick round 12 x 3.6 is 17.28 m²; the arches take 4 x 2.175 + 2.1 m, 0.6 deep
    expect(total).toBeCloseTo(17.28 - 0.6 * (4 * 2.175 + 2.1), 3);
  });
});

describe('gate passages', () => {
  it('runs through to the far wall, cut on both faces', () => {
    const v = gate(), d = doc(v), [c] = passageCuts(v, d);
    expect(c.far).toBe(2); expect(c.d0).toBeCloseTo(3); expect(c.d1).toBeCloseTo(3);
    expect([c.t0, c.t1]).toEqual([1, 4]);
    const r = withArches(v, d, cutOpenings(v, d, shell(v, 1, d.volumes).walls));
    // nothing of the north or south wall is left in the way's lower part
    const blocking = r.walls.filter((f) => Math.abs(f.out[1]) > 0.99).filter((f) => { const m = [0, 1, 2].map((k) => f.pts.reduce((a, p) => a + p[k], 0) / f.pts.length); return m[0] > 1.05 && m[0] < 3.95 && m[2] < 2.4; });
    expect(blocking).toEqual([]);
    expect(finite(r.parts.flatMap((p) => p.faces) as never)).toBe(true);
    // the plan less the way: two pieces 1 m wide either side
    const solid = walkSolids(v, d)!;
    expect(solid).toHaveLength(2);
  });
  it('a grand entrance adds archivolts and shafts on both faces, ribs and lamps inside, and still walks the same', () => {
    const v = gate(); v.poly = [[0, 0], [5, 0], [5, 8], [0, 8]]; v.passages![0] = { ...v.passages![0], orders: 2, ribs: 2, lamps: true };
    const d = doc(v), r = withArches(v, d, cutOpenings(v, d, shell(v, 1, d.volumes).walls)), parts = r.parts.filter((p) => p.key === 'g:g1');
    const faces = (mat: string) => parts.filter((p) => p.mat === mat).flatMap((p) => p.faces);
    // the capitals (gilt, both faces): two orders, two sides, two faces, six faces a box; a lantern on both walls of four ribs' gaps,
    // each with lit glass (a box, uv 0..1 on every face), an iron bracket and cap, and gilt trim
    expect(faces('frame').length).toBeGreaterThanOrEqual(2 * 2 * 2 * 6 + 4 * 2 * 6);
    expect(faces('lit')).toHaveLength(4 * 2 * 6);
    expect(faces('lit').every((f) => f.uv?.length === 4)).toBe(true);
    expect(faces('iron').length).toBeGreaterThan(4 * 2 * 6);
    // the lanterns stand out of the side walls (x 1 and 4) into the way, but less than a metre, above a wizard's head and under the springing (2.5)
    const lamp = [...faces('iron'), ...faces('lit')].flatMap((f) => f.pts);
    expect(lamp.every((p) => p[0] > 0.9 && p[0] < 4.1 && (p[0] < 2 || p[0] > 3) && p[2] > 1 && p[2] < 2.45)).toBe(true);
    // the archivolts stand out of both faces (y < 0 north, y > 8 south); nothing of them stands inside the way
    const pts = faces('wall').flatMap((f) => f.pts);
    expect(pts.some((p) => p[1] < -0.2)).toBe(true); expect(pts.some((p) => p[1] > 8.2)).toBe(true);
    expect(pts.filter((p) => p[0] > 1.01 && p[0] < 3.99 && p[2] < 1.7 && p[1] < -0.01)).toEqual([]);
    expect(finite(r.parts.flatMap((p) => p.faces) as never)).toBe(true);
    expect(walkSolids(v, d)).toEqual(walkSolids({ ...v, passages: [{ ...v.passages![0], orders: 0, ribs: 0, lamps: false }] }, d));
  });
  it('is left out where it does not fit', () => {
    const v = gate(); v.passages![0].width = 4.6; expect(passageCuts(v, doc(v))).toHaveLength(0);
    v.passages![0].width = 3; v.passages![0].height = 6.9; expect(passageCuts(v, doc(v))).toHaveLength(0);
  });
});

// The compiled opening (tools/kit/compile.py) against the court's own building files: the pieces room.py walls in for an
// arcade or a pierced volume must be the ones the game draws. Fails once a building changes after the scene was
// compiled (run compose.py opening, compile.py opening --room, then npm run content:build).
describe('arcades in the game', () => {
  it("the opening walls in the court's arcades and gate passages where the building files put them", async () => {
    const scene = (await import('../src/world/kit-opening.json')).default as unknown as { instances: { p: string; x: number; y: number; rot: number; src: string; range?: RangeOpts }[]; buildings: { src: string; building: string; solid?: { vol: string; poly: number[][] }[] }[] };
    const same = (a: number[][], b: number[][]) => a.length === b.length && a.every((p) => b.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01));
    const bad: string[] = [], seen = new Set<string>();
    for (const b of scene.buildings.filter((x) => ['court-wing', 'court-gatehouse', 'court-hall'].includes(x.building))) {
      const it = scene.instances.find((i) => i.src === b.src)!;
      const file = rangeOf(JSON.parse(readFileSync(join(__dirname, `../../../../tools/kit/buildings/${b.building}.building.json`), 'utf8')) as Building, it.range);
      const dd: Pt = [Math.cos(it.rot), Math.sin(it.rot)];
      const all = file.volumes.flatMap((v) => v.poly).map((p) => [p[0] * file.cell, p[1] * file.cell]);
      const mx = (Math.min(...all.map((p) => p[0])) + Math.max(...all.map((p) => p[0]))) / 2, my = (Math.min(...all.map((p) => p[1])) + Math.max(...all.map((p) => p[1]))) / 2;
      const place = (p: Pt): Pt => [it.x + ((p[0] - mx) * dd[1] + (p[1] - my) * dd[0]) / 0.6, it.y + (-(p[0] - mx) * dd[0] + (p[1] - my) * dd[1]) / 0.6];
      for (const v of file.volumes) {
        const want = walkSolids(v, file);
        if (!want) continue;
        seen.add(b.building);
        const got = (b.solid ?? []).filter((s) => s.vol === v.id).map((s) => s.poly), w = want.map((pl) => pl.map(place));
        if (got.length !== w.length || w.some((pl) => !got.some((g) => same(pl, g)))) bad.push(`${b.src} ${v.id}`);
      }
    }
    expect([...seen].sort()).toEqual(['court-gatehouse', 'court-hall', 'court-wing']);
    expect(bad).toEqual([]);
    void wound;
  });
});
