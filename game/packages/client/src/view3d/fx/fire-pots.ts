/**
 * The fire pots goblins throw (the sim's MISSILE.pot) and their chief's hams (MISSILE.ham), in flight. A pot: the pot itself, the one out of the goblin's hand. Its flame,
 * its trail and the shade where it lands are goblin-jobs.ts. Drawn from the world as it is.
 */
import * as THREE from 'three';
import { MAX_MISSILES, MISSILE, type World } from '@wizard-sim/sim';
import hamUrl from '../../../../../content/assets/goblins/ham.glb?url';
import potUrl from '../../../../../content/assets/goblins/firepot-pot.glb?url';
import { modelLoader } from '../../world/gltf';
import type { HeightAt } from './decal';
import { inFlight } from './from-sim';

/** How high the top of a pot's flight is, and the hand it leaves, u. */
const TOP = 3.4, HAND = 1.5;
/** Pots drawn at once; × the size it is in his hand, to be seen in the air. */
const CAP = 24, SIZE = 1.35;

/** How far along its flight pot j is, 0 to 1. */
export const potGone = (w: World, j: number, alpha: number): number => Math.min(1, Math.max(0, 1 - (w.missiles.life[j] - alpha) / w.missiles.arcR[j]));
/** How high a pot is over the ground under it, `u` of the way. */
export const potHigh = (u: number): number => HAND * (1 - u) + 0.2 + 4 * TOP * u * (1 - u);

export class FirePots {
  /** Lit, shadowed: in the world scene, at the sim's origin. */
  readonly group = new THREE.Group();
  private pots: THREE.InstancedMesh | null = null;
  private hams: THREE.InstancedMesh | null = null;
  private gone = false;
  private scenes: THREE.Object3D[] = [];
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly v = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly ax = new THREE.Vector3();

  constructor(private heightAt: HeightAt) {
    for (const [url, most] of [[potUrl, CAP], [hamUrl, 4]] as const) void modelLoader().loadAsync(url).then(({ scene }) => {
      this.scenes.push(scene);
      if (this.gone) { this.free(); return; }
      scene.updateMatrixWorld(true);
      let made: THREE.InstancedMesh | null = null;
      scene.traverse((o) => {
        if (made || !(o instanceof THREE.Mesh)) return;
        made = new THREE.InstancedMesh((o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld), o.material as THREE.Material, most);
        made.frustumCulled = false; made.castShadow = true; made.count = 0; made.visible = false;
      });
      // (the pots stay in the scene, so their shader is made with the others; the hams draw with the same one and come in as one is thrown)
      if (url === potUrl) { this.pots = made; if (made) this.group.add(made); } else this.hams = made;
    }).catch((e) => console.warn('nothing to throw', e));
  }

  update(w: World, t: number, alpha: number): void { this.throws(w, alpha, this.pots, MISSILE.pot); this.throws(w, alpha, this.hams, MISSILE.ham); }
  private throws(w: World, alpha: number, pots: THREE.InstancedMesh | null, of: number): void {
    if (!pots) return;
    const m = w.missiles;
    let n = 0;
    for (let j = 0; j < MAX_MISSILES && n < pots.instanceMatrix.count; j++) {
      if (!inFlight(w, j) || m.type[j] !== of) continue;
      const x = m.x[j] + (m.vx[j] * alpha) / 60, z = m.y[j] + (m.vy[j] * alpha) / 60, sp = Math.hypot(m.vx[j], m.vy[j]) || 1;
      // it tumbles forward along the way it goes
      this.q.setFromAxisAngle(this.ax.set(m.vy[j] / sp, 0, -m.vx[j] / sp), 7 * potGone(w, j, alpha) + (j % 5));
      pots.setMatrixAt(n++, this.m.compose(this.v.set(x, this.heightAt(x, z) + potHigh(potGone(w, j, alpha)), z), this.q, this.s.setScalar(SIZE)));
    }
    pots.count = n; pots.visible = n > 0;
    if (n && !pots.parent) this.group.add(pots); else if (!n && pots === this.hams) pots.removeFromParent();
    if (n) pots.instanceMatrix.needsUpdate = true;
  }

  /** Lets go of what the file brought: its geometry, material and textures. */
  private free(): void {
    for (const s of this.scenes) s.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const mat = o.material as THREE.MeshStandardMaterial;
      for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.aoMap]) t?.dispose();
      mat.dispose();
    });
  }

  dispose(): void { this.gone = true; this.hams?.geometry.dispose(); this.hams?.dispose(); this.pots?.geometry.dispose(); this.pots?.dispose(); this.free(); }
}
