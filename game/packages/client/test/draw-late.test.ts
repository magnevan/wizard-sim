/** The cliff's rock drawn after the solid scene (kit-batch.ts), and which effects need the depth copied again (fx/stage.ts). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { batchKit } from '../src/view3d/kit-batch';
import { writesDepth } from '../src/view3d/fx/stage';

describe('drawLate', () => {
  it('gives only the marked material\'s batches a later order', () => {
    const kit = new THREE.Group(), rock = new THREE.MeshStandardMaterial(), wall = new THREE.MeshStandardMaterial();
    rock.userData.drawLate = true;
    for (const m of [rock, wall]) { const p = new THREE.Group(); p.add(new THREE.Mesh(new THREE.BoxGeometry(), m)); kit.add(p); }
    const order = (m: THREE.Material) => batch.group.children.filter((o) => (o as THREE.Mesh).material === m).map((o) => o.renderOrder);
    const batch = batchKit(kit);
    expect(order(wall)).toEqual([0]);
    expect(order(rock)[0]).toBeGreaterThan(0);
  });
});

describe('writesDepth', () => {
  const scene = (o: THREE.Object3D) => { const s = new THREE.Scene(), g = new THREE.Group(); g.add(o); s.add(g); return s; };
  const box = new THREE.BoxGeometry();
  it('is true only for something shown that writes depth', () => {
    const solid = new THREE.Mesh(box, new THREE.MeshStandardMaterial());
    expect(writesDepth(scene(solid))).toBe(true);
    expect(writesDepth(scene(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ depthWrite: false }))))).toBe(false);
    solid.visible = false;
    expect(writesDepth(scene(solid))).toBe(false);
    expect(writesDepth(new THREE.Scene())).toBe(false);
  });
  it('skips an instanced mesh with no copies', () => {
    const m = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial(), 4);
    m.count = 0;
    expect(writesDepth(scene(m))).toBe(false);
    m.count = 1;
    expect(writesDepth(scene(m))).toBe(true);
  });
});
