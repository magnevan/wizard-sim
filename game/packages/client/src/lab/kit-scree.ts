/**
 * Fallen stones at a cliff's foot (kit-ground.ts cliffFoot lays them): each a block broken off the cliff's columns, its
 * corners knocked off at random (the hull of a box's corners, each cut back by its own amount), longer than wide and
 * wide than tall, tipped over its own way and sunk into the ground, every one of them in one geometry. Pure geometry:
 * kit-render.ts gives it the cliff's painted rock.
 * why: code/2026-12-17-cliff-foot
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Scree } from './kit-ground';

/**
 * A stone's shape against its radius r: its length, width and height (least and most), how far each corner is cut back
 * (share of the smallest side), how far it may tip (rad), and how much of its height is sunk.
 */
export const SCREE_SHAPE = { long: [1.4, 1.9], wide: [1.0, 1.35], tall: [0.95, 1.35], cut: [0.2, 0.7], tip: 0.4, sink: 0.28 };

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * Every stone in one non-indexed geometry (positions in three's units: x, z in u, y by yOf), flat-shaded facets, with an
 * aSoil of 0 (the rock material reads it for its band of earth). About 30 to 40 triangles a stone.
 */
export function screeGeometry(stones: readonly Scree[], yOf: (m: number) => number): THREE.BufferGeometry {
  const S = SCREE_SHAPE, parts: Float32Array[] = [];
  const m = new THREE.Matrix4(), e = new THREE.Euler(), qt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (const s of stones) {
    let k = 0;
    const h = () => hash(s.seed * 91.7 + k * 1.618, s.x * 0.13 + s.y * 0.07 + k++ * 1.3);
    const lerp = (r: number[]) => r[0] + (r[1] - r[0]) * h();
    const L = s.r * lerp(S.long) / 2, W = s.r * lerp(S.wide) / 2, T = s.r * lerp(S.tall) / 2, mn = Math.min(L, W, T);
    // each corner of the box cut back along its three edges by its own amount: three points a corner
    const pts: THREE.Vector3[] = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const c = new THREE.Vector3(sx * L, sy * T, sz * W), a = mn * lerp(S.cut), b = mn * lerp(S.cut), d = mn * lerp(S.cut);
      pts.push(c.clone().setX(c.x - sx * a), c.clone().setY(c.y - sy * b), c.clone().setZ(c.z - sz * d));
    }
    const g = new ConvexGeometry(pts);
    const tipped = T * Math.cos(S.tip);   // (about the half height it stands at, tipped)
    qt.setFromEuler(e.set((h() - 0.5) * S.tip * 2, h() * Math.PI * 2, (h() - 0.5) * S.tip * 2));
    m.compose(new THREE.Vector3(s.x, yOf(s.h) + tipped * (1 - 2 * S.sink), s.y), qt, one);
    g.applyMatrix4(m);
    parts.push(g.getAttribute('position').array as Float32Array);
    g.dispose();
  }
  const pos = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { pos.set(p, o); o += p.length; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSoil', new THREE.BufferAttribute(new Float32Array(pos.length / 3), 1));
  geo.computeVertexNormals();   // (non-indexed: each facet flat, as broken rock)
  geo.computeBoundingSphere();
  return geo;
}
