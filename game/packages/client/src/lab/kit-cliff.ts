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
 * a tall face's copies are drawn (all of it from twice the run's height).
 */
export const CLIFF = { len: 26, tall: 6, deep: 9.3, depth: 3.2, sink: 0.8, lip: 0.02, inset: 1.2, fit: 0.75, top: 9.92, overlap: 0.3 };

/** How the run is scaled up for a face dropping from h to low (m). */
export const cliffScale = (h: number, low: number, sink = CLIFF.sink) => (h - low - CLIFF.lip + sink) / CLIFF.tall;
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
 * CLIFF.inset, so its rock stays off the stairs and ramps beside it), so an outside corner closes.
 */
export function cliffCopies(pts: number[][], h: number, low: number, inset = false, sink = CLIFF.sink): CliffCopy[] {
  const sh = cliffScale(h, low, sink), out: CliffCopy[] = [];
  let n0 = 0;
  for (const [p, q] of cliffStretches(pts, inset)) {
    const L = len(sub(q, p)), d: Pt = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], ext = inset ? CLIFF.inset : CLIFF.depth * 0.8, full = L + ext * 2;
    const n = Math.max(1, Math.round(full / (CLIFF.len * sh))), each = full / n;
    // a tall face's copies are drawn longer than their spacing, so neighbours overlap their tapered ends and no side
    // shows between the columns (no more copies: the same meshes)
    // shows between the columns (no more copies: the same meshes); the end copies move in by the overlap, so the run
    // still ends where it did (past a corner, beside a wall)
    const span = n > 1 ? each * (1 + CLIFF.overlap * Math.min(1, Math.max(0, sh - 1))) : each, sk = (span - each) / 2;
    for (let k = 0; k < n; k++, n0++) out.push({ p, d, t: -ext + each * (k + 0.5) + (k === 0 ? sk : k === n - 1 ? -sk : 0), each, span, flip: n0 % 2 === 1 });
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
