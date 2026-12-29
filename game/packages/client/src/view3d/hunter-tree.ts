/** The broken trunk that Egil sits up in (sim hunter-tree.ts), where the land has him. why: design/2026-12-29-the-lamps */
import * as THREE from 'three';
import { markerOf, type RoomDef, type World } from '@wizard-sim/sim';
import { kitModel } from '../world/kit-render';

/** How high and how thick the model is drawn (× its own), so that he stands down between its splinters, u it is sunk so that the bent ground shows no gap under it, and how far it is turned so that no splinter stands before him. */
const SNAG = { high: 0.62, wide: 0.86, sunk: 0.12, turned: 3.9 };

export class HunterTree {
  private tree: THREE.Object3D | null = null;
  private of: RoomDef | null = null;
  constructor(private readonly parent: THREE.Object3D) {}
  hide(): void { this.tree?.removeFromParent(); this.tree = this.of = null; }
  sync(w: World, ground: (x: number, y: number) => THREE.Vector3): void {
    if (this.of === w.def) return;
    this.hide();
    const m = markerOf(w.def, 'egil'), tree = m && kitModel('dead-snag');
    if (m && !tree) return; // (its model is still on its way)
    this.of = w.def;
    if (!m || !tree) return;
    tree.scale.set(SNAG.wide, SNAG.high, SNAG.wide); tree.rotation.y = SNAG.turned;
    tree.position.copy(ground(m.x, m.y)); tree.position.y -= SNAG.sunk;
    tree.traverse((o) => { o.castShadow = o.receiveShadow = true; o.raycast = () => {}; });
    this.parent.add(tree); this.tree = tree;
  }
}
