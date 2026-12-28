/**
 * The camera for what is worked out over level ground (fluid.ts's air, fluid-water.ts's drops) but lies on a hillside: the picture is sheared up
 * and down by `lean` (u up for each u along x and z, then the x and z it stays level at). Nothing in the air knows of the slope.
 * why: code/2026-12-28-slopes-between-shelves
 */
import * as THREE from 'three';

const eye = new THREE.PerspectiveCamera(), shear = new THREE.Matrix4();
eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
export function leaned(cam: THREE.Camera, { x, y, z, w }: THREE.Vector4): THREE.Camera {
  if (!x && !y) return cam;
  const c = cam as THREE.PerspectiveCamera;
  eye.near = c.near; eye.far = c.far; eye.projectionMatrix.copy(c.projectionMatrix); eye.projectionMatrixInverse.copy(c.projectionMatrixInverse);
  shear.set(1, 0, 0, 0, x, 1, y, -x * z - y * w, 0, 0, 1, 0, 0, 0, 0, 1);
  eye.matrixWorldInverse.multiplyMatrices(c.matrixWorldInverse, shear); eye.matrixWorld.copy(eye.matrixWorldInverse).invert();
  return eye;
}
