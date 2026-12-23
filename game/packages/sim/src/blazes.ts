/**
 * The newest flames in the world, for whoever fire draws (the torchbearers, enemies.ts): a floor that burns, a burst, a spray's or a
 * beam's far end, and whatever a mode lights (a cart, a bale of straw: kindle it, and douseBlazes when it is out). Kept as a short
 * list, so looking for one costs the same on any map. why: code/2026-12-23-fire-draws-the-cinders
 */
import { CELL, T } from './config';
import { len } from './geom';
import { SURF, type World } from './world';

/** How many are remembered: past that, the oldest goes. */
export const MAX_BLAZES = 12;

/** One slot a flame. `until` is the tick it is over (0: no flame here); `floor` 1: over as soon as the floor there no longer burns (its middle, and half-way out on four sides). */
export interface Blazes {
  x: Float64Array; y: Float64Array; r: Float64Array;
  /** The tick it was lit, which is what "newest" goes by. */
  born: Int32Array; until: Int32Array;
  floor: Uint8Array;
  /** The body whose spray or beam this is the end of, or -1. It moves its one flame along as it aims. */
  src: Int16Array;
}

export const newBlazes = (): Blazes => ({
  x: new Float64Array(MAX_BLAZES), y: new Float64Array(MAX_BLAZES), r: new Float64Array(MAX_BLAZES),
  born: new Int32Array(MAX_BLAZES), until: new Int32Array(MAX_BLAZES), floor: new Uint8Array(MAX_BLAZES), src: new Int16Array(MAX_BLAZES).fill(-1),
});

/** s a burst's flame draws them for, and a spray's after it last burned there. */
export const FLASH = 1.5, SPRAYED = 0.6;

/** Is the flame in slot k burning? */
export function burning(w: World, k: number): boolean {
  const z = w.blazes, d = w.dims, h = z.r[k] / 2;
  if (z.until[k] <= w.clock[0]) return false;
  const at = (x: number, y: number): boolean => {
    const cx = Math.floor((x + d.w / 2) / CELL), cy = Math.floor((y + d.h / 2) / CELL);
    return cx >= 0 && cy >= 0 && cx < d.gw && cy < d.gh && w.surf.kind[cy * d.gw + cx] === SURF.fire;
  };
  const x = z.x[k], y = z.y[k];
  return !z.floor[k] || at(x, y) || at(x + h, y) || at(x - h, y) || at(x, y + h) || at(x, y - h);
}

/** A new flame at (x, y), `r` across its middle, for `s` seconds. */
export function kindle(w: World, x: number, y: number, r: number, s: number, o: { floor?: boolean; src?: number } = {}): void {
  const z = w.blazes, src = o.src ?? -1;
  let k = -1;
  if (src >= 0) for (let q = 0; q < MAX_BLAZES && k < 0; q++) if (z.src[q] === src && z.until[q] > w.clock[0]) k = q;
  for (let q = 0; q < MAX_BLAZES && k < 0; q++) if (!burning(w, q)) k = q;
  if (k < 0) { k = 0; for (let q = 1; q < MAX_BLAZES; q++) if (z.born[q] < z.born[k]) k = q; }
  z.x[k] = x; z.y[k] = y; z.r[k] = r; z.born[k] = w.clock[0]; z.until[k] = w.clock[0] + T(s); z.floor[k] = o.floor ? 1 : 0; z.src[k] = src;
}

/** The flames within r of (x, y) are out. */
export function douseBlazes(w: World, x: number, y: number, r: number): void {
  const z = w.blazes;
  for (let k = 0; k < MAX_BLAZES; k++) if (len(z.x[k] - x, z.y[k] - y) <= r) z.until[k] = 0;
}

/** The newest flame within `sight` of (x, y) that passes `seen`: its slot, or -1. */
export function newestBlaze(w: World, x: number, y: number, sight: number, seen?: (k: number) => boolean): number {
  const z = w.blazes;
  let best = -1;
  for (let k = 0; k < MAX_BLAZES; k++) if ((best < 0 || z.born[k] > z.born[best]) && burning(w, k) && len(z.x[k] - x, z.y[k] - y) <= sight && (!seen || seen(k))) best = k;
  return best;
}
