import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cragGeometry, cragWall, loadRocks } from '../src/world/kit-rocks';

beforeAll(async () => {
  await loadRocks(new THREE.Texture());
});

/** The highest rock over each place along a straight on x, a u apart, in front of or behind the line. */
const tops = (g: THREE.BufferGeometry, from: number, to: number) => {
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), out: number[] = [];
  mesh.updateMatrixWorld();
  for (let x = from; x <= to; x += 0.5) {
    let top = -Infinity;
    for (let z = -0.5; z <= 2; z += 0.25) { ray.set(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(mesh)[0]; if (hit) top = Math.max(top, hit.point.y); }
    out.push(top);
  }
  return out;
};

describe('the pass\'s cliffs of crags', () => {
  it('closes a straight and a bend without a gap', () => {
    const g = cragWall([[0, 0], [14, 0], [20, 8]], 5, 0, false, 2.4)!;
    for (const y of tops(g, 0, 14)) expect(y).toBeGreaterThan(2);
  });
  it('covers a short face, a tall one and one that stops at both ends', () => {
    for (const [long, h] of [[1, 5], [30, 20], [6, 3]]) {
      const g = cragWall([[0, 0], [long, 0]], h, 0, true, 1.2, [true, true])!;
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeGreaterThan(h * 0.9);
      expect(g.boundingBox!.min.y).toBeLessThan(0);
      expect([...g.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    }
  });
  it('stands a lone crag in the ground at about its height', () => {
    const g = cragGeometry(0.3, 6, 3, 4)!;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeLessThan(0);
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.5);
  });
});
