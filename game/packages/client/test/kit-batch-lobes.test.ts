import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchKit } from '../src/view3d/kit-batch';

describe('kit batching: the plants\' shadow lobes', () => {
  it('merges them by 32 u squares even when repeated, with their own material, and cuts one plant out', () => {
    const kit = new THREE.Group(), lobes = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), ball = new THREE.IcosahedronGeometry(1, 1);
    ball.setIndex([...Array(ball.attributes.position.count).keys()]);
    // four plants sharing one lobe shape: three in one square but different 16 u cells (one mirrored), one in the next square
    const plants = ([[4, 4], [20, 4], [4, 20], [40, 4]] as const).map(([x, z], i) => {
      const g = new THREE.Group(), m = new THREE.Mesh(ball, lobes); m.castShadow = true; g.add(m);
      g.position.set(x, 0, z); g.scale.x = i === 1 ? -1 : 1; g.userData.cat = 'foliage'; kit.add(g); return g;
    });
    const b = batchKit(kit), n = ball.index!.count;
    expect(b.meshes.some((m) => (m as unknown as THREE.BatchedMesh).isBatchedMesh)).toBe(false);
    expect(b.meshes.map((m) => m.geometry.index!.count).sort((p, q) => p - q)).toEqual([n, 3 * n]);
    expect(b.meshes.every((m) => m.material === lobes && m.castShadow)).toBe(true);
    const trio = b.meshes.find((m) => m.geometry.index!.count === 3 * n)!;
    const drawn = () => { const ix = trio.geometry.index!; let k = 0; for (let i = 0; i < ix.count; i += 3) if (ix.getX(i) !== ix.getX(i + 1)) k += 3; return k; };
    b.cut(plants[1], true); expect(drawn()).toBe(2 * n);
    b.cut(plants[1], false); expect(drawn()).toBe(3 * n);
  });
});
