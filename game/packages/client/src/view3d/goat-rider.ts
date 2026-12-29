/** The goblin on the goat (animals.ts `goat-ridden`): one of the gang, sat on its back and holding on, in a straw hat that isn't his. why: design/2026-12-29-pots-and-the-hay */
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { model } from '../art/model-pose';
import { moodLit } from '../world/mood';

const WHO = 'raider-hooded';
/** His size against a goblin on foot, u from the goat's back to his hips, and how far he leans over its neck, rad. */
const SIZE = 0.82, SITS = 0.06, LEANS = 0.18;
/** Where each limb points, its bone, the next one along it, and the direction: x to his left, y up, z ahead. */
const LIMBS = [
  ['LeftUpLeg', 'LeftLeg', 0.72, -0.35, 0.6], ['LeftLeg', 'LeftFoot', 0.1, -1, -0.15], ['RightUpLeg', 'RightLeg', -0.72, -0.35, 0.6], ['RightLeg', 'RightFoot', -0.1, -1, -0.15],
  ['LeftArm', 'LeftForeArm', 0.3, -0.7, 0.65], ['LeftForeArm', 'LeftHand', -0.25, -0.15, 1], ['RightArm', 'RightForeArm', -0.3, -0.7, 0.65], ['RightForeArm', 'RightHand', 0.25, -0.15, 1],
] as const;

/** A farmer's straw hat, much too big for him. */
function hat(): THREE.Group {
  const g = new THREE.Group(), straw = new THREE.MeshStandardMaterial({ color: 0xd2ab55, roughness: 1, side: THREE.DoubleSide }), band = new THREE.MeshStandardMaterial({ color: 0x8c3b2e, roughness: 1 });
  const brim = new THREE.LatheGeometry([[0.3, 0.03], [0.46, 0], [0.62, -0.03], [0.7, 0.02], [0.69, 0.05], [0.46, 0.05], [0.3, 0.07]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
  const crown = new THREE.LatheGeometry([[0.36, -0.02], [0.35, 0.2], [0.26, 0.36], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 16), ring = new THREE.CylinderGeometry(0.362, 0.37, 0.08, 16, 1, true).translate(0, 0.07, 0);
  for (const [geo, m] of [[brim, straw], [crown, straw], [ring, band]] as const) { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); }
  moodLit(straw); moodLit(band);
  return g;
}

/** Sets him on `goat`'s back; false while he hasn't loaded. */
export function mount(goat: THREE.Object3D): boolean {
  const m = model(WHO), back = goat.getObjectByName('body');
  if (!m || !back) return false;
  const him = SkeletonUtils.clone(m.scene), seat = new THREE.Group(), bone = (n: string): THREE.Object3D => him.getObjectByName(n)!;
  const mixer = new THREE.AnimationMixer(him); mixer.clipAction(m.clips.get('walk')!).play(); mixer.setTime(0);
  him.traverse((o) => { const q = o as THREE.Mesh; o.raycast = () => {}; if (!q.isMesh) return; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; if (o.name.startsWith('hooked-blade')) o.visible = false; });
  // each limb turned in his own frame, from the body outwards
  him.updateMatrixWorld(true);
  const at = new THREE.Vector3(), to = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Quaternion();
  for (const [from, next, x, y, z] of LIMBS) {
    const b = bone(from); b.updateWorldMatrix(true, true);
    b.getWorldPosition(at); bone(next).getWorldPosition(to); to.sub(at).normalize();
    q.setFromUnitVectors(to, at.set(x, y, z).normalize()); b.parent!.getWorldQuaternion(up);
    b.quaternion.premultiply(up.clone().invert().multiply(q).multiply(up));
  }
  him.updateMatrixWorld(true);
  const hips = bone('Hips').getWorldPosition(new THREE.Vector3()), head = bone('Head'), top = bone('head_end').getWorldPosition(new THREE.Vector3());
  const h = hat(); h.position.copy(top).add(new THREE.Vector3(0, -0.1, 0)); h.rotation.set(-0.12, 0, 0.14); him.add(h); him.updateMatrixWorld(true); head.attach(h);
  him.position.sub(hips); seat.add(him);
  // (the goat's back: the highest of it at its middle)
  goat.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(goat), size = goat.scale.x, mid = back.getWorldPosition(new THREE.Vector3()), face = goat.rotation.y;
  seat.scale.setScalar(SIZE); seat.rotation.set(LEANS, face, 0, 'YXZ');
  seat.position.set(mid.x, goat.position.y + (box.max.y - goat.position.y) * 0.66 + SITS * size, mid.z);
  goat.parent!.add(seat); seat.updateMatrixWorld(true); back.attach(seat);
  return true;
}
