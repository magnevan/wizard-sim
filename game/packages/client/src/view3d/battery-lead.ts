/**
 * The camera's lead north at the battery's turrets: everything there comes from the north, up the screen, so round the
 * lotuses the view aims a little past the party, and eases back as it walks away. It is drawn only: the sim doesn't
 * know, and the mouse aims through the same camera. While the last wave's lotuses falter it holds back a little for
 * whoever drives one, or the line that feeds them would lie under the rune panel. As the crystal gives out it goes to
 * the crystal, from wherever the party is about the battery. From the fight on foot being won until the crystal runs
 * again it turns south to it for whoever is north of it, clear of the rune panel before anybody speaks of it. After that it leads nowhere.
 * why: design/2026-12-21-battery-prompt-and-camera, design/2026-12-22-crystal-bursts
 */
import { BSTEP, T, WELL, crystalGivesOut, faltering, siteOf, type RoomDef, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u: how far north of the party's middle the view aims, at the default view height (it scales with `?cam=`). */
export const LEAD = 3.5;
/** u, at the default view height: nobody followed ends up further south of the aim than this, or the rune panel would cover them. */
export const SOUTH_ROOM = 6.5;
/** u: LEAD while the lotus you drive falters: far enough back at first to see its line for two gulps (s), then most of the way north again. */
export const FEED_LEAD = -1, FEED_THEN = 1.5, FEED_S = 4;
/** 1/s: how quickly the lead eases in and out (about 1.5 s to settle), and to the crystal as it gives out. */
const EASE = 2.2, EASE_BURST = 3.2;
/** u: the turrets' ground reaches this far south of the possession circles, north of the shield's line and past its ends. */
const SOUTH = 4, NORTH = 14, SIDE = 6;

/** u: turned to the crystal, the view aims this far north of it, for a party up to FAR north of that (less and less over the last FADE) and ASIDE to either side, and moves at most ROOM less the party's own reach, or whoever is furthest north would leave the picture. */
const BEFORE_CRYSTAL = 6, FAR = 24, FADE = 8, ASIDE = 32, ROOM = 11;

/** The burst: u at the default view height. The view aims BURST_NORTH north of the crystal for anyone near enough that both fit (SEEN to either side, SEEN_SOUTH south of it), and moves at most ROOM south, SOUTH_ROOM north or BURST_SIDE sideways, less the party's reach; but always so far that the crystal is on screen, this far inside its edges. */
const BURST_NORTH = 5, SEEN = 38, SEEN_SOUTH = 22, BURST_SIDE = 16, IN = { side: 16, south: 8, north: 9 };
/** u in a frame: the party's middle moving more than this was set down elsewhere (the lotus letting go), so the view stays where it was and eases from there. */
const JUMP = 1.5;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Whether (x, y) is on the turrets' ground, in a room with the lotus battery. */
export function atTurrets(def: RoomDef, x: number, y: number): boolean {
  const s = siteOf(def);
  if (!s.lotus || !s.circles.length) return false;
  return x > s.gate[0] - SIDE && x < s.gate[1] + SIDE && y > s.wallY - NORTH && y < s.circles[0][1] + SOUTH;
}

/** Which way the view leads: north to where the goblins come from, held back for the line that feeds your lotus, to the crystal giving out, south to the dead crystal, or nowhere. */
export type LeadTo = 'north' | 'feed' | 'burst' | 'crystal' | 'nowhere';

/** `drives`: whether one of the wizards this screen follows is in a lotus. */
export function leadTo(w: World, drives = false): LeadTo {
  if (!w.battery) return 'north';
  if (crystalGivesOut(w)) return 'burst';
  if (drives && faltering(w)) return 'feed';
  return w.enc.state[1] < BSTEP.after ? 'north' : w.battery.wellT[2] < T(WELL.relit) ? 'crystal' : 'nowhere';
}

export class BatteryLead {
  /** u the view aims east of the followed wizards' middle, as of the last frame. */
  east = 0;
  private north = 0;
  private x = 0; private y = 0;
  /** s the view has been held back for the line. */
  private fed = 0;
  private def: RoomDef | null = null;

  /**
   * How far north (u) to aim of the followed wizards' middle (cx, cy), who reach `half` u either way of it north to
   * south and `side` east to west; dt in real seconds, viewH the ground the camera shows top to bottom; `to` from leadTo.
   */
  frame(def: RoomDef, cx: number, cy: number, half: number, dt: number, viewH: number, to: LeadTo = 'north', side = 0): number {
    const well = siteOf(def).well, scale = viewH / VIEW_H;
    let north = 0, east = 0;
    this.fed = to === 'feed' ? this.fed + dt : 0;
    if (to === 'north' || to === 'feed') {
      if (atTurrets(def, cx, cy)) north = Math.min((to !== 'feed' ? LEAD : this.fed < FEED_S ? FEED_LEAD : FEED_THEN) * scale, Math.max(0, SOUTH_ROOM * scale - half));
    } else if (well && to === 'crystal' && Math.abs(cx - well[0]) < ASIDE) {
      const south = well[1] - BEFORE_CRYSTAL * scale - cy;
      if (south > 0) north = -Math.min(south, Math.max(0, ROOM * scale - half)) * clamp((FAR - south) / FADE, 0, 1);
    } else if (well && to === 'burst' && Math.abs(cx - well[0]) < SEEN && Math.abs(cy - well[1]) < SEEN && cy - well[1] < SEEN_SOUTH * scale) {
      const aside = Math.max(0, BURST_SIDE * scale - side);
      const y = cy + clamp(well[1] - BURST_NORTH * scale - cy, -Math.max(0, SOUTH_ROOM * scale - half), Math.max(0, ROOM * scale - half));
      north = cy - clamp(y, well[1] - IN.south * scale, well[1] + IN.north * scale);
      east = clamp(cx + clamp(well[0] - cx, -aside, aside), well[0] - IN.side * scale, well[0] + IN.side * scale) - cx;
    }
    // a room's first frame starts settled, as the camera jumps there
    const k = def === this.def ? 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * (to === 'burst' ? EASE_BURST : EASE)) : 1;
    if (def === this.def && to === 'burst' && Math.hypot(cx - this.x, cy - this.y) > JUMP) { this.north += cy - this.y; this.east += this.x - cx; }
    this.def = def; this.x = cx; this.y = cy;
    this.north += (north - this.north) * k; this.east += (east - this.east) * k;
    if (!north && Math.abs(this.north) < 1e-3) this.north = 0;
    if (!east && Math.abs(this.east) < 1e-3) this.east = 0;
    return this.north;
  }
}
