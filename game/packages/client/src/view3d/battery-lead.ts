/**
 * The camera's lead north at the battery's turrets: everything there comes from the north, up the screen, so round the
 * lotuses the view aims a little past the party, and eases back as it walks away. It is drawn only: the sim doesn't
 * know, and the mouse aims through the same camera. In the breath before the crystal bursts, and from the fight on foot
 * being won until the crystal runs again, it turns south to the crystal instead, for whoever is north of it: clear of
 * the rune panel before anybody speaks of it. After that it leads nowhere.
 * why: design/2026-12-21-battery-prompt-and-camera, design/2026-12-22-crystal-bursts
 */
import { BSTEP, T, WELL, siteOf, wellDry, type RoomDef, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u: how far north of the party's middle the view aims, at the default view height (it scales with `?cam=`). */
export const LEAD = 3.5;
/** u, at the default view height: nobody followed ends up further south of the aim than this, or the rune panel would cover them. */
export const SOUTH_ROOM = 6.5;
/** 1/s: how quickly the lead eases in and out (about 1.5 s to settle). */
const EASE = 2.2;
/** u: the turrets' ground reaches this far south of the possession circles, north of the shield's line and past its ends. */
const SOUTH = 4, NORTH = 14, SIDE = 6;

/** u: turned to the crystal, the view aims this far north of it, for a party up to FAR north of that (less and less over the last FADE) and ASIDE to either side, and moves at most ROOM less the party's own reach, or whoever is furthest north would leave the picture. */
const BEFORE_CRYSTAL = 6, FAR = 24, FADE = 8, ASIDE = 32, ROOM = 11;

/** Whether (x, y) is on the turrets' ground, in a room with the lotus battery. */
export function atTurrets(def: RoomDef, x: number, y: number): boolean {
  const s = siteOf(def);
  if (!s.lotus || !s.circles.length) return false;
  return x > s.gate[0] - SIDE && x < s.gate[1] + SIDE && y > s.wallY - NORTH && y < s.circles[0][1] + SOUTH;
}

/** Which way the view leads: north to where the goblins come from, south to the crystal, or nowhere. */
export type LeadTo = 'north' | 'crystal' | 'nowhere';

export function leadTo(w: World): LeadTo {
  if (!w.battery) return 'north';
  const step = w.enc.state[1], lit = w.battery.wellT[2];
  if (step === BSTEP.breath && !wellDry(w)) return 'crystal';
  return step < BSTEP.after ? 'north' : lit < T(WELL.relit) ? 'crystal' : 'nowhere';
}

export class BatteryLead {
  /** 0 at rest, 1 fully led. */
  private w = 0;
  /** u the view has moved south to the crystal. */
  private south = 0;
  private def: RoomDef | null = null;

  /**
   * How far north (u) to aim of the followed wizards' middle (cx, cy), who reach `half` u either way of it north to
   * south; dt in real seconds, viewH the ground the camera shows top to bottom; `to` from leadTo.
   */
  frame(def: RoomDef, cx: number, cy: number, half: number, dt: number, viewH: number, to: LeadTo = 'north'): number {
    const on = to === 'north' && atTurrets(def, cx, cy) ? 1 : 0, well = siteOf(def).well, scale = viewH / VIEW_H;
    const south = to === 'crystal' && well && Math.abs(cx - well[0]) < ASIDE ? well[1] - BEFORE_CRYSTAL * scale - cy : 0;
    const wants = south > 0 ? Math.min(south, Math.max(0, ROOM * scale - half)) * Math.max(0, Math.min(1, (FAR - south) / FADE)) : 0;
    // a room's first frame starts settled, as the camera jumps there
    const k = def === this.def ? 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE) : 1;
    this.def = def;
    this.w += (on - this.w) * k;
    if (!on && this.w < 1e-3) this.w = 0;
    this.south += (wants - this.south) * k;
    if (!wants && this.south < 1e-3) this.south = 0;
    return this.w * Math.max(0, Math.min(LEAD * scale, SOUTH_ROOM * scale - half)) - this.south;
  }
}
