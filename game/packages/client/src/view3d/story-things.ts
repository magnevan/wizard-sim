/**
 * Things on a land that its story's end changes (sim land-tales.ts): the necromancer's book burns as he falls, the goblins' camp is
 * half packed when you come back to it, and the graves are filled in again. The scene marks such a piece `live`, so the kit leaves it
 * to this; it is solid all the same, with the ground of the first of the two. why: design/2026-12-28-the-taken
 */
import * as THREE from 'three';
import { taleEnded, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { pieceAlone, type Inst, type KitData } from '../world/kit-render';
import { AFTERWARDS, AT_ONCE } from './story-pairs';

/** u from the picture's middle past which nobody sees one change, and within which they are drawn. */
const UNSEEN = 38, NEAR = 70;

interface Thing { it: Inst; at: THREE.Vector3; over: boolean; bodies: [THREE.Object3D | null, THREE.Object3D | null] }

export class StoryThings {
  private group = tag(new THREE.Group(), 'props');
  private all: Thing[] = [];
  private of: KitData | null = null;
  constructor(private parent: THREE.Object3D) { this.group.name = 'story things'; }
  hide(): void { this.group.removeFromParent(); }

  sync(w: World, data: KitData, eye: THREE.Vector3, ground: (x: number, y: number) => THREE.Vector3): void {
    const ended = taleEnded(w), fresh = this.of !== data;
    if (fresh) {
      this.of = data; this.group.clear();
      this.all = data.instances.filter((it) => it.live && AFTERWARDS[it.p]).map((it) => ({ it, at: ground(it.x - w.dims.w / 2, it.y - w.dims.h / 2).clone(), over: ended, bodies: [null, null] }));
    }
    if (!this.all.length) return;
    if (!this.group.parent) this.parent.add(this.group);
    for (const t of this.all) {
      const d = Math.hypot(t.at.x - eye.x, t.at.z - eye.z);
      if (t.over !== ended && (!ended || d > UNSEEN || AT_ONCE.includes(t.it.p))) t.over = ended;
      const now = t.over ? 1 : 0;
      if (d < NEAR && !t.bodies[now]) {
        const g = pieceAlone(now ? { ...t.it, p: AFTERWARDS[t.it.p] } : t.it);
        if (g) { g.position.y = t.at.y; g.traverse((o) => { o.raycast = () => {}; }); this.group.add(g); t.bodies[now] = g; }
      }
      for (const q of [0, 1]) { const g = t.bodies[q]; if (g) g.visible = q === now && d < NEAR; }
    }
  }
}
