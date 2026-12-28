/**
 * The waterfall nearest to you, heard from where its water goes over the lip: a high one falls deep, a low one tumbles. It is
 * there before you see it and goes as you leave it. Read from the picture, as a river is (land-water.ts).
 * why: design/2026-12-28-waterfalls-are-heard
 */
import type { World } from '@wizard-sim/sim';
import { composeFall } from './recipes';
import type { Hum } from './set-pieces';
import type { Rand } from './variation';

export const FALLS = {
  /** u from you that one is heard, and over how many of the last of them it comes up from nothing. */
  heard: 42, fades: 16,
  /** u that the water drops for it to be a high one. */
  high: 9,
  /** s between two looks, and how far the place it is heard from goes toward the nearest of its lip at each, 0 to 1. */
  look: 0.25, follows: 0.35,
} as const;

/** The spot of a fall's lip nearest to somebody, which fall of the scene it is, and how far its water drops (u). */
export interface FallSpot { x: number; y: number; which: number; drop: number }

export class WaterFalls {
  private at: FallSpot | null = null;
  private me = { x: 0, y: 0 };
  private wait = 0;

  constructor(private rand: Rand) {}

  reset(): void { this.at = null; this.wait = 0; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1; `fall`: the fall nearest to a place. */
  step(w: World, dt: number, me: number, fall: ((x: number, y: number) => FallSpot | null) | null): void {
    if (me < 0 || !fall) { this.reset(); return; }
    this.me = { x: w.bodies.x[me], y: w.bodies.y[me] };
    if ((this.wait -= dt) > 0) return;
    this.wait = FALLS.look;
    const to = fall(this.me.x, this.me.y), was = this.at, k = was && was.which === to?.which ? FALLS.follows : 1;
    this.at = to && { ...to, x: was ? was.x + (to.x - was.x) * k : to.x, y: was ? was.y + (to.y - was.y) * k : to.y };
  }

  hums(): Hum[] {
    const at = this.at;
    if (!at) return [];
    const gain = Math.min(1, (FALLS.heard - Math.hypot(at.x - this.me.x, at.y - this.me.y)) / FALLS.fades);
    return gain > 0 ? [{ id: `fall:${at.which}|water`, x: at.x, y: at.y, gain, plan: () => composeFall(at.drop >= FALLS.high, this.rand) }] : [];
  }
}
