/**
 * The camera's lead north at the battery's turrets: everything there comes from the north, up the screen, so round the
 * lotuses the view aims a little past the party, and eases back as it walks away. It is drawn only: the sim doesn't
 * know, and the mouse aims through the same camera.
 * why: design/2026-12-21-battery-prompt-and-camera
 */
import { siteOf, type RoomDef } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u: how far north of the party's middle the view aims, at the default view height (it scales with `?cam=`). */
export const LEAD = 3.5;
/** u, at the default view height: nobody followed ends up further south of the aim than this, or the rune panel would cover them. */
export const SOUTH_ROOM = 6.5;
/** 1/s: how quickly the lead eases in and out (about 1.5 s to settle). */
const EASE = 2.2;
/** u: the turrets' ground reaches this far south of the possession circles, north of the shield's line and past its ends. */
const SOUTH = 4, NORTH = 14, SIDE = 6;

/** Whether (x, y) is on the turrets' ground, in a room with the lotus battery. */
export function atTurrets(def: RoomDef, x: number, y: number): boolean {
  const s = siteOf(def);
  if (!s.lotus || !s.circles.length) return false;
  return x > s.gate[0] - SIDE && x < s.gate[1] + SIDE && y > s.wallY - NORTH && y < s.circles[0][1] + SOUTH;
}

export class BatteryLead {
  /** 0 at rest, 1 fully led. */
  private w = 0;
  private def: RoomDef | null = null;

  /**
   * How far north (u) to aim of the followed wizards' middle (cx, cy), who reach `half` u either way of it north to
   * south; dt in real seconds, viewH the ground the camera shows top to bottom.
   */
  frame(def: RoomDef, cx: number, cy: number, half: number, dt: number, viewH: number): number {
    const on = atTurrets(def, cx, cy) ? 1 : 0;
    // a room's first frame starts settled, as the camera jumps there
    const k = def === this.def ? 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE) : 1;
    this.def = def;
    this.w += (on - this.w) * k;
    if (!on && this.w < 1e-3) this.w = 0;
    const scale = viewH / VIEW_H;
    return this.w * Math.max(0, Math.min(LEAD * scale, SOUTH_ROOM * scale - half));
  }
}
