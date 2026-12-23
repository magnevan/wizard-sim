/**
 * The camera's lead in the shield fight (sim flame.ts): west to the log cart while the glass runs towards it, past the pylon that was mended, and until the
 * party is near, so the wall is seen to stop at something, and north to the archers and the goblins who come from their
 * side, for as long as it is fought. It holds still while a wizard it follows casts, so their aim stays where it was. It is drawn only: the sim doesn't know, and the mouse aims through the same camera.
 */
import { crossing, CART, FLAME, FLAME_PHASE, FS, cartComing, flameFought, flameSite, glassStopped, glassEnd, nearCart, type World } from '@wizard-sim/sim';
import { SOUTH_ROOM } from './battery-lead';
import { VIEW_H } from './camera3d';

/** u, at the default view height: how far the view aims west and north of the party's middle at most, and how much ground west and east of the aim is surely in the picture. */
const WEST = 11, NORTH = 4, SIDE_ROOM = 15;
/** The share of the way to the cart the view goes. */
const SHARE = 0.4;
/** 1/s: slower than the battery's lead, so that the turn west follows the running glass. */
const EASE = 1.6;
/** While the cart comes to rest and for `s` after, the party and the whole cart are in one picture: how far the view pulls out, how much further west it goes, u, and how much more ground it may leave behind it. */
const SLAM = { s: 2, pull: 1.32, west: 10.5, room: 6.5 };

/** u further off from which the same picture shows what runs in as the wall sets off (sim slipped.ts). */
const RUN_IN = 10;

export class FlameLead {
  private x = 0;
  private y = 0;
  /** s since the cart came to rest with the party near enough to see it. */
  private rested = 0;
  private pull = 1;

  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), who reach halfX and halfY either way of it; dt in real seconds, viewH the ground the camera shows top to bottom; `still`: one of them is casting. */
  frame(w: World, cx: number, cy: number, halfX: number, halfY: number, dt: number, viewH: number, still = false): { x: number; y: number; pull: number } {
    if (still) return { x: this.x, y: this.y, pull: this.pull };
    let tx = 0, ty = 0, pull = 1;
    const o = flameFought(w) ? flameSite(w.def) : undefined, scale = viewH / VIEW_H;
    if (o && Math.abs(cy - o.y) < 45 && cx - o.x < o.pylon + 30 && w.flame!.state[FS.phase] === FLAME_PHASE.cart && glassEnd(w) < o.pylon - 0.5) {
      const to = (CART[0] + CART[1]) / 2 - (cx - o.x), x = cx - o.x, running = crossing(w), near = nearCart(running ? x - RUN_IN : x);
      this.rested = !glassStopped(w) ? 0 : near ? this.rested + dt : this.rested;
      const slam = (running || cartComing(w) !== undefined) && near && this.rested < SLAM.s && !w.flame!.state[FS.held], more = slam ? 1 : 0;
      if (slam) pull = SLAM.pull;
      if (to < 0) tx = -Math.min(-to * (SHARE + 0.2 * more), (WEST + SLAM.west * more) * scale, Math.max(0, (SIDE_ROOM + SLAM.room * more) * scale - halfX));
      // (nobody up on the far bank is led further north still)
      if (x < FLAME.pylons[0] && cy > o.y) ty = -Math.max(0, Math.min(NORTH * scale, SOUTH_ROOM * scale - halfY));
    }
    const k = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE);
    this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
    this.pull += (pull - this.pull) * k;
    if (pull === 1 && this.pull < 1.001) this.pull = 1;
    if (!tx && Math.abs(this.x) < 1e-3) this.x = 0;
    if (!ty && Math.abs(this.y) < 1e-3) this.y = 0;
    return { x: this.x, y: this.y, pull: this.pull };
  }
}
