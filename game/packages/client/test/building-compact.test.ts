import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { compactBuilding } from '../src/lab/building/compact';
import { volumeGroup } from '../src/lab/building/mesh';
import type { Building } from '../src/lab/building/model';
import { setLibrary } from '../src/lab/building/trim';

const BUILDINGS = join(__dirname, '../../../../tools/kit/buildings');
const NAMES = ['wall', 'roof', 'trim', 'gold', 'glass', 'frame', 'door', 'plaque', 'keystone', 'doorArt', 'capital', 'frieze', 'emblem'];

/** stone-demo as the game builds it, without the ground's shade (which needs a canvas). */
function demo(): THREE.Group {
  setLibrary(JSON.parse(readFileSync(join(BUILDINGS, 'mouldings.json'), 'utf8')).profiles);
  const doc = JSON.parse(readFileSync(join(BUILDINGS, 'stone-demo.building.json'), 'utf8')) as Building;
  const mats = Object.fromEntries(NAMES.map((n) => [n, new THREE.MeshBasicMaterial()])) as unknown as Parameters<typeof volumeGroup>[2];
  const g = new THREE.Group();
  for (const v of doc.volumes) g.add(volumeGroup(v, doc, mats));
  return g;
}
const meshes = (g: THREE.Object3D) => { const out: THREE.Mesh[] = []; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); }); return out; };
const tris = (m: THREE.Mesh) => (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
const corners = (m: THREE.Mesh) => m.geometry.getAttribute('position').count;
/** The area of every triangle, summed: the same surface drawn, however it is stored. */
function area(ms: THREE.Mesh[]): number {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let sum = 0;
  for (const m of ms) {
    const p = m.geometry.getAttribute('position'), ix = m.geometry.index;
    for (let t = 0; t < tris(m); t++) {
      const at = (k: number) => (ix ? ix.getX(t * 3 + k) : t * 3 + k);
      a.fromBufferAttribute(p, at(0)); b.fromBufferAttribute(p, at(1)); c.fromBufferAttribute(p, at(2));
      sum += b.sub(a).cross(c.sub(a)).length() / 2;
    }
  }
  return sum;
}

describe('a building made compact for the game', () => {
  it('draws the same surface in a mesh for each material, its shared corners stored once', () => {
    const g = demo(), before = meshes(g), n = before.reduce((s, m) => s + tris(m), 0), stored = before.reduce((s, m) => s + corners(m), 0), was = area(before);
    const kinds = new Set(before.map((m) => (m.material as THREE.Material).uuid)).size;
    compactBuilding(g);
    const after = meshes(g);
    expect(after.length).toBe(kinds);
    expect(after.length).toBeLessThan(before.length / 5);
    expect(after.reduce((s, m) => s + tris(m), 0)).toBe(n);
    expect(after.reduce((s, m) => s + corners(m), 0)).toBeLessThan(stored * 0.7);
    expect(area(after)).toBeCloseTo(was, 1);
    for (const m of after) { expect(m.castShadow).toBe(true); expect(m.geometry.getAttribute('edge')).toBeTruthy(); expect(m.geometry.getAttribute('lay')).toBeTruthy(); }
  });
  it('keeps a named volume (a landing the game walks on) as a group of its own', () => {
    const g = demo(), landing = g.children.find((c) => c.userData.vol === 'v7')!, was = area(meshes(landing));
    compactBuilding(g, new Set(['v7']));
    const kept = g.children.filter((c) => c.userData.vol !== undefined);
    expect(kept.map((c) => c.userData.vol)).toEqual(['v7']);
    expect(meshes(kept[0]).length).toBeGreaterThan(0);
    expect(area(meshes(kept[0]))).toBeCloseTo(was, 3);
  });
});
