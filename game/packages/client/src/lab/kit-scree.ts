/**
 * Fallen stones at a cliff's foot (kit-ground.ts cliffFoot lays them): each a weathered boulder, the hull of points
 * scattered over a squashed ball with its own lumps, so its faces are broken and its edges worn round, wider than tall,
 * turned its own way and sunk well into the ground, every one of them in one geometry. Pure geometry: kit-render.ts
 * gives it the cliff's painted rock.
 * why: code/2026-12-17-cliff-foot
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Scree } from './kit-ground';

/**
 * A stone's shape against its radius r: its length, width and height (least and most), how many points its hull is
 * taken from, how far each stands in or out (share of r), how far it may tip (rad), and how much of its height is sunk.
 */
export const SCREE_SHAPE = { long: [1.0, 1.35], wide: [0.8, 1.05], tall: [0.6, 0.85], points: 22, lump: 0.16, tip: 0.3, sink: 0.36 };

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/**
 * Every stone in one non-indexed geometry (positions in three's units: x, z in u, y by yOf), flat-shaded facets, with an
 * aSoil of 0 (the rock material reads it for its band of earth). About 40 triangles a stone.
 */
export function screeGeometry(stones: readonly Scree[], yOf: (m: number) => number): THREE.BufferGeometry {
  const S = SCREE_SHAPE, parts: Float32Array[] = [];
  const m = new THREE.Matrix4(), e = new THREE.Euler(), qt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  for (const s of stones) {
    let k = 0;
    const h = () => hash(s.seed * 91.7 + k * 1.618, s.x * 0.13 + s.y * 0.07 + k++ * 1.3);
    const lerp = (r: number[]) => r[0] + (r[1] - r[0]) * h();
    const L = s.r * lerp(S.long), W = s.r * lerp(S.wide), T = s.r * lerp(S.tall);
    // points spread evenly over the ball (a golden-angle spiral, turned its own way), each in or out by its own lump
    const pts: THREE.Vector3[] = [], spin = h() * Math.PI * 2;
    for (let i = 0; i < S.points; i++) {
      const y = 1 - (2 * (i + 0.5)) / S.points, rr = Math.sqrt(1 - y * y), a = spin + i * 2.39996, f = 1 + (h() - 0.5) * 2 * S.lump;
      pts.push(new THREE.Vector3(Math.cos(a) * rr * L * f, y * T * f, Math.sin(a) * rr * W * f));
    }
    const g = new ConvexGeometry(pts);
    const tipped = T;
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
