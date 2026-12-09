/**
 * Lines a camera up with a picture from matched points: spots on the picture and the same spots on the building.
 * The camera stands upright (no roll), as the editor's orbiting camera does, so six numbers are found: where it
 * stands, which way it looks and its lens. Plain numbers in and out, no renderer.
 */
import type { V3 } from './model';

/** One matched pair: `img` on the picture (0..1 across, 0..1 down) and `at` in the view's space. */
export type Pair = { img: [number, number]; at: V3 };
/** A camera as the solver sees it: where it stands, the way it looks (yaw about the up axis, pitch above level, radians) and its vertical lens angle in degrees. */
export type Pose = { pos: V3; yaw: number; pitch: number; fov: number };

/** The way a pose looks, a unit vector (y up). */
export const facing = (p: Pose): V3 => [Math.cos(p.pitch) * Math.sin(p.yaw), Math.sin(p.pitch), Math.cos(p.pitch) * Math.cos(p.yaw)];
/** The pose of a camera standing at `pos` and looking at `target`. */
export function poseOf(pos: V3, target: V3, fov: number): Pose {
  const d: V3 = [target[0] - pos[0], target[1] - pos[1], target[2] - pos[2]], len = Math.hypot(...d) || 1;
  return { pos: [...pos], yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(Math.max(-1, Math.min(1, d[1] / len))), fov };
}

/**
 * Where a point lands in a pose's view, in half-heights of the view from its middle (x right, y up), or null behind
 * the camera.
 */
export function project(p: Pose, at: V3): [number, number] | null {
  const f = facing(p), r: V3 = [-f[2], 0, f[0]], rl = Math.hypot(r[0], r[2]) || 1;
  r[0] /= rl; r[2] /= rl;
  // right = facing × up; up' = right × facing
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d: V3 = [at[0] - p.pos[0], at[1] - p.pos[1], at[2] - p.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z < 1e-3) return null;
  const t = Math.tan((p.fov * Math.PI) / 360);
  return [(d[0] * r[0] + d[2] * r[2]) / (z * t), (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t)];
}

/** Where a picture point should land in the view, in the same half-heights: the picture `aspect` wide for 1 tall, shown whole in a view `viewAspect` wide. */
export function wanted(img: [number, number], aspect: number, viewAspect: number): [number, number] {
  const s = Math.min(1, viewAspect / aspect);
  return [(2 * img[0] - 1) * aspect * s, (1 - 2 * img[1]) * s];
}

/** The longest lens tried, degrees: a picture drawn without perspective is lined up with this one, from far off. */
export const LONG = 9;
const vec = (p: Pose) => [p.pos[0], p.pos[1], p.pos[2], p.yaw, p.pitch, Math.log(p.fov)];
const pose = (x: number[]): Pose => ({ pos: [x[0], x[1], x[2]], yaw: x[3], pitch: Math.max(-1.5, Math.min(1.5, x[4])), fov: Math.max(LONG, Math.min(80, Math.exp(x[5]))) });

/** How far each pair lands from where it should, x then y for each, in half-heights; a point behind the camera counts as far off. */
function misses(p: Pose, pairs: Pair[], aspect: number, viewAspect: number): number[] {
  return pairs.flatMap((q) => { const a = project(p, q.at), w = wanted(q.img, aspect, viewAspect); return a ? [a[0] - w[0], a[1] - w[1]] : [10, 10]; });
}
/** Solves a·x = b for a small square system; null when it has no single answer. */
function solve(a: number[][], b: number[]): number[] | null {
  const n = b.length, m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[best][c])) best = r;
    if (Math.abs(m[best][c]) < 1e-14) return null;
    [m[c], m[best]] = [m[best], m[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = m[r][c] / m[c][c]; for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j]; }
  }
  return m.map((row, i) => row[n] / m[i][i]);
}

/** One least-squares run from a start; with `lens` the lens is held at it and the other five numbers found. */
function fit(pairs: Pair[], from: Pose, aspect: number, viewAspect: number, lens?: number): { pose: Pose; cost: number; r: number[] } {
  const at = (x: number[]) => pose(lens == null ? x : [...x.slice(0, 5), Math.log(lens)]);
  const cost = (r: number[]) => r.reduce((s, v) => s + v * v, 0);
  let x = vec(lens == null ? from : { ...from, fov: lens }), r = misses(at(x), pairs, aspect, viewAspect), c = cost(r), damp = 1e-2;
  const steps = [0.05, 0.05, 0.05, 1e-4, 1e-4, 1e-4].slice(0, lens == null ? 6 : 5);
  for (let it = 0; it < 300 && c > 1e-12; it++) {
    // the slopes, by nudging each number in turn
    const J = steps.map((h, k) => { const y = [...x]; y[k] += h; const ry = misses(at(y), pairs, aspect, viewAspect); return ry.map((v, i) => (v - r[i]) / h); });
    const A = steps.map((_, i) => steps.map((_, j) => J[i].reduce((s, v, k) => s + v * J[j][k], 0)));
    const g = steps.map((_, i) => -J[i].reduce((s, v, k) => s + v * r[k], 0));
    let moved = false;
    for (let tries = 0; tries < 12 && !moved; tries++) {
      const d = solve(A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damp) + 1e-12 : v))), g);
      const y = d && x.map((v, i) => v + (d[i] ?? 0)), ry = y && misses(at(y), pairs, aspect, viewAspect), cy = ry ? cost(ry) : Infinity;
      if (y && ry && cy < c) { x = vec(at(y)); r = ry; moved = c - cy > 1e-14; c = cy; damp = Math.max(1e-7, damp / 3); if (!moved) break; } else damp *= 4;
    }
    if (!moved) break;
  }
  return { pose: at(x), cost: c, r };
}
/**
 * The pose that best puts each pair's point on its picture spot. It starts from `from` (the view as it is, roughly
 * facing the right side of the building) and from the same spot seen from lower and higher, and keeps the best. A
 * picture drawn with little or no perspective would send the lens toward nothing and the camera toward the horizon, so
 * when the free lens runs to its longest the fit is made again with the lens held there. Needs four pairs or more,
 * spread over the picture and not all on one wall. `miss` is the average distance left over, in half-heights of the
 * view; `flat` says the picture has too little perspective to tell the lens from. Null with too few pairs.
 */
export function alignCamera(pairs: Pair[], from: Pose, aspect: number, viewAspect: number): { pose: Pose; miss: number; flat: boolean } | null {
  if (pairs.length < 4) return null;
  // the middle of the points, and how far the start stands from it: the other starts look at it from as far
  const mid: V3 = [0, 1, 2].map((k) => pairs.reduce((s, q) => s + q.at[k], 0) / pairs.length) as V3, far = Math.max(5, Math.hypot(mid[0] - from.pos[0], mid[1] - from.pos[1], mid[2] - from.pos[2]));
  const starts = [from, ...[0.25, 0.5, 0.8].map((up): Pose => { const p: Pose = { ...from, pitch: -up }, f = facing(p); return { ...p, pos: [mid[0] - f[0] * far, mid[1] - f[1] * far, mid[2] - f[2] * far] }; })];
  let best = starts.map((st) => fit(pairs, st, aspect, viewAspect)).reduce((a, b) => (b.cost < a.cost ? b : a));
  const flat = best.pose.fov <= LONG * 1.05;
  if (flat) best = starts.map((st) => fit(pairs, st, aspect, viewAspect, LONG)).reduce((a, b) => (b.cost < a.cost ? b : a));
  return { pose: best.pose, flat, miss: best.r.reduce((s, _, i) => (i % 2 ? s : s + Math.hypot(best.r[i], best.r[i + 1])), 0) / pairs.length };
}
