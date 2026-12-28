/**
 * Indoors (Mode.indoors) the place's walls stop all magic, whoever casts it: rings, bursts, placed spells, what lies on the
 * floor, arcs, and a blink. Its pillars (markers `pillar-*`) are cover like any wall, but a blink or a placed spell goes past them.
 * Outdoors nothing here does anything. why: design/2026-12-28-walls-stop-all-magic-indoors
 */
import { WALL } from './compile';
import { len } from './geom';
import type { RoomDef } from './room';
import { terrainAlong } from './terrain';
import { rayHitsSeg } from './walls';
import { MAX_WALLS, TERRAIN, type World } from './world';

/** How far short of a wall a placed spell or a blink ends, u; and how far from its marker a pillar's sides are, at the most. */
const SHORT = 0.75, PILLAR = 2;

/** Which of a room's rock segments are a pillar's (derived from the room, never state). */
const pillars = new WeakMap<RoomDef, Uint8Array>();
function pillarsOf(w: World): Uint8Array {
  let of = pillars.get(w.def);
  if (!of) {
    const at = w.def.markers.filter((m) => m.id.startsWith('pillar-')), t = w.terrain;
    of = Uint8Array.from({ length: t.n }, (_, k) => (at.some((m) => len((t.x1[k] + t.x2[k]) / 2 - m.x, (t.y1[k] + t.y2[k]) / 2 - m.y) < PILLAR) ? 1 : 0));
    pillars.set(w.def, of);
  }
  return of;
}

/** u along the line from (ax, ay) to (bx, by) to the first of the place's walls or shut doors, or -1. `over`: past its pillars. */
function wallOn(w: World, ax: number, ay: number, bx: number, by: number, over: boolean): number {
  const d = len(bx - ax, by - ay);
  if (d < 1e-6) return -1;
  const dx = (bx - ax) / d, dy = (by - ay) / d, t = w.terrain, wl = w.walls, skip = over ? pillarsOf(w) : null;
  let best = d, hit = false;
  const meets = (x1: number, y1: number, x2: number, y2: number): void => { const u = rayHitsSeg(ax, ay, dx, dy, x1, y1, x2, y2); if (u >= 0 && u < best) { best = u; hit = true; } };
  for (let q = 0, n = terrainAlong(t, ax, ay, bx, by, 0); q < n; q++) { const k = t.out[q]; if (!skip?.[k]) meets(t.x1[k], t.y1[k], t.x2[k], t.y2[k]); }
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN) meets(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  return hit ? best : -1;
}

/** Does a wall of the place stand between two points? Never outdoors. */
export const walledOff = (w: World, ax: number, ay: number, bx: number, by: number): boolean => !!w.mode.indoors && wallOn(w, ax, ay, bx, by, false) >= 0;

/** How much of the way from (x, y) to (tx, ty) magic that needs no clear line goes, 0 to 1: indoors it ends short of the first wall. */
export function indoorsClip(w: World, x: number, y: number, tx: number, ty: number): number {
  if (!w.mode.indoors) return 1;
  const at = wallOn(w, x, y, tx, ty, true);
  return at < 0 ? 1 : Math.max(0, at - SHORT) / len(tx - x, ty - y);
}
