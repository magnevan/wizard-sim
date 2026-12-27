import * as THREE from 'three';
import type { Scree } from './kit-ground';
import { inLandRock } from './land-look';

/**
 * Painted rock on the pass: along its low steps (kit-meadow-bank.ts outcrops says where), at its cliffs' feet, and standing alone. Each stone is one of a few light models from Astra's
 * sheets (tools/kit/fit_rocks.py), the small ones laid into one mesh a tile. why: docs/decisions/code/2026-12-27-painted-rocks.md
 */
interface Rock { pos: number[]; nor: number[]; uv: number[]; idx: number[] }
export type RockKind = 'ledge' | 'broken' | 'crag';
let sets: Record<RockKind, Rock[]> | null = null, mat: THREE.MeshStandardMaterial | null = null;
/** Fetch the shapes, once their picture is in (kit-render.ts loadKitArt). */
export async function loadRocks(sheet?: THREE.Texture): Promise<void> {
  if (!sheet || mat) return;
  sets = (await import('../../../../content/generated/rocks.json')).default as Record<RockKind, Rock[]>;
  mat = inLandRock(new THREE.MeshStandardMaterial({ name: 'rocks', map: sheet, roughness: 0.92, metalness: 0 }), false, false, true);
}
export const rockMat = (): THREE.MeshStandardMaterial | null => mat;

/** A stone's length against its radius, how far it may tip (rad), how much of its height is in the ground (a ledge: deep), how much taller a ledge and a block are made, how much of a ledge's depth is left (it stands in a step, where nobody walks, and not out on the way), and the way broken rock lies (rad, and how far either side): split along one bedding, a hillside's blocks all lean alike. */
const LAY = { long: [2.1, 2.7], tip: 0.2, sink: 0.15, deep: 0.3, tall: 1.35, block: 1.3, thin: 0.62, grain: [0.38, 0.16] };
/** The way the pass's beds run on the ground (tools/wilds/finds.mjs FOLD, the slate ribs). */
export const BEDS = [Math.cos(LAY.grain[0]), -Math.sin(LAY.grain[0])] as const;
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The stones in one geometry (x and z in u, y by yOf); null while the shapes aren't in. */
export function rockGeometry(stones: readonly Scree[], kind: RockKind, yOf: (m: number) => number): THREE.BufferGeometry | null {
  const tip = kind === 'ledge' ? 0.05 : LAY.tip;
  if (!sets || !stones.length) return null;
  const all = sets[kind], picks = stones.map((s) => all[Math.floor(hash(s.seed * 57.3, s.x * 0.17 + s.y * 0.31) * all.length)]);
  const n = picks.reduce((k, r) => k + r.pos.length / 3, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx: number[] = [];
  const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), at = new THREE.Vector3(), v = new THREE.Vector3(), by = new THREE.Vector3();
  let o = 0;
  stones.forEach((s, i) => {
    const r = picks[i], h = (k: number) => hash(s.seed * 91.7 + k * 1.618, s.x * 0.13 + s.y * 0.07 + k * 1.3), size = s.r * (LAY.long[0] + (LAY.long[1] - LAY.long[0]) * h(0));
    let top = 0;
    for (let k = 1; k < r.pos.length; k += 3) top = Math.max(top, r.pos[k]);
    q.setFromEuler(e.set((h(1) - 0.5) * 2 * tip, kind === 'ledge' ? LAY.grain[0] + (h(2) - 0.5) * 2 * LAY.grain[1] : h(2) * Math.PI * 2, (h(3) - 0.5) * 2 * tip));
    m.compose(at.set(s.x, yOf(s.h) - (kind === 'ledge' ? LAY.deep : LAY.sink) * top * size * (kind === 'ledge' ? LAY.tall : LAY.block), s.y), q, kind === 'ledge' ? by.set(size, size * LAY.tall, size * LAY.thin) : by.set(size, size * LAY.block, size));
    for (const k of r.idx) idx.push(o + k);
    for (let k = 0; k < r.pos.length; k += 3, o++) {
      v.fromArray(r.pos, k).applyMatrix4(m).toArray(pos, o * 3);
      v.fromArray(r.nor, k).divide(by).normalize().applyQuaternion(q).toArray(nor, o * 3);
      uv[o * 2] = r.uv[(k / 3) * 2]; uv[o * 2 + 1] = r.uv[(k / 3) * 2 + 1];
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** A crag's height against its painted shape's (least and most), and how much of it is in the ground. */
const CRAG = { tall: [0.8, 1.2], sink: 0.1 };
/** A crag that stands alone, `w` by `d` u and about `H` tall, on its own middle, its beds lying as all the pass's do; null while the shapes aren't in. */
export function cragGeometry(seed: number, w: number, d: number, H: number): THREE.BufferGeometry | null {
  const all = sets?.crag;
  if (!all?.length) return null;
  // (the last, a stack, is the narrow one)
  const r = all[w < d ? all.length - 1 - Math.floor(hash(seed, 3) * 2) : Math.floor(hash(seed, 3) * (all.length - 1))], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(r.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(r.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(r.uv, 2));
  g.setIndex(r.idx); g.computeBoundingBox();
  const long = Math.max(w, d * 0.8), tall = Math.min(CRAG.tall[1], Math.max(CRAG.tall[0], (H * (0.75 + 0.3 * hash(seed, 7))) / (g.boundingBox!.max.y * long)));
  g.scale(long, long * tall, long); g.translate(0, -CRAG.sink * g.boundingBox!.max.y, 0);   // (its box is scaled with it)
  return g.rotateY(LAY.grain[0] + (hash(seed, 11) - 0.5) * 2 * LAY.grain[1]);
}
