/**
 * The lobby's backdrop, set up in a shot page of the start court (scripts/lobby-art.mjs calls it): nobody in the court,
 * the lobby's camera and sun (lobby-view.ts), and the trunk its third wizard sits on.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { View3D } from '../view3d/view3d';
import { TRUNK, VIEW } from '../lobby-view';

/** A travelling trunk: leather, with wooden slats and brass at its corners, straps and lock. */
function trunk(): THREE.Group {
  const g = new THREE.Group(), W = 1.5, H = 0.6, D = 0.85;
  const mat = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const hide = mat(0x3b1c10, 0.8), lid = mat(0x4a2613, 0.75), strap = mat(0x1c0f0b, 0.85), brass = mat(0xd9a03a, 0.35, 0.55);
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, r = 0.02) => {
    const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m);
    b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b);
  };
  box(W, H * 0.68, D, 0, H * 0.36, 0, hide, 0.04);
  box(W + 0.04, H * 0.34, D + 0.04, 0, H * 0.86, 0, lid, 0.07);
  box(W + 0.05, 0.035, D + 0.05, 0, H * 0.69, 0, brass, 0.012);
  for (const x of [-0.44, 0.44]) {
    box(0.13, H + 0.05, D + 0.07, x, H * 0.52, 0, strap, 0.03);
    box(0.17, 0.12, 0.03, x, H * 0.52, D / 2 + 0.04, brass);
  }
  box(0.2, 0.2, 0.04, 0, H * 0.66, D / 2 + 0.03, brass);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    box(0.13, 0.13, 0.13, x * (W / 2 - 0.04), 0.075, z * (D / 2 - 0.04), brass, 0.03);
    box(0.13, 0.13, 0.13, x * (W / 2 - 0.02), H - 0.02, z * (D / 2 - 0.02), brass, 0.03);
  }
  return g;
}

/** Take the picture: a data URL of the game's canvas. */
export function lobbyShot(view: View3D): string {
  const { scene, renderer, camera: { cam } } = view;
  // the people, wherever they hang: the skinned bodies' topmost group
  for (const c of [...scene.children]) {
    let people = false;
    c.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) people = true; });
    if (people) c.visible = false;
  }
  const at = new THREE.Vector3(...VIEW.at), t = trunk();
  t.position.set(at.x + TRUNK.x, at.y, at.z + TRUNK.z); t.rotation.y = TRUNK.turn; scene.add(t); t.updateMatrixWorld(true);
  const sun = scene.children.find((o): o is THREE.DirectionalLight => (o as THREE.DirectionalLight).isDirectionalLight)!;
  const far = sun.position.distanceTo(sun.target.position);
  sun.position.set(...VIEW.sun).normalize().multiplyScalar(far).add(sun.target.position); sun.updateMatrixWorld(true);
  cam.fov = VIEW.fov;
  cam.position.set(at.x + VIEW.cam[0], at.y + VIEW.cam[1], at.z + VIEW.cam[2]);
  cam.lookAt(at.x + VIEW.look[0], at.y + VIEW.look[1], at.z + VIEW.look[2]);
  cam.setViewOffset(VIEW.w, VIEW.h, VIEW.shift, 0, VIEW.w, VIEW.h);
  cam.updateMatrixWorld();
  view.render(); view.render();
  return renderer.domElement.toDataURL('image/png');
}
