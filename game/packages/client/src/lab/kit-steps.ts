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

const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt) => Math.hypot(a[0], a[1]);
const unit = (a: Pt): Pt => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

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
  // (points within a hair of the line through their neighbours dropped)
  const keep: Pt[] = [];
  for (let i = 0; i < n; i++) {
    if (!closed && (i === 0 || i === n - 1)) { keep.push(out[i]); continue; }
    const a = keep.length ? keep[keep.length - 1] : out[(i - 1 + n) % n], b = out[i], c = out[(i + 1) % n];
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

/** The stair profile, [out, up] in metres from the edge's line at the lower floor: from under the upper floor's edge, its back foot, out along its bottom, up the last riser, then tread by tread back up to the top. */
export function stairProfile(drop: number): { prof: Pt[]; reach: number; n: number; rise: number } {
  const n = Math.max(2, Math.round(drop / STEP.rise)), rise = drop / n, reach = (n - 1) * STEP.tread;
  const prof: Pt[] = [[-STEP.back, -STEP.under], [reach, -STEP.under]];
  for (let k = n - 1; k >= 1; k--) prof.push([k * STEP.tread, drop - k * rise], [(k - 1) * STEP.tread, drop - k * rise]);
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
export function stepLine(tracedU: Pt[], closed: boolean, reach: number, keepU: Pt[] = [], pin: Ends = NO_ENDS): Pt[] {
  const traced = [...tracedU].reverse().map((p): Pt => [p[0] / M, p[1] / M]), keep = keepU.map((p): Pt => [p[0] / M, p[1] / M]);
  const wide = Math.max(STEP.smooth, reach * 1.2);
  let line = smoothLine(traced, closed, wide);
  for (let k = 0; k < 2; k++) line = smoothLine(outsideOf(line, traced, closed, wide, keep), closed, wide / 2);
  // an end shared with another run is drawn back onto the traced end, over the last `wide` of the line, so the two
  // runs meet at the same point (the line runs backwards: its start is the traced line's last point)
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
function mitres(pts: Pt[], closed: boolean): Pt[] {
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
 * STEP.back, and the most of each point and its neighbours (so the course covers the edge between them too).
 */
function backTo(line: Pt[], ms: Pt[], traced: Pt[], closed: boolean): number[] {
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
    return t < 2 ? Math.max(STEP.back, (t + STEP.past) / ml) : STEP.back;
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
 * A run's faces, in metres over its lower floor: its stretches' (the profile swept along its line, each stretch's
 * faces in order) and its two ends' (the line's start, then its far end: a cheek at an open end, the profile's own
 * end face where it meets another run).
 * The top course of each stretch reaches back over the traced edge (backTo), so no slot opens between the floor and
 * the steps where the line was moved out. `line` is the swept line, `traced` the run's own (both metres, the line's way).
 */
export function stepRunParts(r: { pts: Pt[]; closed: boolean; h: number; low: number }, keep: Pt[] = [], pin: Ends = NO_ENDS): { stretches: Face[][]; ends: [Face[], Face[]]; line: Pt[]; traced: Pt[]; prof: Pt[] } {
  const drop = r.h - r.low, traced = [...r.pts].reverse().map((p): Pt => [p[0] / M, p[1] / M]);
  const none = { stretches: [], ends: [[], []] as [Face[], Face[]], line: [], traced, prof: [] };
  if (drop < 0.05) return none;
  const { prof, reach, rise } = stairProfile(drop);
  // (the sections run with the lower floor on their left; sweep's out side is its right: so the line backwards)
  const pts = stepLine(r.pts, r.closed, reach, keep, pin);
  if (pts.length < 2) return none;
  const n = pts.length, count = r.closed ? n : n - 1, J = prof.length - 1;
  const all = sweep({ pts, closed: r.closed }, prof, 0), body = all.filter((f) => !f.concave), caps = all.filter((f) => f.concave);
  // laid in stones along the run: u along it, each face of the profile one course (a tread and its riser a course apiece, their joints staggered)
  const at: number[] = [0];
  for (let i = 1; i <= n; i++) at.push(at[i - 1] + len(sub(pts[i % n], pts[i - 1])));
  const ms = mitres(pts, r.closed), back = backTo(pts, ms, traced, r.closed), top = drop + STEP.proud;
  const stretches: Face[][] = [];
  for (let i = 0; i < count; i++) {
    const fs = body.slice(i * J, (i + 1) * J), k = (i + 1) % n;
    fs.forEach((f, j) => { f.uv = [[at[i], j * COURSE], [at[i + 1], j * COURSE], [at[i + 1], (j + 1) * COURSE], [at[i], (j + 1) * COURSE]]; });
    // the top course (the profile's last face): its back corners out to where this point's course must reach
    const t = fs[J - 1];
    t.pts[2] = [pts[k][0] - ms[k][0] * back[k], pts[k][1] - ms[k][1] * back[k], top];
    t.pts[3] = [pts[i][0] - ms[i][0] * back[i], pts[i][1] - ms[i][1] * back[i], top];
    stretches.push(fs);
  }
  const ends: [Face[], Face[]] = [[], []];
  if (!r.closed) {
    // the cheeks: a block beyond each open end, its top from the upper floor down along the nosings' line to the foot;
    // an end shared with another run keeps the profile's own end face instead, butting the other run there
    const cheek: Pt[] = [[-STEP.back, -STEP.under], [reach + 0.06, -STEP.under], [reach + 0.06, rise + STEP.lip], [0, top + STEP.lip], [-STEP.back, top + STEP.lip]];
    const d0 = unit(sub(pts[1], pts[0])), d1 = unit(sub(pts[n - 1], pts[n - 2])), w = STEP.cheek;
    // (the line's start is the traced line's last point)
    if (pin.last) ends[0].push(caps[0]); else ends[0].push(...sweep({ pts: [[pts[0][0] - d0[0] * w, pts[0][1] - d0[1] * w], pts[0]], closed: false }, cheek, 0));
    if (pin.first) ends[1].push(caps[1]); else ends[1].push(...sweep({ pts: [pts[n - 1], [pts[n - 1][0] + d1[0] * w, pts[n - 1][1] + d1[1] * w]], closed: false }, cheek, 0));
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

/** A scene's step runs as drawn: each run, the corners of its upper floor near it, that floor's material, and which of its ends another run shares. */
export function stepPlan(segs: WallSeg[], floors: { h: number; mat?: string; polys: number[][][][] }[] = []): { r: Run; keep: Pt[]; upper?: string; pin: Ends }[] {
  const runs = wallRuns(segs), key = (p: Pt) => `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`, seen = new Map<string, number>();
  for (const r of runs) if (!r.closed) for (const p of [r.pts[0], r.pts[r.pts.length - 1]]) seen.set(key(p), (seen.get(key(p)) ?? 0) + 1);
  return runs.map((r) => {
    // (the corners of its upper floor's outlines, near enough to matter: stepLine keeps them behind the steps)
    const near = (p: Pt) => r.pts.some((q) => Math.abs(q[0] - p[0]) < 3 && Math.abs(q[1] - p[1]) < 3);
    const ups = floors.filter((f) => Math.abs(f.h - r.h) < 1e-6).map((f) => ({ mat: f.mat, pts: f.polys.flat().flat().map((p): Pt => [p[0], p[1]]).filter(near) }));
    const upper = ups.reduce<{ mat?: string; pts: Pt[] } | undefined>((b, u) => (u.pts.length > (b?.pts.length ?? 0) ? u : b), undefined);
    const shared = (p: Pt) => !r.closed && (seen.get(key(p)) ?? 0) > 1;
    return { r, keep: ups.flatMap((u) => u.pts), upper: upper?.mat, pin: { first: shared(r.pts[0]), last: shared(r.pts[r.pts.length - 1]) } };
  });
}

/** How long a piece of a run's mesh is at most (m): each piece its own mesh, so a ground-height test near the steps raycasts only the piece under it. */
const CHUNK = 4;

/**
 * Every steps edge in a scene, drawn: one group of meshes, each a piece of a run about CHUNK long standing on its
 * lower floor, in `matFor`'s stone for its upper floor's material. `floors`: the scene's, in u.
 */
export function stepRuns(segs: WallSeg[], yOf: (m: number) => number, matFor: (upper?: string) => THREE.Material, floors: { h: number; mat?: string; polys: number[][][][] }[] = []): THREE.Group {
  const g = new THREE.Group();
  for (const { r, keep, upper, pin } of stepPlan(segs, floors)) {
    const { stretches, ends, line } = stepRunParts(r, keep, pin);
    if (!stretches.length) continue;
    const pieces: Face[][] = [[]];
    let run = 0;
    stretches.forEach((fs, i) => {
      const l = len(sub(line[(i + 1) % line.length], line[i]));
      if (run + l > CHUNK && pieces[pieces.length - 1].length) { pieces.push([]); run = 0; }
      pieces[pieces.length - 1].push(...fs); run += l;
    });
    // (the line's start end with the first piece, its far end with the last)
    pieces[0].push(...ends[0]); pieces[pieces.length - 1].push(...ends[1]);
    for (const faces of pieces) {
      const m = new THREE.Mesh(geometry(faces), matFor(upper));
      m.position.y = yOf(r.low); m.castShadow = m.receiveShadow = true; m.name = 'steps';
      m.userData.walk = true;   // stood on, never faded (view3d/kit-scene.ts)
      g.add(m);
    }
  }
  return g;
}
