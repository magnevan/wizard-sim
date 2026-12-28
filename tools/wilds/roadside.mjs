/**
 * The few things that stand by a generated land's roads away from its places. Each stands where somebody had a reason to put it, so an
 * ordinary stretch of road has none. why: design/2026-12-28-roadside-things-have-a-reason
 */
import { dist } from './route.mjs';

/** The most of each on one land; u a shrine stands outside the last houses; u from the end of a bridge or the top of a climb to the ruin that watched it; u the old boundary stone keeps from both villages. */
const SHRINES = 2, RUINS = 1, OUTSIDE = 14, WATCH = 16, BORDER = 90;
/** Where things stand from the middle of the road, and how far they reach (u). */
const SHRINE = { off: 6, r: 1.2 }, STONE = { off: 7, r: 1.2 }, RUIN = { off: 11, r: 3.6 };

/** Which ways the roads go from a fork (radians), by where each is `AWAY` points on. A road's last point lies up to `NEAR` u from its fork. */
const AWAY = 7, NEAR = 4;
function waysFrom(roads, fork) {
  return roads.flatMap((on) => { const i = on.reduce((best, p, q) => (dist(p, fork) < dist(on[best], fork) ? q : best), 0); return dist(on[i], fork) > NEAR ? [] : [on[i - AWAY], on[i + AWAY]].filter(Boolean).map((p) => Math.atan2(p[1] - fork[1], p[0] - fork[0])); });
}

/** The turn (degrees) at which a signpost's two arms, which point to either side of it, lie along the two ways that are nearest to one road going on. Null if even those bend by more than `BEND`. */
const BEND = 60, FACE = 60;
export function armsAlong(ways) {
  let best = null;
  for (const [n, a] of ways.entries()) for (const b of ways.slice(n + 1)) { const x = Math.cos(a) - Math.cos(b), y = Math.sin(a) - Math.sin(b), bend = 180 - (2 * Math.asin(Math.min(1, Math.hypot(x, y) / 2)) * 180) / Math.PI; if (bend <= BEND && (!best || bend < best.bend)) best = { bend, turn: (Math.atan2(y, x) * 180) / Math.PI }; }
  // (its face stays toward the camera, and never quite edge on, where the arms can't be seen)
  return best && (Math.round(Math.max(-FACE, Math.min(FACE, best.turn > 90 ? best.turn - 180 : best.turn <= -90 ? best.turn + 180 : best.turn))) + 360) % 360;
}

/**
 * `roads`: their lines, points 2 u apart; `out`: those that leave the land, which only a signpost minds. `villages`: `{ x, y, r }`, the biggest first. `forks`: where three roads or more meet, footpaths not
 * counted. `watched`: what a watchtower was built for, `{ x, y, far }`, the best first. `free(x, y, r)`: is this neither in a place nor in the old wood?
 */
export function layRoadside({ roads, out = [], villages, forks, watched, free, dir, put, trodden }) {
  const all = roads.flatMap((on) => on.map((p, i) => ({ on, i, p })));
  /** Stands a piece on the up-screen side of a road's point i, where the camera sees it whole. */
  const stand = (piece, { on, i }, { off, r }) => {
    const [ux, uy] = dir(i, on), side = ux > 0 ? 1 : -1, n = [uy * side, -ux * side], p = [on[i][0] + n[0] * off, on[i][1] + n[1] * off];
    return i > 3 && i < on.length - 4 && free(...p, r) && put(piece, ...p, r) ? { p, n } : null;
  };
  /** The first of these points where it can stand. */
  const first = (piece, points, size) => { for (const q of points) { const at = stand(piece, q, size); if (at) return { ...at, q }; } return null; };

  // a shrine where people leave their village and where they come home: one each, just outside the last houses, with the ground worn to it
  for (const v of villages.slice(0, SHRINES)) {
    const far = (q) => dist(q.p, [v.x, v.y]) - v.r, out = all.filter((q) => far(q) > OUTSIDE - 4 && far(q) < OUTSIDE + 16).sort((a, b) => Math.abs(far(a) - OUTSIDE) - Math.abs(far(b) - OUTSIDE));
    const at = first('dress.wayside-shrine', out, SHRINE);
    if (at) trodden([at.q.p, [at.p[0] - at.n[0] * 3, at.p[1] - at.n[1] * 3], [at.p[0] - at.n[0] * 1.6, at.p[1] - at.n[1] * 1.6]], 1.8, 'the way to the shrine');
  }
  // a signpost where a road splits: whoever comes there has to choose (on the grass, clear of the wheels, in the widest gap between the roads). Its two arms point along the road that goes on; where none does, none stands
  for (const fork of forks) {
    const ways = waysFrom([...roads, ...out], fork), turn = armsAlong(ways), gap = (a) => Math.min(...ways.map((w) => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w)))));
    if (turn === null) continue;
    const round = Array.from({ length: 16 }, (_, q) => (q / 16) * 2 * Math.PI).sort((a, b) => gap(b) - gap(a));
    turns: for (const out of [6, 7.5, 9]) for (const a of round) if (put('dress.signpost', fork[0] + Math.cos(a) * out, fork[1] + Math.sin(a) * out, 1.3, { keep: 3.4, turn })) break turns;
  }
  // a watchtower's ruin over a bridge or the top of a climb
  let ruins = 0;
  for (const w of watched) {
    if (ruins === RUINS) break;
    const far = (q) => Math.abs(dist(q.p, [w.x, w.y]) - w.far - WATCH);
    if (first('setpiece.meadow-ruin', all.filter((q) => far(q) < 10).sort((a, b) => far(a) - far(b)), RUIN)) ruins++;
  }
  // an old stone where one village's land ends and the next one's begins
  if (villages.length > 1) {
    const gap = (q) => { const d = villages.map((v) => dist(q.p, [v.x, v.y])).sort((a, b) => a - b); return d[0] > BORDER ? d[1] - d[0] : Infinity; };
    first('dress.standing-stone', all.filter((q) => gap(q) < 24).sort((a, b) => gap(a) - gap(b)), STONE);
  }
}
