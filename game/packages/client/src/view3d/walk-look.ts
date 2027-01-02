/**
 * The camera on the way down the screen: the rune panel covers the foot of the view, so a wizard in its middle sees 20 u ahead walking up and 7
 * walking down. Walking down, the view slides ahead until both are about even, and it goes back as they walk up; going mostly sideways leaves it
 * where it is. The way they go is judged over the last few units walked, not by the moment. An enemy coming at them from under the panel calls for
 * it too, unless they walk away up the screen; and whoever leads the ox by his bell (sim ox.ts) sees a little of him behind them, whichever way they walk. It only slides while they walk or such an enemy comes, and stands still while a wizard it follows
 * casts or places something, so the ground under their aim stays put. It leaves the view to any other look that wants it. Drawn only: the sim
 * doesn't know, and the mouse aims through the same camera.
 * why: design/2026-12-28-the-view-ahead-heeds-the-way-you-go
 */
import { KIND, MAX_SEATS, PHASE_ENC, THING, oxNow, thingOf, type RoomDef, type World, firstFoe } from '@wizard-sim/sim';
import { coming } from '../edge-marks-core';
import { VIEW_H } from './camera3d';

/** u, at the default view height: how far ahead the view goes (`?downlead=`), and how far north of its aim anyone it follows may end up. */
export const DOWN_LEAD = 6, NORTH_ROOM = 12;
/** 1/s: how quickly it comes and goes, and how quickly their speed is taken up. */
const EASE = 1.4, HEED = 5;
/** u/s: slower is standing; faster is no walk but a leap, a throw or somebody else taken into the middle. */
const WALKS = 2, FLIES = 15;
/** u walked: how far back the way they go is judged. A step aside, a shove or the bends of a road are not a way to go. */
const TRAIL = 3;
/**
 * How much of that way goes down the screen (1 is straight down): up to SLANT (40 degrees off sideways) it isn't down, from STRAIGHT (60) it is all
 * down, and past BACK (30 degrees up) it is up again. SLANT is well off sideways because a mouse held still bends the walk down as the view
 * slides, which would call for more of it.
 */
const SLANT = 0.64, STRAIGHT = 0.87, BACK = -0.5;
/** s: standing, how slowly the way they went is forgotten. Somebody who backs off up the screen and stops for a moment is still backing off. */
const FORGET = 2;
/** u, at the default view height: where the panel hides who comes, below the middle of the view (from, to) and to either side of it. */
const HIDES = [7, 20, 12] as const;
/** u, at the default view height: how far the view goes back to an ox who comes up behind his bell, and where he is then: his chest below the middle of the view (from, to), and to either side of it. */
export const OX_LEAD = 4;
const FOLLOWS = [4, 18, 9] as const;
/** u in a frame: set down somewhere else altogether, where the view starts anew. */
const AWAY = 25;

/** Is an enemy about where the panel lies when the view is on (cx, cy), one that a red arrow would point to, and not after somebody else? */
export function foeBelow(w: World, cx: number, cy: number, viewH: number, mine: (seat: number) => boolean): boolean {
  const b = w.bodies, scale = viewH / VIEW_H;
  if (w.enc.state[0] === PHASE_ENC.over) return false;
  for (let i = firstFoe(w); i < b.kind.length; i++) {
    const t = b.target[i];
    if (b.kind[i] !== KIND.enemy || b.hp[i] <= 0 || (t >= 0 && (t >= MAX_SEATS || !mine(t)))) continue;
    const down = b.y[i] - cy;
    if (down > HIDES[0] * scale && down < HIDES[1] * scale && Math.abs(b.x[i] - cx) < HIDES[2] * scale && coming(w, i, mine)) return true;
  }
  return false;
}

/** Does the ox come after a bell that one of `mine` carries, from where the panel lies? */
export function oxBelow(w: World, cx: number, cy: number, viewH: number, mine: (seat: number) => boolean): boolean {
  const o = oxNow(w), by = o ? thingOf(w, THING.bell)?.by ?? -1 : -1, scale = viewH / VIEW_H;
  if (!o || by < 0 || !mine(by)) return false;
  const down = o.chest[1] - cy;
  return down > FOLLOWS[0] * scale && down < FOLLOWS[1] * scale && Math.abs(o.chest[0] - cx) < FOLLOWS[2] * scale;
}

export class WalkLook {
  /** u ahead at most, at the default view height; 0 is off. */
  lead = DOWN_LEAD;
  private south = 0;
  /** The share of the lead wanted, by the way they last walked up or down, and as far as an enemy from below has brought it. */
  private want = 0;
  /** How much of the last TRAIL u walked went down the screen, -1 to 1. */
  private way = 0;
  private vx = 0; private vy = 0;
  private x = 0; private y = 0;
  private def: RoomDef | null = null;

  /**
   * How far (sim u) to aim south of the followed wizards' middle (cx, cy), who reach halfY either way of it; dt in real seconds, viewH the ground
   * the camera shows top to bottom; `still`: one of them is casting or placing; `taken`: another look has the view, or there is no panel;
   * `foe`: an enemy comes from under the panel (foeBelow); `ox`: so does the ox they lead (oxBelow).
   */
  frame(def: RoomDef, cx: number, cy: number, halfY: number, dt: number, viewH: number, still = false, taken = false, foe = false, ox = false): number {
    const dx = cx - this.x, dy = cy - this.y, far = Math.hypot(dx, dy), s = Math.min(0.1, Math.max(0, dt));
    this.x = cx; this.y = cy;
    if (def !== this.def || far > AWAY) { this.def = def; this.reset(); return 0; }
    if (dt > 0 && far < FLIES * dt) {
      const k = 1 - Math.exp(-s * HEED);
      this.vx += (dx / dt - this.vx) * k; this.vy += (dy / dt - this.vy) * k;
      if (far > 0) this.way += (dy / far - this.way) * (1 - Math.exp(-far / TRAIL));
    }
    const speed = Math.hypot(this.vx, this.vy), walks = speed > WALKS;
    if (!walks) this.way *= Math.exp(-s / FORGET * (1 - speed / WALKS));
    const scale = viewH / VIEW_H, most = Math.max(0, Math.min(this.lead * scale, NORTH_ROOM * scale - halfY)), comes = foe && this.way >= BACK;
    if (this.way < BACK) this.want = 0;
    else if (walks) this.want = Math.max(this.want, Math.min(1, (this.way - SLANT) / (STRAIGHT - SLANT)));
    if (still || !(walks || taken || comes || ox)) return this.south;
    const to = taken ? 0 : comes ? most : Math.min(Math.max(this.lead * this.want, ox ? Math.min(OX_LEAD, this.lead) : 0) * scale, most);
    this.south += (to - this.south) * (1 - Math.exp(-s * EASE));
    // the view stays as far as an enemy brought it once they are in sight or gone, and goes no further for them
    if (comes && !taken && this.lead > 0) this.want = Math.max(this.want, Math.min(1, this.south / (this.lead * scale)));
    if (!to && this.south < 1e-3) this.south = 0;
    return this.south;
  }

  /** Forget where it was: the view is on the wizards again. */
  reset(): void { this.south = this.want = this.way = this.vx = this.vy = 0; }
}
