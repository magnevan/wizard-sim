/**
 * The goblins' war drums (sim war-drum.ts): a barrel with a hide laced over it, that jumps as it is struck and flies apart in staves when it
 * breaks. Read from the world each frame; only the breaking runs on the view's clock.
 */
import * as THREE from 'three';
import { ARCH, KIND, MAX_BODIES, MAX_SEATS, T, beater, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import drumUrl from '../../../../content/assets/goblins/wardrum.glb?url';
import { modelLoader } from '../world/gltf';
import { WAR_BEAT } from './fx/goblin-jobs';

/** Drums drawn at once, staves each breaks into, and s they fly and then lie. */
const MOST = 8, STAVES = 12, FLIES = 0.7, LIES = 5;
const WOOD = '#8a5a30';

interface Wreck { x: number; y: number; at: number }

export class WarDrums {
  private group = tag(new THREE.Group(), 'props');
  private drums: THREE.InstancedMesh | null = null;
  private readonly staves: THREE.InstancedMesh;
  /** The drum in each slot, as last seen whole. */
  private readonly whole = new Map<number, { x: number; y: number }>();
  private wrecks: Wreck[] = [];
  private readonly o = new THREE.Object3D();

  constructor(private readonly parent: THREE.Object3D) {
    this.group.name = 'war-drums';
    void modelLoader().loadAsync(drumUrl).then(({ scene }) => {
      scene.updateMatrixWorld(true);
      scene.traverse((o) => { if (!this.drums && o instanceof THREE.Mesh) this.add(this.drums = new THREE.InstancedMesh((o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld), o.material as THREE.Material, MOST)); });
    }).catch((e) => console.warn('no war drums to draw', e));
    this.staves = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 0.75, 0.07), new THREE.MeshStandardMaterial({ color: WOOD, roughness: 0.95 }), MOST * STAVES);
    this.add(this.staves);
  }

  private add(m: THREE.InstancedMesh): void { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.raycast = () => {}; this.group.add(m); }

  sync(w: World, t: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.group.parent) this.parent.add(this.group);
    const b = w.bodies, o = this.o;
    let n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const up = b.kind[i] === KIND.enemy && b.arch[i] === ARCH.wardrum && b.hp[i] > 0, was = this.whole.get(i);
      if (!up) { if (was) { this.whole.delete(i); if (b.kind[i] === KIND.none || b.hp[i] <= 0) this.wrecks.push({ ...was, at: t }); } continue; }
      this.whole.set(i, { x: b.x[i], y: b.y[i] });
      if (!this.drums || n >= MOST) continue;
      const beat = beater(w, i) >= 0 ? ((b.grabHp[i] / T(1)) / WAR_BEAT) % 1 : 1, jump = 0.07 * Math.exp(-beat * 9) * Math.cos(beat * 40);
      o.position.copy(ground(b.x[i], b.y[i])); o.rotation.set(0, i * 1.7, 0); o.scale.set(1 + jump / 2, 1 - jump, 1 + jump / 2); o.updateMatrix();
      this.drums.setMatrixAt(n++, o.matrix);
    }
    if (this.drums) { this.drums.count = n; this.drums.instanceMatrix.needsUpdate = true; }
    this.wrecks = this.wrecks.filter((d) => t >= d.at && t - d.at < LIES).slice(-MOST);
    let k = 0;
    for (const d of this.wrecks) for (let q = 0; q < STAVES; q++) {
      const s = t - d.at, u = Math.min(1, s / FLIES), a = q * 2.399 + d.x, far = 0.4 + 1.3 * ((q * 0.618) % 1), out = u * (2 - u) * far, sink = Math.max(0, (s - LIES + 0.8) / 0.8);
      const at = ground(d.x + Math.cos(a) * out, d.y + Math.sin(a) * out);
      o.position.set(at.x, at.y + 0.05 + (1 - u) * 0.5 + 4 * u * (1 - u) * (0.7 + 0.5 * ((q * 0.37) % 1)) - sink * 0.2, at.z);
      o.rotation.set(Math.PI / 2 + (1 - u) * (4 + q), 0, a + (1 - u) * 5); o.scale.setScalar(1); o.updateMatrix();
      this.staves.setMatrixAt(k++, o.matrix);
    }
    this.staves.count = k; this.staves.instanceMatrix.needsUpdate = true;
  }

  hide(): void { this.group.removeFromParent(); this.whole.clear(); this.wrecks = []; }
}

/** Is there a war drum in this world? */
export const hasDrum = (w: World): boolean => { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] === ARCH.wardrum && b.kind[i] === KIND.enemy) return true; return false; };
