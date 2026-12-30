/** The pitchforks in the villagers' hands as the gang loses its leaders (sim neighbours.ts): stood on their butts beside them, and carried upright as they walk. */
import * as THREE from 'three';
import { FOLK_DOES, KIND, MAX_BODIES, MAX_SEATS, folkDoes, type World } from '@wizard-sim/sim';
import forkUrl from '../../../../content/assets/goblins/pitchfork.glb?url';
import { tag } from '../census';
import { modelLoader } from '../world/gltf';
import { moodLit } from '../world/mood';

/** u: how far off the ground it is as they walk, and how far from them it is held if their hand isn't known; and rad it leans forward as they walk. */
const FORK = { up: 0.22, off: 0.62, leans: 0.16 };
/** At once, at most. */
const MOST = 24;

/** Of what a body does, what it can't do with one in its hand. */
const BUSY: readonly number[] = [FOLK_DOES.cowers, FOLK_DOES.rises, FOLK_DOES.gives, FOLK_DOES.tends, FOLK_DOES.fetches, FOLK_DOES.tied, FOLK_DOES.frees];
export const holdsFork = (f: { does: number; fork?: boolean } | undefined): boolean => !!f?.fork && !BUSY.includes(f.does);

export class Pitchforks {
  private mesh: THREE.InstancedMesh | null = null;
  private readonly o = new THREE.Object3D();
  constructor(parent: THREE.Object3D) {
    void modelLoader().loadAsync(forkUrl).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if (this.mesh || !(o instanceof THREE.Mesh)) return;
        const m = this.mesh = new THREE.InstancedMesh((o.geometry as THREE.BufferGeometry).applyMatrix4(o.matrixWorld), o.material as THREE.Material, MOST);
        moodLit(o.material as THREE.Material); tag(m, 'props'); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; m.raycast = () => {}; parent.add(m);
      });
    }).catch((e) => console.warn('no pitchforks', e));
  }
  /** `at`: where body i is drawn; `hands`: where its two hands are, if they are known; `struck`: u that it lifts its own to bring it down (chair.ts forkUp). */
  update(w: World, at: (i: number) => readonly [number, number], ground: (x: number, y: number) => THREE.Vector3, hands: (i: number) => readonly THREE.Vector3[] | null | undefined, struck: (i: number) => number): void {
    if (!this.mesh) return;
    let n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES && n < MOST; i++) {
      const f = w.bodies.kind[i] === KIND.ally ? folkDoes(w, i) : undefined;
      if (!holdsFork(f)) continue;
      const a = w.bodies.face[i] * Math.PI * 2, [x, y] = at(i), h = hands(i)?.[1], walks = f!.does === FOLK_DOES.goes, foot = ground(x + Math.cos(a + 0.7) * FORK.off, y + Math.sin(a + 0.7) * FORK.off);
      if (h) { foot.x = h.x; foot.z = h.z; }
      this.o.position.set(foot.x, foot.y + (walks ? FORK.up : struck(i)), foot.z);
      this.o.rotation.set(0, -a + Math.PI / 2, 0); if (walks) this.o.rotateX(FORK.leans);
      this.o.updateMatrix(); this.mesh.setMatrixAt(n++, this.o.matrix);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
