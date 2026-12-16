/**
 * Footprints that bend inward (an L, a T, a U, a range with a notch) drawn as wings: a volume whose walls all meet at
 * right angles is covered by the fewest of its largest rectangles, which overlap where the wings meet. Each wing is a
 * plain convex volume with the volume's roof running along its own length, so two wings' roofs cross in a valley at
 * the corner, and with the volume's stonework, windows and doors on the walls it shares with the outline.
 * why: code/2026-12-15-building-wings
 */
import { area, isConvex, wound, type Openings, type Pt, type Volume } from './model';

const EPS = 1e-6;
const inPoly = (pl: Pt[], p: Pt) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

/**
 * The rectangles (in plan cells, each wound counter-clockwise) that cover a footprint whose walls all meet at right
 * angles: the fewest of its largest ones, by area. Null for a convex footprint (it needs none) or one with a wall at
 * another angle.
 */
export function wingRects(poly: Pt[]): Pt[][] | null {
  if (poly.length < 4 || isConvex(poly)) return null;
  const p = wound(poly);
  // the outline's own frame: along its longest wall and across it
  let best = 0, u: Pt = [1, 0];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } });
  const n: Pt = [-u[1], u[0]], loc = p.map((q): Pt => [q[0] * u[0] + q[1] * u[1], q[0] * n[0] + q[1] * n[1]]);
  for (let i = 0; i < loc.length; i++) { const a = loc[i], b = loc[(i + 1) % loc.length]; if (Math.abs(a[0] - b[0]) > EPS && Math.abs(a[1] - b[1]) > EPS) return null; }
  const uniq = (vs: number[]) => vs.sort((a, b) => a - b).filter((x, i, s) => i === 0 || x - s[i - 1] > EPS);
  const xs = uniq(loc.map((q) => q[0])), ys = uniq(loc.map((q) => q[1])), nx = xs.length - 1, ny = ys.length - 1;
  const cell = Array.from({ length: nx }, (_, i) => Array.from({ length: ny }, (_, j) => inPoly(loc, [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2])));
  // every rectangle of cells wholly inside, then only those no other one holds
  type R = { i0: number; i1: number; j0: number; j1: number; a: number };
  const full = (r: Omit<R, 'a'>) => { for (let i = r.i0; i <= r.i1; i++) for (let j = r.j0; j <= r.j1; j++) if (!cell[i][j]) return false; return true; };
  const all: R[] = [];
  for (let i0 = 0; i0 < nx; i0++) for (let j0 = 0; j0 < ny; j0++) for (let i1 = i0; i1 < nx; i1++) for (let j1 = j0; j1 < ny; j1++) {
    const r = { i0, i1, j0, j1 };
    if (full(r)) all.push({ ...r, a: (xs[i1 + 1] - xs[i0]) * (ys[j1 + 1] - ys[j0]) });
  }
  const holds = (r: R, s: R) => r.i0 <= s.i0 && r.i1 >= s.i1 && r.j0 <= s.j0 && r.j1 >= s.j1;
  const maximal = all.filter((r) => !all.some((s) => s !== r && holds(s, r))).sort((a, b) => b.a - a.a || a.i0 - b.i0 || a.j0 - b.j0);
  // the largest first until every cell is covered, then any that the others cover anyway left out again
  const covers = (r: R, i: number, j: number) => i >= r.i0 && i <= r.i1 && j >= r.j0 && j <= r.j1;
  const cells: [number, number][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (cell[i][j]) cells.push([i, j]);
  let chosen: R[] = [];
  for (const r of maximal) if (cells.some(([i, j]) => covers(r, i, j) && !chosen.some((c) => covers(c, i, j)))) chosen.push(r);
  for (const r of [...chosen].reverse()) { const rest = chosen.filter((c) => c !== r); if (cells.every(([i, j]) => rest.some((c) => covers(c, i, j)))) chosen = rest; }
  const back = (x: number, y: number): Pt => [x * u[0] + y * n[0], x * u[1] + y * n[1]];
  return chosen.map((r) => { const x0 = xs[r.i0], x1 = xs[r.i1 + 1], y0 = ys[r.j0], y1 = ys[r.j1 + 1], q = [back(x0, y0), back(x1, y0), back(x1, y1), back(x0, y1)]; return area(q) < 0 ? q.reverse() : q; });
}

type Ed = { a: Pt; b: Pt; d: Pt; out: Pt };
const edges = (p: Pt[]): Ed[] => p.map((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { a, b, d, out: [d[1], -d[0]] }; });
/** For each wall of a wing, the volume's wall it lies along (facing the same way, on the same line, overlapping it), or -1 for a wall inside the outline. */
export function wallsAlong(part: Pt[], poly: Pt[]): number[] {
  const pe = edges(part), ve = edges(wound(poly));
  return pe.map((e) => ve.findIndex((o) => {
    if (o.out[0] * e.out[0] + o.out[1] * e.out[1] < 1 - 1e-6) return false;
    if (Math.abs((e.a[0] - o.a[0]) * o.out[0] + (e.a[1] - o.a[1]) * o.out[1]) > 1e-6) return false;
    const t = (q: Pt) => (q[0] - o.a[0]) * o.d[0] + (q[1] - o.a[1]) * o.d[1], L = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]);
    return Math.min(t(e.a), t(e.b)) < L - 1e-6 && Math.max(t(e.a), t(e.b)) > 1e-6;
  }));
}
/** A list of the volume's walls, said in a wing's: the wing's walls that lie along any of them (null: none). Absent stays absent (every wall). */
const mapWalls = (ws: number[] | undefined, along: number[]): number[] | undefined | null => {
  if (!ws) return undefined;
  const out = along.map((o, k) => (o >= 0 && ws.includes(o) ? k : -1)).filter((k) => k >= 0);
  return out.length ? out : null;
};
/** A set of things placed on walls, kept to the wing's walls that lie along the ones it named; a set left on none is dropped. */
function onWing<T extends { walls?: number[] }>(xs: T[] | undefined, along: number[]): T[] | undefined {
  if (!xs) return undefined;
  const out = xs.flatMap((x) => { const w = mapWalls(x.walls, along); if (w === null) return []; const { walls: _w, ...rest } = x; return [(w ? { ...rest, walls: w } : rest) as T]; });
  return out.length ? out : undefined;
}

/**
 * A volume as its wings (null when it needs none): plain convex volumes `<id>~wing~<n>`, `of` the volume. A wing's A
 * roof runs along its own length; a shed roof keeps its low side facing as the volume's does.
 */
export function wings(v: Volume): Volume[] | null {
  const rects = wingRects(v.poly);
  if (!rects) return null;
  const vp = wound(v.poly), vl = edges(vp);
  return rects.map((q, k) => {
    const along = wallsAlong(q, v.poly), e = edges(q), long = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) >= Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) ? e[0].d : e[1].d;
    const { dormers, ...r } = v.roof, roof = { ...r, ...(dormers ? { dormers: dormers.map(({ walls: _w, ...d }) => d) } : {}) };
    if (r.kind === 'gable') roof.axis = Math.abs(long[0]) >= Math.abs(long[1]) ? 'x' : 'y';
    if (r.kind === 'shed') { const low = vl[(((r.edge ?? 0) % vl.length) + vl.length) % vl.length].out; roof.edge = Math.max(0, e.findIndex((x) => x.out[0] * low[0] + x.out[1] * low[1] > 0.99)); }
    const { features: _f, poly: _p, id: _i, name: _n, openings, courses, piers, steps, ...rest } = v;
    const o = onWing<Openings>(openings, along), c = onWing(courses, along), pr = onWing(piers, along), st = steps ? mapWalls(steps.walls, along) : undefined;
    return { ...rest, id: `${v.id}~wing~${k}`, name: `${v.name}: wing ${k + 1}`, of: v.id, poly: q.map((p): Pt => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4]), roof,
      ...(o ? { openings: o } : {}), ...(c ? { courses: c } : {}), ...(pr ? { piers: pr } : {}), ...(steps && st ? { steps: { ...steps, walls: st } } : {}) };
  });
}
/** A door placed on the volume's wall `wall`, `shift` metres from its middle, moved onto the wing whose wall holds that spot (shift then from that wall's middle). */
export function doorOnWings(door: Openings, v: Volume, parts: Volume[], cell: number): { part: Volume; door: Openings } | null {
  const vp = wound(v.poly), w = door.walls?.[0] ?? 0, a = vp[w], b = vp[(w + 1) % vp.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * cell, d: Pt = [(b[0] - a[0]) / (L / cell), (b[1] - a[1]) / (L / cell)];
  const at: Pt = [a[0] + (d[0] * (L / 2 + (door.shift ?? 0))) / cell, a[1] + (d[1] * (L / 2 + (door.shift ?? 0))) / cell];
  for (const part of parts) {
    const along = wallsAlong(part.poly, v.poly), pp = part.poly;
    for (let k = 0; k < pp.length; k++) {
      if (along[k] !== w) continue;
      const p = pp[k], q = pp[(k + 1) % pp.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = ((at[0] - p[0]) * (q[0] - p[0]) + (at[1] - p[1]) * (q[1] - p[1])) / l;
      if (t < -EPS || t > l + EPS) continue;
      return { part, door: { ...door, walls: [k], shift: Math.round((t - l / 2) * cell * 1e4) / 1e4 } };
    }
  }
  return null;
}
