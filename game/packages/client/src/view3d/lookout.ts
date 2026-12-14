/**
 * The camera's pull-out at a lookout, on trial and off unless asked for (Tune › URL options › Lookout pull-out, or
 * `?lookout=3`): standing near a marker tagged `lookout`, the view eases back to that many times its distance, and
 * with a marker `<the lookout's id>-at` it also leads towards that spot; walking away eases it back. It is drawn
 * only: the sim, its aim and its fights don't change.
 *
 * Only the client's view reads it, and nothing is decided by it: how far, whether it leads and where lookouts stand
 * are the test's questions (docs/decisions/design/2026-12-10-camera-pulls-out-at-lookouts.md).
 * why: code/2026-12-14-lookout-pull-out-trial
 */
import type { RoomDef } from '@wizard-sim/sim';
import { optNum } from '../dev-options';

/** u: a lookout holds the view while the party's middle is this near its marker. */
export const LOOKOUT_R = 8;
/** 1/s: how quickly the pull-out eases in and out (about 1.5 s to settle). */
const EASE = 2.2;

export interface LookoutView {
  /** The view distance's multiple, 1 at rest. */
  pull: number;
  /** The sim point the view aims at instead of the party's middle. */
  x: number;
  y: number;
}

export class Lookout {
  /** 0 at rest, 1 fully pulled out. */
  private w = 0;
  /** The last lookout stood at, kept while easing back out of it. */
  private at: { pull: number; lx: number; ly: number } | null = null;
  private def: RoomDef | null = null;
  private spots: { x: number; y: number; lx: number; ly: number }[] = [];

  /** Where to aim and how far to pull, for the party's middle (sim u); dt in real seconds. */
  frame(def: RoomDef, cx: number, cy: number, dt: number): LookoutView {
    const factor = optNum('lookout', 0), lead = Math.max(0, Math.min(1, optNum('lookoutLead', 0.5)));
    const fresh = def !== this.def;
    if (fresh) { this.def = def; this.spots = lookouts(def); this.w = 0; this.at = null; }
    let near: (typeof this.spots)[number] | null = null;
    if (factor > 1) for (const s of this.spots) if (Math.hypot(s.x - cx, s.y - cy) < LOOKOUT_R) { near = s; break; }
    if (near) this.at = { pull: factor, lx: near.lx, ly: near.ly };
    // a room's first frame starts settled, as the camera jumps there (a start or a shot at a lookout is pulled out)
    const k = fresh ? 1 : 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE);
    this.w += ((near ? 1 : 0) - this.w) * k;
    if (this.w < 1e-3 && !near) { this.w = 0; this.at = null; }
    if (!this.at) return { pull: 1, x: cx, y: cy };
    const m = this.w * lead;
    return { pull: 1 + (this.at.pull - 1) * this.w, x: cx + (this.at.lx - cx) * m, y: cy + (this.at.ly - cy) * m };
  }
}

/** The room's lookouts: each `lookout` marker, and the spot it shows (its `-at` marker, or itself). */
function lookouts(def: RoomDef): { x: number; y: number; lx: number; ly: number }[] {
  return def.markers.filter((m) => m.tag === 'lookout').map((m) => {
    const at = def.markers.find((k) => k.id === `${m.id}-at`) ?? m;
    return { x: m.x, y: m.y, lx: at.x, ly: at.y };
  });
}
