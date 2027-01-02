/**
 * How the highwaymen (gang.ts) read the ground and the wizard on it: where a rope would lie across a way out, which way out of a corner is
 * open, and what somebody can hide behind. Nothing here keeps anything: what they settle on is kept in w.gang.
 * why: design/2027-01-02-plans-that-fit-the-ground
 */
import { BODY } from './config';
import { len } from './geom';
import { clearWay } from './nav';
import { cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { MAX_SEATS, type World } from './world';

export const GROUND = {
  /** Ways looked along for a rope, and how far off the wizard it may lie, u. Half the longest and the shortest rope, and how far short of the rock its ends are. */
  ways: 12, far: [6, 9.5], half: 4.2, least: 1.3, short: 0.35,
  /** What speaks for a place, added up: closing a gap from rock to rock, rock at one end, lying across from those who drive, and on the way the wizard goes; less for each s it takes to be there past `soon`, and no place from `late` s. */
  gap: 1.6, edge: 0.6, across: 0.7, goes: 0.9, soon: 1.6, slow: 0.5, late: 4,
  /** How many ways out are looked along, and for how far, u. */
  rays: 24, out: 6.5,
  /** How far off somebody looks for cover, u. */
  cover: [1.8, 3.4, 5.2, 7],
} as const;

export interface Site { score: number; x: number; y: number; ax: number; ay: number; bx: number; by: number; gap: boolean }

/** How far it is free from (x, y) towards (ux, uy), up to GROUND.half; `rock`: something stands there. */
function freeTo(w: World, x: number, y: number, ux: number, uy: number): { far: number; rock: boolean } {
  let far = 0;
  for (const d of [1.3, 2.2, 3.2, GROUND.half]) { if (!clearWay(w, x, y, x + ux * d, y + uy * d)) return { far, rock: true }; far = d; }
  return { far, rock: false };
}

/**
 * The best place for the rope of two who stand at (ix, iy) and (jx, jy) and run `run` u/s, across a way that leads off wizard t. (px, py):
 * from where the others press; null where no way will do. `only`: a direction (unit) it has to lie in, roughly.
 */
export function ropeSite(w: World, t: number, ix: number, iy: number, jx: number, jy: number, run: number, px: number, py: number, only?: readonly [number, number]): Site | null {
  const b = w.bodies, G = GROUND, x = b.x[t], y = b.y[t], v = len(b.vx[t], b.vy[t]), pd = len(x - px, y - py) || 1;
  let best: Site | null = null;
  let rays = 0;
  for (let k = 0; k < G.ways; k++) {
    const ux = cosTurns(k / G.ways), uy = sinTurns(k / G.ways);
    if (only && ux * only[0] + uy * only[1] < 0.6) continue;
    for (const r of G.far) {
      const cx = x + ux * r, cy = y + uy * r;
      rays++;
      if (!clearWay(w, x, y, cx, cy)) break;
      rays += 8;
      const one = freeTo(w, cx, cy, -uy, ux), two = freeTo(w, cx, cy, uy, -ux), gap = one.rock && two.rock;
      if (one.far + two.far < G.least * 2 || (!gap && one.far + two.far < 4)) continue;
      const l = Math.min(one.far, one.rock ? G.half : 3.3) - (one.rock ? G.short : 0), m = Math.min(two.far, two.rock ? G.half : 3.3) - (two.rock ? G.short : 0);
      const ax = cx - uy * l, ay = cy + ux * l, bx = cx + uy * m, by = cy - ux * m;
      const straight = Math.max(len(ax - ix, ay - iy), len(bx - jx, by - jy)), other = Math.max(len(bx - ix, by - iy), len(ax - jx, ay - jy)), secs = Math.min(straight, other) / Math.max(1, run * BODY.pace);
      if (secs > G.late) continue;
      const score = (gap ? G.gap : one.rock || two.rock ? G.edge : 0) + G.across * ((ux * (x - px) + uy * (y - py)) / pd) + (v > BODY.walkSpeed * BODY.pace * 0.4 ? G.goes * ((ux * b.vx[t] + uy * b.vy[t]) / v) : 0) - Math.max(0, secs - G.soon) * G.slow;
      if (!best || score > best.score + 1e-9) { const turned = other < straight; best = { score, x: cx, y: cy, ax: turned ? bx : ax, ay: turned ? by : ay, bx: turned ? ax : bx, by: turned ? ay : by, gap }; }
    }
  }
  workAdd('gang ground', rays);
  return best;
}

/** How much of what is round wizard t is shut by rock (0 to 1), and which way the middle of the open part lies. */
export function cornered(w: World, t: number): { shut: number; ux: number; uy: number } {
  const b = w.bodies, G = GROUND;
  let n = 0, sx = 0, sy = 0;
  workAdd('gang ground', G.rays);
  for (let k = 0; k < G.rays; k++) {
    const c = cosTurns((k + 0.5) / G.rays), s = sinTurns((k + 0.5) / G.rays);
    if (clearWay(w, b.x[t], b.y[t], b.x[t] + c * G.out, b.y[t] + s * G.out)) { sx += c; sy += s; } else n++;
  }
  const l = len(sx, sy);
  return { shut: n / G.rays, ux: l > 1e-6 ? sx / l : 1, uy: l > 1e-6 ? sy / l : 0 };
}

/** Can no wizard see (x, y)? */
export function hidden(w: World, x: number, y: number): boolean {
  const b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !b.downed[s] && clearWay(w, b.x[s], b.y[s], x, y)) return false;
  return true;
}

/** The nearest place to body i that wizard t can't see, or null. Never one near the wizard, or past them. */
export function coverFrom(w: World, i: number, t: number): [number, number] | null {
  const b = w.bodies, x = b.x[i], y = b.y[i];
  if (hidden(w, x, y)) return [x, y];
  workAdd('gang ground', GROUND.cover.length * GROUND.ways * 2);
  for (const r of GROUND.cover) for (let k = 0; k < GROUND.ways; k++) {
    const cx = x + cosTurns(k / GROUND.ways) * r, cy = y + sinTurns(k / GROUND.ways) * r;
    if (len(cx - b.x[t], cy - b.y[t]) < 4 || (cx - x) * (b.x[t] - x) + (cy - y) * (b.y[t] - y) > len(b.x[t] - x, b.y[t] - y) * r * 0.7 || !clearWay(w, x, y, cx, cy) || !hidden(w, cx, cy)) continue;
    return [cx, cy];
  }
  return null;
}
