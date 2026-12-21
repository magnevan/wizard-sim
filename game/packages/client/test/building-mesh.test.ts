import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { blank, defaultRoof, type Building, type Pt, type Volume } from '../src/world/building/model';
import { M, volumeGroup } from '../src/world/building/mesh';
import { mergeBuilding } from '../src/world/building/place';
import { setLibrary } from '../src/world/building/trim';
import lib from '../../../../tools/kit/buildings/mouldings.json';

// 6 m by 3.6 m, 5 m tall, flat-topped
const box = (top = 5): Volume => ({ id: 'b', name: 'box', poly: [[0, 0], [5, 0], [5, 3], [0, 3]] as Pt[], base: 0, top, roof: { ...defaultRoof(), kind: 'flat' } });
const doc = (v: Volume): Building => ({ ...blank('t'), cell: 1.2, plinth: false, volumes: [v] });
const mats = () => ({ wall: new THREE.MeshBasicMaterial(), roof: new THREE.MeshBasicMaterial(), trim: new THREE.MeshBasicMaterial() });
const meshes = (g: THREE.Group) => g.children as THREE.Mesh[];

describe('building meshes', () => {
  it('gives every wall texture coordinates in metres: v is the height, u runs along the wall', () => {
    const v = box(), m = mats(), walls = meshes(volumeGroup(v, doc(v), m)).find((c) => c.material === m.wall)!;
    const pos = walls.geometry.getAttribute('position'), uv = walls.geometry.getAttribute('uv'), bad: string[] = [];
    expect(uv.count).toBe(pos.count);
    for (let i = 0; i < pos.count; i += 3) {
      // a triangle's edges are as long in texture coordinates (metres) as in the world (units over M)
      for (const [a, b] of [[i, i + 1], [i + 1, i + 2]]) {
        const world = Math.hypot(pos.getX(a) - pos.getX(b), pos.getY(a) - pos.getY(b), pos.getZ(a) - pos.getZ(b)) / M, tex = Math.hypot(uv.getX(a) - uv.getX(b), uv.getY(a) - uv.getY(b));
        if (Math.abs(world - tex) > 1e-4) bad.push(`edge ${a}-${b}: ${world.toFixed(3)} m in the world, ${tex.toFixed(3)} in texture`);
      }
      // and up the wall is up the texture
      for (const [a, b] of [[i, i + 1], [i + 1, i + 2]]) {
        const dy = (pos.getY(a) - pos.getY(b)) / M, dv = uv.getY(a) - uv.getY(b);
        if (Math.abs(dy - dv) > 1e-4) bad.push(`edge ${a}-${b}: rises ${dy.toFixed(3)} m, v by ${dv.toFixed(3)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('dresses a low flat block (a landing, a step) all round, and a tall one only on top', () => {
    const count = (v: Volume) => { const m = mats(), g = meshes(volumeGroup(v, doc(v), m)); return { wall: g.filter((c) => c.material === m.wall).length, trim: g.filter((c) => c.material === m.trim).length }; };
    expect(count(box(0.6))).toEqual({ wall: 0, trim: 2 });
    expect(count(box(5))).toEqual({ wall: 1, trim: 1 });
  });
});

describe('a building merged for the game', () => {
  it('draws stone-demo as a mesh per material, its landing apart, with the same triangles in fewer vertices', () => {
    setLibrary((lib as unknown as { profiles: Parameters<typeof setLibrary>[0] }).profiles);
    const d = JSON.parse(readFileSync(join(__dirname, '../../../../tools/kit/buildings/stone-demo.building.json'), 'utf8')) as Building;
    const names = ['wall', 'roof', 'trim', 'gold', 'glass', 'frame', 'door', 'plaque', 'keystone', 'doorArt', 'capital', 'frieze', 'emblem'] as const;
    const m = Object.fromEntries(names.map((n) => [n, new THREE.MeshBasicMaterial({ name: n })])) as Record<(typeof names)[number], THREE.Material>;
    // buildingGroup's layout without the ground's shade (a canvas picture)
    const g = new THREE.Group(), inner = new THREE.Group();
    for (const v of d.volumes) if (v.poly.length >= 3) inner.add(volumeGroup(v, d, m));
    inner.position.set(3, 0, -2);
    g.add(inner);
    const all = (o: THREE.Object3D) => { const r: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) r.push(c as THREE.Mesh); }); return r; };
    const tris = (ms: THREE.Mesh[]) => ms.reduce((s, x) => s + (x.geometry.index ?? x.geometry.getAttribute('position')).count / 3, 0);
    const verts = (ms: THREE.Mesh[]) => ms.reduce((s, x) => s + x.geometry.getAttribute('position').count, 0);
    const before = all(g), box0 = new THREE.Box3().setFromObject(g), t0 = tris(before), v0 = verts(before);
    const mats0 = new Set(before.map((x) => x.material)), landingMats = new Set(inner.children.find((c) => c.userData.vol === 'v7')!.children.map((c) => (c as THREE.Mesh).material));
    mergeBuilding(g, new Set(['v7']));
    const after = all(g), box1 = new THREE.Box3().setFromObject(g);
    expect(before.length).toBeGreaterThan(100);
    expect(after.length).toBe(mats0.size + landingMats.size);
    expect(inner.children.map((c) => c.userData.vol ?? '')).toEqual(['', 'v7']);
    expect(after.every((x) => x.castShadow && x.receiveShadow && x.geometry.index)).toBe(true);
    expect(tris(after)).toBe(t0);
    expect(verts(after)).toBeLessThan(v0 * 0.7);
    expect(box1.min.distanceTo(box0.min) + box1.max.distanceTo(box0.max)).toBeLessThan(1e-6);
    // the same corners with the same attributes: each merged mesh, unwound, is its source meshes' corners end to end
    const bad: string[] = [];
    for (const grp of inner.children) for (const x of grp.children as THREE.Mesh[]) {
      const flat = x.geometry.toNonIndexed(), mat = x.material as THREE.Material;
      const src = before.filter((b) => b.material === mat && (grp.userData.vol === 'v7') === (b.parent!.userData.vol === 'v7'));
      for (const a of ['position', 'normal', 'uv', 'edge', 'lay']) {
        const got = flat.getAttribute(a).array, parts = src.map((b) => b.geometry.getAttribute(a).array);
        const n = parts.reduce((s, p) => s + p.length, 0);
        if (got.length !== n) { bad.push(`${mat.name} ${a}: ${got.length} values, ${n} wanted`); continue; }
        let worst = 0, i = 0;
        for (const p of parts) for (let k = 0; k < p.length; k++, i++) worst = Math.max(worst, Math.abs(got[i] - p[k]));
        if (worst > 0) bad.push(`${mat.name} ${a}: off by ${worst}`);
      }
    }
    expect(bad).toEqual([]);
    setLibrary({});
  });
});

describe('a plinth in the trim mesh', () => {
  it('adds no mesh to a merged building: its faces are in the trim, marked to wear the plinth stone', () => {
    const v = box(), m = mats();
    const count = (d: Building) => { const g = new THREE.Group(), inner = new THREE.Group(); inner.add(volumeGroup(v, d, m)); g.add(inner); mergeBuilding(g); let n = 0; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; }); return n; };
    expect(count({ ...doc(v), plinth: undefined })).toBe(count(doc(v)));
    const plinth = meshes(volumeGroup(v, { ...doc(v), plinth: undefined }, m)).find((c) => c.userData.stone === 'c:plinth')!;
    expect(plinth.material).toBe(m.trim);
    const foot = plinth.geometry.getAttribute('foot');
    expect(Array.from({ length: foot.count }, (_, i) => foot.getY(i)).every((y) => y === 2)).toBe(true);
  });
});
