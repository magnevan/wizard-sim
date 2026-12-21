import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { geometry } from '../src/world/building/mesh';
import type { Face } from '../src/world/building/model';
import { batchKit } from '../src/view3d/kit-batch';

// a 2 m square of wall standing on its own ground, its piece placed 8 m below the scene's 0 (as in a pit)
const wall: Face[] = [{ pts: [[0, 0, 0], [2, 0, 0], [2, 0, 2], [0, 0, 2]], out: [0, -1, 0] }];

describe('kit batching', () => {
  it("keeps a building-system face's own height above its ground ('foot') when it bakes it into world space", () => {
    const mat = new THREE.MeshStandardMaterial();
    mat.onBeforeCompile = () => {};   // a surface shader of its own, as the stone's (surface.ts)
    const kit = new THREE.Group(), piece = new THREE.Group(), mesh = new THREE.Mesh(geometry(wall), mat);
    piece.position.y = -8 / 0.6; piece.add(mesh); kit.add(piece);
    const b = batchKit(kit);
    const out: THREE.Mesh[] = [];
    b.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh); });
    expect(out.length).toBe(1);
    const foot = out[0].geometry.getAttribute('foot'), pos = out[0].geometry.getAttribute('position');
    expect(foot).toBeTruthy();
    const bad: string[] = [];
    for (let i = 0; i < foot.count; i++) {
      const h = foot.getX(i), y = pos.getY(i) * 0.6;
      if (h < -1e-4 || h > 2 + 1e-4 || foot.getY(i) !== 1) bad.push(`vertex ${i}: foot ${h}, flag ${foot.getY(i)} (world y ${y.toFixed(2)} m)`);
    }
    expect(bad).toEqual([]);
  });
});
