import { describe, expect, test } from 'vitest';
import * as fs from 'fs';
import * as THREE from 'three';
import { baseCourses, buildingTufts, clearFeet, contactFilm, feetOf, hull } from '../src/lab/kit-contact';
import { setKitPieces, standsOnFloor, type KitData } from '../src/lab/kit-render';
import { groundSolids } from '../src/lab/building/contact';
import type { Building } from '../src/lab/building/model';

const M = 1 / 0.6;
const mat = new THREE.MeshStandardMaterial();
// a box in metres: centre x, z, size w, d, from y0 to y1
const box = (x: number, z: number, w: number, d: number, y0: number, y1: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w * M, (y1 - y0) * M, d * M), mat);
  m.position.set(x * M, ((y0 + y1) / 2) * M, z * M);
  return m;
};
const group = (...ms: THREE.Mesh[]) => { const g = new THREE.Group(); g.add(...ms); return g; };
// a thing standing on the floor at `floor` m: a 1 m box with a 2 m one on top, its foot the lower box
const thing = (floor: number, x = 0) => { const g = group(box(0, 0, 1, 1, 0, 0.5), box(0, 0, 2, 2, 0.5, 1)); g.position.set(x * M, floor * M, 0); return g; };
const inside = (pts: [number, number][], x: number, z: number) => {
  let on = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > z) !== (pts[j][1] > z) && x < ((pts[j][0] - pts[i][0]) * (z - pts[i][1])) / (pts[j][1] - pts[i][1]) + pts[i][0]) on = !on;
  return on;
};

describe('contact at the foot', () => {
  test('hull keeps the outline and drops the inside', () => {
    expect(hull([[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]])).toHaveLength(4);
  });
  test("a thing's foot is its lowest part, not its widest, laid on its floor", () => {
    clearFeet();
    const f = feetOf(thing(2, 5), 2, 'box');
    expect(f).toHaveLength(1);
    expect(f[0].h).toBe(2);
    const xs = f[0].pts.map((p) => p[0]);
    expect(Math.min(...xs)).toBeGreaterThan(4.4); expect(Math.max(...xs)).toBeLessThan(5.6);
  });
  test('a thing sunk in its floor is cut at the floor, and its film lies on the floor', () => {
    clearFeet();
    const g = group(box(0, 0, 1.2, 1.2, -0.15, 0.6));
    const f = feetOf(g, 0, 'sunk');
    expect(f).toHaveLength(1);
    expect(f[0].h).toBe(0);
    const y = contactFilm(f).mesh!.geometry.getAttribute('position').getY(0) / M;
    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(0.02);
  });
  test('a thing off its floor gets no foot', () => {
    clearFeet();
    expect(feetOf(thing(3), 2, 'box')).toEqual([]);
  });
  test('legs are feet of their own: a cot stands on four, with no film under it', () => {
    clearFeet();
    const legs = [[-0.9, -0.35], [0.9, -0.35], [-0.9, 0.35], [0.9, 0.35]].map(([x, z]) => box(x, z, 0.05, 0.05, 0, 0.45));
    const f = feetOf(group(...legs, box(0, 0, 1.9, 0.8, 0.4, 0.5)), 0, 'cot');
    expect(f).toHaveLength(4);
    expect(f.some((ft) => inside(ft.pts, 0, 0))).toBe(false);
  });
  test('an open piece gets no film across its opening: a tent of posts and a back wall, open at the front', () => {
    clearFeet();
    // 6 x 5 m: four corner posts, a canvas wall down to the ground along the back (z = 2.5), the roof well up
    const posts = [[-3, -2.5], [3, -2.5], [-3, 2.5], [3, 2.5]].map(([x, z]) => box(x, z, 0.15, 0.15, 0, 2.4));
    const f = feetOf(group(...posts, box(0, 2.5, 6, 0.05, 0, 2.4), box(0, 0, 6.2, 5.2, 2.4, 2.5)), 0, 'tent');
    expect(f.length).toBeGreaterThanOrEqual(3);   // the front posts, and the back wall with its posts
    // nothing in the tent, nor across its open front
    for (const [x, z] of [[0, 0], [0, -2.5], [-1.5, -2.5], [1.5, -2.5], [0, 1.5]]) expect(f.some((ft) => inside(ft.pts, x, z))).toBe(false);
    // and the back wall's foot is there
    expect(f.some((ft) => inside(ft.pts, 0, 2.5))).toBe(true);
  });
  test('the film rings each foot, dark against it and clear at its edge, and is laid as a film', () => {
    clearFeet();
    const { mesh } = contactFilm([...feetOf(thing(0), 0, 'box'), ...feetOf(thing(0, 4), 0, 'box')]);
    const col = mesh!.geometry.getAttribute('color') as THREE.BufferAttribute;
    const a = Array.from({ length: col.count }, (_, i) => col.getW(i));
    expect(Math.max(...a)).toBeGreaterThan(0.6); expect(Math.min(...a)).toBe(0);
    const m = mesh!.material as THREE.Material;
    expect(m.transparent).toBe(true); expect(m.depthWrite).toBe(false);
    expect(mesh!.userData.noFade).toBe(true);
    expect(mesh!.renderOrder).toBeLessThan(1);   // under the glyph lines' glow
  });
  test("a building's lawn lap runs along its walls' outside, never inside another of its pieces", () => {
    // an L of two pieces meeting: [0,4]x[0,2] and [0,2]x[2,4] (metres), the shade's parent standing at (10, 0)
    const g = new THREE.Group(), inner = new THREE.Group(), shade = new THREE.Mesh();
    shade.userData = { contact: true, solids: [[[0, 0], [4, 0], [4, 2], [0, 2]], [[0, 2], [2, 2], [2, 4], [0, 4]]] };
    inner.add(shade); inner.position.set(10 * M, 0, 0); g.add(inner);
    const tufts = buildingTufts(g, 0);
    expect(tufts.length).toBeGreaterThan(80);
    const inL = (x: number, y: number) => (x > 10 && x < 14 && y > 0 && y < 2) || (x > 10 && x < 12 && y >= 2 && y < 4);
    expect(tufts.filter((t) => inL(t.x / M + t.nx * 0.12, t.y / M + t.ny * 0.12)).length).toBe(0);
  });
});

describe('contact by rule on the shipped scenes', () => {
  const kit = JSON.parse(fs.readFileSync(new URL('../../../../tools/kit/kit.json', import.meta.url), 'utf8'));
  setKitPieces(kit.pieces ?? kit);
  const opening = JSON.parse(fs.readFileSync(new URL('../src/lab/kit-opening.json', import.meta.url), 'utf8')) as KitData;
  test('in the opening, what stands on the floor gets a foot, and plants in the ground, pictures and trees do not', () => {
    const standing = new Set(opening.instances.filter(standsOnFloor).map((it) => it.p));
    for (const p of ['setpiece.infirmary-well', 'setpiece.infirmary-tent-shell', 'dress.cot', 'dress.planter-trough', 'setpiece.topiary', 'dress.garth-sundial', 'vignette.lamp']) if (opening.instances.some((it) => it.p === p)) expect(standing, p).toContain(p);
    for (const p of standing) expect(p).not.toMatch(/\.tree-|^(edge|sweep|cliff|joint|connector|glyph|building|vine)\./);
    expect(standing.size).toBeGreaterThan(20);
  });
  test("an arcade's seam rings its piers, not its open arches: the cloister's walls stand on less than its footprint", () => {
    const doc = JSON.parse(fs.readFileSync(new URL('../../../../tools/kit/buildings/start-cloister.building.json', import.meta.url), 'utf8')) as Building;
    const area = (pl: [number, number][]) => Math.abs(pl.reduce((s, p, k) => { const q = pl[(k + 1) % pl.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const foot = doc.volumes.filter((v) => v.poly.length >= 3 && v.base <= 0.05).reduce((s, v) => s + area(v.poly.map((p) => [p[0] * doc.cell, p[1] * doc.cell])), 0);
    expect(groundSolids(doc).reduce((s, pl) => s + area(pl), 0)).toBeLessThan(foot * 0.95);
  });
});

describe('base courses', () => {
  const feet = (g: THREE.Group, k: string) => { clearFeet(); return feetOf(g, 0, k); };
  test('a box standing square on the ground (a planter) gets a low base course round its foot', () => {
    const f = feet(group(box(0, 0, 1, 1, 0, 0.8)), 'planter');
    expect(f).toHaveLength(1);
    expect(f[0].box).toBe(true);
    const faces = baseCourses(f), z = faces.flatMap((x) => x.pts.map((p) => p[2])), xs = faces.flatMap((x) => x.pts.map((p) => p[0]));
    expect(faces.length).toBeGreaterThan(0);
    expect(Math.max(...z)).toBeGreaterThan(0.08 - 1e-6);
    expect(Math.max(...z)).toBeLessThan(0.121);
    // standing out a few cm past the box's side (0.5 m from its middle)
    expect(Math.max(...xs)).toBeGreaterThan(0.52);
    expect(Math.max(...xs)).toBeLessThan(0.56);
  });
  test('legs, a moulded base of its own, or a building-sized foot get none', () => {
    const legs = group(...[[-0.4, -0.4], [0.4, -0.4], [0.4, 0.4], [-0.4, 0.4]].map(([x, z]) => box(x, z, 0.08, 0.08, 0, 0.45)), box(0, 0, 1, 1, 0.45, 0.5));
    expect(baseCourses(feet(legs, 'stool'))).toHaveLength(0);
    const flared = group(box(0, 0, 1, 1, 0, 0.15), box(0, 0, 0.6, 0.6, 0.15, 1));
    expect(baseCourses(feet(flared, 'urn'))).toHaveLength(0);
    expect(baseCourses(feet(group(box(0, 0, 4, 4, 0, 3)), 'hut'))).toHaveLength(0);
  });
});
