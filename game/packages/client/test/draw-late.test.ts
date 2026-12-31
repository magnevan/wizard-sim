/** The cliff's rock drawn after the solid scene (kit-batch.ts), and which effects need the depth copied again (fx/stage.ts). */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { batchKit } from '../src/view3d/kit-batch';
import { draws, writesDepth } from '../src/view3d/fx/stage';

describe('drawLate', () => {
  it('gives only the marked material\'s batches a later order', () => {
    const kit = new THREE.Group(), rock = new THREE.MeshStandardMaterial(), wall = new THREE.MeshStandardMaterial();
    rock.userData.drawLate = true;
    for (const m of [rock, wall]) { const p = new THREE.Group(); p.add(new THREE.Mesh(new THREE.BoxGeometry(), m)); kit.add(p); }
    const order = (m: THREE.Material) => batch.meshes.filter((o) => (o as THREE.Mesh).material === m).map((o) => o.renderOrder);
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

describe('draws', () => {
  const box = new THREE.BoxGeometry(), mat = new THREE.MeshBasicMaterial(), under = (o: THREE.Object3D) => new THREE.Scene().add(new THREE.Group().add(o)) as THREE.Scene;
  it('says whether a scene of effects has anything to draw', () => {
    expect(draws(new THREE.Scene())).toBe(false);
    const m = new THREE.Mesh(box, mat);
    expect(draws(under(m))).toBe(true);
    m.visible = false; expect(draws(under(m))).toBe(false);
    m.visible = true; const s = under(m); s.children[0].visible = false; expect(draws(s)).toBe(false);
    expect(draws(under(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ visible: false }))))).toBe(false);
  });
  it('counts idle batches as nothing', () => {
    const many = new THREE.InstancedMesh(box, mat, 4); expect(draws(under(many))).toBe(true);
    many.count = 0; expect(draws(under(many))).toBe(false);
    const g = new THREE.InstancedBufferGeometry(); expect(draws(under(new THREE.Mesh(g, mat)))).toBe(true);
    g.instanceCount = 0; expect(draws(under(new THREE.Mesh(g, mat)))).toBe(false);
    const cut = new THREE.BufferGeometry(); cut.setDrawRange(0, 0); expect(draws(under(new THREE.Mesh(cut, mat)))).toBe(false);
  });
  it('sees points and lines too', () => {
    expect(draws(under(new THREE.Points(box, new THREE.PointsMaterial())))).toBe(true);
    expect(draws(under(new THREE.LineSegments(box, new THREE.LineBasicMaterial())))).toBe(true);
  });
});
