/**
 * The open chalk mine of "The evening class" as it lies on a land, round its middle at (0, 0), in u: the test room's floor, benches and brink
 * (class-scene.mjs), cut into a hill, with a hamlet under the brink. The benches are a shelf high here, since the ground's edges are only cliffs
 * from 1.2 m on (region-scene.mjs STEEP), and one slope up each end joins all three.
 */
/** The crystal; the track's way in and out; the hamlet's middle; `foot`: of the first bench, `deep`: a bench, `half` its width, `ramp` the outer side of the slopes; `brink` of the floor. */
export const MINE = { crystal: [0, -12], way: [[-34, 44], [-27, 18], [-13, 3], [0, 0], [13, 3], [27, 18], [34, 44]], hamlet: [0, 30], foot: -22, deep: 4, half: 14, ramp: 20, brink: 10, low: -2, top: 6 };
const clamp = (v) => Math.max(0, Math.min(1, v));
/** Half the floor's width at y. */
const half = (y) => 21 + 1.4 * Math.sin(y * 0.4) + Math.max(0, y + 2) * 0.9;
/**
 * The ground there: `up` in shelves over the floor, and `kind` (region-scene.mjs MAT): Q the floor, P a bench, K the cut's top, where nobody walks. Null where the land goes on as it was.
 */
export function mineAt(x, y) {
  const m = MINE, off = Math.abs(x), back = m.foot - 3 * m.deep;
  // the benches and the slopes at their ends
  if (y <= m.foot && y > back && off <= m.ramp) {
    if (off <= m.half) return { up: Math.min(3, Math.floor((m.foot - y) / m.deep) + 1), kind: 'P' };
    return { up: Math.min(3, (m.foot + 2 - y) / m.deep), kind: 'P' };
  }
  // the hill it is cut into: highest behind, running out to nothing along both sides, and back to the land's own height behind it
  const wide = y > m.foot ? half(y) : m.ramp + 1;
  if (y <= back || off > wide) {
    const tall = m.top * clamp((8 - y) / 26), out = Math.max(back - y, off - wide), over = clamp((out - 7) / (tall * 2.6 + 1)), fall = over * over * (3 - 2 * over);
    if (tall < 0.9 || out > 24) return y <= 12 ? null : hamlet(x, y);
    return { up: tall * (1 - fall), kind: out < 8 ? 'K' : null };
  }
  return y < m.brink ? { up: 0, kind: 'Q' } : hamlet(x, y);
}
/** Below the brink: two shelves down a cliff, and up again by slopes to the track on either side. */
function hamlet(x, y) {
  const off = Math.abs(x), m = MINE;
  if (y < m.brink) return off < half(y) ? { up: 0, kind: 'Q' } : null;
  const side = clamp((26 + Math.max(0, y - 20) * 0.2 - off) / 9), foot = clamp((60 - y) / 14);
  return { up: m.low * Math.min(side, foot), kind: null };
}

/** Shelves a cliff along a road stands over it at `along` u down the road from its middle and `off` u up the screen; it can be walked up from both ends. `foot`: u from the road. */
export const CLIFF = { high: 1.6, half: 13, ends: 8, foot: 7, deep: 9 };
export function cliffAt(along, off) {
  const c = CLIFF, end = clamp((c.half + c.ends - Math.abs(along)) / c.ends), back = clamp((c.foot + c.deep + 8 - off) / 8);
  return off < c.foot ? 0 : c.high * end * back;
}
