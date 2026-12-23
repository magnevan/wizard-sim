import * as THREE from 'three';
import { expect, test } from 'vitest';
import { batteryTower, type TowerMats } from '../src/world/battery-tower';
import kit from '../../../../tools/kit/kit.json';

const mat = () => new THREE.MeshStandardMaterial();
const mats: TowerMats = { wall: mat(), dressed: mat(), gold: mat(), glass: mat(), brass: mat(), star: mat(), copper: mat() };

test('the battery tower fills the footprint and height the map gives it', () => {
  const box = new THREE.Box3().setFromObject(batteryTower(mats)), k = kit.pieces['setpiece.battery-tower'], half = k.footprint[0] / 2;
  expect(box.min.y).toBeCloseTo(0, 1);
  expect(box.max.y).toBeCloseTo(20, 0);   // 12 m, the spire's tip
  for (const v of [box.max.x, box.max.z, -box.min.x, -box.min.z]) { expect(v).toBeGreaterThan(half - 0.4); expect(v).toBeLessThan(half + 0.5); }
});

test('every piece of it is sound: no holes in the numbers, faces drawn on the side they are lit from', () => {
  const g = batteryTower(mats), bad: string[] = [];
  let tris = 0, back = 0;
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const p = m.geometry.getAttribute('position'), n = m.geometry.getAttribute('normal');
    tris += (m.geometry.index?.count ?? p.count) / 3;
    const ix = m.geometry.index, at = (k: number, a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => new THREE.Vector3().fromBufferAttribute(a, ix ? ix.getX(k) : k);
    for (let k = 0; k < (ix?.count ?? p.count); k += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => at(k + j, p)), way = b.sub(a).cross(c.sub(a));
      if (way.length() > 1e-5 && way.normalize().dot(at(k, n).add(at(k + 1, n)).add(at(k + 2, n)).normalize()) < 0) back++;
    }
    for (const a of [p, n]) if ([...a.array].some((v) => !Number.isFinite(v))) bad.push(o.name || 'a mesh');
  });
  expect(bad).toEqual([]);
  expect(back).toBe(0);
  expect(tris).toBeLessThan(40_000);
});
