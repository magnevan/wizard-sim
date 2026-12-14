/**
 * Coming into a room by a gate: a party that walks out through one room's gate comes in by the matching gate of the
 * next (a Gate's `arrive`, court.ts), not at the room's starts. It travels as the checkpoint `arrive:<marker id>`, the
 * string createWorld already takes and the client already sends with a room change (online too), so every peer builds
 * the same world from it. Every other way in (menus, number keys, ?at=, the yard) names no arrival and uses the starts.
 * why: code/2026-12-14-arrive-by-gate
 */
import { BODY, CELL, STRUCT } from './config';
import { COURT } from './court';
import { len } from './geom';
import { markerOf, type Pt, type RoomDef } from './room';
import { terrainAlong, terrainNear, type Terrain } from './terrain';
import { segLen } from './walls';
import { MAX_SEATS, type World } from './world';

export const ARRIVE = {
  /** How far past the gate's reach the front seats stand, so nobody walks in already inside it and is carried back. */
  clear: 1.5,
  /** Between neighbouring seats, side to side and front to back. */
  gap: 1.6,
  /** How much further in a seat may step to find open floor, in steps of `step`. */
  search: 12,
  step: 0.5,
} as const;

const PREFIX = 'arrive:';
/** The checkpoint that brings a party in by marker `id`. */
export const arriveCheckpoint = (id: string): string => PREFIX + id;
/** The marker a checkpoint brings the party in by, or undefined (none, or a mode's own checkpoint). */
export const arrivalOf = (checkpoint: string | undefined): string | undefined =>
  checkpoint !== undefined && checkpoint.startsWith(PREFIX) ? checkpoint.slice(PREFIX.length) : undefined;

/** Which side of the line a-b point c is on (twice the signed area). */
const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

/** Does the walk from (ax, ay) to (bx, by) cross any of the room's rock (its walls, cliffs and blocking props)? */
function blocked(t: Terrain, ax: number, ay: number, bx: number, by: number): boolean {
  for (let q = 0, n = terrainAlong(t, ax, ay, bx, by, 0); q < n; q++) {
    const k = t.out[q], x1 = t.x1[k], y1 = t.y1[k], x2 = t.x2[k], y2 = t.y2[k];
    if (side(ax, ay, bx, by, x1, y1) > 0 !== side(ax, ay, bx, by, x2, y2) > 0
      && side(x1, y1, x2, y2, ax, ay) > 0 !== side(x1, y1, x2, y2, bx, by) > 0) return true;
  }
  return false;
}

/** Is (x, y) open floor for a wizard: a walkable cell of the room's grid, with no rock within a wizard's reach of it? */
function open(def: RoomDef, t: Terrain, x: number, y: number): boolean {
  const row = def.terrain[Math.floor((y + def.h / 2) / CELL)];
  const cx = Math.floor((x + def.w / 2) / CELL);
  if (!row || cx < 0 || row[cx] !== '.') return false;
  const r = BODY.wizardRadius + STRUCT.wallThickness;
  for (let q = 0, n = terrainNear(t, x, y, r); q < n; q++) {
    const k = t.out[q];
    if (segLen(x, y, t.x1[k], t.y1[k], t.x2[k], t.y2[k]) <= r) return false;
  }
  return true;
}

/**
 * Where each seat comes in by marker `id`: two by two, stepped inward from the marker (toward the middle of the room's
 * starts) to past COURT.reach, each on open floor that walks straight back to the marker without crossing rock, and
 * apart from the seats before it. A seat that finds no such spot keeps its start. Undefined when the room has no `id`.
 */
export function arrivalSpots(def: RoomDef, t: Terrain, id: string): Pt[] | undefined {
  const m = markerOf(def, id);
  if (!m) return undefined;
  let sx = 0, sy = 0;
  for (const [x, y] of def.starts) { sx += x; sy += y; }
  let dx = sx / def.starts.length - m.x, dy = sy / def.starts.length - m.y, d = len(dx, dy);
  if (d < 1e-6) { dx = -m.x; dy = -m.y; d = len(dx, dy); } // a gate on the starts: in toward the room's middle
  if (d < 1e-6) { dx = 0; dy = 1; d = 1; }
  dx /= d; dy /= d;
  const out: Pt[] = [], apart = 2 * BODY.wizardRadius + 0.1, steps = Math.floor(ARRIVE.search / ARRIVE.step);
  const free = (x: number, y: number): boolean => out.every(([ox, oy]) => len(x - ox, y - oy) >= apart);
  for (let i = 0; i < MAX_SEATS; i++) {
    const across = (i % 2 ? 0.5 : -0.5) * ARRIVE.gap, along = COURT.reach + ARRIVE.clear + Math.floor(i / 2) * ARRIVE.gap;
    let spot: Pt = def.starts[i];
    search: for (let k = 0; k <= steps; k++) {
      // the seat's own place in the two-by-two, then nearer the middle line where the way in is narrow
      for (const f of [1, 0.5, 0]) {
        const a = along + k * ARRIVE.step, x = m.x + dx * a - dy * across * f, y = m.y + dy * a + dx * across * f;
        if (open(def, t, x, y) && free(x, y) && !blocked(t, m.x, m.y, x, y)) { spot = [x, y]; break search; }
      }
    }
    out.push(spot);
  }
  return out;
}

const HERE = 'here:';
/** How far from the asked-for point (u) a seat may stand, on a grid of ARRIVE.step. */
const HERE_REACH = 6;
/**
 * The checkpoint that starts the party standing at sim point (x, y) (to a tenth of a u): a dev and review start (the
 * game's F9 pins' Go, `?at=here:x,y`), carried like an arrival so every peer builds the same world.
 */
export const hereCheckpoint = (x: number, y: number): string => `${HERE}${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
/** The point a `here:` checkpoint names, or undefined. */
export function hereOf(checkpoint: string | undefined): Pt | undefined {
  if (checkpoint === undefined || !checkpoint.startsWith(HERE)) return undefined;
  const [x, y] = checkpoint.slice(HERE.length).split(',').map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : undefined;
}

/** Grid offsets within HERE_REACH, nearest first (ties by y, then x), so the search order is fixed. */
const RING: readonly Pt[] = (() => {
  const out: Pt[] = [], n = Math.floor(HERE_REACH / ARRIVE.step);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= n * n) out.push([i * ARRIVE.step, j * ARRIVE.step]);
  return out.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) || a[1] - b[1] || a[0] - b[0]);
})();

/**
 * Where each seat stands to start at (x, y): the four in a square round it, each at the nearest open floor to its own
 * corner and apart from the seats before it. A seat that finds none keeps its start.
 */
export function hereSpots(def: RoomDef, t: Terrain, x: number, y: number): Pt[] {
  const out: Pt[] = [], apart = 2 * BODY.wizardRadius + 0.1, h = ARRIVE.gap / 2;
  const free = (px: number, py: number): boolean => out.every(([ox, oy]) => len(px - ox, py - oy) >= apart);
  for (let i = 0; i < MAX_SEATS; i++) {
    const cx = x + (i % 2 ? h : -h), cy = y + (i < 2 ? -h : h);
    let spot: Pt = def.starts[i];
    for (const [dx, dy] of RING) if (open(def, t, cx + dx, cy + dy) && free(cx + dx, cy + dy)) { spot = [cx + dx, cy + dy]; break; }
    out.push(spot);
  }
  return out;
}

/**
 * A new world's arrival: when `checkpoint` names a marker the room has (`arrive:`), or a point (`here:`), the seats'
 * starts move there and the wizards already in are put there. Anything else leaves the world at its starts.
 */
export function arrive(w: World, checkpoint: string | undefined): void {
  const id = arrivalOf(checkpoint), at = hereOf(checkpoint);
  const spots = id !== undefined ? arrivalSpots(w.def, w.terrain, id) : at ? hereSpots(w.def, w.terrain, at[0], at[1]) : undefined;
  if (!spots) return;
  w.starts = spots;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) { w.bodies.x[i] = spots[i][0]; w.bodies.y[i] = spots[i][1]; }
}
