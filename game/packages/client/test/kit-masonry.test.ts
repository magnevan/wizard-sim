import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { masonWall, type PierEnd } from '../src/lab/kit-masonry';

// The retaining walls' masonry (kit-masonry.ts): every face wound outward (a face wound the other way is culled and
// the part shows its inside), finite, and within the wall's own height.
const mats = { body: new THREE.MeshBasicMaterial(), dressed: new THREE.MeshBasicMaterial(), foot: new THREE.MeshBasicMaterial() };
const build = (ends: [PierEnd, PierEnd], h = 6, low = 0) => {
  const g = new THREE.Group();
  masonWall(g, 2, h, low, ends, mats, { x: 8, y: 4, dx: 1, dy: 0 });
  return g;
};

describe('masonry walls (kit-masonry.ts)', () => {
  it('winds every triangle the way its normal faces', () => {
    const bad: string[] = [];
    for (const ends of [[0, 0], [1, 0], [2, 3], [3, 2]] as [PierEnd, PierEnd][]) {
      build(ends).traverse((o) => {
        const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
        if (!geo) return;
        const p = geo.getAttribute('position'), n = geo.getAttribute('normal');
        for (let i = 0; i < p.count; i += 3) {
          const a = new THREE.Vector3().fromBufferAttribute(p, i), b = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
          const w = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
          if (w.lengthSq() < 1e-10) continue;
          if (w.dot(new THREE.Vector3().fromBufferAttribute(n, i)) <= 0) bad.push(`${ends} ${o.parent === null ? '' : o.name} tri ${i / 3}`);
        }
      });
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });
  it('stands between its footings and its coping, finite', () => {
    const b = new THREE.Box3().setFromObject(build([2, 1]));
    expect([b.min.y, b.max.y].every(Number.isFinite)).toBe(true);
    expect(b.max.y).toBeLessThanOrEqual((6 + 0.05) / 0.6 + 1e-6);
    expect(b.min.y).toBeGreaterThanOrEqual(-0.4 - 1e-6);
  });
  it('stands a pier only where asked, and none on a low wall', () => {
    const tris = (g: THREE.Group) => { let n = 0; g.traverse((o) => { const geo = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (geo) n += geo.getAttribute('position').count / 3; }); return n; };
    expect(tris(build([1, 0]))).toBeGreaterThan(tris(build([0, 0])));
    expect(tris(build([1, 0], 0.8))).toBe(tris(build([0, 0], 0.8)));
  });
});
