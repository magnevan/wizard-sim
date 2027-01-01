/** The practice dummy (sim KIND.dummy): a breastplate on straw and a cross foot, in place of the stand-in capsule, which goes on standing for it where the cursor asks. */
import * as THREE from 'three';
import dummyUrl from '../../../../content/generated/meshy/kit/training-dummy.glb?url';
import { modelLoader } from '../world/gltf';

/** How much of the kit's size it has, for a wizard's height; and how far a blow rocks it, rad. */
const SIZE = 0.88, ROCKS = 0.16;
/** How much lighter than its model: dark bronze is lost against the practice floor. */
const LIGHT = 1.9;
let art: THREE.Mesh | null = null, asked = false;

function load(): void {
  if (asked) return;
  asked = true;
  void modelLoader().loadAsync(dummyUrl).then(({ scene }) => scene.traverse((o) => { if (!art && o instanceof THREE.Mesh) art = o; })).catch((e) => console.warn('no practice dummy to draw', e));
}

/** Dresses a body's stand-in as the dummy once its model is there, and shows what is done to it. `flash`: 0 to 1, from a hit. */
export function strawDummy(stand: THREE.Mesh, colour: THREE.Color, flash: number): void {
  load();
  let straw = stand.userData.straw as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  if (!straw) {
    if (!art || !stand.parent) return;
    straw = new THREE.Mesh(art.geometry as THREE.BufferGeometry, (art.material as THREE.MeshStandardMaterial).clone());
    straw.scale.setScalar(SIZE); straw.castShadow = straw.receiveShadow = true; straw.raycast = () => {};
    stand.parent.add(straw); stand.userData.straw = straw;
    (stand.material as THREE.Material).visible = false;
  }
  straw.material.color.copy(colour).multiplyScalar(LIGHT); straw.material.emissive.setScalar(flash * 0.5);
  straw.rotation.x = -ROCKS * flash;
}
/** Its body is taken away. */
export function dropStraw(stand: THREE.Mesh): void { const straw = stand.userData.straw as THREE.Mesh | undefined; if (straw) { straw.removeFromParent(); (straw.material as THREE.Material).dispose(); delete stand.userData.straw; } }
