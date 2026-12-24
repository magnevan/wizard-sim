/**
 * The camera on the opening's quarry floor. The first time somebody steps on it the view goes to the hammer once, for as long as its first
 * rise and blow take, and comes back (sim quarry.ts hammerLook, so everybody near sees it together): from the way in the hammer
 * stands above the picture. While it pounds, the view leans north for whoever is on the floor, so that its head stays in sight. It is
 * drawn only: the sim doesn't know. why: design/2026-12-24-the-quarrys-hammer
 */
import { QUARRY, beating, bySlab, hammerLook, inBox, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** Where the look aims, u from the slab's middle, the ground it shows top to bottom, and how near a followed wizard must be for it. */
const AIM = [-0.5, 3.2] as const, SHOWS = 33, NEAR = 32;
/** The shares of it that the way there ends and the way back begins at. */
const THERE = 0.17, BACK = 0.76;
/** The lean: u north at most, and from how far south of the slab. */
const NORTH = 5, FROM = 3;
/** 1/s: how quickly both come and go. */
const EASE = 1.8;

const smooth = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };

export class QuarryLook {
  private north = 0;
  /** How much of the look this screen takes part in, 0..1, eased. */
  private joins = 0;
  private begun = false;

  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), who reach halfY either way of it, and how far to pull out; dt in real seconds; `still`: one of them is casting. */
  frame(w: World, cx: number, cy: number, halfY: number, dt: number, viewH: number, still = false): { x: number; y: number; pull: number } {
    const here = !!w.quarry, [ox, oy] = here ? bySlab(w, [0, 0]) : [0, 0], x = cx - ox, y = cy - oy;
    const near = here && Math.hypot(x, y) < NEAR ? 1 : 0;
    const to = here && beating(w) && inBox(QUARRY.floor, x, y) ? Math.max(0, Math.min(NORTH * (viewH / VIEW_H), y - FROM, viewH * 0.3 - halfY)) : 0;
    if (!this.begun) { this.begun = true; this.north = to; this.joins = near; }   // (whoever starts there finds it so)
    const k = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE);
    if (!still) this.north += (to - this.north) * k;
    this.joins += (near - this.joins) * k;
    if (!to && this.north < 1e-3) this.north = 0;
    const s = here ? hammerLook(w) : undefined, out = s === undefined ? 0 : this.joins * smooth(s / THERE) * (1 - smooth((s - BACK) / (1 - BACK)));
    return { x: (AIM[0] - x) * out, y: (AIM[1] - y) * out - this.north * (1 - out), pull: 1 + (SHOWS / VIEW_H - 1) * out };
  }
}
