/**
 * The camera at the armillary's loose ring (sim court-ring.ts). As the first wizard comes on to the round steps it pulls out
 * once, for everybody near, until the hanging ring, the sergeant at it and the rip up the plaza are in one picture, and goes
 * back. And it draws back a little as the ring rises on to its track, which is over the top of the usual picture. It is drawn
 * only: the sim doesn't know, and nobody's hands are taken from them. why: design/2026-12-24-the-ring-off-its-track
 */
import { LOOSE, RING_PHASE, RS, T, byRing, ringLook, ringPhase, type World } from '@wizard-sim/sim';
import { VIEW_H } from './camera3d';

/** Where the first sight aims, u from the armillary's middle, and the ground it shows top to bottom; how near to the middle a followed wizard must be for either. */
const AIM = [2.5, -2] as const, SHOWS = 48, NEAR = LOOSE.sees;
/** The shares of it that the way out ends and the way back begins at. */
const OUT = 0.2, BACK = 0.8;
/** As the ring goes home: where the view aims, how much of the way there it leans, the ground it shows, s to go out, and s to come back: the aim comes home ahead of the rest, or the party is under the HUD on the way. */
const TOP = [4, -11] as const, LEAN = 0.7, RISEN = 70, OVER = 0.9, AFTER = { aim: 1, all: 2.2 };
/** 1/s: how quickly a screen joins in or leaves. */
const EASE = 1.6;

const smooth = (k: number): number => { const e = Math.max(0, Math.min(1, k)); return e * e * (3 - 2 * e); };
/** How far out the first sight is, 0..1, a share k of the way through it. */
const sight = (k: number | undefined): number => (k === undefined ? 0 : smooth(k / OUT) * (1 - smooth((k - BACK) / (1 - BACK))));
/** How far the view is drawn to the ring going home, 0..1, coming back over `after` s. */
function homing(w: World, after: number): number {
  const p = ringPhase(w), t = w.ring!.state[RS.t] / T(1);
  if (p === RING_PHASE.rises) return smooth(t / OVER);
  if (p === RING_PHASE.hush) return 1;
  return p === RING_PHASE.mended ? 1 - smooth(t / after) : 0;
}

export class RingLook {
  /** How much of it this screen takes part in, 0..1: eased, so that nobody's view jumps who walks into its reach, or out of it, while it lasts. */
  private joins = 0;
  private begun = false;

  /** How far (sim u) to aim from the followed wizards' middle (cx, cy), and how far to pull out; dt in real seconds. */
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    if (!w.ring || ringPhase(w) === RING_PHASE.whole) return { x: 0, y: 0, pull: 1 };
    const [mx, my] = byRing(w, [0, 0]), near = Math.hypot(cx - mx, cy - my) < NEAR ? 1 : 0;
    if (!this.begun) { this.begun = true; this.joins = near; }   // (whoever starts there finds it so)
    this.joins += (near - this.joins) * (1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * EASE));
    const home = this.joins * homing(w, AFTER.all), out = this.joins * sight(ringLook(w)) * (1 - home), up = this.joins * homing(w, AFTER.aim) * LEAN;
    return { x: (mx + AIM[0] - cx) * out + (mx + TOP[0] - cx) * up, y: (my + AIM[1] - cy) * out + (my + TOP[1] - cy) * up, pull: 1 + Math.max((SHOWS / VIEW_H - 1) * out, (RISEN / VIEW_H - 1) * home) };
  }
}
