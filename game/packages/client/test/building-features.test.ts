import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { expand, footings, newFeature, newTurret, type Feature } from '../src/world/building/features';
import { volumeGroup } from '../src/world/building/mesh';
import { blank, defaultRoof, pushEdge, ridge, wound, type Building, type Pt, type Volume } from '../src/world/building/model';
import { pierSpans, roofLift, setLibrary, trimParts } from '../src/world/building/trim';
import lib from '../../../../tools/kit/buildings/mouldings.json';

setLibrary((lib as unknown as { profiles: Parameters<typeof setLibrary>[0] }).profiles);
const KIT = join(__dirname, '../../../../tools/kit');
// a hall 12 m east–west by 6 m, walls to 9 m, an A roof along x; its front (wall 2) faces plan +y
const hall = (...features: Feature[]): Volume => ({ id: 'h', name: 'hall', poly: [[0, 0], [12, 0], [12, 6], [0, 6]] as Pt[], base: 0, top: 9, roof: { ...defaultRoof(), kind: 'gable', axis: 'x', pitch: 50, eave: 0.3, verge: 0.3, thick: 0.2, finial: 1 },
  courses: [{ id: 'c1', name: 'plinth', profile: 'plinth', at: 0, from: 'base', scale: 1, wrap: true }, { id: 'c2', name: 'cornice', profile: 'cornice', at: 0, from: 'top', scale: 1, wrap: true }],
  openings: [{ id: 'o1', name: 'windows', kind: 'window', count: 3, width: 1.1, height: 2.2, sill: 1, head: 'round', depth: 0.3, frame: 0.06, mullions: 1 }], features });
const doc = (...volumes: Volume[]): Building => ({ ...blank('t'), cell: 1, volumes });
const kids = (b: Building, f: string) => b.volumes.filter((v) => v.id.startsWith(`h~${f}~`));
const v0 = hall();
/** building_features.py's ground volumes for a building; throws if python3 or the script fails, since compile.py would too. */
const ground = (d: Building): Volume[] => JSON.parse(execFileSync('python3', ['-c', 'import json,sys; from building_features import ground_volumes; print(json.dumps(ground_volumes(json.load(sys.stdin))))'], { cwd: KIT, input: JSON.stringify(d) }).toString());

/** Where building_features.py's ground volumes and features.ts's differ for a building: ids only on one side, or a different outline, height, steps or colonnade. */
function parity(d: Building): string[] {
  const py = ground(d) as { id: string; poly: Pt[]; base: number; top: number; steps?: { walls: number[] }; colonnade?: { walls: number[] } }[];
  const ts = expand(d).volumes.filter((v) => v.base <= 0.05 || v.colonnade), bad: string[] = [];
  const want = new Map(ts.map((v) => [v.id, v]));
  for (const v of py) {
    const t = want.get(v.id);
    if (!t) { bad.push(`${v.id}: only in python`); continue; }
    want.delete(v.id);
    if (JSON.stringify([v.poly, v.base, v.top, v.steps?.walls, v.colonnade?.walls]) !== JSON.stringify([t.poly, t.base, t.top, t.steps?.walls, t.colonnade?.walls])) bad.push(`${v.id}: differs`);
  }
  bad.push(...[...want.keys()].map((k) => `${k}: only in features.ts`));
  return bad;
}
describe('silhouette features', () => {
  it('a building without features is drawn as it is', () => {
    const d = doc(hall());
    expect(expand(d)).toBe(d);
    const h = hall({ ...newFeature(v0, 'chimneys', 1), hidden: true });
    expect(expand(doc(h)).volumes).toHaveLength(1);
  });
  it('a porch is a landing with steps down its front, a colonnade on it, and a door in the wall behind', () => {
    const f = newFeature(v0, 'porch', 1), d = expand(doc(hall(f))), [land, porch] = kids(d, f.id);
    expect(f.kind === 'porch' && f.wall).toBe(2);
    expect(land.base).toBe(0); expect(land.top).toBeCloseTo(0.45); expect(land.roof.kind).toBe('flat');
    // the landing reaches out of the front (y > 6) and its steps are on the wall facing +y
    expect(Math.max(...land.poly.map((p) => p[1]))).toBeGreaterThan(8);
    const s = land.steps!.walls[0], a = land.poly[s], b = land.poly[(s + 1) % 4];
    expect(a[1]).toBeCloseTo(b[1]); expect(a[1]).toBeGreaterThan(8);
    expect(porch.base).toBeCloseTo(0.45); expect(porch.colonnade).toBeTruthy(); expect(porch.colonnade!.walls).toHaveLength(3);
    const door = d.volumes[0].openings!.find((o) => o.kind === 'door')!;
    expect(door.walls).toEqual([2]); expect(door.sill).toBeCloseTo(0.45); expect(door.shift).toBeCloseTo(0);
    // the hall itself is untouched
    expect(hall(f).openings).toHaveLength(1);
  });
  it('turrets stand at every corner, corbelled out above the ground, under a spire', () => {
    const f = newTurret(v0, 1), parts = kids(expand(doc(hall(f))), f.id), bodies = parts.filter((v) => v.roof.kind === 'hip');
    expect(bodies).toHaveLength(4);
    expect(parts).toHaveLength(16);   // each with three corbel rings
    expect(bodies.every((v) => v.base === 4 && v.top === 9 + f.rise && v.poly.length === 8)).toBe(true);
    // each stands out past its corner, diagonally
    const c = bodies[0].poly.reduce((s, p) => [s[0] + p[0] / 8, s[1] + p[1] / 8], [0, 0]);
    expect(Math.hypot(c[0], c[1]) % 12).toBeGreaterThan(0.2);
  });
  it('a tower on a wall stands proud of it, with a belfry and spire above, and windows only on its outward faces', () => {
    const f = newFeature(v0, 'tower', 1) as Extract<Feature, { kind: 'tower' }>, [body, belfry] = kids(expand(doc(hall(f))), f.id);
    expect(Math.max(...body.poly.map((p) => p[1]))).toBeCloseTo(6 + f.out);
    expect(body.roof.kind).toBe('flat'); expect(belfry.base).toBe(body.top); expect(belfry.roof.kind).toBe('hip'); expect(belfry.poly).toHaveLength(8);
    // three outward faces: the front and the two sides
    expect(body.openings?.[0].walls).toHaveLength(3);
  });
  it('ridge chimneys stand on the ridge and rise above it', () => {
    const f = newFeature(v0, 'chimneys', 1) as Extract<Feature, { kind: 'chimneys' }>, d = doc(hall(f)), stacks = kids(expand(d), f.id).filter((v) => v.top - v.base > 1);
    const top = ridge(d.volumes[0], 1, d.volumes, roofLift(d.volumes[0], d));
    expect(stacks).toHaveLength(2);
    for (const s of stacks) { expect(s.top).toBeCloseTo(top + f.rise, 1); expect(s.poly.every((p) => Math.abs(p[1] - 3) < 0.5)).toBe(true); }
    // at the gables: one just inside each end wall
    const g = kids(expand(doc(hall({ ...f, place: 'gables' }))), f.id).filter((v) => v.top - v.base > 1);
    expect(g.map((v) => Math.round(v.poly[0][0] / 6))).toEqual(expect.arrayContaining([0, 2]));
  });
  it('a cross gable stands out of the wall from the ground, its ridge under the main one; flush, it rises from the wall top', () => {
    const f = newFeature(v0, 'crossGable', 1) as Extract<Feature, { kind: 'crossGable' }>, d = doc(hall(f)), [x] = kids(expand(d), f.id);
    expect(x.base).toBe(0); expect(x.roof.axis).toBe('y'); expect(Math.max(...x.poly.map((p) => p[1]))).toBeCloseTo(6 + f.out);
    expect(ridge(x, 1, [x], roofLift(x, d))).toBeLessThan(ridge(d.volumes[0], 1, d.volumes, roofLift(d.volumes[0], d)));
    expect(x.openings?.[0].rows).toBe(3);
    const [y] = kids(expand(doc(hall({ ...f, out: 0, width: 9 }))), f.id);
    expect(y.base).toBe(9);
    expect(ridge(y, 1, [y], 0)).toBeLessThan(ridge(d.volumes[0], 1, d.volumes, roofLift(d.volumes[0], d)));
  });
  it('a raised stretch stands on the wall top, inside the volume\'s ends', () => {
    const f = { ...newFeature(v0, 'raise', 1), at: 1 } as Feature, [r] = kids(expand(doc(hall(f))), f.id);
    expect(r.base).toBe(9); expect(r.top).toBeCloseTo(10.8);
    expect(Math.max(...r.poly.map((p) => p[0]))).toBeLessThan(12); expect(Math.min(...r.poly.map((p) => p[0]))).toBeCloseTo(10);
  });
  it('features follow the volume as its walls move', () => {
    const f = newFeature(v0, 'porch', 1), h = hall(f), before = kids(expand(doc(h)), f.id)[0].poly;
    h.poly = pushEdge(h.poly, 2, [0, 2])!;
    const after = kids(expand(doc(h)), f.id)[0].poly;
    after.forEach((p, i) => { expect(p[0]).toBeCloseTo(before[i][0]); expect(p[1]).toBeCloseTo(before[i][1] + 2); });
  });
  it('every feature on the demo hall builds clean meshes', () => {
    const d = JSON.parse(readFileSync(join(KIT, 'buildings/academy-hall-rich.building.json'), 'utf8')) as Building, full = expand(d), bad: string[] = [];
    const m = { wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial() };
    expect(full.volumes.length).toBeGreaterThan(20);
    for (const v of full.volumes) volumeGroup(v, full, m).traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g && !(g.getAttribute('position').array as Float32Array).every(Number.isFinite)) bad.push(v.id); });
    expect(bad).toEqual([]);
  });
  it('compile.py lays out the ground parts as features.ts does (building_features.py)', () => {
    const d = JSON.parse(readFileSync(join(KIT, 'buildings/academy-hall-rich.building.json'), 'utf8')) as Building;
    // plus a ground tower at the corners, a low turret (on the ground too), a flush gable, which has none, pavilions too
    // many for their wall, a porch's wall halfway between two (both round it the same way) and features missing a number
    const v = d.volumes[0], cg = newFeature(v, 'crossGable', d.cell) as Feature;
    v.features!.push({ ...newTurret(v, d.cell), id: 'f9', from: 0, shape: 'square' }, { ...newTurret(v, d.cell), id: 'f10', from: 1.2 }, { ...cg, id: 'f8', out: 0 } as Feature,
      { ...cg, id: 'f11', walls: undefined, count: 40, out: 0.4 } as Feature, ...(['width', 'count'] as const).map((k, i) => ({ ...cg, id: `f2${i}`, [k]: k === 'count' ? '2' : undefined }) as unknown as Feature));
    v.features = v.features!.map((f) => (f.kind === 'porch' ? { ...f, wall: 1.5 } : f));
    expect(parity(d)).toEqual([]);
  });
  it('compile.py agrees on features grown from an arcade and a pierced gatehouse (court-wing, court-gatehouse)', () => {
    const load = (n: string) => JSON.parse(readFileSync(join(KIT, `buildings/${n}.building.json`), 'utf8')) as Building;
    const wing = load('court-wing'), walk = wing.volumes.find((v) => v.arcade)!, gate = load('court-gatehouse'), arch = gate.volumes.find((v) => v.passages?.length)!;
    walk.features = [{ ...newTurret(walk, wing.cell), id: 'f1', from: 0 }, { ...(newFeature(walk, 'crossGable', wing.cell) as Feature), id: 'f2', out: 0.5 } as Feature];
    arch.features = [{ ...newFeature(arch, 'porch', gate.cell), id: 'f1' }, { ...newFeature(arch, 'tower', gate.cell), id: 'f2' }];
    expect(parity(wing)).toEqual([]);
    expect(parity(gate)).toEqual([]);
  });
  it('compile.py agrees on a bent outline with a slanted wall, and reads a null like a missing value', () => {
    // bent inward but not square-cornered: drawn whole (not as wings), its pavilions solid on both sides
    const bent: Volume = { ...hall({ ...(newFeature(v0, 'crossGable', 1) as Feature), id: 'g', walls: undefined, out: 0.5 } as Feature), poly: [[0, 0], [12, 0], [12, 6], [7, 6], [6, 3], [5, 6], [0, 6]] as Pt[] };
    const d = doc(bent);
    expect(kids(expand(d), 'g').length).toBeGreaterThan(0);
    expect(parity(d)).toEqual([]);
    const tower = { ...newFeature(v0, 'tower', 1), id: 't', along: null } as unknown as Feature, shed: Volume = { ...hall(tower), roof: { ...v0.roof, kind: 'shed', edge: null as unknown as number } };
    expect(parity(doc(shed))).toEqual([]);
    expect(kids(expand(doc(shed)), 't').length).toBeGreaterThan(0);
  });
  it('a feature of an unknown kind or missing a number is not grown, here or in compile.py', () => {
    const bad = [{ id: 'x', name: 'odd', kind: 'gazebo' }, { ...newFeature(v0, 'tower', 1), id: 'y', width: '3' }, { ...newFeature(v0, 'porch', 1), id: 'z', depth: undefined }, { ...newFeature(v0, 'chimneys', 1), id: 'w', walls: 'all' }] as unknown as Feature[];
    for (const f of bad) {
      const d = doc(hall(f));
      expect(expand(d)).toBe(d);
      expect(ground(d)).toHaveLength(1);
    }
  });
  it('a tower starting under head height stands on the ground; a turret corbel stays above it', () => {
    const low = kids(expand(doc(hall({ ...newTurret(v0, 1), id: 't1', from: 1.5 }))), 't1'), high = kids(expand(doc(hall({ ...newTurret(v0, 1), id: 't2', from: 2.4 }))), 't2');
    expect(low.map((v) => v.base)).toEqual([0, 0, 0, 0]);
    expect(Math.min(...high.map((v) => v.base))).toBeGreaterThan(1.5);
    expect(high.filter((v) => v.top <= 2.4 + 1e-6)).toHaveLength(12);
  });
  it('a corner pilaster under a corbelled turret still stands; one under a turret from the ground is buried', () => {
    const corners = { id: 'p1', name: 'corners', kind: 'pilaster', place: 'corners', width: 0.6, depth: 0.24, spacing: 3, from: 0, to: 0.5 } as NonNullable<Volume['piers']>[number];
    const piers = (from: number) => {
      const d = expand(doc({ ...hall({ ...newTurret(v0, 1), id: 't', from }), courses: [], openings: [], piers: [corners] }));
      return trimParts(d.volumes[0], d).filter((p) => p.key.startsWith('p:')).reduce((n, p) => n + p.faces.length, 0);
    };
    const bare = (() => { const d = doc({ ...hall(), courses: [], openings: [], piers: [corners] }); return trimParts(d.volumes[0], d).filter((p) => p.key.startsWith('p:')).reduce((n, p) => n + p.faces.length, 0); })();
    expect(bare).toBeGreaterThan(0);
    expect(piers(4)).toBe(bare);
    expect(piers(0)).toBeLessThan(bare);
  });
  it('cross gables are only as many as fit at 0.8 m wide or more', () => {
    const cg = { ...newFeature(v0, 'crossGable', 1), id: 'g', count: 30, walls: [2] } as Feature, many = kids(expand(doc(hall(cg))), 'g');
    expect(many).toHaveLength(10);
    for (const v of many) expect(Math.abs(v.poly[1][0] - v.poly[0][0]) + Math.abs(v.poly[1][1] - v.poly[0][1])).toBeGreaterThan(0.79);
    const stub: Volume = { ...hall({ ...cg, walls: undefined, count: 1 }), poly: [[0, 0], [1, 0], [1, 6], [0, 6]] as Pt[], roof: { ...v0.roof, axis: 'x' } };
    expect(kids(expand(doc(stub)), 'g')).toEqual([]);
  });
  it('the porch door stands clear of the pilasters on the demo hall', () => {
    const d = JSON.parse(readFileSync(join(KIT, 'buildings/academy-hall-rich.building.json'), 'utf8')) as Building, full = expand(d);
    const v = full.volumes.find((x) => x.id === 'v1')!, door = v.openings!.find((o) => o.kind === 'door' && o.id.endsWith('~door'))!;
    const w = wound(v.poly).map((p): Pt => [p[0] * d.cell, p[1] * d.cell]), i = door.walls![0], len = Math.hypot(w[(i + 1) % w.length][0] - w[i][0], w[(i + 1) % w.length][1] - w[i][1]);
    const tc = len / 2 + (door.shift ?? 0), piers = pierSpans(v, full, i, len, v.base + door.sill, v.base + door.sill + door.height);
    expect(piers.length).toBeGreaterThan(0);
    expect(piers.filter(([p0, p1]) => tc - door.width / 2 < p1 + 0.02 && tc + door.width / 2 > p0 - 0.02)).toEqual([]);
  });
  it('a volume over lower ground stands on a footing down to it, wearing its plinth at the foot', () => {
    const f = newFeature(v0, 'porch', 1), full = expand(doc(hall(f))), feet = footings(full, { h: 1.2, [`h~${f.id}~0`]: 0.6, nothing: 2 });
    expect(feet.map((v) => [v.id, v.base, v.top])).toEqual([['h~footing', -1.2, 0], [`h~${f.id}~0~footing`, -0.6, 0]]);
    expect(feet[0].courses?.map((c) => c.name)).toEqual(['plinth']);
    expect(feet[1].of).toBe('h');
    expect(footings(full, undefined)).toEqual([]);
  });
});
