/**
 * Steps along a terrace edge (edge.steps.* and sweep.steps: a short drop walked over anywhere along it), built as the
 * building system builds a course: the edge's sections of one drop joined into runs (kit-masonry.ts wallRuns), each
 * run's line rounded at its bends, then one stair profile swept along it (building/trim.ts sweep), mitred at every
 * bend so treads, risers and nosings run on unbroken round a curve. A run's open end is closed by a cheek, a block whose
 * top follows the nosings. All of it in the walls' dressed stone (building/surface.ts), each tread laid in stones along
 * its own length. Only the drawing: where the steps can be walked is the room's (tools/kit/room.py), unchanged.
 * why: code/2026-12-16-steps-as-runs
 */
import * as THREE from 'three';
import { geometry } from './building/mesh';
import type { Face, Pt } from './building/model';
import { sweep } from './building/trim';
import { straighten, wallRuns, type Run, type WallSeg } from './kit-masonry';

const M = 1 / 0.6;   // u per metre
/** The dressed stone's course height (kit-render.ts plainStone('tread')): each face of the profile is laid as one course. */
export const COURSE = 0.6;

/** Sizes, in metres. */
export const STEP = {
  rise: 0.15,     // about this tall a step (the drop split evenly)
  tread: 0.3,     // each tread's depth, out onto the lower floor (as the old boxes: 0.5 u)
  smooth: 1.0,    // the line is smoothed over about this far each way
  back: 0.4,      // how far the top runs back over the upper floor at least
  past: 0.12,     // and how far past the traced edge, where the smooth line left it further out
  proud: 0.01,    // how far the top stands above the upper floor
  block: 0.9,     // the stones' length along a tread
  under: 0.1,     // how far the steps go on down into the lower floor
  cheek: 0.24,    // a cheek's width along the run, beyond its end
  lip: 0.03,      // how far a cheek's top stands above the nosings and the upper floor
};
/** A basin's bank, in metres: a coping (its breadth back from the edge, its thickness, and how far it stands out and up) on one upright face, down to a rough ledge at its foot (its height and breadth). */
export const BANK = { back: 0.75, cap: 0.16, out: 0.05, proud: 0.06, ledge: 0.27, foot: 0.24 };

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt) => Math.hypot(a[0], a[1]);
const unit = (a: Pt): Pt => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

/** Straight stretches: a traced stretch this long or more (m), all within FIT.spread of one line, is drawn as that line. */
export const FIT = { min: 6, spread: 0.9, aligned: 0.7 };

/** Whether points lie on a circle much closer than on their best line: an arc (a ring's or a sweep's), kept round. */
function arcLike(Q: Pt[], spread: number): boolean {
  if (Q.length < 4 || spread < 0.1) return false;
  // (Kasa's fit: x² + y² + D x + E y + F = 0 in the least squares, about the first point)
  const o = Q[0], A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], b = [0, 0, 0];
  for (const q of Q) {
    const x = q[0] - o[0], y = q[1] - o[1], row = [x, y, 1], z = -(x * x + y * y);
    for (let r = 0; r < 3; r++) { b[r] += row[r] * z; for (let c = 0; c < 3; c++) A[r][c] += row[r] * row[c]; }
  }
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D0 = det(A);
  if (Math.abs(D0) < 1e-12) return false;
  const [D, E, F] = [0, 1, 2].map((k) => det(A.map((row, r) => row.map((v, c) => (c === k ? b[r] : v)))) / D0);
  const cx = -D / 2, cy = -E / 2, R = Math.sqrt(Math.max(0, cx * cx + cy * cy - F));
  if (!(R > 0) || R > 80) return false;
  const off = Q.map((q) => Math.hypot(q[0] - o[0] - cx, q[1] - o[1] - cy) - R);
  return Math.max(...off) - Math.min(...off) <= Math.max(0.12, 0.4 * spread);
}

/**
 * The traced line (metres, the lower floor on its right) with every long, nearly straight stretch replaced by one
 * straight line (not an arc: arcLike; and of cell-traced sections, `cell[i]` for the section from point i to i + 1,
 * mostly along the line, so a traced curve's staircase isn't mistaken for a jogged straight): fitted to the stretch, then
 * moved out to its outermost point on the lower side, so no traced corner stands in front of it (the top course covers
 * the strip behind, backTo). Neighbouring stretches meet where their lines cross. A one-cell jog in a straight edge so
 * becomes no wave at all; smoothing then rounds only the bends between stretches.
 */
export function fitStraights(T: Pt[], closed: boolean, cell: boolean[]): Pt[] {
  let P = T, C = cell, rot = 0;
  if (closed) {
    // a ring opened at its sharpest corner (a stretch rarely runs through it), then closed again
    const turn = (i: number) => { const a = unit(sub(T[i], T[(i - 1 + T.length) % T.length])), b = unit(sub(T[(i + 1) % T.length], T[i])); return 1 - (a[0] * b[0] + a[1] * b[1]); };
    rot = T.reduce((b, _, i) => (turn(i) > turn(b) ? i : b), 0);
    P = [...T.slice(rot), ...T.slice(0, rot), T[rot]];
    C = [...cell.slice(rot), ...cell.slice(0, rot)];
  }
  const N = P.length;
  type Fit = { i: number; j: number; o: Pt; d: Pt };
  const fit = (i: number, j: number): Fit | null => {
    // the stretch's direction: the best line through it, walked evenly (the axis of its points' spread)
    const W: Pt[] = [];
    let total = 0;
    for (let k = i; k < j; k++) { const e = sub(P[k + 1], P[k]), l = len(e), n = Math.max(1, Math.round(l / 0.2)); total += l; for (let q = 0; q < n; q++) W.push([P[k][0] + (e[0] * q) / n, P[k][1] + (e[1] * q) / n]); }
    W.push(P[j]);
    const mx = W.reduce((t, q) => t + q[0], 0) / W.length, my = W.reduce((t, q) => t + q[1], 0) / W.length;
    let xx = 0, xy = 0, yy = 0;
    for (const q of W) { const x = q[0] - mx, y = q[1] - my; xx += x * x; xy += x * y; yy += y * y; }
    const ang = 0.5 * Math.atan2(2 * xy, xx - yy);
    let d: Pt = [Math.cos(ang), Math.sin(ang)];
    if (d[0] * (P[j][0] - P[i][0]) + d[1] * (P[j][1] - P[i][1]) < 0) d = [-d[0], -d[1]];
    // most of its length along that direction (a cell-traced arc steps through every angle; a jogged straight doesn't)
    let along = 0;
    for (let k = i; k < j; k++) { const e = sub(P[k + 1], P[k]), l = len(e); if (l > 1e-9 && Math.abs(e[0] * d[0] + e[1] * d[1]) / l > Math.cos(0.15)) along += l; }
    const s = P.slice(i, j + 1).map((p) => d[0] * (p[1] - P[i][1]) - d[1] * (p[0] - P[i][0]));
    const lo = Math.min(...s), hi = Math.max(...s);
    if (hi - lo > FIT.spread || (C.slice(i, j).every(Boolean) && along < FIT.aligned * total) || arcLike(W, hi - lo)) return null;
    // through the outermost point on the lower side (the right: least s), not counting a bend's corner at either end
    // (smoothing rounds those, outsideOf keeps them behind)
    const inner = s.filter((_, k) => (k > 0 || (!closed && i === 0)) && (k < s.length - 1 || (!closed && j === N - 1)) || s.length < 4);
    const out = Math.min(...inner);
    return { i, j, d, o: [P[i][0] - d[1] * out, P[i][1] + d[0] * out] };
  };
  const fits: Fit[] = [];
  for (let i = 0; i < N - 1;) {
    let best: Fit | null = null;
    for (let j = i + 1; j < N; j++) { const f = fit(i, j); if (!f) break; best = f; }
    if (best && len(sub(P[best.j], P[best.i])) >= FIT.min) { fits.push(best); i = best.j; } else i++;
  }
  if (!fits.length) return T;
  const on = (f: Fit, p: Pt): Pt => { const t = (p[0] - f.o[0]) * f.d[0] + (p[1] - f.o[1]) * f.d[1]; return [f.o[0] + f.d[0] * t, f.o[1] + f.d[1] * t]; };
  const cross = (f: Fit, g: Fit): Pt | null => {
    const den = f.d[0] * g.d[1] - f.d[1] * g.d[0];
    if (Math.abs(den) < 0.05) return null;
    const w = sub(g.o, f.o), t = (w[0] * g.d[1] - w[1] * g.d[0]) / den, q: Pt = [f.o[0] + f.d[0] * t, f.o[1] + f.d[1] * t];
    return len(sub(q, P[f.j])) < 2 ? q : null;
  };
  const out: Pt[] = [];
  let k = 0;
  fits.forEach((f, n) => {
    for (; k < f.i; k++) out.push(P[k]);
    const prev = fits[n - 1], next = fits[n + 1];
    // (where the last stretch ended on this one's line already, it starts there)
    if (!(prev && prev.j === f.i && cross(prev, f))) out.push(on(f, P[f.i]));
    const meet = next && next.i === f.j ? cross(f, next) : null;
    out.push(meet ?? on(f, P[f.j]));
    k = f.j + 1;
  });
  for (; k < N; k++) out.push(P[k]);
  if (!closed) return out;
  // the ring closed again where it was opened
  const first = fits[0], last = fits[fits.length - 1], meet = first.i === 0 && last.j === N - 1 ? cross(last, first) : null;
  if (meet) { out[0] = meet; out.pop(); } else if (last.j !== N - 1) out.pop();
  return out;
}

/**
 * A run's line smoothed, in metres: walked at `step` and each point moved to the mean of those within `reach` of it
 * along the line (an open line carried on straight past its ends for that), then points in a line dropped. A line traced in
 * cells, chamfers and short straights, becomes one curve; a long straight stays straight; a sharp corner is rounded
 * over about `reach` each way, wide enough that the furthest tread on its inside keeps a radius.
 */
export function smoothLine(pts: Pt[], closed: boolean, reach = STEP.smooth, step = 0.2): Pt[] {
  const P = straighten(pts, closed);
  if (P.length < 3) return P;
  // walked evenly, every corner kept as a sample
  const W: Pt[] = [];
  const ends = closed ? P.length : P.length - 1;
  for (let i = 0; i < ends; i++) {
    const a = P[i], b = P[(i + 1) % P.length], l = len(sub(b, a)), n = Math.max(1, Math.round(l / step));
    for (let k = 0; k < n; k++) W.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  const h = Math.max(1, Math.round(reach / step));
  if (!closed) {
    // an open line carried on straight past each end, so a bend near an end is smoothed as fully as any other
    W.push(P[P.length - 1]);
    const e0 = unit(sub(P[0], P[1])), e1 = unit(sub(P[P.length - 1], P[P.length - 2])), a = W[0], b = W[W.length - 1];
    for (let k = 1; k <= h; k++) { W.unshift([a[0] + e0[0] * step * k, a[1] + e0[1] * step * k]); W.push([b[0] + e1[0] * step * k, b[1] + e1[1] * step * k]); }
  }
  const N = W.length;
  const all = W.map((_, i): Pt => {
    let x = 0, y = 0;
    for (let k = -h; k <= h; k++) { const q = W[closed ? (i + k + N) % N : Math.max(0, Math.min(N - 1, i + k))]; x += q[0]; y += q[1]; }
    return [x / (2 * h + 1), y / (2 * h + 1)];
  });
  const out = closed ? all : all.slice(h, N - h), n = out.length;
  // (points within a hair of the line through their neighbours dropped; a ring starts from its first point, so a wide
  // ring, every point of it within a hair of its neighbours' chord, is thinned and not dropped whole)
  const keep: Pt[] = closed && n ? [out[0]] : [];
  for (let i = closed ? 1 : 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) { keep.push(out[i]); continue; }
    const a = keep[keep.length - 1] ?? out[(i - 1 + n) % n], b = out[i], c = out[(i + 1) % n];
    const lac = len(sub(c, a)) || 1, off = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / lac;
    if (off > 0.002) keep.push(b);
  }
  return keep;
}

/**
 * The smooth line moved out (to its right: the lower side) wherever it ran in behind the traced one, so the upper
 * floor's traced edge never stands out over the steps (its side would show above the first tread); the push spread
 * over about `reach` each way, so the line stays smooth. Where it then runs out in front, the top's back covers the strip.
 */
export function outsideOf(line: Pt[], traced: Pt[], closed: boolean, reach = STEP.smooth, keep: Pt[] = []): Pt[] {
  const n = line.length, segs: [Pt, Pt][] = [];
  for (let i = 0; i + 1 < traced.length; i++) segs.push([traced[i], traced[i + 1]]);
  if (closed) segs.push([traced[traced.length - 1], traced[0]]);
  // how far each point is in behind the traced line (on its left), by the nearest stretch
  const behind = line.map((p) => {
    let best = Infinity, side = 0;
    for (const [a, b] of segs) {
      const d = sub(b, a), l2 = d[0] * d[0] + d[1] * d[1] || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l2));
      const q: Pt = [a[0] + d[0] * t, a[1] + d[1] * t], dist = len(sub(p, q));
      if (dist < best) { best = dist; side = d[0] * (p[1] - a[1]) - d[1] * (p[0] - a[0]) > 0 ? 1 : -1; }
    }
    return side > 0 ? best : 0;
  });
  // and the upper floor's own corners (its outline needn't follow the traced line): any standing out in front of the
  // line, near it, push the stretch they stand in front of
  for (const v of keep) {
    let best = Infinity, at = -1, front = false;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = line[i], d = sub(line[(i + 1) % n], a), l2 = d[0] * d[0] + d[1] * d[1] || 1, t = Math.max(0, Math.min(1, ((v[0] - a[0]) * d[0] + (v[1] - a[1]) * d[1]) / l2));
      const dist = len(sub(v, [a[0] + d[0] * t, a[1] + d[1] * t]));
      if (dist < best) { best = dist; at = i; front = d[0] * (v[1] - a[1]) - d[1] * (v[0] - a[0]) < 0; }
    }
    if (front && best < 0.75 && at >= 0) for (const i of [at, (at + 1) % n]) behind[i] = Math.max(behind[i], best + 0.02);
  }
  // spread: the most within reach (along the line, round a ring), then its mean over the same reach
  const at: number[] = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + len(sub(line[i], line[i - 1])));
  const ring = closed ? at[n - 1] + len(sub(line[0], line[n - 1])) : Infinity;
  const apart = (a: number, b: number) => { const d = Math.abs(at[a] - at[b]); return Math.min(d, ring - d); };
  const near = (i: number) => line.map((_, j) => j).filter((j) => apart(i, j) <= reach);
  const most = behind.map((_, i) => Math.max(...near(i).map((j) => behind[j])));
  const push = most.map((_, i) => { const js = near(i); return js.reduce((s, j) => s + most[j], 0) / js.length; });
  return line.map((p, i) => {
    if (push[i] < 1e-4) return p;
    const a = line[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], d = unit(sub(b, a));
    return [p[0] + d[1] * push[i], p[1] - d[0] * push[i]];
  });
}

/** The stair profile, [out, up] in metres from the edge's line at the lower floor: from under the upper floor's edge, its back foot, out along its bottom, up the last riser, then tread by tread back up to the top. `tread`: each one's depth (a terrace's own, where its scene gives one). */
export function stairProfile(drop: number, tread = STEP.tread, bank = false): { prof: Pt[]; reach: number; n: number; rise: number } {
  if (bank) {
    const { back, cap, out, proud, ledge, foot } = BANK, top = drop + proud;
    return { prof: [[-back, -STEP.under], [foot, -STEP.under], [foot, ledge], [0, ledge], [0, top - cap], [out, top - cap], [out, top], [-back, top]], reach: foot, n: 2, rise: ledge };
  }
  const n = Math.max(2, Math.round(drop / STEP.rise)), rise = drop / n, reach = (n - 1) * tread;
  const prof: Pt[] = [[-STEP.back, -STEP.under], [reach, -STEP.under]];
  for (let k = n - 1; k >= 1; k--) prof.push([k * tread, drop - k * rise], [(k - 1) * tread, drop - k * rise]);
  // the top: a strip of dressed stone lying on the upper floor's edge, a hair proud of it, so it covers the strip
  // between the traced edge and the smooth line and the earth the floor's paving leaves along its edge
  prof.push([0, drop + STEP.proud], [-STEP.back, drop + STEP.proud]);
  return { prof, reach, n, rise };
}

/**
 * The line a run's steps are swept along, in metres, running with the lower floor on its right: the traced line
 * smoothed, then twice moved out where it runs in behind the traced edge or the upper floor's corners (`keepU`, in u)
 * stand out in front of it, and smoothed again (the push leaves soft kinks).
 */
export function stepLine(tracedU: Pt[], closed: boolean, reach: number, keepU: Pt[] = [], pin: Ends = NO_ENDS, cell?: boolean[]): Pt[] {
  const traced = [...tracedU].reverse().map((p): Pt => [p[0] / M, p[1] / M]), keep = keepU.map((p): Pt => [p[0] / M, p[1] / M]);
  const wide = Math.max(STEP.smooth, reach * 1.2), N = traced.length, m = closed ? N : N - 1;
  // (section j of the reversed line is the run's section N - 2 - j, round a ring)
  const cells = Array.from({ length: m }, (_, j) => cell?.[(((N - 2 - j) % m) + m) % m] ?? true);
  let line = smoothLine(fitStraights(traced, closed, cells), closed, wide);
  for (let k = 0; k < 2; k++) line = smoothLine(outsideOf(line, traced, closed, wide, keep), closed, wide / 2);
  // an end shared with another run is drawn back onto the traced end, over the last `wide` of the line, so the two
  // runs meet at the same point (the line runs backwards: its start is the traced line's last point)
  // (walked in short steps first, so a long straight bends back to the point over that length, not along all of it)
  if (!closed && (pin.first || pin.last)) line = line.flatMap((p, i) => {
    if (i === line.length - 1) return [p];
    const q = line[i + 1], n = Math.max(1, Math.ceil(len(sub(q, p)) / 0.2));
    return Array.from({ length: n }, (_, k): Pt => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  if (!closed) for (const [end, on] of [[0, pin.last], [line.length - 1, pin.first]] as const) {
    if (!on) continue;
    const want = end === 0 ? traced[0] : traced[traced.length - 1], d = sub(want, line[end]);
    let s = 0;
    for (let k = 0; k < line.length; k++) {
      const i = end === 0 ? k : line.length - 1 - k;
      if (k > 0) s += len(sub(line[i], line[end === 0 ? i - 1 : i + 1]));
      if (s >= wide) break;
      const f = 1 - s / wide;
      line[i] = [line[i][0] + d[0] * f, line[i][1] + d[1] * f];
    }
  }
  return line;
}

/** Which of a run's ends (its traced points' first and last) it shares with another run: there it has no cheek. */
export type Ends = { first: boolean; last: boolean };
const NO_ENDS: Ends = { first: false, last: false };

/** The sweep's mitre at each point of a line (as building/trim.ts sweep makes it): the out side, lengthened round a bend. */
export function mitres(pts: Pt[], closed: boolean): Pt[] {
  const n = pts.length, normal = (i: number): Pt => { const p = pts[i % n], q = pts[(i + 1) % n], l = len(sub(q, p)) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; };
  return pts.map((_, i) => {
    const a = closed || i > 0 ? normal((i - 1 + n) % n) : null, b = closed || i < n - 1 ? normal(i) : null;
    if (!a) return b!; if (!b) return a;
    const k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  });
}

/**
 * How far back (in the profile's own measure along each mitre) the top course must reach at each point of the line
 * to lie over the traced edge: the distance to the edge back along the mitre, a margin past it, never less than
 * `least`, and the most of each point and its neighbours (so the course covers the edge between them too).
 */
function backTo(line: Pt[], ms: Pt[], traced: Pt[], closed: boolean, least = STEP.back): number[] {
  const segs: [Pt, Pt][] = [];
  for (let i = 0; i + 1 < traced.length; i++) segs.push([traced[i], traced[i + 1]]);
  if (closed) segs.push([traced[traced.length - 1], traced[0]]);
  const raw = line.map((p, i) => {
    const ml = len(ms[i]) || 1, d: Pt = [-ms[i][0] / ml, -ms[i][1] / ml];
    let t = Infinity;
    for (const [a, b] of segs) {
      const e = sub(b, a), den = d[0] * e[1] - d[1] * e[0];
      if (Math.abs(den) < 1e-9) continue;
      const w = sub(a, p), u = (w[0] * e[1] - w[1] * e[0]) / den, v = (w[0] * d[1] - w[1] * d[0]) / den;
      if (u >= -1e-6 && v >= -1e-6 && v <= 1 + 1e-6) t = Math.min(t, u);
    }
    return t < 2 ? Math.max(least, (t + STEP.past) / ml) : least;
  });
  const n = raw.length;
  // and the traced edge's own corners, which can stand back between two points' rays: the stretch in front of each
  // reaches back past it
  for (const v of traced) {
    let best = Infinity, at = -1;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = line[i], d = sub(line[(i + 1) % n], a), l2 = d[0] * d[0] + d[1] * d[1] || 1, t = Math.max(0, Math.min(1, ((v[0] - a[0]) * d[0] + (v[1] - a[1]) * d[1]) / l2));
      const dist = len(sub(v, [a[0] + d[0] * t, a[1] + d[1] * t]));
      if (dist < best && d[0] * (v[1] - a[1]) - d[1] * (v[0] - a[0]) >= 0) { best = dist; at = i; }
    }
    if (at < 0 || best > 2) continue;
    for (const i of [at, (at + 1) % n]) raw[i] = Math.max(raw[i], (best + STEP.past) / (len(ms[i]) || 1));
  }
  return raw.map((_, i) => Math.max(raw[i], raw[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], raw[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]));
}

/**
 * Where the top course's back corner stands at each point of the line: `back` behind it along its mitre (`ms`), except
 * along each straight of the line (its points in a line), where the corners lie on one line parallel to it, as far back
 * as any of its points needs, so the back edge runs straight beside the upper floor instead of following every jog of
 * the traced edge; for SQUARE_EASE beyond a straight's ends the corners ease from that line (each point's square onto
 * it) to their own, wherever the line is further back; nowhere so the back edge turns back on itself.
 */
export function squareBack(line: Pt[], ms: Pt[], back: number[], closed: boolean): Pt[] {
  const n = line.length, own = line.map((p, i): Pt => [p[0] - ms[i][0] * back[i], p[1] - ms[i][1] * back[i]]), out = own.map((p): Pt => [p[0], p[1]]);
  if (n < 3) return out;
  const dir = (i: number) => unit(sub(line[(i + 1) % n], line[i]));
  const cr = (p: Pt, q: Pt) => p[0] * q[1] - p[1] * q[0], dot = (p: Pt, q: Pt) => p[0] * q[0] + p[1] * q[1];
  // (a point is on a straight where the line runs on through it without turning)
  const flat = line.map((_, i) => {
    if (!closed && (i === 0 || i === n - 1)) return true;
    const a = dir((i - 1 + n) % n), b = dir(i);
    return Math.abs(cr(a, b)) < 0.004 && dot(a, b) > 0;
  });
  const at: number[] = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + len(sub(line[i], line[i - 1])));
  const ring = closed ? at[n - 1] + len(sub(line[0], line[n - 1])) : Infinity;
  const apart = (a: number, b: number) => { const d = Math.abs(at[a] - at[b]); return Math.min(d, ring - d); };
  // each straight: a stretch of flat points (and the corner points either end of it) at least a metre long
  const straights: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    if (!flat[i] || (i > 0 && flat[i - 1]) || (closed && i === 0 && flat[n - 1])) continue;
    let j = i;
    while (j + 1 < n && flat[j + 1]) j++;
    const a = Math.max(0, i - 1), b = Math.min(n - 1, j + 1);
    if (at[b] - at[a] >= 1) straights.push([a, b]);
  }
  // (a point of one straight is never eased by its neighbour's)
  const onStraight = line.map((_, k) => straights.some(([a, b]) => k >= a && k <= b));
  for (const [a, b] of straights) {
    // its back line: parallel to it, as far behind as its furthest corner (the lower side is the line's right)
    const u = unit(sub(line[b], line[a])), left: Pt = [-u[1], u[0]];
    let most = 0;
    for (let k = a; k <= b; k++) most = Math.max(most, dot(sub(own[k], line[a]), left));
    const L0: Pt = [line[a][0] + left[0] * most, line[a][1] + left[1] * most];
    const onto = (p: Pt): Pt => { const t = dot(sub(p, L0), u); return [L0[0] + u[0] * t, L0[1] + u[1] * t]; };
    for (let k = 0; k < n; k++) {
      const inside = k >= a && k <= b, d = inside ? 0 : Math.min(apart(k, a), apart(k, b));
      if (d >= SQUARE_EASE) continue;
      // (beyond its ends, eased from the line to the corner's own, and only where the line is further back)
      const q = onto(line[k]), w = 1 - d / SQUARE_EASE;
      if (inside) out[k] = q;
      else if (!onStraight[k] && dot(sub(own[k], L0), left) < 0) out[k] = [own[k][0] + (q[0] - own[k][0]) * w, own[k][1] + (q[1] - own[k][1]) * w];
    }
  }
  // never so the back edge turns back on itself inside a tight bend: there the corners keep their own
  for (let pass = 0; pass < 4; pass++) {
    let folded = false;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const k = (i + 1) % n, f = sub(line[k], line[i]), e = sub(out[k], out[i]);
      const moved = (m: number) => out[m][0] !== own[m][0] || out[m][1] !== own[m][1];
      if (dot(e, f) <= 0.02 * dot(f, f) && (moved(i) || moved(k))) { out[i] = own[i]; out[k] = own[k]; folded = true; }
    }
    if (!folded) break;
  }
  return out;
}
/** How far (m) beyond a straight's end its top course's back edge runs on straight. */
const SQUARE_EASE = 1.2;

/**
 * A run's faces, in metres over its lower floor: its stretches' (the profile swept along its line, each stretch's
 * faces in order) and its two ends' (the line's start, then its far end: a cheek at an open end, the profile's own
 * end face where it meets another run).
 * The top course of each stretch reaches back over the traced edge (backTo), so no slot opens between the floor and
 * the steps where the line was moved out. `line` is the swept line, `traced` the run's own (both metres, the line's way).
 */
export function stepRunParts(r: { pts: Pt[]; closed: boolean; h: number; low: number; segs?: WallSeg[] }, keep: Pt[] = [], pin: Ends = NO_ENDS, bank = false): { stretches: Face[][]; ends: [Face[], Face[]]; line: Pt[]; traced: Pt[]; prof: Pt[] } {
  const drop = r.h - r.low, traced = [...r.pts].reverse().map((p): Pt => [p[0] / M, p[1] / M]);
  const none = { stretches: [], ends: [[], []] as [Face[], Face[]], line: [], traced, prof: [] };
  if (drop < 0.05) return none;
  const { prof, reach, rise } = stairProfile(drop, (r.segs?.[0] as { tread?: number } | undefined)?.tread, bank);
  // (the sections run with the lower floor on their left; sweep's out side is its right: so the line backwards)
  // (swept sections are arcs already: only the cell-traced ones are fitted with straights)
  const pts = stepLine(r.pts, r.closed, reach, keep, pin, r.segs?.map((s) => !(s as { p?: string }).p?.startsWith('sweep.')));
  if (pts.length < 2) return none;
  const n = pts.length, count = r.closed ? n : n - 1, J = prof.length - 1;
  const all = sweep({ pts, closed: r.closed }, prof, 0), body = all.filter((f) => !f.concave), caps = all.filter((f) => f.concave);
  // laid in stones along the run: u along it, each face of the profile one course (a tread and its riser a course apiece, their joints staggered)
  const at: number[] = [0];
  for (let i = 1; i <= n; i++) at.push(at[i - 1] + len(sub(pts[i % n], pts[i - 1])));
  const ms = mitres(pts, r.closed), back = squareBack(pts, ms, backTo(pts, ms, traced, r.closed, bank ? BANK.back : undefined), r.closed), top = drop + (bank ? BANK.proud : STEP.proud);
  const stretches: Face[][] = [];
  for (let i = 0; i < count; i++) {
    const fs = body.slice(i * J, (i + 1) * J), k = (i + 1) % n;
    fs.forEach((f, j) => { f.uv = [[at[i], j * COURSE], [at[i + 1], j * COURSE], [at[i + 1], (j + 1) * COURSE], [at[i], (j + 1) * COURSE]]; });
    // the top course (the profile's last face): its back corners out to where this point's course must reach
    const t = fs[J - 1];
    t.pts[2] = [back[k][0], back[k][1], top];
    t.pts[3] = [back[i][0], back[i][1], top];
    stretches.push(fs);
  }
  const ends: [Face[], Face[]] = [[], []];
  if (!r.closed) {
    // the cheeks: a block beyond each open end, its top from the upper floor down along the nosings' line to the foot;
    // an end shared with another run keeps the profile's own end face instead, butting the other run there
    const cheek: Pt[] = [[-STEP.back, -STEP.under], [reach + 0.06, -STEP.under], [reach + 0.06, rise + STEP.lip], [0, top + STEP.lip], [-STEP.back, top + STEP.lip]];
    const d0 = unit(sub(pts[1], pts[0])), d1 = unit(sub(pts[n - 1], pts[n - 2])), w = STEP.cheek;
    // (the line's start is the traced line's last point)
    // (and a basin's bank is cut off square: a flight stands against it there)
    if (pin.last || bank) ends[0].push(caps[0]); else ends[0].push(...sweep({ pts: [[pts[0][0] - d0[0] * w, pts[0][1] - d0[1] * w], pts[0]], closed: false }, cheek, 0));
    if (pin.first || bank) ends[1].push(caps[1]); else ends[1].push(...sweep({ pts: [pts[n - 1], [pts[n - 1][0] + d1[0] * w, pts[n - 1][1] + d1[1] * w]], closed: false }, cheek, 0));
  }
  return { stretches, ends, line: pts, traced, prof };
}

/** A run's faces, all of them (stepRunParts). */
export function stepRunFaces(r: { pts: Pt[]; closed: boolean; h: number; low: number }, keep: Pt[] = [], pin: Ends = NO_ENDS): Face[] {
  const p = stepRunParts(r, keep, pin);
  return [...p.stretches.flat(), ...p.ends.flat()];
}

/**
 * The tint a run's dressed stone takes from its upper floor's paving family (multiplying the stone's own colour), so
 * steps read as part of the paving they lead from: the start court's rose cobbles. Families not listed keep the
 * plain sandstone.
 */
export const PAVE_TINT: Record<string, number> = { cobble: 0xffd2c2 };

/** How near (u) an end of one run comes to another for the two to be one place's steps, one tint: 3 m. */
const TOUCH = 5;

/** A scene's step runs as drawn: each run, the corners of its upper floor near it, the material it takes its tint from (its upper and lower floors' by tintOf, or the longest run's it touches), and which of its ends another run shares. */
export function stepPlan(segs: WallSeg[], floors: { h: number; mat?: string; polys: number[][][][] }[] = []): { r: Run; keep: Pt[]; upper?: string; pin: Ends; bank: boolean }[] {
  const runs = wallRuns(segs), key = (p: Pt) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`, seen = new Map<string, number>();
  for (const r of runs) if (!r.closed) for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) seen.set(key(p), (seen.get(key(p)) ?? 0) + 1);
  const plan = runs.map((r) => {
    // (the corners of its upper floor's outlines, near enough to matter: stepLine keeps them behind the steps)
    const near = (p: Pt) => r.pts.some((q) => Math.abs(q[0] - p[0]) < 3 && Math.abs(q[1] - p[1]) < 3);
    const ups = floors.filter((f) => Math.abs(f.h - r.h) < 1e-6).map((f) => ({ mat: f.mat, pts: f.polys.flat().flat().map((p): Pt => [p[0], p[1]]).filter(near) }));
    const upper = ups.reduce<{ mat?: string; pts: Pt[] } | undefined>((b, u) => (u.pts.length > (b?.pts.length ?? 0) ? u : b), undefined);
    const shared = (p: Pt) => !r.closed && (seen.get(key(p)) ?? 0) > 1;
    const under = nearestFloor(floors, r.low, r.pts);
    return { r, bank: under === 'basin', keep: ups.flatMap((u) => u.pts), upper: tintOf(upper?.mat, under), pin: { first: shared(r.pts[0]), last: shared(r.pts[r.pts.length - 1]) } };
  });
  // runs that touch (an end of one within TOUCH of the other) are one place's steps: all in the tint of the longest of them
  const root = plan.map((_, i) => i), find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const by = (r: Run, p: Pt) => nearRun(r, p) < TOUCH;
  plan.forEach((a, i) => { if (!a.r.closed) for (const p of [a.r.pts[0], a.r.pts[a.r.pts.length - 1]]) plan.forEach((b, j) => { if (i !== j && by(b.r, p)) root[find(i)] = find(j); }); });
  const long = (r: Run) => r.pts.reduce((t, p, k) => t + (k ? len(sub(p, r.pts[k - 1])) : 0), 0);
  const lead = new Map<number, number>();
  plan.forEach((a, i) => { const g = find(i), b = lead.get(g); if (b == null || long(a.r) > long(plan[b].r)) lead.set(g, i); });
  return plan.map((a, i) => ({ ...a, upper: plan[lead.get(find(i))!].upper }));
}

/** How far (u) a point is from a run's line. */
function nearRun(r: Run, p: Pt): number {
  let best = Infinity;
  for (let k = 0; k < (r.closed ? r.pts.length : r.pts.length - 1); k++) {
    const q = r.pts[k], b = r.pts[(k + 1) % r.pts.length], d = sub(b, q), l2 = d[0] * d[0] + d[1] * d[1] || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - q[0]) * d[0] + (p[1] - q[1]) * d[1]) / l2));
    best = Math.min(best, len(sub(p, [q[0] + d[0] * t, q[1] + d[1] * t])));
  }
  return best;
}

type Floors = { h: number; mat?: string; polys: number[][][][] }[];
/** The material of the floor at height h whose outline comes nearest the line (u). */
function nearestFloor(floors: Floors, h: number | undefined, line: Pt[]): string | undefined {
  return floors.filter((fl) => h != null && Math.abs(fl.h - h) < 1e-6)
    .map((fl) => ({ mat: fl.mat, d: Math.min(...fl.polys.flat().flat().map((p) => nearRun({ pts: line, closed: false } as Run, [p[0], p[1]]))) }))
    .reduce<{ mat?: string; d: number } | undefined>((m, u) => (u.d < (m?.d ?? Infinity) ? u : m), undefined)?.mat;
}
/** Of a flight of steps' upper and lower floors' paving families, the one it takes its tint from: a tinted family at either (steps down into the court) wins, the upper's first. */
export const tintOf = (up?: string, down?: string) => (up && PAVE_TINT[up] != null ? up : down && PAVE_TINT[down] != null ? down : up);

/**
 * The paving family a straight flight (connector.flight: its head from (x, y) to (x2, y2) at h, running out along
 * (dx, dy) for len) takes its tint from, by the same rule as the runs: the tint of the steps runs it touches, where it
 * touches (the nearest; stepPlan's, so one place has one step colour), else its head's and foot's floors' (tintOf), as a
 * run's own.
 */
export function flightUpper(f: { x: number; y: number; x2?: number; y2?: number; h: number; low?: number; dx?: number; dy?: number; len?: number }, plan: { r: Run; upper?: string }[], floors: Floors = []): string | undefined {
  const a: Pt = [f.x, f.y], b: Pt = [f.x2 ?? f.x, f.y2 ?? f.y], o: Pt = [(f.dx ?? 0) * (f.len ?? 0), (f.dy ?? 0) * (f.len ?? 0)];
  const corners: Pt[] = [a, b, [a[0] + o[0], a[1] + o[1]], [b[0] + o[0], b[1] + o[1]]];
  // (the nearest run it touches)
  const run = plan.map((e) => ({ e, d: Math.min(...corners.map((p) => nearRun(e.r, p))) })).filter((x) => x.d < TOUCH).sort((x, y) => x.d - y.d)[0];
  if (run) return run.e.upper;
  return tintOf(nearestFloor(floors, f.h, [a, b]), nearestFloor(floors, f.low, [corners[2], corners[3]]));
}

/** Where a run's steps meet its lower floor, in metres: the foot of the last riser, each line point out along its mitre; with each point's way out (unit). */
export function stepFoot(line: Pt[], reach: number, closed: boolean): { p: Pt; out: Pt }[] {
  return mitres(line, closed).map((m, i) => ({ p: [line[i][0] + m[0] * reach, line[i][1] + m[1] * reach] as Pt, out: unit(m) }));
}

/** A tuft of grass to grow where the steps meet a lawn (kit-ground.ts marginGrass): x, y in u, h the floor's height in metres, (nx, ny) the way out from the steps. */
export type FootTuft = { x: number; y: number; h: number; nx: number; ny: number; /** how big a tuft it is (1: the steps'), rooted closer in and in fuller runs when over 1 */ s?: number; /** rooted at h whatever ground lies there: on a bank or a brim */ free?: true; /** the same, on a river's bank: none left out, and the earth there gives it no colour (kit-river.ts) */ own?: boolean };
/** m: how far apart the foot's tufts are walked (the plants' hems': kit-ground.ts). */
const TUFT_STEP = 0.26 * 0.6;
/** The tufts along a run's foot, walked at TUFT_STEP (marginGrass keeps those that stand on lawn at the floor's height). */
export function footTufts(foot: { p: Pt; out: Pt }[], closed: boolean, low: number, step = TUFT_STEP, s?: number): FootTuft[] {
  const out: FootTuft[] = [], n = foot.length, m = closed ? n : n - 1;
  let carry = 0;
  for (let i = 0; i < m; i++) {
    const a = foot[i], b = foot[(i + 1) % n], l = len(sub(b.p, a.p));
    let t = carry;
    for (; t < l; t += step) {
      const f = t / l, o = unit([a.out[0] + (b.out[0] - a.out[0]) * f, a.out[1] + (b.out[1] - a.out[1]) * f]);
      out.push({ x: (a.p[0] + (b.p[0] - a.p[0]) * f) * M, y: (a.p[1] + (b.p[1] - a.p[1]) * f) * M, h: low, nx: o[0], ny: o[1], ...(s ? { s } : {}) });
    }
    carry = t - l;   // (what's left of the step runs on into the next segment, however short this one)
  }
  return out;
}

/** m: the contact band's reach in under the last riser and out over the floor, and how far its open ends fade out. */
const CONTACT = { under: 0.05, out: 0.6, ends: 0.5, color: 0x3a2a1a, alpha: 0.6 };
/**
 * A contact band's two edges along a run's foot, in metres (inner under the last riser, outer out over the floor; `o`
 * its reach out, darkness and reach under, CONTACT's by default), and
 * each point's opacity at the riser (fading out over CONTACT.ends at an open end). The outer edge is drawn in wherever
 * the band would fold over itself (inside a tight bend), so no part of it is laid, and darkened, twice.
 */
export function contactBand(foot: { p: Pt; out: Pt }[], closed: boolean, o: { out?: number; alpha?: number; under?: number } = {}): { inner: Pt[]; outer: Pt[]; alpha: number[] } {
  const n = foot.length, m = closed ? n : n - 1, under = o.under ?? CONTACT.under;
  const inner = foot.map(({ p, out }): Pt => [p[0] - out[0] * under, p[1] - out[1] * under]);
  const w = foot.map(() => o.out ?? CONTACT.out);
  const outer = () => foot.map(({ p, out }, i): Pt => [p[0] + out[0] * w[i], p[1] + out[1] * w[i]]);
  const dot = (u: Pt, v: Pt) => u[0] * v[0] + u[1] * v[1];
  for (let it = 0; it < 12; it++) {
    const o = outer();
    let folded = false;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % n, e = sub(inner[j], inner[i]), f = sub(o[j], o[i]);
      // folded: the outer edge runs back against the inner, or its quad's ends cross
      if (dot(e, f) <= 0.1 * dot(e, e)) { w[i] *= 0.6; w[j] *= 0.6; folded = true; }
    }
    if (!folded) break;
  }
  const at = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + len(sub(foot[i].p, foot[i - 1].p)));
  const total = at[n - 1];
  const alpha = at.map((d) => (o.alpha ?? CONTACT.alpha) * (closed ? 1 : Math.min(1, d / CONTACT.ends, (total - d) / CONTACT.ends)));
  return { inner, outer: outer(), alpha };
}
let contactMat: THREE.Material | undefined;
/**
 * A soft dark band on the lower floor along a run's foot (darkest at the riser, gone CONTACT.out away), so the steps
 * sit in the floor rather than on it. In u, at the floor's height y.
 */
function contactLine(foot: { p: Pt; out: Pt }[], closed: boolean, y: number): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], n = foot.length, c = new THREE.Color(CONTACT.color);
  const { inner, outer, alpha } = contactBand(foot, closed);
  for (let i = 0; i < n; i++) {
    pos.push(inner[i][0] * M, 0.01 * M, inner[i][1] * M, outer[i][0] * M, 0.01 * M, outer[i][1] * M);
    col.push(c.r, c.g, c.b, alpha[i], c.r, c.g, c.b, 0);
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = 2 * i, b = 2 * ((i + 1) % n); idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx);
  // (unlit: the same dark film over lit and shaded ground; a hair over the floor, pulled toward the camera so it wins)
  contactMat ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(geo, contactMat);
  mesh.position.y = y; mesh.name = 'steps-contact'; mesh.renderOrder = 1; mesh.raycast = () => undefined;
  mesh.userData.noFade = true;   // flat on the floor: never an occluder to fade, and not stood on (view3d/kit-scene.ts)
  return mesh;
}

/** Steps all round a small round floor (compile.py round_steps): its middle (u), the floor's edge (u), its height and the ground's (m), how many, and each tread (m). */
export interface RoundSteps { x: number; y: number; r: number; h: number; low: number; n: number; tread: number }
/** How many sides a round flight has, and m across each ring of stones its floor is laid in. */
const SIDES = 48, RING = 0.42;

/** A round flight's faces, in metres from its middle at its ground: riser and tread by turns, a course apiece, then the floor in rings of stones. */
export function roundFaces({ r, h, low, n, tread }: RoundSteps): Face[] {
  const top = r / M, rise = (h - low) / n, out: Face[] = [];
  // (radius, height) from the foot up to the middle
  const line: Pt[] = [[top + (n - 1) * tread, -STEP.under]];
  for (let k = n - 1; k >= 0; k--) line.push([top + k * tread, (n - k) * rise], [top + Math.max(0, k - 1) * tread, (n - k) * rise]);
  line.pop();
  for (let q = top - RING; q > 0; q -= RING) line.push([q, h - low]);
  line.push([0, h - low]);
  const at = (k: number, [q, z]: Pt): [number, number, number] => { const a = (k / SIDES) * Math.PI * 2; return [q * Math.cos(a), q * Math.sin(a), z]; };
  for (let j = 0; j + 1 < line.length; j++) {
    const a = line[j], b = line[j + 1], arc = (Math.PI * 2 * a[0]) / SIDES;
    for (let k = 0; k < SIDES; k++) {
      const u = [k * arc, (k + 1) * arc], v = [j * COURSE, (j + 1) * COURSE];
      const pts = [at(k, a), at(k + 1, a), at(k + 1, b), at(k, b)], uv: Pt[] = [[u[0], v[0]], [u[1], v[0]], [u[1], v[1]], [u[0], v[1]]];
      const m = ((k + 0.5) / SIDES) * Math.PI * 2, out3: [number, number, number] = a[0] === b[0] ? [Math.cos(m), Math.sin(m), 0] : [0, 0, 1];
      out.push({ pts: b[0] ? pts : pts.slice(0, 3), uv: b[0] ? uv : uv.slice(0, 3), out: out3 });
    }
  }
  return out;
}

/** A round flight, drawn: its treads and its risers, stood on. */
export function roundSteps(s: RoundSteps, yOf: (m: number) => number, matFor: (riser: boolean) => THREE.Material): THREE.Mesh[] {
  return byFacing(geometry(roundFaces(s))).map((geo, k) => {
    const m = new THREE.Mesh(geo, matFor(k === 1));
    m.position.set(s.x, yOf(s.low), s.y); m.receiveShadow = true; m.name = 'steps'; m.userData.walk = true;
    return m;
  });
}

/** How long a piece of a run's mesh is at most (m): each piece its own mesh, so a ground-height test near the steps raycasts only the piece under it. */
const CHUNK = 4;

/** A geometry's triangles (geometry()'s: non-indexed) in two: those facing up (treads, tops) and the rest (risers, cheeks' sides). */
export function byFacing(g: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const n = g.attributes.normal, names = Object.keys(g.attributes), keep: [number[], number[]] = [[], []];
  for (let t = 0; t * 3 < n.count; t++) keep[n.getY(t * 3) > 0.5 ? 0 : 1].push(t);
  return keep.map((tris) => {
    const out = new THREE.BufferGeometry();
    for (const name of names) {
      const a = g.attributes[name] as THREE.BufferAttribute, w = a.itemSize, src = a.array as Float32Array, dst = new Float32Array(tris.length * 3 * w);
      tris.forEach((t, i) => dst.set(src.subarray(t * 3 * w, (t + 1) * 3 * w), i * 3 * w));
      out.setAttribute(name, new THREE.Float32BufferAttribute(dst, w));
    }
    return out;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}

/**
 * Every steps edge in a scene (its stepPlan), drawn: one group of meshes, each a piece of a run about CHUNK long standing
 * on its lower floor, in `matFor`'s stone for the run's tint (its treads, and a second for its risers).
 */
export function stepRuns(plan: ReturnType<typeof stepPlan>, yOf: (m: number) => number, matFor: (upper: string | undefined, riser: boolean, r: { h: number; low: number }) => THREE.Material): THREE.Group & { userData: { feet: FootTuft[] } } {
  const g = new THREE.Group() as THREE.Group & { userData: { feet: FootTuft[] } }, feet: FootTuft[] = [];
  g.userData.feet = feet;
  for (const { r, keep, upper, pin, bank } of plan) {
    const { stretches, ends, line, prof } = stepRunParts(r, keep, pin, bank);
    if (!stretches.length) continue;
    const foot = stepFoot(line, prof[1][0], r.closed);
    feet.push(...footTufts(foot, r.closed, r.low));
    g.add(contactLine(foot, r.closed, yOf(r.low)));
    const pieces: Face[][] = [[]];
    let run = 0;
    stretches.forEach((fs, i) => {
      const l = len(sub(line[(i + 1) % line.length], line[i]));
      if (run + l > CHUNK && pieces[pieces.length - 1].length) { pieces.push([]); run = 0; }
      pieces[pieces.length - 1].push(...fs); run += l;
    });
    // (the line's start end with the first piece, its far end with the last)
    pieces[0].push(...ends[0]); pieces[pieces.length - 1].push(...ends[1]);
    // each piece in two meshes: its treads and its risers, the risers in a stone a step darker, so each step reads
    // (made as one geometry first, so the arrises between them are rounded as one surface's)
    for (const faces of pieces) byFacing(geometry(faces)).forEach((geo, k) => {
      if (!geo.attributes.position.count) return;
      const m = new THREE.Mesh(geo, matFor(upper, k === 1, r));
      // shadows fall on the steps, but they cast none: each nosing's shadow on the riser below it ran at a grazing slant
      // to the shadow map and drew a saw-tooth band along every riser
      m.position.y = yOf(r.low); m.receiveShadow = true; m.castShadow = false; m.name = 'steps';
      m.userData.walk = true;   // stood on, never faded (view3d/kit-scene.ts)
      g.add(m);
    });
  }
  return g;
}
