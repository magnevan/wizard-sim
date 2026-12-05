/**
 * The Shard stream's lanes and arcs: pure maths of where each shot of the stream flies (the arc overlay draws it too).
 */
import { SHAPES } from './config';
import { len } from './geom';
import { cosTurns, sinTurns } from './trig';
import type { World } from './world';

/** How far out the Shard stream aims for seat i: the cursor's distance, between 2 u and the stream's reach. */
export function streamAimD(w: World, i: number): number {
  return Math.min(SHAPES.streamRange, Math.max(2, len(w.seats.aimX[i], w.seats.aimY[i])));
}

/** A small hash of a shot's number to 0..1 (the Shard stream's jitter: pure, no rng); `k` picks an independent stream. */
export function shotHash(shot: number, k: number): number {
  let h = Math.imul(shot ^ Math.imul(k, 0x9e3779b9), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Which lane the Shard stream's `shot`-th shard takes. With streamShuffle on, each round of the lanes goes in its
 * own order (a shuffle from a hash of the round's number: pure, no rng); every lane still fires once a round. In order,
 * the lanes' paths (short at the front, long loops at the back) bring the shards in as the same waves every round.
 */
export function streamLaneOf(formN: number, shot: number): number {
  const lanes = streamLanes(formN), k = shot % lanes;
  if (!SHAPES.streamShuffle) return k;
  const round = Math.floor(shot / lanes), order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].slice(0, lanes);
  for (let i = lanes - 1; i > 0; i--) { const j = Math.floor(shotHash(round * 16 + i, 3) * (i + 1)), o = order[i]; order[i] = order[j]; order[j] = o; }
  return order[k];
}

/** Where each tier of the Shard stream's lanes sits, as a share of streamArcSpread: 1, 2, 3 keep their places, 4 and 5 fill in between ("1 4 2 5 3"). */
export const STREAM_TIER_AT = [1 / 3, 2 / 3, 1, 1 / 2, 5 / 6];

/** How many lanes the Shard stream fires in with `nIce` Ice: a pair a tier, from streamLanes4At ... streamLanes10At. */
export function streamLanes(nIce: number): number {
  const n = Math.max(1, nIce), S = SHAPES;
  return n >= S.streamLanes10At ? 10 : n >= S.streamLanes8At ? 8 : n >= S.streamLanes6At ? 6 : n >= S.streamLanes4At ? 4 : 2;
}

/**
 * The Shard stream's lane for its `shot`-th shard (streamLanes: 2 to 10 lanes, a pair a tier). `tier` 1 to 5; `turn`:
 * the direction it leaves in, turns from the aim (its tier's share f of streamArcSpread, STREAM_TIER_AT, either side);
 * `out`: how far it floats straight before it turns (f x streamArcOut u); `radius`: the turn's radius
 * ((0.7 + 0.9 f) x streamArcRadius u: 1, 1.3, 1.6 for tiers 1 to 3). Shared with the client's arc overlay (?arcs=1),
 * so the lines are the shards' own paths.
 */
export function streamLane(formN: number, shot: number, aimD: number): { lanes: number; tier: number; turn: number; out: number; radius: number } {
  void aimD;
  const lanes = streamLanes(formN), lane = shot % lanes, side = lane % 2 ? 1 : -1, tier = (lane >> 1) + 1, f = STREAM_TIER_AT[tier - 1];
  return { lanes, tier, turn: side * SHAPES.streamArcSpread * f, out: SHAPES.streamArcOut * f, radius: SHAPES.streamArcRadius * (0.7 + 0.9 * f) };
}

/**
 * The radius a shard leaving (sx, sy) along (hx, hy) turns on after floating `out` u: `radius`, unless the cursor would
 * sit inside that turning circle (it could never come round onto it); then the largest that still lands.
 */
export function arcRadius(sx: number, sy: number, hx: number, hy: number, tx: number, ty: number, out: number, radius: number): number {
  const dx = tx - (sx + hx * out), dy = ty - (sy + hy * out), side = hx * dy - hy * dx >= 0 ? 1 : -1;
  const along = dx * -hy * side + dy * hx * side; // how far the cursor sits toward the turn's centre
  return along > 1e-6 ? Math.min(radius, (0.9 * (dx * dx + dy * dy)) / (2 * along)) : radius;
}

/**
 * One step of an arcing shard's turn: its heading (ux, uy) after moving `ds` u on a circle of radius `r` toward the
 * point (dx, dy) away, and whether it now faces it (then it flies straight at it). A turn never tighter than `r`.
 */
export function arcTurn(ux: number, uy: number, dx: number, dy: number, ds: number, r: number): [number, number, boolean] {
  const d = len(dx, dy);
  if (d < 0.3) return [ux, uy, true];
  const bx = dx / d, by = dy / d, t = Math.min(0.25, ds / Math.max(0.05, r) / (2 * Math.PI)), c = cosTurns(t);
  if (bx * ux + by * uy >= c) return [bx, by, true];
  const sn = (ux * by - uy * bx >= 0 ? 1 : -1) * sinTurns(t);
  return [ux * c - uy * sn, ux * sn + uy * c, false];
}

/** The whole path of an arcing shard, as points `ds` u apart (the arc overlay draws it): float, turn, then straight in. */
export function arcPath(sx: number, sy: number, hx: number, hy: number, tx: number, ty: number, out: number, r: number, ds = 0.15): [number, number][] {
  const pts: [number, number][] = [[sx, sy]];
  let x = sx, y = sy, ux = hx, uy = hy, l = out;
  for (let k = 0; k < 800; k++) {
    if (l > 0) { const st = Math.min(ds, l); x += ux * st; y += uy * st; l -= st; pts.push([x, y]); continue; }
    const [nx, ny, done] = arcTurn(ux, uy, tx - x, ty - y, ds, r);
    if (done) { pts.push([tx, ty]); break; }
    ux = nx; uy = ny; x += ux * ds; y += uy * ds; pts.push([x, y]);
  }
  return pts;
}
