/**
 * How a mesh that spans much of the map is cut into tiles, each a list of its triangles, so that what is out of view is
 * left out (kit-batch.ts): one draw of the whole would grow with every piece of ground added anywhere.
 *
 * The tiles are squares of the plan in sizes that double (SIDE, 2 SIDE, 4 SIDE...). A triangle goes in the smallest size
 * no narrower than it, by its centre, so a floor's few long triangles don't widen the tiles of its many short ones; and a
 * tile left with under FEW triangles joins the one twice its size round it, as a draw call costs more than they do.
 * why: code/2026-12-24-ground-in-tiles
 */
import * as THREE from 'three';

/** The smallest tile's side (u). */
const SIDE = 64;
/** A tile of fewer triangles than this isn't worth a draw call of its own. */
const FEW = 512;
/** A mesh no wider than this stays whole, as does one of fewer than FEW triangles. */
const SPAN = 2 * SIDE;

/** Every triangle's corners, in order. */
export function cornersOf(g: THREE.BufferGeometry): Uint32Array {
  return g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);
}

/** The corners of each tile's triangles of `g`, placed by `m`, in the mesh's own order; null when it is best left whole. */
export function tilesOf(g: THREE.BufferGeometry, m: THREE.Matrix4): Uint32Array[] | null {
  const pos = g.attributes.position, ix = g.index, n = Math.floor((ix ? ix.count : pos.count) / 3);
  if (n < FEW) return null;
  if (!g.boundingBox) g.computeBoundingBox();
  const box = g.boundingBox!.clone().applyMatrix4(m), wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
  if (!(wide > SPAN)) return null;
  const top = Math.ceil(Math.log2(wide / SIDE)), at = (i: number) => (ix ? ix.getX(i) : i), e = m.elements;
  // each size's tiles, by place: the triangles in them
  const sizes = Array.from({ length: top + 1 }, () => new Map<string, number[]>());
  const put = (k: number, x: number, z: number, tris: number[]) => {
    const key = `${x},${z}`, l = sizes[k].get(key);
    if (l) for (const t of tris) l.push(t); else sizes[k].set(key, tris);
  };
  for (let t = 0; t < n; t++) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let c = 0; c < 3; c++) {
      const i = at(t * 3 + c), px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const x = e[0] * px + e[4] * py + e[8] * pz + e[12], z = e[2] * px + e[6] * py + e[10] * pz + e[14];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    const k = Math.min(top, Math.max(0, Math.ceil(Math.log2(Math.max(x1 - x0, z1 - z0) / SIDE)))), side = SIDE * 2 ** k;
    put(k, Math.floor((x0 + x1) / 2 / side), Math.floor((z0 + z1) / 2 / side), [t]);
  }
  for (let k = 0; k < top; k++) for (const [key, tris] of sizes[k]) {
    if (tris.length >= FEW) continue;
    const [x, z] = key.split(',').map(Number);
    put(k + 1, Math.floor(x / 2), Math.floor(z / 2), tris);
    sizes[k].delete(key);
  }
  const tiles = sizes.flatMap((s) => [...s.values()]);
  if (tiles.length < 2) return null;
  return tiles.map((tris) => {
    const out = new Uint32Array(tris.length * 3);
    tris.sort((a, b) => a - b).forEach((t, j) => { for (let c = 0; c < 3; c++) out[j * 3 + c] = at(t * 3 + c); });
    return out;
  });
}
