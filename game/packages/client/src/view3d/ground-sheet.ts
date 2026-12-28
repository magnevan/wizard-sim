/** A flat sheet laid on a land's drawn ground, which rises and falls over its level floors: a pool of light that would otherwise end in a torn line where the ground comes up through it. why: code/2026-12-27-foot-shade-on-bent-ground */
import * as THREE from 'three';
import { clearOf, reliefAt, reliefNow, riseBetween } from '../world/relief-map';

/** u between its corners. */
const STEP = 0.75;

/** A sheet `size` u across that lies on level ground, for `layOver`. */
export function groundSheet(size: number): THREE.PlaneGeometry {
  const n = Math.ceil(size / STEP);
  return new THREE.PlaneGeometry(size, size, n, n).rotateX(-Math.PI / 2);
}

/** Lay it over the ground round `at` (scene u), for a mesh that stands there unturned; what it already lies on costs nothing. */
export function layOver(g: THREE.PlaneGeometry, at: THREE.Vector3): void {
  const was = g.userData.lies as { at: THREE.Vector3; on: unknown } | undefined;
  if (was?.at.equals(at) && was.on === reliefNow()) return;
  g.userData.lies = { at: at.clone(), on: reliefNow() };
  const p = g.getAttribute('position'), mid = reliefAt(at.x, at.z);
  for (let i = 0; i < p.count; i++) { const x = at.x + p.getX(i), z = at.z + p.getZ(i); p.setY(i, riseBetween(x, z, at.x, at.z) - mid + clearOf(x, z)); }
  p.needsUpdate = true;
  g.computeBoundingSphere();
}
