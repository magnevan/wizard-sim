/**
 * Where the cliff kit's rock run (Meshy `cliff-run`, kit-render.ts cliffFace) is laid along a cliff face (cliff.face):
 * pure layout, no drawing. A face's line is traced on the grid, so a diagonal comes as a staircase of 1 u jogs; it is
 * fitted to its real bends (cliffStretches), each straight moved back to the innermost point it stands for so its rock
 * covers every notch, and copies fill each straight (cliffCopies).
 * why: code/2026-12-17-cliff-backing
 */
import type { Pt } from './building/model';

/**
 * The run's model and how it is laid (u, m): its length, height and depth as fitted; the depth it is laid at; how far
 * it sinks under the water, and how far its tallest point stands under the top (its top all but meets the floor, so no
 * floor side shows above it, and never pokes through the lawn behind the edge); how far an inset (inland) face's rock
 * stands out past its edge; how far (u) a traced line may stray from its fitted straight; the model's tallest point (u,
 * as fitted: content/generated/meshy/kit/cliff-run.glb, checked by kit-cliff.test); and how much longer than their spacing
 * a tall face's copies are drawn (all of it from twice the run's height); and how far short
 * of a corner with a deeper face it stops (cliffStops).
 */
export const CLIFF = { len: 26, tall: 6, deep: 9.3, depth: 3.2, sink: 0.8, lip: 0.02, inset: 1.2, fit: 0.75, top: 9.92, overlap: 0.3, stop: 0.5 };

/** How the run is scaled up for a face dropping from h to low (m). */
export const cliffScale = (h: number, low: number, sink = CLIFF.sink, beds = false) => ((h - low - CLIFF.lip + sink) / CLIFF.tall) * (beds ? BEDS_TALL : 1);
/** The pass's beds have a broken top whose blocks stand a little out of the turf, or a strip of bare earth shows along the whole edge. */
const BEDS_TALL = 1.09;
/** Where (m) a face's rock's tallest point stands. */
export const cliffTop = (h: number, low: number) => low - CLIFF.sink + CLIFF.top * 0.6 * cliffScale(h, low);

type Seg = [Pt, Pt];
const sub = (a: number[], b: number[]): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt) => Math.hypot(a[0], a[1]);

/** Douglas-Peucker: the points a line keeps when nothing between them strays more than tol from the chord. */
function simplify(P: number[][], tol: number): number[][] {
  const keep = new Array(P.length).fill(false);
  keep[0] = keep[P.length - 1] = true;
  const walk = (i: number, j: number) => {
    const d = sub(P[j], P[i]), l = len(d) || 1e-9;
    let far = -1, at = -1;
    for (let k = i + 1; k < j; k++) { const e = Math.abs(d[0] * (P[k][1] - P[i][1]) - d[1] * (P[k][0] - P[i][0])) / l; if (e > far) { far = e; at = k; } }
    if (far > tol) { keep[at] = true; walk(i, at); walk(at, j); }
  };
  walk(0, P.length - 1);
  return P.filter((_, k) => keep[k]);
}

/**
 * A face's line (u, the drop on its right) as the straights its rock is laid along: simplified to its real bends
 * (CLIFF.fit), each straight moved back toward the lawn (never out) to the innermost traced point it stands for, and
 * neighbours meeting where their moved lines cross.
 */
export function cliffStretches(pts: number[][], _inset = false): Seg[] {
  if (pts.length < 2) return [];
  const K = simplify(pts, CLIFF.fit), idx = K.map((k) => pts.indexOf(k));
  // each straight: its direction, its way out (the drop's side), and how far back it moves
  const lines = K.slice(1).map((b, i) => {
    const a = K[i], d = sub(b, a), l = len(d) || 1e-9, u: Pt = [d[0] / l, d[1] / l], n: Pt = [-u[1], u[0]];
    let back = 0;
    for (let k = idx[i]; k <= idx[i + 1]; k++) back = Math.min(back, (pts[k][0] - a[0]) * n[0] + (pts[k][1] - a[1]) * n[1]);
    const o: Pt = back < -1e-9 ? [a[0] + n[0] * back, a[1] + n[1] * back] : [a[0], a[1]];
    return { o, u, l, back };
  });
  const at = (i: number, end: 0 | 1): Pt => { const L = lines[i], t = end ? L.l : 0; return [L.o[0] + L.u[0] * t, L.o[1] + L.u[1] * t]; };
  const V: Pt[] = [at(0, 0)];
  for (let i = 1; i < lines.length; i++) {
    const A = lines[i - 1], B = lines[i], c = A.u[0] * B.u[1] - A.u[1] * B.u[0];
    if (Math.abs(c) < 1e-6) { V.push(at(i, 0)); continue; }
    const w = sub(B.o, A.o), t = (w[0] * B.u[1] - w[1] * B.u[0]) / c;
    V.push([A.o[0] + A.u[0] * t, A.o[1] + A.u[1] * t]);
  }
  V.push(at(lines.length - 1, 1));
  return V.slice(1).map((b, i) => [V[i], b] as Seg).filter(([a, b]) => len(sub(b, a)) >= 0.5);
}

/** One copy of the run: its stretch's start and way (unit), where along it its middle stands, its length, mirrored or not. */
export type CliffCopy = { p: Pt; d: Pt; t: number; each: number; span: number; flip: boolean };

/**
 * The copies of the run along a face: as many along each straight as fit at their scaled length, stretched to fill it,
 * every other one mirrored. Each straight runs on past its ends by most of the depth (an inset one only by
 * CLIFF.inset, so its rock stays off the stairs and ramps beside it), so an outside corner closes. `stop`: an end of
 * the face (start, end) that stops CLIFF.stop short of its line instead (cliffStops).
 */
export function cliffCopies(pts: number[][], h: number, low: number, inset = false, sink = CLIFF.sink, stop: readonly [boolean, boolean] = [false, false]): CliffCopy[] {
  const sh = cliffScale(h, low, sink), out: CliffCopy[] = [];
  let n0 = 0;
  const runs = cliffStretches(pts, inset);
  for (const [i, [p, q]] of runs.entries()) {
    const L = len(sub(q, p)), d: Pt = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], past = inset ? CLIFF.inset : CLIFF.depth * 0.8;
    const ext = i === 0 && stop[0] ? -CLIFF.stop : past, full = Math.max(0.5, L + ext + (i === runs.length - 1 && stop[1] ? -CLIFF.stop : past));
    const n = Math.max(1, Math.round(full / (CLIFF.len * sh))), each = full / n;
    // a tall face's copies are drawn longer than their spacing, so neighbours overlap their tapered ends and no side
    // shows between the columns (no more copies: the same meshes); the end copies move in by the overlap, so the run
    // still ends where it did (past a corner, beside a wall)
    const span = n > 1 ? each * (1 + CLIFF.overlap * Math.min(1, Math.max(0, sh - 1))) : each, sk = (span - each) / 2;
    for (let k = 0; k < n; k++, n0++) out.push({ p, d, t: -ext + each * (k + 0.5) + (k === 0 ? sk : k === n - 1 ? -sk : 0), each, span, flip: n0 % 2 === 1 });
  }
  return out;
}

/**
 * The faces' ends that meet a deeper face's end (the same corner, its foot lower and its top
 * at least as high, so its rock covers the corner's whole height): run on past the corner, their rock
 * would hang over the deeper drop with its dark foot in the air, so they stop just short of it (CLIFF.stop) and the deeper face's rock,
 * which runs on past it, closes the corner.
 * why: code/2026-12-21-cliff-corner-stop
 */
export function cliffStops<T extends { pts: number[][]; h: number; low: number }>(faces: readonly T[]): Map<T, [boolean, boolean]> {
  const key = (p: number[]) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`, at = new Map<string, T[]>(), out = new Map<T, [boolean, boolean]>();
  const ends = (f: T): [string, string] => [key(f.pts[0]), key(f.pts[f.pts.length - 1])];
  for (const f of faces) for (const k of ends(f)) at.set(k, [...(at.get(k) ?? []), f]);
  const deeper = (f: T, k: string) => at.get(k)!.some((o) => o.low < f.low - 0.5 && o.h > f.h - 0.01);
  for (const f of faces) {
    const [a, b] = ends(f), stop: [boolean, boolean] = [deeper(f, a), deeper(f, b)];
    if (stop[0] || stop[1]) out.set(f, stop);
  }
  return out;
}

/** How far out (u) a copy's middle stands from its straight: an inset one mostly behind it, a sea one mostly in front. */
export const cliffOut = (inset: boolean) => (inset ? CLIFF.inset - CLIFF.depth * 0.5 : CLIFF.depth * 0.5 - 0.8);

/** Each copy's footprint on the plan (u): a rectangle, its four corners. */
export function cliffCover(pts: number[][], h: number, low: number, inset = false): Pt[][] {
  const z = cliffOut(inset), hd = CLIFF.depth / 2;
  return cliffCopies(pts, h, low, inset).map(({ p, d, t, span: each }) => {
    const n: Pt = [-d[1], d[0]], at = (a: number, b: number): Pt => [p[0] + d[0] * a + n[0] * b, p[1] + d[1] * a + n[1] * b];
    return [at(t - each / 2, z - hd), at(t + each / 2, z - hd), at(t + each / 2, z + hd), at(t - each / 2, z + hd)];
  });
}

/**
 * Where a face meets the lawn at its foot (kit-ground.ts cliffFoot): how far (u) out from its line the rock stands at
 * the ground (an inset face's rock mostly behind the line, a sea face's mostly in front); how far (m) its rock sinks
 * under a lawn (deeper than under water, CLIFF.sink, so none of the run's lowest teeth stand above the turf); the band
 * of damp, shaded earth out from there (u, least and most along the face; below 0 a gap, the grass up to the rock); the long grass past it (u); and the fallen stones (scree): one
 * spot every `every` u along each fitted straight, a cluster at a share of them (`p`), its big stone's radius (u, least
 * and most), up to `smalls` smaller stones round it, and how far (u, past its radius) a stone keeps from anything built.
 * why: code/2026-12-17-cliff-foot
 */
export const CLIFF_FOOT = { sink: 1.6, earth: [-0.7, 1.9], grass: 1.3, every: 2.2, p: 0.65, big: [0.36, 0.95], small: [0.1, 0.28], smalls: 4, clear: 3.6 };
/** How far out (u) from a face's traced line its rock meets the ground. */
export const cliffFront = (inset: boolean) => cliffOut(inset) + CLIFF.depth / 2;

/** A spot at a face's foot: the point on its fitted straight, the way out (unit, the drop's side), and a running number. */
export type FootSpot = { p: Pt; out: Pt; n: number };
/** Spots every CLIFF_FOOT.every u along a face's fitted straights (not past their ends), for the scree. */
export function cliffFootSpots(pts: number[][], inset = false): FootSpot[] {
  const out: FootSpot[] = [];
  let n = 0;
  for (const [a, b] of cliffStretches(pts, inset)) {
    const L = len(sub(b, a)), d: Pt = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], o: Pt = [-d[1], d[0]];
    const k = Math.max(1, Math.floor(L / CLIFF_FOOT.every));
    for (let i = 0; i < k; i++) { const t = (L * (i + 0.5)) / k; out.push({ p: [a[0] + d[0] * t, a[1] + d[1] * t], out: o, n: n++ }); }
  }
  return out;
}

/**
 * How far the rock run stands out, seen square-on: a small map over the model's face (W x H texels over CLIFF_MAP.x by
 * CLIFF_MAP.y u of it), each texel the model's furthest point out there (its z, u, CLIFF_MAP.none where it has none),
 * blurred CLIFF_MAP.blur u so the step at a column's edge becomes a slope. A floor's side reads it for the shade it
 * takes close to the rock (kit-render.ts sides).
 * why: code/2026-12-21-cliff-contact-shade
 */
export const CLIFF_MAP = { W: 256, H: 96, x: [-14, 14], y: [-0.5, 10.5], none: -4.8, blur: 0.55 };
/** The map of a mesh's triangles (three corners each, x y z), in the model's own u. */
export function cliffDepthMap(tri: ArrayLike<number>): Float32Array {
  const { W, H, x: [x0, x1], y: [y0, y1], none, blur } = CLIFF_MAP, D = new Float32Array(W * H).fill(none), kx = W / (x1 - x0), ky = H / (y1 - y0);
  for (let t = 0; t + 8 < tri.length; t += 9) {
    const ax = (tri[t] - x0) * kx - 0.5, ay = (tri[t + 1] - y0) * ky - 0.5, bx = (tri[t + 3] - x0) * kx - 0.5, by = (tri[t + 4] - y0) * ky - 0.5, cx = (tri[t + 6] - x0) * kx - 0.5, cy = (tri[t + 7] - y0) * ky - 0.5;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) continue;
    const i1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx))), j1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)));
    for (let j = Math.max(0, Math.ceil(Math.min(ay, by, cy))); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= i1; i++) {
      const v = ((i - ax) * (cy - ay) - (j - ay) * (cx - ax)) / area, w = ((bx - ax) * (j - ay) - (by - ay) * (i - ax)) / area;
      if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
      const z = tri[t + 2] * (1 - v - w) + tri[t + 5] * v + tri[t + 8] * w, k = j * W + i;
      if (z > D[k]) D[k] = z;
    }
  }
  // three box blurs each way, near enough a round one; past the edge counts as no rock across, as the edge itself up and down
  const pass = (A: Float32Array, r: number, across: boolean) => {
    const B = new Float32Array(A.length);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let sum = 0;
      for (let d = -r; d <= r; d++) {
        const x = across ? i + d : i, y = across ? j : Math.min(H - 1, Math.max(0, j + d));
        sum += x < 0 || x >= W ? none : A[y * W + x];
      }
      B[j * W + i] = sum / (2 * r + 1);
    }
    return B;
  };
  const rx = Math.max(1, Math.round(blur * kx)), ry = Math.max(1, Math.round(blur * ky));
  let A: Float32Array = D;
  for (let n = 0; n < 3; n++) A = pass(pass(A, rx, true), ry, false);
  return A;
}

/**
 * Which part of the run a copy shows. The pass's long beds would not bear being squeezed as cliff-run's crags do, so they come
 * whole and cut into halves, thirds and sixths (BED_CUTS), and a copy shows the cut that needs the least squeezing at its
 * height. `from` and `to` in the whole run's own u. why: code/2026-12-27-cliff-in-beds
 */
export type RunPart = { n: number; k: number; from: number; to: number };
const BED_CUTS = [1, 2, 3, 6];
export function runPart({ p, t, span }: CliffCopy, sh: number, beds: boolean): RunPart {
  const L = CLIFF.len, off = (m: number) => Math.abs(Math.log((L * sh) / m / span)), n = beds ? BED_CUTS.reduce((a, b) => (off(b) < off(a) ? b : a)) : 1;
  const v = Math.sin(p[0] * 12.99 + p[1] * 78.23 + t * 3.7) * 43758.5453, k = Math.floor((v - Math.floor(v)) * n);
  return { n, k, from: -L / 2 + (k * L) / n, to: -L / 2 + ((k + 1) * L) / n };
}

/** One copy of the run as a floor's side sees it: from a point (x, y on the plan, u; z in three's y) to the model's own x, y and z (u). */
export type RockView = { /** the top and foot (three's y) of the gully it lines (kit-render.ts GULLY) */ gully?: [number, number]; h: number; copy: CliffCopy; at: (x: number, y: number, z: number) => [number, number, number] };
/** A face's copies as its floor's sides see them; `M` u per metre. Laid as kit-render.ts cliffFace draws them. */
export function cliffViews(pts: number[][], h: number, low: number, inset: boolean, sink: number, M: number, stop?: [boolean, boolean], beds = false): RockView[] {
  const sh = cliffScale(h, low, sink, beds), sd = CLIFF.depth / CLIFF.deep, y0 = (low - sink) * M, out = cliffOut(inset);
  return cliffCopies(pts, h, low, inset, sink, stop).map((copy) => {
    const { p, d, t, span, flip } = copy, { from, to } = runPart(copy, sh, beds), sx = ((flip ? -1 : 1) * span) / (to - from), mid = (from + to) / 2;
    return { h, copy, at: (x, y, z) => [((x - p[0]) * d[0] + (y - p[1]) * d[1] - t) / sx + mid, (z - y0) / sh, (-(x - p[0]) * d[1] + (y - p[1]) * d[0] - out) / sd] };
  });
}
/**
 * The copies (two at most, the nearest middles first) whose rock stands along the edge a to b of a floor's side: the
 * edge runs within their length, near their line, and more along it than across it.
 */
export function rockAlong(views: readonly RockView[], ax: number, ay: number, bx: number, by: number): RockView[] {
  const l = Math.hypot(bx - ax, by - ay) || 1, near: [number, RockView][] = [];
  for (const v of views) {
    const { p, d, t, span } = v.copy;
    if (Math.abs((bx - ax) * d[0] + (by - ay) * d[1]) / l < 0.6) continue;
    const ta = (ax - p[0]) * d[0] + (ay - p[1]) * d[1] - t, tb = (bx - p[0]) * d[0] + (by - p[1]) * d[1] - t;
    if (Math.min(ta, tb) > span / 2 || Math.max(ta, tb) < -span / 2) continue;
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    if (Math.abs(-(mx - p[0]) * d[1] + (my - p[1]) * d[0]) > 2.5) continue;
    near.push([Math.abs(ta + tb) / 2 / span, v]);
  }
  return near.sort((a, b) => a[0] - b[0]).slice(0, 2).map(([, v]) => v);
}
