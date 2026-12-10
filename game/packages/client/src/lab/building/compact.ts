/**
 * A building made compact for the game: its many part meshes (mesh.ts makes one for every course, pier set and opening
 * set of every volume, which the map editor picks and paints one by one) merged into one mesh for each material, with
 * the corners every face's triangles share stored once. The merged meshes stay in the building's own space, which its
 * surfaces' shaders read. A volume named in `keep` (a landing the game walks on) stays a group of its own.
 * why: code/2026-12-10-building-compact
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/** Merge the part meshes under `root` (a buildingGroup, or any group holding volumeGroups) in place. */
export function compactBuilding(root: THREE.Object3D, keep: ReadonlySet<string> = new Set()): void {
  const vols: THREE.Object3D[] = [];
  root.traverse((o) => { if (o.userData.vol !== undefined && !(o as THREE.Mesh).isMesh && o.parent) vols.push(o); });
  type Bucket = { parent: THREE.Object3D; mat: THREE.Material; cast: boolean; take: boolean; geos: THREE.BufferGeometry[] };
  const buckets = new Map<string, Bucket>();
  for (const v of vols) {
    const own = keep.has(v.userData.vol as string), parent = own ? v : v.parent!;
    for (const c of [...v.children]) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material) || m.userData.contact) continue;
      const key = `${parent.id}|${m.material.uuid}|${+m.castShadow}${+m.receiveShadow}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { parent, mat: m.material, cast: m.castShadow, take: m.receiveShadow, geos: [] }));
      // a part's own placing within its volume (none today) is baked into its corners
      m.updateMatrix();
      if (own ? !m.matrix.equals(IDENTITY) : !m.matrix.equals(IDENTITY) || !v.matrix.equals(IDENTITY)) m.geometry.applyMatrix4(own ? m.matrix : v.matrix.clone().multiply(m.matrix));
      b.geos.push(m.geometry);
      v.remove(m);
    }
    if (!own && !v.children.length) v.parent!.remove(v);
  }
  for (const b of buckets.values()) {
    const all = mergeGeometries(b.geos, false);
    if (!all) continue;
    const g = mergeVertices(all, 1e-4);
    all.dispose();
    for (const x of b.geos) x.dispose();
    g.computeBoundingBox(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, b.mat);
    m.castShadow = b.cast; m.receiveShadow = b.take;
    b.parent.add(m);
  }
}
const IDENTITY = new THREE.Matrix4();
