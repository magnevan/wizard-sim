/**
 * The fader's triangle index (view3d/ray-index.ts, fade.ts pieceMeets): for any segment it says "hit" exactly when
 * three's own raycast of the piece finds a hit within the segment, whatever the mesh's facing, transform or groups; and
 * its nearest hit (kit-scene.ts hitGround, the cursor on the ground) is three's nearest.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Fader } from '../src/view3d/fade';
import { partsOf } from '../src/view3d/ray-index';

/** A seeded random in [0, 1). */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** A rough cliff: a bumpy, folded sheet of n x n quads (2n² triangles), open, so facing matters. */
function sheet(n: number, r: () => number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(20, 12, n, n);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 0.7) * 2 + (r() - 0.5) * 1.5);
  return g;
}

/** Whether the fader's test of a piece says hit for the segment from `o` to `t` (less 0.3 u, as fade.ts asks). */
function fadeSays(f: Fader, piece: THREE.Object3D, o: THREE.Vector3, t: THREE.Vector3): boolean {
  const x = f as unknown as { rc: THREE.Raycaster; from: THREE.Vector3; pieceMeets(obj: THREE.Object3D, far: number): boolean };
  const far = t.distanceTo(o) - 0.3;
  x.from.copy(o);
  x.rc.set(o, t.clone().sub(o).normalize()); x.rc.far = far;
  return x.pieceMeets(piece, far);
}

function threeSays(piece: THREE.Object3D, o: THREE.Vector3, t: THREE.Vector3): boolean {
  const rc = new THREE.Raycaster(o, t.clone().sub(o).normalize(), 0, t.distanceTo(o) - 0.3);
  return rc.intersectObject(piece, true).length > 0;
}

/** The nearest hit on a piece's indexed meshes, in the world (as hitGround asks). */
function indexNearest(piece: THREE.Object3D, ray: THREE.Ray): THREE.Vector3 | null {
  let best: THREE.Vector3 | null = null;
  for (const { obj, idx } of partsOf(piece)) {
    if (!idx) continue;
    const p = idx.tri.nearest(ray.clone().applyMatrix4(obj.matrixWorld.clone().invert()), Infinity, new THREE.Vector3())?.applyMatrix4(obj.matrixWorld);
    if (p && (!best || p.distanceTo(ray.origin) < best.distanceTo(ray.origin))) best = p;
  }
  return best;
}

describe('fade ray index', () => {
  it('meets a piece exactly when three\'s raycast does', () => {
    const r = rng(7), wrong: string[] = [];
    let hits = 0, n = 0;
    const sides = [THREE.FrontSide, THREE.DoubleSide, THREE.BackSide];
    for (let k = 0; k < 8; k++) {
      const piece = new THREE.Group();
      const g = sheet(24, r);
      let mesh: THREE.Mesh;
      if (k === 5) {
        // two materials by group, one side each, and a draw range that leaves the last triangles out
        g.clearGroups(); const c = g.index!.count; g.addGroup(0, Math.floor(c / 6) * 3, 0); g.addGroup(Math.floor(c / 6) * 3, c, 1);
        g.setDrawRange(0, c - 300);
        mesh = new THREE.Mesh(g, [new THREE.MeshBasicMaterial({ side: THREE.FrontSide }), new THREE.MeshBasicMaterial({ side: THREE.BackSide })]);
      } else if (k === 6) {
        // interleaved positions, and an index of its own
        const flat = g.toNonIndexed(), p = flat.getAttribute('position'), buf = new THREE.InterleavedBuffer(new Float32Array(p.count * 4), 4);
        for (let i = 0; i < p.count; i++) buf.array.set([p.getX(i), p.getY(i), p.getZ(i), 0], i * 4);
        const ig = new THREE.BufferGeometry();
        ig.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0));
        ig.setIndex(Array.from({ length: p.count }, (_, i) => p.count - 1 - i));
        mesh = new THREE.Mesh(ig, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      } else if (k === 7) {
        // a mesh that opts out of raycasting (as the steps' contact film does) is never met
        mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        mesh.raycast = () => undefined;
        piece.add(new THREE.Mesh(sheet(20, r), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })).translateX(30));
      } else mesh = new THREE.Mesh(k === 4 ? g.toNonIndexed() : g, new THREE.MeshBasicMaterial({ side: sides[k % 3] }));
      mesh.position.set(r() * 4, 3, r() * 4); mesh.rotation.set(r() * 3, r() * 3, r() * 3); mesh.scale.set(1 + r(), 0.5 + r(), 1.5);
      piece.add(mesh);
      piece.position.set(1, 0, -2);
      piece.updateMatrixWorld(true);
      const f = new Fader([]);
      for (let i = 0; i < 400; i++) {
        const o = new THREE.Vector3((r() - 0.5) * 60, 20 + r() * 20, (r() - 0.5) * 60);
        const t = new THREE.Vector3((r() - 0.5) * 16, (r() - 0.5) * 8 + 3, (r() - 0.5) * 16);
        const a = fadeSays(f, piece, o, t), b = threeSays(piece, o, t);
        n++; if (b) hits++;
        if (a !== b) wrong.push(`piece ${k} ray ${i}: index ${a}, three ${b}`);
        const ray = new THREE.Ray(o, t.clone().sub(o).normalize()), near = indexNearest(piece, ray), want = new THREE.Raycaster(o, ray.direction).intersectObject(piece, true)[0]?.point ?? null;
        if (near === null || want === null ? near !== want : near.distanceTo(want) > 1e-6) wrong.push(`piece ${k} ray ${i}: nearest ${near?.toArray()}, three ${want?.toArray()}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(hits).toBeGreaterThan(n * 0.1);   // the rays do meet the pieces, often
    expect(hits).toBeLessThan(n * 0.9);
  });
});
