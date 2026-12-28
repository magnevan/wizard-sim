/** The cheapest way between two spots over a grid, for roads that look for a place to cross and for footpaths. why: code/2026-12-28-ways-look-for-their-own-line */

/**
 * `from` a point; `done(x, y)` is it there; `cost(x, y)` what a u of way costs at a point (1 is open ground, Infinity shut); `enter(a, b)` what the
 * step between two points costs besides (a bank, say) and may be Infinity; `step` u between grid points; `most` the dearest way worth walking.
 * Gives points `step` or a diagonal apart, the first at `from`, or null.
 */
export function cheapest({ from, done, cost, enter = () => 0, step = 2, most = 400 }) {
  const key = (i, j) => (i + 4096) * 8192 + j + 4096, at = (i, j) => [from[0] + i * step, from[1] + j * step], best = new Map([[key(0, 0), 0]]), back = new Map(), shut = new Set();
  // (a heap of [cost, i, j]; equal costs go by place, so the same land always gives the same way)
  const heap = [[0, 0, 0]], less = (a, b) => a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));
  const push = (v) => { let k = heap.push(v) - 1; while (k) { const up = (k - 1) >> 1; if (!less(heap[k], heap[up])) break; [heap[k], heap[up]] = [heap[up], heap[k]]; k = up; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let k = 0; ;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], heap[k])) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  while (heap.length) {
    const [d, i, j] = pop(), k = key(i, j), p = at(i, j);
    if (shut.has(k)) continue;
    shut.add(k);
    if (done(...p)) { const out = [p]; for (let b = back.get(k); b; b = back.get(key(...b))) out.push(at(...b)); return out.reverse(); }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      if (!a && !b) continue;
      const o = key(i + a, j + b);
      if (shut.has(o)) continue;
      const q = at(i + a, j + b), here = cost(...q);
      if (here === Infinity) continue;
      const all = d + step * Math.hypot(a, b) * here + enter(p, q);
      if (all <= most && all < (best.get(o) ?? Infinity)) { best.set(o, all); back.set(o, [i, j]); push([all, i + a, j + b]); }
    }
  }
  return null;
}

/** A line with its corners worn off: its ends stay. */
export function smooth(pts, passes) {
  for (let k = 0; k < passes; k++) pts = pts.map((p, i) => (i && i < pts.length - 1 ? [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4] : p));
  return pts;
}
