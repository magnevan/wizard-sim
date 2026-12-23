/**
 * The storm over the harbor's open sea, south of the ice, and its waves that hit: every STORM.every seconds one long wave
 * crosses the sea from the upper left, breaks over the edges that face it, runs in over the floor behind them and drains back.
 *
 * All of a wave follows from two numbers of state (IS.wave, IS.waves) and the tables here, and the drawing reads the same ones
 * (client view3d/storm-wave.ts): where water is seen on the floor, underWave says there is some. It does nothing to anybody yet.
 * Every place is counted from the store's crystal, as in harbor.ts. why: code/2026-12-23-storm-waves
 */
import { STORM, T } from './config';
import { harborPhase, isHarbor } from './harbor';
import { ICE_PHASE, IS, iceSite } from './ice';
import { cellAt } from './surfaces';
import type { World } from './world';

/** How hard it storms, 0 (calm) to 1. */
export const harborStorm = (w: World): number => (isHarbor(w) ? 1 : 0);

/** How far the sea at the quay's outer landing has calmed, 0 to 1: from the cracking ice until the last of the goblins that swim there is out, so that they can be seen. No wave comes over an edge meanwhile. */
export function harborCalm(w: World, alpha = 0): number {
  const p = harborPhase(w), s = (w.ice!.state[IS.since] + alpha) / T(1), t = p === ICE_PHASE.crack ? s / 2 : p === ICE_PHASE.swim ? 1 : p === ICE_PHASE.over ? 1 - s / 3 : 0, k = t < 0 ? 0 : t > 1 ? 1 : t;
  return k * k * (3 - 2 * k);
}

/** The way the waves travel (unit; x and y). */
const LONG = Math.sqrt(0.78 * 0.78 + 0.62 * 0.62);
export const WAVE_GO: readonly [number, number] = [0.78 / LONG, 0.62 / LONG];

/** An edge the waves break over: a line of points along it, and the highest floor behind it that they run up to, in metres as in the map (RoomDef.height). */
export interface StormEdge { readonly at: readonly (readonly [number, number])[]; readonly top: number }
export const STORM_EDGES: Readonly<Record<string, StormEdge>> = {
  /** The quay's outer landing, a broken stone jetty: along its north side and the foot of the rubble at its end. The rest of the quay's outside faces away from the waves, or lies behind the ice. */
  quay: { at: [[-9.6, 51.8], [-13.8, 51.4], [-15, 49.4], [-17, 49.2], [-19, 51.2], [-19, 59.6], [-17, 61.4]], top: -12 },
  /** The low wet saddle of the lighthouse's rock and its end of the causeway, along the side that faces the waves. They stop at its dry rise, which is higher. */
  saddle: { at: [[-65.4, 44.6], [-62, 45.6], [-60, 47.6], [-58, 47.6], [-56, 45.6], [-52, 45.6], [-46.6, 50.8], [-40, 51.6]], top: -12 },
};

export const WAVE = {
  /** u/s a wave crosses the sea at. */
  pace: 5,
  /** s it takes to run in, stands there, and takes to drain; quicker, all of them, when the waves come faster than that. */
  in: 1.2, stands: 0.15, out: 2.5,
  /** What a u sideways costs the water, beside a u the way it goes. */
  aside: 3,
  /** What a u further on foot costs the water, in u of the wave's way, when it could come sooner over another bit of the edge. */
  round: 2,
  /** The furthest in that a map of it is ever needed, u: STORM.reach at its highest. */
  most: 26,
} as const;

/** How far in from an edge a place lies for the water (u), and how far along its way a wave is when its water sets out for there. */
export interface Inland { in: number; edge: number }
const along = (x: number, y: number): number => x * WAVE_GO[0] + y * WAVE_GO[1];
/**
 * The least of every bit of the edge: the way the wave goes counts whole, sideways WAVE.aside, and against it double. From the crystal.
 * When the water sets out is the soonest of every bit too, later by WAVE.round for each u that it is further than the nearest: so it
 * changes evenly over the floor where an edge bends, and the front has no jumps in it.
 */
function inland(e: StormEdge, x: number, y: number, out: Inland): boolean {
  let best = out.in, soon = Infinity;
  for (let k = 1; k < e.at.length; k++) {
    const [ax, ay] = e.at[k - 1], [bx, by] = e.at[k];
    // on from an end of the segment to (x, y): u the wave's way, and u aside; both straight lines in t, so the least is at an end or where one of them is 0
    const go0 = along(x - ax, y - ay), go1 = along(x - bx, y - by), side0 = (y - ay) * WAVE_GO[0] - (x - ax) * WAVE_GO[1], side1 = (y - by) * WAVE_GO[0] - (x - bx) * WAVE_GO[1];
    for (let c = 0; c < 4; c++) {
      const a = c === 2 ? go0 : side0, b = c === 2 ? go1 : side1, t = c < 2 ? c : a === b ? 0 : a / (a - b);
      if (t < 0 || t > 1) continue;
      const go = go0 + (go1 - go0) * t, cost = (go < 0 ? -2 * go : go) + WAVE.aside * Math.abs(side0 + (side1 - side0) * t);
      if (cost < best) best = cost;
      soon = Math.min(soon, along(ax + (bx - ax) * t, ay + (by - ay) * t) + WAVE.round * cost);
    }
  }
  if (best >= out.in) return false;
  out.in = best; out.edge = soon - WAVE.round * best;
  return true;
}

/** Where a wave first meets an edge, u along its way. */
const EDGES = Object.keys(STORM_EDGES).map((id) => STORM_EDGES[id]), FIRST = EDGES.reduce((m, e) => e.at.reduce((n, [x, y]) => Math.min(n, along(x, y)), m), Infinity);
/** The letters of a floor's tiers (room.ts HeightDef). */
const TIERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const here: Inland = { in: 0, edge: 0 };
/** How the water that comes over edge `e` gets to (x, y), in the world, or null where it can't: over which bit of the edge, on floor no higher than its top. The same object each time. */
export function inlandAt(w: World, x: number, y: number, e: StormEdge = STORM_EDGES.quay): Inland | null {
  const [ox, oy] = iceSite(w).crystal, { rows, metres } = w.def.height!, c = cellAt(w, x, y);
  if (c < 0) return null;
  // (steps join what they touch, so they count as low enough)
  const cy = Math.floor(c / w.dims.gw), cx = c % w.dims.gw, tier = rows[cy][cx], floor = tier === '/' ? -Infinity : metres[TIERS.indexOf(tier)];
  if (iceSite(w).bay[c] || floor > e.top) return null;
  here.in = WAVE.most;
  return inland(e, x - ox, y - oy, here) ? here : null;
}

/** Ticks from one wave to the next: 2 s at the least, so that there is a sea between them. */
export const waveEvery = (): number => Math.max(T(2), T(STORM.every));
/** Where the newest wave's crest is, u along its way from the crystal, at `alpha` of a tick on. The ones before it are waveEvery apart, and there have been IS.waves of them. */
export const waveCrest = (w: World, alpha = 0): number => FIRST - WAVE.pace + (WAVE.pace * (w.ice!.state[IS.wave] + alpha)) / T(1);
/** u the waves run in now. */
export const waveReach = (w: World): number => STORM.reach * harborStorm(w) * (1 - harborCalm(w));

/** How much quicker than WAVE's own times the water runs in and drains, so that it is gone before the next wave. */
export const waveHurry = (): number => Math.min(1, waveEvery() / T(WAVE.in + WAVE.stands + WAVE.out + 0.2));
/** The share of its reach that a wave's water has run in, so many s after it came over the edge: it runs in fast and slows, stands, and drains slowly at first. */
export function waveRun(s: number): number {
  const k = waveHurry(), a = Math.min(1, s / (WAVE.in * k)), b = Math.max(0, Math.min(1, (s - (WAVE.in + WAVE.stands) * k) / (WAVE.out * k)));
  return s < 0 ? 0 : (1 - (1 - a) * (1 - a)) * (1 - b * b);
}

/** u of water that (x, y) lies behind a wave's front now, over whichever edge has most there: over 0 is under it. */
export function washAt(w: World, x: number, y: number): number {
  let most = 0;
  if (isHarbor(w)) for (const e of EDGES) most = Math.max(most, washOver(w, x, y, e));
  return most;
}
function washOver(w: World, x: number, y: number, e: StormEdge): number {
  const at = inlandAt(w, x, y, e);
  if (!at) return 0;
  const apart = (WAVE.pace * waveEvery()) / T(1);
  let gone = waveCrest(w) - at.edge;
  // the newest wave isn't here yet: then it is the one before it, if there was one
  for (let k = w.ice!.state[IS.waves]; gone < 0 && k > 0; k--) gone += apart;
  return gone < 0 ? 0 : Math.max(0, waveReach(w) * waveRun(gone / WAVE.pace) - at.in);
}
/** Is the floor at (x, y) under a wave now? */
export const underWave = (w: World, x: number, y: number): boolean => washAt(w, x, y) > 0;

/** One tick of it. */
export function tickStorm(w: World): void {
  const st = w.ice!.state;
  if (++st[IS.wave] >= waveEvery()) { st[IS.wave] = 0; st[IS.waves]++; }
}
