/**
 * The old soldier of the guards' yard (sim yard-lesson.ts): no body, so he is posed here from w.bout, with a wooden practice
 * sword in his hand. He watches the drum; the goblin that flies off it knocks him down, and he sits hurt where he fell till
 * he is brought down to the infirmary's well (patients.ts draws him there).
 */
import * as THREE from 'three';
import { BRAM, BRAM_AT, BS, ORDERLY, drumAt, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { instance, litLook, model, pose, type Inst } from '../art/model-pose';
import { BODY_SCALE } from './bodies';

const SLUG = 'old-soldier', SWORD = ['practice-sword'];
/** s into his fall's clip that his feet leave the ground, s it plays for, and the share of the clip's own throw it keeps (LivePose.knock). */
const THROWN = 0.2, FALL = 1.1, THROW = 0.4;
/** s into his `standup` clip: flat on his back, and sat up; s a breath takes there, each way. */
const FLAT = 0.6, SAT = 3.2, BREATH = 2.4;

export class OldSoldierView {
  private holder = tag(new THREE.Group(), 'bodies');
  private inst: Inst | null = null;
  private face = 0;

  constructor(private parent: THREE.Object3D) {
    this.holder.scale.setScalar(BODY_SCALE);
  }

  hide(): void { this.holder.removeFromParent(); }

  /** `ground` turns a sim point into the scene position of the ground there; `alpha` is the way to the next step. */
  sync(w: World, alpha: number, ground: (x: number, y: number) => THREE.Vector3): void {
    if (!this.holder.parent) this.parent.add(this.holder);
    const m = model(SLUG);
    if (!m) return;
    if (!this.inst) {
      this.inst = instance(SLUG, m, litLook);
      this.inst.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.holder.add(this.inst.root);
    }
    const st = w.bout!.state, [x, y] = w.bout!.at, does = st[BS.bram], t = (st[BS.bramT] + alpha) / 60, clips = m.meta.clips, [cx, cy] = drumAt(w);
    // he faces the drum, and is thrown on his back away from it
    const drum = Math.atan2(cy - y, cx - x);
    this.face = drum;
    this.holder.position.copy(ground(x, y));
    let move = 'idle', s = (w.clock[0] / 60) % clips.idle.duration;
    if (does === BRAM.down) { move = 'fall'; s = THROWN + Math.min(1, t / FALL) * (clips.fall.duration - THROWN - 1e-3); }
    if (does === BRAM.sit) {
      // sitting up he turns to whoever comes to kneel by him (sim orderly.ts)
      const to = Math.atan2(ORDERLY.besideY, ORDERLY.besideX), u = Math.min(1, t / BRAM_AT.sit), still = w.clock[0] / 60 / BREATH;
      this.face += Math.atan2(Math.sin(to - drum), Math.cos(to - drum)) * u * u;
      move = 'standup'; s = FLAT + (SAT - FLAT) * u * u * (3 - 2 * u) + (u < 1 ? 0 : 0.2 * (0.5 - 0.5 * Math.cos(still * Math.PI)));
    }
    this.holder.updateMatrixWorld(true);
    pose(this.inst, m, { move, t: s, face: this.face, flash: false, props: does === BRAM.sit ? [] : SWORD, knock: does === BRAM.down ? THROW : undefined, hl: 0.07, now: w.clock[0] / 60 }, 'yard bram');
  }
}
