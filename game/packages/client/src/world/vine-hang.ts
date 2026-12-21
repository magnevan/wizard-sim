/**
 * Where a hanging vine hangs, decided from the shape of what it hangs over: plain arithmetic on triangles in the
 * vine's own frame (u along its wall section, y up, z out of the face it was put on, all in kit units), so it needs no
 * scene and no raycaster (kit-render.ts hangVines gathers the triangles).
 * why: code/2026-12-16-rails-and-vines
 */

/**
 * The highest value of one coordinate over triangles, sampled on a grid of the other two: for each (a, b) sample
 * that a triangle covers (seen along the third axis), the triangle's c there, kept if it is at most cMax. What a ray
 * from c = cMax back along that axis would hit first. `tris` holds n triangles, 9 numbers each; ia, ib, ic name the
 * axes (0 u, 1 y, 2 z). `out` (as.length × bs.length, a-major) starts at `none` where nothing is hit.
 */
export function rasterMax(tris: ArrayLike<number>, n: number, ia: number, ib: number, ic: number, as: readonly number[], bs: readonly number[], cMax: number, none = -Infinity): Float64Array {
  const out = new Float64Array(as.length * bs.length).fill(none), NB = bs.length;
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const a0 = tris[o + ia], b0 = tris[o + ib], c0 = tris[o + ic];
    const a1 = tris[o + 3 + ia], b1 = tris[o + 3 + ib], c1 = tris[o + 3 + ic];
    const a2 = tris[o + 6 + ia], b2 = tris[o + 6 + ib], c2 = tris[o + 6 + ic];
    const det = (b1 - b2) * (a0 - a2) + (a2 - a1) * (b0 - b2);
    if (Math.abs(det) < 1e-9) continue;   // edge-on along the probe: a ray slides past it
    const amin = Math.min(a0, a1, a2), amax = Math.max(a0, a1, a2), bmin = Math.min(b0, b1, b2), bmax = Math.max(b0, b1, b2);
    for (let i = 0; i < as.length; i++) {
      const a = as[i];
      if (a < amin || a > amax) continue;
      for (let j = 0; j < NB; j++) {
        const b = bs[j];
        if (b < bmin || b > bmax) continue;
        const w0 = ((b1 - b2) * (a - a2) + (a2 - a1) * (b - b2)) / det, w1 = ((b2 - b0) * (a - a2) + (a0 - a2) * (b - b2)) / det, w2 = 1 - w0 - w1;
        if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
        const c = w0 * c0 + w1 * c1 + w2 * c2, k = i * NB + j;
        if (c <= cMax && c > out[k]) out[k] = c;
      }
    }
  }
  return out;
}

/** Depths (m below the wall's top) a vine's face is looked at: the top's band, the face (for piers), its length (ledges). */
export function hangLevels(was: number, drop: number): { band: number[]; pier: number[]; ledge: number[] } {
  // (above a low wall's plinth only: a wall too low for that has no piers to tell from its face)
  const pier = [0.6, 0.9, 1.2].filter((b) => b <= Math.min(was, drop - 0.5));
  const ledge: number[] = [];
  for (let k = 0; 0.7 + 0.2 * k <= was + 1e-9; k++) ledge.push(Math.round((0.7 + 0.2 * k) * 100) / 100);
  return { band: [0, 0.15, 0.3, 0.5], pier, ledge };
}

export type HangOpts = {
  /** u per metre */
  M: number;
  /** the vine's length as placed, and the wall's drop under the top (m) */
  was: number; drop: number;
  /** on a masonry wall: its face (z = 0) is the bay's; on a cliff the deepest face along the section is */
  mason: boolean;
  /** m: the furthest out a vine may hang to clear the top */
  reach: number;
};
export type HangPlan =
  | { ok: false; why: 'pier' | 'clear'; D: number }
  | { ok: true; span: [number, number]; narrow: boolean; D: number; rest: number };

/**
 * Where along the section, how far out and how long a vine hangs, from how far out its wall stands (`out(i, b)`: z at
 * the i-th of `us`, b m below the top, 0 where nothing is; u spaced evenly, `cell` apart).
 * - Its bay: the longest stretch where the face isn't a pier, pilaster or buttress standing 0.2 m or more out of it;
 *   none at least 0.25 m long: no vine ('pier').
 * - Out (D): clear of the top's band (coping, cornice, a cliff's lip) along its bay, by 0.06 m; past `reach`, no vine
 *   ('clear'): something stands far out in front of the wall's top there (a ramp along it, a ledge), not a coping.
 * - Its length: down until something below stands out as far as D (a lower ledge): it rests just above that.
 */
export function hangPlan(us: readonly number[], cell: number, out: (i: number, b: number) => number, o: HangOpts): HangPlan {
  const { M } = o, lv = hangLevels(o.was, o.drop);
  const face = us.map((_, i) => Math.max(0, ...lv.pier.map((b) => out(i, b))));
  const fm = o.mason ? 0 : Math.min(...face);
  let run: [number, number] = [0, us.length], best = 0;
  for (let i = 0; i < us.length;) {
    if (face[i] >= fm + 0.2 * M) { i++; continue; }
    let j = i; while (j < us.length && face[j] < fm + 0.2 * M) j++;
    if (j - i > best) { best = j - i; run = [i, j]; }
    i = j;
  }
  if (best * cell < 0.25 * M) return { ok: false, why: 'pier', D: 0 };
  const idx = Array.from({ length: run[1] - run[0] }, (_, k) => run[0] + k);
  const outAt = (b: number) => Math.max(0, ...idx.map((i) => out(i, b)));
  let D = 0;
  for (const b of lv.band) D = Math.max(D, outAt(b));
  D += 0.06 * M;
  if (D > o.reach * M) return { ok: false, why: 'clear', D };
  let rest = o.was;
  for (const b of lv.ledge) if (outAt(b) > D - 0.02 * M) { rest = Math.max(0.4, b - 0.15); break; }
  return { ok: true, span: [run[0] * cell, run[1] * cell], narrow: best < us.length, D, rest };
}

/** The z values rootPlan looks at (kit units in the vine's frame): just behind D, then back 0.05 m at a time, `deep` m. */
export function rootZs(D: number, M: number, deep: number): number[] {
  const zs = [D - 0.1 * M];
  for (let k = 1; D - (0.1 + 0.05 * k) * M >= D - (deep + 0.1) * M - 1e-9; k++) zs.push(D - (0.1 + 0.05 * k) * M);
  return zs;
}

/**
 * Where a vine's root clump sits on the top: the top's height just behind the edge (`top[k]`: the highest point over
 * the clump's width at zs[k], -Infinity where nothing is), and how far back (z) it is free, back from D until something
 * stands up out of it (a balustrade, a pier: 0.06 m or more) or it falls away (0.2 m).
 */
export function rootPlan(top: readonly number[], zs: readonly number[], D: number, M: number, hTop: number): { y: number; back: number } {
  const y0 = Number.isFinite(top[0]) ? top[0] : hTop;
  let back = zs[0];
  for (let k = 1; k < zs.length; k++) {
    const y = top[k];
    if (Number.isFinite(y) && (y > y0 + 0.06 * M || y < y0 - 0.2 * M)) break;
    back = zs[k];
  }
  return { y: y0, back: Math.min(back, D - 0.15 * M) };
}
