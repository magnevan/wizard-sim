/**
 * Things on a land that its story's end changes (sim land-tales.ts): the necromancer's book burns as he falls, the goblins' camp is
 * half packed when you come back to it, and the graves are filled in again. The scene marks such a piece `live`, so the kit leaves it
 * to this. Feet are stopped by what the first of the two stood on, before and after. why: design/2026-12-28-the-taken
 */
import * as THREE from 'three';
import { taleEnded, type World } from '@wizard-sim/sim';
import { tag } from '../census';
import { cloudify } from '../world/kit-ground';
import { pieceAlone, type Inst, type KitData } from '../world/kit-render';
import type { Occluder } from './kit-scene';
import { AFTERWARDS, changed } from './story-pairs';

/** u from the picture's middle within which they are drawn. */
const NEAR = 70;

/** One of a pair as it stands: what is drawn (null: nothing) and what the fader opens before a wizard, its box empty while it isn't drawn. */
interface Body { g: THREE.Group; box: THREE.Box3; hides: Occluder }
interface Thing { it: Inst; at: THREE.Vector3; over: boolean; bodies: [Body | null | undefined, Body | null | undefined] }

export class StoryThings {
  private group = tag(new THREE.Group(), 'props');
  private all: Thing[] = [];
  private of: KitData | null = null;
  constructor(private parent: THREE.Object3D) { this.group.name = 'story things'; }
  hide(): void { this.group.removeFromParent(); }

  /** `occluders`: the kit's list of what the fader opens, which takes these too. */
  sync(w: World, data: KitData, eye: THREE.Vector3, ground: (x: number, y: number) => THREE.Vector3, occluders: Occluder[]): void {
    const ended = taleEnded(w);
    if (this.of !== data) {
      this.of = data; this.group.clear();
      this.all = data.instances.filter((it) => it.live && AFTERWARDS[it.p]).map((it) => ({ it, at: ground(it.x - w.dims.w / 2, it.y - w.dims.h / 2).clone(), over: ended, bodies: [undefined, undefined] }));
    }
    if (!this.all.length) return;
    if (!this.group.parent) this.parent.add(this.group);
    for (const t of this.all) {
      const d = Math.hypot(t.at.x - eye.x, t.at.z - eye.z);
      t.over = changed(t.over, ended, d, t.it.p);
      const now = t.over ? 1 : 0;
      if (d < NEAR && t.bodies[now] === undefined) t.bodies[now] = this.body(t, now);
      for (const q of [0, 1]) {
        const b = t.bodies[q]; if (!b) continue;
        const shown = q === now && d < NEAR;
        if (shown !== b.g.visible) { b.g.visible = shown; if (shown) b.hides.box.copy(b.box); else b.hides.box.makeEmpty(); }
        if (shown && !occluders.includes(b.hides)) occluders.push(b.hides); // (a land built again starts a new list)
      }
    }
  }

  private body(t: Thing, now: 0 | 1): Body | null {
    const to = AFTERWARDS[t.it.p], g = !now ? pieceAlone(t.it) : to.p ? pieceAlone({ ...t.it, p: to.p, rot: to.rot ?? t.it.rot }) : null;
    if (!g) return null;
    g.position.y = t.at.y; cloudify(g); this.group.add(g);
    const box = new THREE.Box3().setFromObject(g);
    return { g, box, hides: { obj: g, box: box.clone() } };
  }
}
