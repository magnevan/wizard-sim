import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ballsOf, boxHolds, joined, patchOf, snapped, sunAxes } from '../src/view3d/shadow-keep';

const DIR = new THREE.Vector3(-30, 40, 22);
function sunOver(t: THREE.Vector3): THREE.DirectionalLight {
  const sun = new THREE.DirectionalLight();
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 200 }); sun.shadow.camera.updateProjectionMatrix();
  sun.position.copy(t).add(DIR); sun.target.position.copy(t); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  sun.shadow.updateMatrices(sun); return sun;
}

describe('the kept shadow map', () => {
  it('turns the sun\'s axes as three\'s shadow camera does, and moves its box by whole texels', () => {
    const axes = sunAxes(DIR), texel = 90 / 4096, e = sunOver(new THREE.Vector3(3, 1, 2)).shadow.camera.matrixWorld.elements;
    expect(axes[0].distanceTo(new THREE.Vector3(e[0], e[1], e[2]))).toBeLessThan(1e-6);
    expect(axes[1].distanceTo(new THREE.Vector3(e[4], e[5], e[6]))).toBeLessThan(1e-6);
    const bad: number[] = [];
    for (let i = 0; i < 200; i++) {
      const t = new THREE.Vector3(i * 1.37 - 90, Math.sin(i) * 5, i * 0.73), s = snapped(t, axes, texel);
      for (const a of axes) { const k = s.dot(a) / texel; if (Math.abs(k - Math.round(k)) > 1e-3) bad.push(i); }
      if (s.distanceTo(t) > texel) bad.push(i);
    }
    expect(bad).toEqual([]);
  });

  it('holds the box while the view is inside it, and lets go before the view leaves', () => {
    const cam = new THREE.PerspectiveCamera(30, 1.6, 1, 300), axes = sunAxes(DIR), held = new THREE.Vector3();
    const at = (x: number) => { cam.position.set(x, 40, 30); cam.lookAt(x, 0, 0); cam.updateMatrixWorld(); return boxHolds(held, axes, 45, cam, 0); };
    expect(at(0)).toBe(true); expect(at(3)).toBe(true); expect(at(60)).toBe(false);
  });

  it('puts back every texel a posed, skinned body or a plain mesh can have drawn on', () => {
    const bones = [new THREE.Bone(), new THREE.Bone()]; bones[0].add(bones[1]); bones[1].position.y = 1;
    const g = new THREE.CylinderGeometry(0.3, 0.3, 2, 8, 6).translate(0, 1, 0), n = g.attributes.position.count, ix: number[] = [], wt: number[] = [];
    for (let i = 0; i < n; i++) { const k = Math.min(1, g.attributes.position.getY(i) / 2); ix.push(0, 1, 0, 0); wt.push(1 - k, k, 0, 0); }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ix, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
    const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); m.add(bones[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones));
    const plain = new THREE.Mesh(new THREE.BoxGeometry(1, 4, 1), new THREE.MeshBasicMaterial());
    const cam = sunOver(new THREE.Vector3()).shadow.camera as THREE.OrthographicCamera, N = 4096, v = new THREE.Vector3(), out: string[] = [];
    for (let i = 0; i < 24; i++) {
      for (const o of [m, plain]) { o.position.set(i - 12, 0, 12 - i); o.rotation.y = i; o.scale.setScalar(1 + i / 12); }
      bones[1].rotation.set(i / 4, 0, i / 5); m.updateMatrixWorld(true); plain.updateMatrixWorld(true);
      for (const o of [m, plain]) {
        const p = patchOf(ballsOf(o)!, cam, N)!, pos = o.geometry.attributes.position;
        for (let k = 0; k < pos.count; k++) {
          o.getVertexPosition(k, v).applyMatrix4(o.matrixWorld).project(cam);
          const x = (v.x / 2 + 0.5) * N, y = (v.y / 2 + 0.5) * N;
          if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) out.push(`${o.type} pose ${i}: ${x.toFixed(0)},${y.toFixed(0)} outside`);
        }
      }
    }
    expect(out).toEqual([]);
  });

  it('joins patches that overlap, and leaves those far apart', () => {
    const p = (x0: number, y0: number, w: number) => ({ x0, y0, x1: x0 + w, y1: y0 + w });
    expect(joined([p(0, 0, 10), p(500, 0, 10), p(2, 2, 5), p(1, 0, 10)])).toEqual([p(500, 0, 10), { x0: 0, y0: 0, x1: 11, y1: 10 }]);
  });

  it('follows vertices as they are rewritten, and gives no bounds for instances, so all of the map is put back', () => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()), pos = m.geometry.attributes.position;
    m.frustumCulled = false; expect(Math.max(...ballsOf(m)!.map((b) => b.center.x))).toBe(0.5);
    pos.setX(0, 9); pos.needsUpdate = true; expect(Math.max(...ballsOf(m)!.map((b) => b.center.x))).toBe(9);
    expect(ballsOf(new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 4))).toBeNull();
  });
});
