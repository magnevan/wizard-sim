/**
 * The water of a generated land: a river runs past where it is nearest to you, and a lake is still but for a small wave on its
 * stones now and then, and something going in with a plop. Read from the picture, a few looks a second: what lies on the ground,
 * and how fast its water is drawn running (world/kit-river.ts). why: design/2026-12-27-the-dark-town-and-the-work-are-heard
 */
import type { World } from '@wizard-sim/sim';
import type { Underfoot } from '../world/kit-ground';
import { composeBrook, composeShore } from './recipes';
import type { Beat, Hum } from './set-pieces';
import type { Rand } from './variation';

export const WATER = {
  /** u from you that water is looked for, how far out over it its current is read, and s between two looks. */
  near: 14, out: 3, look: 0.25,
  /** How fast it runs (1: a river's plain current) to be heard running, and what it falls under before it is still again. */
  runs: 0.5, still: 0.35,
  /** s from one wave on the stones to the next, and how many times in ten it is a plop further out. */
  laps: [2.5, 7], plops: 0.2,
  /** How far the place it is heard from goes toward the nearest water at each look, 0 to 1. */
  follows: 0.35,
} as const;

/** Spots on rings round a middle, evenly spread, the nearest first. */
const LOOK: readonly (readonly [number, number])[] = Array.from({ length: 7 }, (_, k) => k + 1)
  .flatMap((k) => Array.from({ length: k * 6 }, (_, n) => [Math.cos((n / (k * 6)) * Math.PI * 2) * (k / 7) * WATER.near, Math.sin((n / (k * 6)) * Math.PI * 2) * (k / 7) * WATER.near] as const));

export class LandWater {
  private at: { x: number; y: number; lake: boolean } | null = null;
  private wait = 0;
  private lap = 1;
  private n = 0;

  constructor(private rand: Rand) {}

  reset(): void { this.at = null; this.wait = 0; this.lap = 1; }

  /** After each shown step, `dt` s after the last one. `me`: the seat it is heard by, or -1; `ground`: what lies at a place; `current`: how fast the water there runs. */
  step(w: World, dt: number, me: number, ground: ((x: number, y: number) => Underfoot) | null, current: ((x: number, y: number) => number) | null): Beat[] {
    if (!w.trip || me < 0 || !ground || !current) { this.at = null; return []; }
    if ((this.wait -= dt) <= 0) { this.wait = WATER.look; this.look(w.bodies.x[me], w.bodies.y[me], ground, current); }
    const at = this.at;
    if (!at?.lake || (this.lap -= dt) > 0) return [];
    this.lap = WATER.laps[0] + (WATER.laps[1] - WATER.laps[0]) * this.rand();
    const plop = this.rand() < WATER.plops, a = this.rand() * Math.PI * 2, d = plop ? 5 : 1.5;
    return [{ x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d, make: () => composeShore(plop ? 'plop' : 'lap', this.rand) }];
  }

  private look(x: number, y: number, ground: (x: number, y: number) => Underfoot, current: (x: number, y: number) => number): void {
    const to = LOOK.find(([dx, dy]) => ground(x + dx, y + dy) === 'water'), was = this.at;
    if (!to) { this.at = null; return; }
    const nx = x + to[0], ny = y + to[1], on = WATER.out / Math.hypot(to[0], to[1]), pace = Math.max(current(nx, ny), current(nx + to[0] * on, ny + to[1] * on));
    const lake = pace < (was?.lake === false ? WATER.still : WATER.runs), k = was ? WATER.follows : 1;
    if (!was || (was.lake && !lake)) this.n++;
    this.at = { x: was ? was.x + (nx - was.x) * k : nx, y: was ? was.y + (ny - was.y) * k : ny, lake };
  }

  /** The river past you. */
  hums(): Hum[] { const at = this.at; return at && !at.lake ? [{ id: `brook:${this.n % 2}|water`, x: at.x, y: at.y, gain: 1, plan: () => composeBrook(this.rand) }] : []; }
}
