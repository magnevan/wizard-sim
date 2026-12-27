/**
 * The camera on the way down the screen: the rune panel covers the foot of the view, so a wizard in its middle sees 20 u ahead walking up and 7
 * walking down. Walking down, the view slides ahead until both are about even, less far on a slant, and it goes back as they walk up. It only
 * slides while they walk, and stands still while a wizard it follows casts or places something, so the ground under a resting cursor stays put. It
 * leaves the view to any other look that wants it. Drawn only: the sim doesn't know, and the mouse aims through the same camera.
 * why: design/2026-12-27-the-view-slides-ahead-walking-down
 */
import type { RoomDef } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u, at the default view height: how far ahead the view goes (`?downlead=`), and how far north of its aim anyone it follows may end up. */
export const DOWN_LEAD = 6, NORTH_ROOM = 12;
/** 1/s: how quickly it comes and goes, and how quickly the walk it goes by is taken up. */
const EASE = 1.4, HEED = 5;
/** u/s: slower is standing; faster is no walk but a leap, a throw or somebody else taken into the middle. */
const WALKS = 2, FLIES = 15;
/** Share of the walk that goes up or down the screen: up to the first it is sideways, from the second it is straight. */
const SLANT = 0.4, STRAIGHT = 0.9;
/** u walked up or down before the view heeds it: a step aside or a shove is not a way to go. */
const MEANS = 1.5;
/** u in a frame: set down somewhere else altogether, where the view starts anew. */
const AWAY = 25;

export class WalkLook {
  /** u ahead at most, at the default view height; 0 is off. */
  lead = DOWN_LEAD;
  private south = 0;
  /** The share of the lead wanted, by the way they last walked up or down. */
  private want = 0;
  /** u walked up (less than 0) or down the screen since they last stood or turned round. */
  private gone = 0;
  private vx = 0; private vy = 0;
  private x = 0; private y = 0;
  private def: RoomDef | null = null;

  /**
   * How far (sim u) to aim south of the followed wizards' middle (cx, cy), who reach halfY either way of it; dt in real seconds, viewH the ground
   * the camera shows top to bottom; `still`: one of them is casting or placing; `taken`: another look has the view, or there is no panel.
   */
  frame(def: RoomDef, cx: number, cy: number, halfY: number, dt: number, viewH: number, still = false, taken = false): number {
    const dx = cx - this.x, dy = cy - this.y, far = Math.hypot(dx, dy), s = Math.min(0.1, Math.max(0, dt));
    this.x = cx; this.y = cy;
    if (def !== this.def || far > AWAY) { this.def = def; this.reset(); return 0; }
    if (dt > 0 && far < FLIES * dt) {
      const k = 1 - Math.exp(-s * HEED);
      this.vx += (dx / dt - this.vx) * k; this.vy += (dy / dt - this.vy) * k;
      this.gone = this.gone * dy < 0 ? dy : this.gone + dy;
    }
    const speed = Math.hypot(this.vx, this.vy), walks = speed > WALKS;
    if (!walks) this.gone = 0;
    else if (Math.abs(this.gone) > MEANS) {
      const share = this.vy / speed;
      if (share < -SLANT) this.want = 0;
      else if (share > SLANT) this.want = Math.max(this.want, Math.min(1, (share - SLANT) / (STRAIGHT - SLANT)));
    }
    if (still || !(walks || taken)) return this.south;
    const scale = viewH / VIEW_H, to = taken ? 0 : Math.max(0, Math.min(this.lead * this.want * scale, NORTH_ROOM * scale - halfY));
    this.south += (to - this.south) * (1 - Math.exp(-s * EASE));
    if (!to && this.south < 1e-3) this.south = 0;
    return this.south;
  }

  /** Forget where it was: the view is on the wizards again. */
  reset(): void { this.south = this.want = this.gone = this.vx = this.vy = 0; }
}
