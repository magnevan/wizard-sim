/**
 * Indoors (Mode.indoors) the place's walls stop all magic, whoever casts it: rings, bursts, placed spells, what lies on the
 * floor, arcs, and a blink. Its pillars (markers `pillar-*`) are cover like any wall, but a blink or a placed spell goes past them.
 * Outdoors nothing here does anything. why: design/2026-12-28-walls-stop-all-magic-indoors
 */
import { WALL } from './compile';
import { len } from './geom';
import { waterOn } from './lake';
import { terrainAlong } from './terrain';
import { roomWall } from './set-piece';
import { rayHitsSeg } from './walls';
import { MAX_WALLS, TERRAIN, type World } from './world';

/** How far short of a wall a placed spell or a blink ends, u; how far from its marker the middle of a pillar's side is, at the most, and how near its marker is inside it or against it. */
const SHORT = 0.75, PILLAR = 2, INSIDE = 1.2;
/** A made fight's rock shorter than this is a pillar's side, u. */
const SIDE = 2;

/** Is what happens here under a roof (Mode.indoors)? */
export const underRoof = (w: World): boolean => { const q = w.mode.indoors; return typeof q === 'function' ? q(w) : !!q; };

/** Is rock segment k a pillar's side? */
const ofPillar = (w: World, k: number): boolean => {
  const t = w.terrain, x = (t.x1[k] + t.x2[k]) / 2, y = (t.y1[k] + t.y2[k]) / 2;
  return w.def.markers.some((m) => m.id.startsWith('pillar-') && len(x - m.x, y - m.y) < PILLAR);
};

/** u along the line from (ax, ay) to (bx, by) to the first of the place's walls or shut doors, or -1. `over`: past its pillars. */
function wallOn(w: World, ax: number, ay: number, bx: number, by: number, over: boolean): number {
  const d = len(bx - ax, by - ay);
  if (d < 1e-6) return -1;
  const dx = (bx - ax) / d, dy = (by - ay) / d, t = w.terrain, wl = w.walls;
  let best = d + 0.02, hit = false;   // (a line that ends on a wall meets it)
  const meets = (x1: number, y1: number, x2: number, y2: number): void => { const u = rayHitsSeg(ax, ay, dx, dy, x1, y1, x2, y2); if (u >= 0 && u < best) { best = u; hit = true; } };
  for (let q = 0, n = terrainAlong(t, ax, ay, bx, by, 0); q < n; q++) { const k = t.out[q]; if (!over || !ofPillar(w, k)) meets(t.x1[k], t.y1[k], t.x2[k], t.y2[k]); }
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && !(over && len(wl.x2[k] - wl.x1[k], wl.y2[k] - wl.y1[k]) < SIDE && !roomWall(w, k))) meets(wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]);
  return hit ? best : -1;
}

/** Does a wall of the place stand between two points? Never outdoors. */
export const walledOff = (w: World, ax: number, ay: number, bx: number, by: number): boolean => (underRoof(w) && wallOn(w, ax, ay, bx, by, false) >= 0) || waterBetween(w, ax, ay, bx, by);
/** From how far into a room, u, and how far to either side of its nearest spot, `seesInto` looks. */
const LOOKS = { in: 0.7, aside: [0, -2, 2, -4, 4] } as const;
/** Can somebody at (x, y) see into this room (x0, y0, x1, y1 of its floor) from `within` u off: is there a clear line to a spot of it near them? A room in the dark is shown from then on, before anybody is in it. */
export function seesInto(w: World, x: number, y: number, [x0, y0, x1, y1]: readonly [number, number, number, number], within: number): boolean {
  const into = (v: number, a: number, b: number): number => Math.max(a + LOOKS.in, Math.min(b - LOOKS.in, v));
  for (const d of LOOKS.aside) for (const [qx, qy] of [[into(x + d, x0, x1), into(y, y0, y1)], [into(x, x0, x1), into(y + d, y0, y1)]]) if (len(qx - x, qy - y) < within && !walledOff(w, x, y, qx, qy)) return true;
  return false;
}
/** Does a wall of water stand between them (lake.ts)? */
function waterBetween(w: World, ax: number, ay: number, bx: number, by: number): boolean { const d = w.lake ? len(bx - ax, by - ay) : 0; return d > 1e-6 && waterOn(w, ax, ay, (bx - ax) / d, (by - ay) / d, d) < d; }

/** Does a line end inside a pillar a made fight has? Then it goes through an odd number of such sides. */
function insideRock(w: World, ax: number, ay: number, bx: number, by: number): boolean {
  const wl = w.walls, d = len(bx - ax, by - ay); let n = 0;
  if (d > 1e-6) for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && len(wl.x2[k] - wl.x1[k], wl.y2[k] - wl.y1[k]) < SIDE && !roomWall(w, k)) {
    const u = rayHitsSeg(ax, ay, (bx - ax) / d, (by - ay) / d, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]); if (u >= 0 && u < d) n++;
  }
  return n % 2 === 1;
}

/** How much of the way from (x, y) to (tx, ty) magic that needs no clear line goes, 0 to 1: indoors it ends short of the first wall. */
export function indoorsClip(w: World, x: number, y: number, tx: number, ty: number): number {
  if (w.lake) { const d = len(tx - x, ty - y); if (d > 1e-6) { const at = waterOn(w, x, y, (tx - x) / d, (ty - y) / d, d); if (at < d) return Math.max(0, at - SHORT) / d; } }
  if (!underRoof(w)) return 1;
  // (what is aimed at a pillar itself ends before it)
  const pillar = w.def.markers.some((m) => m.id.startsWith('pillar-') && Math.abs(tx - m.x) < INSIDE && Math.abs(ty - m.y) < INSIDE);
  const at = wallOn(w, x, y, tx, ty, !pillar && !insideRock(w, x, y, tx, ty));
  return at < 0 ? 1 : Math.max(0, at - SHORT) / len(tx - x, ty - y);
}
