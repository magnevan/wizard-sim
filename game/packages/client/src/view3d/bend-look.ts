/**
 * The camera in the cut up to the bend above the quarry: until the bend is won it leans north, so that whoever comes up sees the brute under
 * the leak whole, with his archers, before he sees them (sim bend.ts). Drawn only. why: design/2026-12-24-the-wagons-and-the-bend
 */
import { BEND_PHASE, bendPhase, byBend, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** u north at most; how far south of the bend it begins and is whole; how far to either side of the cut's middle it holds. */
const NORTH = 5, FROM = 26, WHOLE = 19, WIDE = 9;
/** 1/s: how quickly it comes and goes. */
const EASE = 2.2;

export class BendLook {
  private north = 0;
  private begun = false;

  /** How far (sim u) to aim north of the followed wizards' middle (cx, cy), who reach halfY either way of it; dt in real seconds; `still`: one of them is casting. */
  frame(w: World, cx: number, cy: number, halfY: number, dt: number, viewH: number, still = false): number {
    let to = 0;
    if (w.bend && bendPhase(w) !== BEND_PHASE.won) {
      const [ox, oy] = byBend(w, [-1.6, 0]), y = cy - oy;
      if (Math.abs(cx - ox) < WIDE && y < FROM) to = Math.max(0, Math.min(NORTH * (viewH / VIEW_H) * Math.min(1, (FROM - y) / (FROM - WHOLE)), y + 1.5, viewH * 0.3 - halfY));
    }
    if (!this.begun) { this.begun = true; this.north = to; }   // (whoever starts there finds it so)
    if (!still) this.north += (to - this.north) * (1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE));
    if (!to && this.north < 1e-3) this.north = 0;
    return this.north;
  }

  /** Forget where it was: the next frame has it where it would have got to. */
  reset(): void { this.begun = false; }
}
