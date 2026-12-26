/** The view by a camp's fire (sim night-camp.ts): once everybody at this screen sits there, it comes in close, the fire left of the middle, clear of the camp's panel (camp-panel.ts). */
import * as THREE from 'three';
import { nightFire, type World } from '@wizard-sim/sim';
import { PITCH } from './camera3d';

/** The ground in view beside the usual, how far right of the fire the view's middle lies (a share of its width) and how far up (u), how steeply it looks down, and s it takes to get there. */
const LOOK = { pull: 0.6, right: 0.15, up: 1.6, pitch: THREE.MathUtils.degToRad(38), s: 1.3 };

export class CampLook {
  private k = 0;
  private last = { x: 0, y: 0 };
  /** What to move the followed middle by, and the share of the usual ground to show. `span`: the ground usually in view top to bottom. */
  frame(w: World, sits: boolean, dt: number, span: number, aspect: number, midX = 0, midY = 0): { x: number; y: number; pull: number; pitch: number } {
    const f = nightFire(w);
    if (f) this.last = { x: f.x + LOOK.right * span * LOOK.pull * Math.sin(PITCH) * aspect, y: f.y - LOOK.up };
    this.k = Math.max(0, Math.min(1, this.k + ((sits && f ? 1 : -1.4) * dt) / LOOK.s));
    const e = this.k * this.k * (3 - 2 * this.k);
    return { x: (this.last.x - midX) * e, y: (this.last.y - midY) * e, pull: 1 + (LOOK.pull - 1) * e, pitch: PITCH + (LOOK.pitch - PITCH) * e };
  }
}
