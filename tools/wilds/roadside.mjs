/**
 * The few things that stand by a generated land's roads away from its places. Each stands where somebody had a reason to put it, so an
 * ordinary stretch of road has none. why: design/2026-12-28-roadside-things-have-a-reason
 */
import { dist } from './route.mjs';

/** The most of each on one land; u a shrine stands outside the last houses; u from the end of a bridge or the top of a climb to the ruin that watched it; u the old boundary stone keeps from both villages. */
const SHRINES = 2, RUINS = 1, OUTSIDE = 14, WATCH = 16, BORDER = 90;
/** Where things stand from the middle of the road, and how far they reach (u). */
const SHRINE = { off: 6, r: 1.2 }, STONE = { off: 7, r: 1.2 }, RUIN = { off: 11, r: 3.6 };

/**
 * `roads`: their lines, points 2 u apart. `villages`: `{ x, y, r }`, the biggest first. `forks`: where three roads or more meet, footpaths not
 * counted. `watched`: what a watchtower was built for, `{ x, y, far }`, the best first. `free(x, y, r)`: is this neither in a place nor in the old wood?
 */
export function layRoadside({ roads, villages, forks, watched, free, dir, put, trodden }) {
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
  // a signpost where a road splits: whoever comes there has to choose (on the grass, clear of the wheels)
  for (const [x, y] of forks) turns: for (const out of [6, 7.5, 9]) for (let a = 0.6; a < 7; a += 0.7) if (put('dress.signpost', x + Math.cos(a) * out, y + Math.sin(a) * out, 1.3, { keep: 3.4 })) break turns;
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
