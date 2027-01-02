/**
 * Things that move in their shader, drawn only while in view. Their meshes start uncullable and are drawn once wherever
 * they are, in the first frames behind the loading screen: a shader some GPUs only finish when it is drawn, and the
 * buffers three uploads then, would otherwise stop the game when the thing first came into view.
 * why: code/2026-12-22-water-in-tiles
 */
import * as THREE from 'three';

/** Leave `mesh` out of any view that doesn't see its bounds, once the game's camera (not a bake's) has drawn it one time. */
export function cullOnceDrawn(mesh: THREE.Mesh): void {
  mesh.frustumCulled = false; mesh.userData.once = true;
  mesh.onAfterRender = (_r, _s, camera) => {
    if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
    mesh.frustumCulled = true;
    delete (mesh as Partial<THREE.Mesh>).onAfterRender;
  };
}
