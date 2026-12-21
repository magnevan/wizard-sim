/**
 * Counts what every raycast tests, through one hook on three's Mesh and InstancedMesh raycasts, so a new raycast
 * anywhere is counted with no wiring: the triangles of each mesh whose bounding sphere the ray meets (as Mesh.raycast
 * tests them: its draw range, and with several materials its groups), added to `ray tris <tag>` under the tag the caller
 * set (rayTag in the sim's work.ts: aim, height, fader; else other). An instanced mesh counts through its per-instance
 * Mesh.raycast calls, so only the instances the ray reaches add triangles.
 *
 * It tests only while counting is on (work.ts workCount), so play pays one call. The patched functions are the prototype's own afterwards, so a check that a mesh's `raycast` is
 * `THREE.Mesh.prototype.raycast` (view3d/fade.ts) still holds. Install before anything captures the original.
 * why: code/2026-12-21-perf-work-gate
 */
import * as THREE from 'three';
import { rayTagNow, workAdd, workOn } from '@wizard-sim/sim';

const sphere = new THREE.Sphere(), at = new THREE.Vector3(), ray = new THREE.Ray();
const names = new Map<string, string>();

/** The triangles Mesh.raycast would try on `m`. */
function trianglesOf(m: THREE.Mesh): number {
  const g = m.geometry, total = g.index ? g.index.count : g.getAttribute('position')?.count ?? 0;
  const from = Math.max(0, g.drawRange.start), to = Math.min(total, g.drawRange.start + g.drawRange.count);
  if (!Array.isArray(m.material)) return Math.max(0, to - from) / 3;
  let n = 0;
  for (const grp of g.groups) n += Math.max(0, Math.min(grp.start + grp.count, to) - Math.max(grp.start, from));
  return n / 3;
}

let installed = false;
export function installRayCount(): void {
  if (installed) return;
  installed = true;
  const mesh = THREE.Mesh.prototype.raycast;
  THREE.Mesh.prototype.raycast = function (this: THREE.Mesh, rc: THREE.Raycaster, hits: THREE.Intersection[]): void {
    const g = this.geometry;
    if (workOn() && g && this.material !== undefined) {
      if (g.boundingSphere === null) g.computeBoundingSphere();
      sphere.copy(g.boundingSphere!).applyMatrix4(this.matrixWorld);
      ray.copy(rc.ray).recast(rc.near);
      if (sphere.containsPoint(ray.origin) || (ray.intersectSphere(sphere, at) && ray.origin.distanceToSquared(at) <= (rc.far - rc.near) ** 2)) {
        const tag = rayTagNow();
        let name = names.get(tag);
        if (!name) names.set(tag, (name = `ray tris ${tag}`));
        workAdd(name, trianglesOf(this));
      }
    }
    return mesh.call(this, rc, hits);
  };
}
