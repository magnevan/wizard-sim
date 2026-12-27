/**
 * The camera on the way down the screen: the rune panel covers the foot of the view, so a wizard in its middle sees 20 u ahead walking up and 7
 * walking down. Walking down, the view slides ahead until both are about even. It stays there when they stop or go sideways, and goes back as
 * they walk up. It holds still while a wizard it follows casts, so their aim stays where it was, and leaves the view to any other look that wants
 * it. Drawn only: the sim doesn't know, and the mouse aims through the same camera. why: design/2026-12-27-the-view-slides-ahead-walking-down
 */
import type { RoomDef } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u, at the default view height: how far ahead the view goes (`?downlead=`), and how far north of its aim anyone it follows may end up. */
export const DOWN_LEAD = 6, NORTH_ROOM = 12;
/** 1/s: how quickly it comes and goes, and how quickly the walk it goes by is taken up. */
const EASE = 1.6, HEED = 5;
/** u/s and share of the walk that is up or down the screen: less is standing, or going sideways. */
const WALKS = 2, STEEP = 0.35;
/** u in a frame: moved more than this they were set down elsewhere, which is no walk. */
const JUMP = 1.5;

export class WalkLook {
  /** u ahead at most, at the default view height; 0 is off. */
  lead = DOWN_LEAD;
  private south = 0;
  private down = false;
  private vx = 0; private vy = 0;
  private x = 0; private y = 0;
  private def: RoomDef | null = null;

  /**
   * How far (sim u) to aim south of the followed wizards' middle (cx, cy), who reach halfY either way of it; dt in real seconds, viewH the ground
   * the camera shows top to bottom; `still`: one of them is casting; `taken`: another look has the view, or there is no panel.
   */
  frame(def: RoomDef, cx: number, cy: number, halfY: number, dt: number, viewH: number, still = false, taken = false): number {
    const dx = cx - this.x, dy = cy - this.y, s = Math.min(0.1, Math.max(0, dt));
    this.x = cx; this.y = cy;
    if (def !== this.def) { this.def = def; this.south = this.vx = this.vy = 0; this.down = false; return 0; }
    if (Math.hypot(dx, dy) > JUMP) this.vx = this.vy = 0;
    else if (dt > 0) {
      const k = 1 - Math.exp(-s * HEED);
      this.vx += (dx / dt - this.vx) * k; this.vy += (dy / dt - this.vy) * k;
    }
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > WALKS && Math.abs(this.vy) > STEEP * speed) this.down = this.vy > 0;
    if (still) return this.south;
    const scale = viewH / VIEW_H, to = this.down && !taken ? Math.max(0, Math.min(this.lead * scale, NORTH_ROOM * scale - halfY)) : 0;
    this.south += (to - this.south) * (1 - Math.exp(-s * EASE));
    if (!to && this.south < 1e-3) this.south = 0;
    return this.south;
  }
}
