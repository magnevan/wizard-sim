/**
 * The camera's lead north at the battery's turrets: everything there comes from the north, up the screen, so round the
 * lotuses the view aims a little past the party, and eases back as it walks away. It is drawn only: the sim doesn't
 * know, and the mouse aims through the same camera. In the breath before the crystal bursts it turns south instead, so
 * the burst is on the screen from its first moment, and from the fight on foot being won it doesn't lead at all,
 * or the rune panel would cover the crystal for whoever stands by it.
 * why: design/2026-12-21-battery-prompt-and-camera, design/2026-12-22-crystal-bursts
 */
import { BSTEP, siteOf, wellDry, type RoomDef, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u: how far north of the party's middle the view aims, at the default view height (it scales with `?cam=`). */
export const LEAD = 3.5;
/** u, at the default view height: nobody followed ends up further south of the aim than this, or the rune panel would cover them. */
export const SOUTH_ROOM = 6.5;
/** 1/s: how quickly the lead eases in and out (about 1.5 s to settle). */
const EASE = 2.2;
/** u: the turrets' ground reaches this far south of the possession circles, north of the shield's line and past its ends. */
const SOUTH = 4, NORTH = 14, SIDE = 6;

/** u: in the breath before the burst the view aims this far north of the crystal. */
const BEFORE_CRYSTAL = 6;

/** Whether (x, y) is on the turrets' ground, in a room with the lotus battery. */
export function atTurrets(def: RoomDef, x: number, y: number): boolean {
  const s = siteOf(def);
  if (!s.lotus || !s.circles.length) return false;
  return x > s.gate[0] - SIDE && x < s.gate[1] + SIDE && y > s.wallY - NORTH && y < s.circles[0][1] + SOUTH;
}

/** The field is clear, and the crystal is a breath from bursting. */
const aboutToBurst = (w: World): boolean => !!w.battery && w.enc.state[1] === BSTEP.breath && !wellDry(w);

/** Which way the view leads: north to where the goblins come from, south to the crystal, or nowhere once the fight is won. */
export type LeadTo = 'north' | 'crystal' | 'nowhere';

export const leadTo = (w: World): LeadTo => (aboutToBurst(w) ? 'crystal' : w.battery && w.enc.state[1] >= BSTEP.after ? 'nowhere' : 'north');

export class BatteryLead {
  /** 0 at rest, 1 fully led. */
  private w = 0;
  /** The same for the turn to the crystal. */
  private turn = 0;
  private def: RoomDef | null = null;

  /**
   * How far north (u) to aim of the followed wizards' middle (cx, cy), who reach `half` u either way of it north to
   * south; dt in real seconds, viewH the ground the camera shows top to bottom; `to` from leadTo.
   */
  frame(def: RoomDef, cx: number, cy: number, half: number, dt: number, viewH: number, to: LeadTo = 'north'): number {
    const on = atTurrets(def, cx, cy) ? 1 : 0, well = siteOf(def).well;
    // a room's first frame starts settled, as the camera jumps there
    const k = def === this.def ? 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE) : 1;
    this.def = def;
    this.w += ((to === 'nowhere' ? 0 : on) - this.w) * k;
    if ((!on || to === 'nowhere') && this.w < 1e-3) this.w = 0;
    this.turn += ((on && well && to === 'crystal' ? 1 : 0) - this.turn) * k;
    if (to !== 'crystal' && this.turn < 1e-3) this.turn = 0;
    const scale = viewH / VIEW_H, north = this.w * Math.max(0, Math.min(LEAD * scale, SOUTH_ROOM * scale - half));
    return this.turn && well ? north + (cy - (well[1] - BEFORE_CRYSTAL * scale) - north) * this.turn : north;
  }
}
