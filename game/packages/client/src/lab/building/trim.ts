/**
 * A volume's stonework, as plain geometry: courses (a profile swept round the walls at a height: plinth, stringcourse,
 * sill course, cornice) and piers (pilasters and buttresses standing out from the walls). A course that wraps follows
 * the piers out and back; one that doesn't runs straight and the piers stand over it. Where another volume stands in
 * the way a course stops inside it, so two volumes' courses meet in the corner between them.
 * why: code/2026-12-06-building-stonework
 */
import { placedOpenings, widthAt } from './openings';
import { archPlaced } from './arcade';
import { finial } from './roofs';
import { offset, roofAt, shell, solidFrom, wound, type Building, type Face, type Pt, type V3, type Volume } from './model';

/** A moulding's cross-section: [out from the wall, up], metres, from the wall at its foot to the wall at its top. */
export type Profile = { pts: Pt[] };
/**
 * `at`: metres from the volume's base up to the profile's foot, or (from: 'top') from the wall top down to its top.
 * `repeat` rows in all, `every` metres apart (upward from the base, downward from the top): a storey band on each
 * floor from one course. `walls`: the walls it runs on (edges of the wound footprint); all when absent. `dash`: drawn
 * as separate blocks `width` metres long, one every `every` metres along each stretch (brackets under a cornice,
 * dentils), in place of one unbroken run. It stops against a window or door in its way (leaving the opening and its
 * hood moulding clear) unless `cross`.
 */
export type Course = { id: string; name: string; profile: string; at: number; from: 'base' | 'top'; scale: number; wrap: boolean; repeat?: number; every?: number; walls?: number[]; hidden?: boolean; dash?: { width: number; every: number }; cross?: boolean };
/**
 * A set of piers: at the corners, along the walls, or both. Along a wall they stand one about every `spacing` metres,
 * or (by: 'count') exactly `count` of them, evenly. `from`: metres above the base where they start; `to`: metres
 * below the wall top where they end, or (toFrom: 'base') above the base. `walls`: the walls they stand on (edges of the
 * wound footprint); all when absent. `corner`: how they stand at a corner: wrapped round it (the default), one square
 * to each wall, or a single one on the diagonal. A buttress rises in `steps` stages (2 unless given), each standing out
 * less, down to `taper` of its depth at the top (0.55), each capped by a slope `slope` metres high. `tiers`, when
 * present, gives each stage's height and depth outright in place of `steps` and `taper`. The top stage ends flat
 * unless `topSlope`. `strip`: a raised strip down a pilaster's face. `pinnacle`: on a pier that reaches the wall top, a capped block this many metres tall standing on
 * the cornice above it, deep enough to take the roof's edge into its sides.
 */
export type Piers = { id: string; name: string; kind: 'pilaster' | 'buttress'; place: 'corners' | 'spaced' | 'both'; width: number; depth: number; spacing: number; by?: 'spacing' | 'count'; count?: number; from: number; to: number; toFrom?: 'top' | 'base'; walls?: number[]; hidden?: boolean; corner?: 'wrap' | 'square' | 'diagonal'; steps?: number; taper?: number; slope?: number; topSlope?: boolean; tiers?: Tier[]; pinnacle?: number; strip?: boolean };
/** One stage of a buttress as the file keeps it: `top` metres above the buttress's foot where it ends (the last one runs to the buttress's top whatever it says), standing out `depth`. */
export type Tier = { top: number; depth: number };
const onWall = (x: { walls?: number[] }, i: number) => !x.walls || x.walls.includes(i);

export const PRESETS: Record<string, Profile> = {
  plinth: { pts: [[0, 0], [0.16, 0], [0.16, 0.6], [0.1, 0.68], [0.1, 0.78], [0.04, 0.84], [0, 0.84]] },
  band: { pts: [[0, 0], [0.07, 0], [0.09, 0.02], [0.09, 0.2], [0.07, 0.22], [0, 0.22]] },
  sill: { pts: [[0, 0], [0.1, 0.03], [0.14, 0.03], [0.14, 0.11], [0.02, 0.2], [0, 0.2]] },
  modillion: { pts: [[0, 0], [0.1, 0], [0.32, 0.09], [0.32, 0.16], [0, 0.16]] },
  cornice: { pts: [[0, 0], [0.06, 0], [0.06, 0.1], [0.14, 0.16], [0.14, 0.24], [0.3, 0.36], [0.42, 0.4], [0.42, 0.52], [0.38, 0.56], [0, 0.56]] },
};
/** The mouldings shared by every building (tools/kit/buildings/mouldings.json), as the server last gave them. */
let LIBRARY: Record<string, Profile> = {};
export const setLibrary = (p: Record<string, Profile>) => { LIBRARY = p; };
export const library = () => LIBRARY;
/** A moulding by name: the building's own copy, else the shared library's, else the built-in one. */
export const profileOf = (doc: Building, name: string): Profile => doc.profiles?.[name] ?? LIBRARY[name] ?? PRESETS[name] ?? PRESETS.band;
export const profileNames = (doc: Building) => [...new Set([...Object.keys(PRESETS), ...Object.keys(LIBRARY), ...Object.keys(doc.profiles ?? {})])];
/** A set of stonework: what one volume wears, or a named style several volumes share. */
export type Stone = { courses?: Course[]; piers?: Piers[] };
/** The stonework a volume wears: its style's when it names one, else its own. */
export const stoneOf = (v: Volume, doc: Building): Stone => (v.style ? doc.styles?.[v.style] : undefined) ?? v;
const heightOf = (p: Profile) => Math.max(...p.pts.map((q) => q[1]));
/** The plinth every wall standing on the ground wears when its volume draws none of its own: the plinth moulding at half size (0.42 m tall, 0.08 m out). */
export const DEFAULT_PLINTH: Course = { id: 'plinth', name: 'plinth', profile: 'plinth', at: 0, from: 'base', scale: 0.5, wrap: true };
/** Whether a course is a plinth: drawn from the volume's base, at its foot. */
export const isPlinth = (c: Course) => c.from === 'base' && c.at < 0.05;
/**
 * The courses a volume is drawn with: its stonework's, and, for a volume standing on the ground (base 0.05 m or
 * lower) that has no plinth of its own, DEFAULT_PLINTH, unless the file says `plinth: false`. A plinth is the
 * default, so walls meet the ground on a base course by rule.
 * why: code/2026-12-16-plinths-by-rule
 */
export function coursesOf(v: Volume, doc: Building): Course[] {
  const own = stoneOf(v, doc).courses ?? [];
  return doc.plinth === false || v.base > 0.05 || own.some(isPlinth) ? own : [DEFAULT_PLINTH, ...own];
}

const STARTS: Record<string, Omit<Course, 'id'>> = {
  plinth: { name: 'plinth', profile: 'plinth', at: 0, from: 'base', scale: 1, wrap: true },
  band: { name: 'stringcourse', profile: 'band', at: 4, from: 'base', scale: 1, wrap: true },
  sill: { name: 'sill course', profile: 'sill', at: 1.6, from: 'base', scale: 1, wrap: false },
  cornice: { name: 'cornice', profile: 'cornice', at: 0, from: 'top', scale: 1, wrap: true },
  // under the cornice's overhang
  modillion: { name: 'brackets', profile: 'modillion', at: 0.2, from: 'top', scale: 1, wrap: true, dash: { width: 0.18, every: 0.6 } },
};
const nextId = (have: { id: string }[], p: string) => { let n = have.length + 1; while (have.some((h) => h.id === `${p}${n}`)) n++; return `${p}${n}`; };
export function newCourse(v: Stone, kind: keyof typeof STARTS | string): Course {
  return { id: nextId(v.courses ?? [], 'c'), ...(STARTS[kind] ?? STARTS.band) };
}
export function newPiers(v: Stone, kind: Piers['kind']): Piers {
  return kind === 'buttress'
    ? { id: nextId(v.piers ?? [], 'p'), name: 'buttresses', kind, place: 'corners', width: 0.9, depth: 0.7, spacing: 4.8, from: 0, to: 0, steps: 3, taper: 0.3 }
    : { id: nextId(v.piers ?? [], 'p'), name: 'pilasters', kind, place: 'both', width: 0.6, depth: 0.14, spacing: 3.6, from: 0, to: 0 };
}

type Edge = { a: Pt; b: Pt; d: Pt; out: Pt; len: number };
function edgesOf(p: Pt[]): Edge[] {
  return p.map((a, i) => {
    const b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { a, b, d, out: [d[1], -d[0]], len };
  });
}
const along = (e: Edge, t: number, o: number): Pt => [e.a[0] + e.d[0] * t + e.out[0] * o, e.a[1] + e.d[1] * t + e.out[1] * o];
/** Where edge `p` pushed out by op meets the next edge `e` pushed out by oe. */
function corner(p: Edge, op: number, e: Edge, oe: number): Pt {
  const a1 = along(p, 0, op), a2 = along(e, 0, oe), den = p.d[0] * e.d[1] - p.d[1] * e.d[0];
  if (Math.abs(den) < 1e-9) return a2;
  const t = ((a2[0] - a1[0]) * e.d[1] - (a2[1] - a1[1]) * e.d[0]) / den;
  return [a1[0] + p.d[0] * t, a1[1] + p.d[1] * t];
}

/** A pier set's stretches of one wall, in metres along it. */
function spans(p: Piers, len: number): [number, number][] {
  const out: [number, number][] = [], w = Math.min(p.width, len);
  if (p.place !== 'spaced' && p.corner !== 'diagonal') { if (len > 2 * w + 0.3) out.push([0, w], [len - w, len]); else out.push([0, len]); }
  if (p.place !== 'corners') {
    const n = p.by === 'count' ? Math.max(0, Math.round(p.count ?? 1)) + 1 : Math.max(1, Math.round(len / Math.max(0.5, p.spacing)));
    for (let k = 1; k < n; k++) out.push([(k * len) / n - w / 2, (k * len) / n + w / 2]);
  }
  return out;
}
/** The stretches of one wall that piers stand on between two heights, in metres along it (openings keep clear of them). */
export function pierSpans(v: Volume, doc: Building, i: number, len: number, za: number, zb: number): [number, number][] {
  const n = wound(v.poly).length;
  return (stoneOf(v, doc).piers ?? []).filter((p) => !p.hidden && v.base + p.from < zb && pierTop(p, v) > za).flatMap((p): [number, number][] => {
    const on = onWall(p, i) ? spans(p, len) : [], w = Math.min(p.width / 2, len / 2);
    // one on a corner's diagonal takes half its width of each wall there
    if (p.place === 'spaced' || p.corner !== 'diagonal') return on;
    return [...on, ...(onWall(p, i) || onWall(p, (i - 1 + n) % n) ? [[0, w] as [number, number]] : []), ...(onWall(p, i) || onWall(p, (i + 1) % n) ? [[len - w, len] as [number, number]] : [])];
  });
}
/** One stage of a pier: it shows from `lo` to `zb` standing out `depth`, with a cap sloping down `slope` to its face; its block starts at `za`, inside the stage below. */
type Stage = { za: number; lo: number; zb: number; depth: number; slope: number };
/**
 * A buttress's stages over a height of `h` metres, bottom up: the file's own (kept in order and inside the height), or
 * `steps` of them worked out from `taper`, the lower ones taller.
 */
export function pierTiers(p: Piers, h: number): Tier[] {
  if (p.tiers?.length) {
    let last = 0;
    return p.tiers.map((t, k) => { const left = p.tiers!.length - 1 - k; last = k === p.tiers!.length - 1 ? h : Math.max(last + 0.1, Math.min(h - 0.1 * left, t.top)); return { top: last, depth: Math.max(0.02, t.depth) }; });
  }
  const n = Math.max(1, Math.min(4, Math.round(p.steps ?? 2))), taper = Math.max(0.1, Math.min(1, p.taper ?? 0.55));
  return Array.from({ length: n }, (_, k) => ({ top: +(h * ((k + 1) / n) ** 0.8).toFixed(2), depth: +(p.depth * (n === 1 ? 1 : 1 - ((1 - taper) * k) / (n - 1))).toFixed(3) }));
}
/** A pier set's stages on a volume, bottom up. */
function stages(p: Piers, v: Volume): Stage[] {
  const z0 = v.base + p.from, z1 = pierTop(p, v);
  if (z1 - z0 < 0.2) return [];
  if (p.kind === 'pilaster') return [{ za: z0, lo: z0, zb: z1, depth: p.depth, slope: 0 }];
  const tiers = pierTiers(p, z1 - z0), n = tiers.length, out: Stage[] = [];
  const bound = (k: number) => (k === 0 ? z0 : k === n ? z1 : z0 + tiers[k - 1].top);
  for (let k = 0; k < n; k++) {
    // the top section ends flat (it meets the eave, or carries a pinnacle) unless told to slope
    const depth = tiers[k].depth, slope = k === n - 1 && !p.topSlope ? 0 : Math.min(p.slope ?? Math.min(0.45, depth * 0.8), (bound(k + 1) - bound(k)) * 0.8);
    // it starts under the cap of the stage below, so nothing shows between them
    out.push({ za: k ? bound(k) - out[k - 1].slope - 0.02 : z0, lo: bound(k), zb: bound(k + 1), depth, slope });
  }
  return out;
}
const depthAt = (p: Piers, v: Volume, z: number) => stages(p, v).find((s) => z >= s.lo && z <= s.zb)?.depth ?? 0;

/** How far the wall line stands out along one wall at height z: [from t, to t, out] stretches covering the wall. */
function steps(v: Volume, piers: Piers[], i: number, len: number, z: number): [number, number, number][] {
  const raised = piers.filter((p) => !p.hidden && onWall(p, i)).flatMap((p) => { const d = depthAt(p, v, z); return d > 0 ? spans(p, len).map((s) => [s[0], s[1], d] as [number, number, number]) : []; });
  const cuts = [...new Set([0, len, ...raised.flatMap((r) => [r[0], r[1]])].map((t) => Math.max(0, Math.min(len, t))))].sort((a, b) => a - b);
  const out: [number, number, number][] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const m = (cuts[i] + cuts[i + 1]) / 2, o = Math.max(0, ...raised.filter((r) => m > r[0] && m < r[1]).map((r) => r[2]));
    if (out.length && out[out.length - 1][2] === o) out[out.length - 1][1] = cuts[i + 1]; else out.push([cuts[i], cuts[i + 1], o]);
  }
  return out;
}

type Seg = { p: Pt; q: Pt; cutStart: boolean; cutEnd: boolean };
/**
 * The line a course follows round the volume at height z: the footprint, out and back round the piers if it wraps.
 * `wall[k]`: the wall the stretch from point k to the next belongs to.
 */
function pathAt(v: Volume, piers: Piers[], es: Edge[], z: number, wrap: boolean): { pts: Pt[]; wall: number[] } {
  const st = es.map((e, i) => (wrap ? steps(v, piers, i, e.len, z) : [[0, e.len, 0] as [number, number, number]]));
  const pts: Pt[] = [], wall: number[] = [];
  es.forEach((e, i) => {
    const pi = (i - 1 + es.length) % es.length, s = st[i];
    const op = st[pi][st[pi].length - 1][2], oe = s[0][2], prev = es[pi];
    // a pier on this corner's diagonal that the course goes round: the deepest at this height
    const dg = !wrap ? null : piers.filter((p) => !p.hidden && p.place !== 'spaced' && p.corner === 'diagonal' && (onWall(p, i) || onWall(p, pi)))
      .map((p) => ({ d: depthAt(p, v, z), w: p.width / 2 })).filter((o) => o.d > Math.max(op, oe) + 0.01).sort((a, b) => b.d - a.d)[0];
    if (!dg) { pts.push(corner(prev, op, e, oe)); wall.push(i); }
    else {
      // out along the pier's near side, across its face, back along the far side
      const bx = prev.out[0] + e.out[0], by = prev.out[1] + e.out[1], bl = Math.hypot(bx, by) || 1, dir: Pt = [bx / bl, by / bl], perp: Pt = [-dir[1], dir[0]];
      const pt = (f: number, sd: number): Pt => [e.a[0] + dir[0] * f + perp[0] * sd, e.a[1] + dir[1] * f + perp[1] * sd];
      const meet = (a: Pt, da: Pt, b: Pt): Pt => { const den = da[0] * dir[1] - da[1] * dir[0], t = Math.abs(den) < 1e-9 ? 0 : ((b[0] - a[0]) * dir[1] - (b[1] - a[1]) * dir[0]) / den; return [a[0] + da[0] * t, a[1] + da[1] * t]; };
      const sp = -(prev.d[0] * perp[0] + prev.d[1] * perp[1]) >= 0 ? dg.w : -dg.w, se = e.d[0] * perp[0] + e.d[1] * perp[1] >= 0 ? dg.w : -dg.w;
      pts.push(meet(along(prev, 0, op), prev.d, pt(0, sp)), pt(dg.d, sp), pt(dg.d, se), meet(along(e, 0, oe), e.d, pt(0, se)));
      wall.push(pi, i, i, i);
    }
    for (let k = 0; k + 1 < s.length; k++) { pts.push(along(e, s[k][1], s[k][2]), along(e, s[k][1], s[k + 1][2])); wall.push(i, i); }
  });
  const keep = pts.map((p, i) => { const n = pts[(i + 1) % pts.length]; return Math.hypot(n[0] - p[0], n[1] - p[1]) > 1e-6; });
  return { pts: pts.filter((_, i) => keep[i]), wall: wall.filter((_, i) => keep[i]) };
}
/** The stretch [t0, t1] of p → q that lies inside a convex outline, or null. */
function within(poly: Edge[], p: Pt, q: Pt): [number, number] | null {
  let t0 = 0, t1 = 1;
  for (const e of poly) {
    const fp = -((p[0] - e.a[0]) * e.out[0] + (p[1] - e.a[1]) * e.out[1]), fq = -((q[0] - e.a[0]) * e.out[0] + (q[1] - e.a[1]) * e.out[1]);
    if (fp < 0 && fq < 0) return null;
    if (fp < 0) t0 = Math.max(t0, fp / (fp - fq)); else if (fq < 0) t1 = Math.min(t1, fp / (fp - fq));
  }
  return t1 - t0 > 1e-6 ? [t0, t1] : null;
}
/**
 * A closed line cut where other volumes stand in the way, less the stretches `skip` names; what is left, as runs of
 * points. `closed`: nothing was cut.
 */
function runs(path: Pt[], blockers: Edge[][], skip: (k: number) => boolean = () => false): { pts: Pt[]; closed: boolean }[] {
  const segs: Seg[] = [];
  path.forEach((p, i) => {
    if (skip(i)) return;
    const q = path[(i + 1) % path.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n: Pt = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
    // tested a little outside the line, so a wall shared with a neighbour counts as inside it
    const tp: Pt = [p[0] + n[0] * 0.02, p[1] + n[1] * 0.02], tq: Pt = [q[0] + n[0] * 0.02, q[1] + n[1] * 0.02];
    let keep: [number, number][] = [[0, 1]];
    for (const b of blockers) {
      const w = within(b, tp, tq); if (!w) continue;
      keep = keep.flatMap(([a, c]): [number, number][] => [[a, Math.min(c, w[0])], [Math.max(a, w[1]), c]]).filter(([a, c]) => c - a > 1e-6);
    }
    const at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    // a cut end runs a little way into the neighbour, so no gap shows
    for (const [a, c] of keep) segs.push({ p: at(a > 1e-6 ? a - 0.08 / l : 0), q: at(c < 1 - 1e-6 ? c + 0.08 / l : 1), cutStart: a > 1e-6, cutEnd: c < 1 - 1e-6 });
  });
  if (!segs.length) return [];
  if (segs.length === path.length && segs.every((s) => !s.cutStart && !s.cutEnd)) return [{ pts: path, closed: true }];
  const out: Pt[][] = [];
  let prev: Seg | null = null;
  for (const s of segs) {
    const joins = prev && !prev.cutEnd && !s.cutStart && Math.hypot(prev.q[0] - s.p[0], prev.q[1] - s.p[1]) < 1e-6;
    if (joins) out[out.length - 1].push(s.q); else out.push([s.p, s.q]);
    prev = s;
  }
  const first = segs[0], last = segs[segs.length - 1];
  if (out.length > 1 && !last.cutEnd && !first.cutStart && Math.hypot(last.q[0] - first.p[0], last.q[1] - first.p[1]) < 1e-6) out[0] = [...out.pop()!, ...out[0].slice(1)];
  return out.map((pts) => ({ pts, closed: false }));
}

/** A profile swept along a run of points at height z0: a strip per profile edge per stretch, mitred at the bends. */
export function sweep(run: { pts: Pt[]; closed: boolean }, prof: Pt[], z0: number): Face[] {
  const { pts, closed } = run, n = pts.length, faces: Face[] = [];
  const count = closed ? n : n - 1;
  const normal = (i: number): Pt => { const p = pts[i % n], q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; };
  const mitre = (i: number): Pt => {
    const a = closed || i > 0 ? normal((i - 1 + n) % n) : null, b = closed || i < n - 1 ? normal(i) : null;
    if (!a) return b!; if (!b) return a;
    const k = Math.max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
  };
  const ms = pts.map((_, i) => mitre(i));
  const at = (i: number, j: number): V3 => [pts[i][0] + ms[i][0] * prof[j][0], pts[i][1] + ms[i][1] * prof[j][0], z0 + prof[j][1]];
  for (let i = 0; i < count; i++) {
    const k = (i + 1) % n, nn = normal(i);
    for (let j = 0; j + 1 < prof.length; j++) {
      const dout = prof[j + 1][0] - prof[j][0], dup = prof[j + 1][1] - prof[j][1];
      if (Math.abs(dout) < 1e-9 && Math.abs(dup) < 1e-9) continue;
      faces.push({ pts: [at(i, j), at(k, j), at(k, j + 1), at(i, j + 1)], out: [nn[0] * dup, nn[1] * dup, -dout] });
    }
  }
  if (!closed) for (const [i, s] of [[0, -1], [n - 1, 1]] as const) {
    const nn = normal(i === 0 ? 0 : n - 2);
    faces.push({ pts: prof.map((_, j) => at(i, j)), out: [-nn[1] * s, nn[0] * s, 0], concave: true });
  }
  return faces;
}

/** Where each of a course's rows starts (its profile's foot), in metres up, bottom row or top row first as it is measured; rows that leave the wall are dropped. */
export function courseRows(c: Course, v: Volume, doc: Building): number[] {
  const h = heightOf(profileOf(doc, c.profile)) * c.scale, n = Math.max(1, Math.round(c.repeat ?? 1)), step = Math.max(0.05, c.every ?? 3), out: number[] = [];
  for (let k = 0; k < n; k++) {
    const z0 = c.from === 'top' ? v.top - c.at - h - k * step : v.base + c.at + k * step;
    if (z0 >= v.base - 1e-6 && z0 + h <= v.top + 1e-6) out.push(z0);
  }
  return out;
}
/** Where a pier set ends on a volume, in metres up (before the roof cuts it short). */
export const pierTop = (p: Piers, v: Volume) => Math.min(v.top, p.toFrom === 'base' ? v.base + p.to : v.top - p.to);

/** How far the cornice stands out: the deepest unbroken course hanging from the wall top. */
const corniceOut = (stone: Stone, doc: Building, wrapping = false) => Math.max(0, ...(stone.courses ?? []).filter((c) => !c.hidden && !c.dash && c.from === 'top' && c.at < 0.05 && (!wrapping || c.wrap)).map((c) => Math.max(...profileOf(doc, c.profile).pts.map((p) => p[0])) * c.scale));
/** A pinnacle on the plan outline `poly`: a block from the wall top, a pyramid cap and a finial, `h` metres in all. */
function pinnacleFaces(poly: Pt[], z: number, h: number, ax: Pt): Face[] {
  const c: Pt = [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length], z1 = z + h * 0.5, z2 = z + h * 0.72, faces: Face[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], m: Pt = [(p[0] + q[0]) / 2 - c[0], (p[1] + q[1]) / 2 - c[1]];
    faces.push({ pts: [[p[0], p[1], z], [q[0], q[1], z], [q[0], q[1], z1], [p[0], p[1], z1]], out: [m[0], m[1], 0] }, { pts: [[p[0], p[1], z1], [q[0], q[1], z1], [c[0], c[1], z2]], out: [m[0], m[1], Math.hypot(m[0], m[1])] });
  });
  return [...faces, ...finial([c[0], c[1], z2 - h * 0.04], h * 0.32, ax)];
}
/**
 * How far a sloped roof is raised to sit on the volume's cornice (a course hanging from the wall top): enough for the
 * slab's underside to clear the cornice's outer top edge, or the roof's own edge where the cornice reaches further.
 */
export function roofLift(v: Volume, doc: Building): number {
  const r = v.roof, stone = stoneOf(v, doc);
  if (r.kind === 'flat' || r.sit === false) return 0;
  // a wrapping cornice stands further out round the piers that reach it
  const round = Math.max(0, ...(stone.piers ?? []).filter((p) => !p.hidden && pierTop(p, v) > v.top - 0.6).map((p) => (p.kind === 'buttress' ? pierTiers(p, 1).at(-1)!.depth : p.depth)));
  const out = Math.max(corniceOut(stone, doc), corniceOut(stone, doc, true) && corniceOut(stone, doc, true) + round);
  return out ? Math.tan((Math.max(1, Math.min(80, r.pitch)) * Math.PI) / 180) * Math.min(out, r.eave) + r.thick : 0;
}
/** A volume's stairs: one block per step, each reaching a tread further out on the stairs' walls and a rise lower. */
function stepFaces(v: Volume, cell: number): Face[] {
  const s = v.steps!, es = edgesOf(wound(v.poly).map((p): Pt => [p[0] * cell, p[1] * cell])), h = v.top - v.base, faces: Face[] = [];
  const n = Math.max(1, Math.round(h / Math.max(0.05, s.rise))), rise = h / n;
  for (let k = 1; k < n; k++) {
    // on the other walls the block stays a hair inside the volume, so the two never share a face
    const poly = offset(es, es.map((_, i) => (s.walls.includes(i) ? k * s.tread : -0.02))), z = v.top - k * rise;
    faces.push({ pts: poly.map((p): V3 => [p[0], p[1], z]), out: [0, 0, 1] });
    for (const e of edgesOf(poly)) faces.push({ pts: [[e.a[0], e.a[1], v.base], [e.b[0], e.b[1], v.base], [e.b[0], e.b[1], z], [e.a[0], e.a[1], z]], out: [e.out[0], e.out[1], 0] });
  }
  return faces;
}

/** One volume's stonework, a part per course and per pier set (keyed 'c:<id>' and 'p:<id>') and one for its stairs ('s:steps'), in metres. */
export function trimParts(v: Volume, doc: Building): { key: string; faces: Face[] }[] {
  const { piers = [] } = stoneOf(v, doc), courses = coursesOf(v, doc), parts: { key: string; faces: Face[] }[] = [];
  if (v.steps?.walls.length) parts.push({ key: 's:steps', faces: stepFaces(v, doc.cell) });
  if (!courses.length && !piers.length) return parts;
  const m = (poly: Pt[]) => wound(poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
  const es = edgesOf(m(v.poly));
  const blockersAt = (z: number) => doc.volumes.filter((o) => o !== v && o.poly.length >= 3 && solidFrom(o) < z && o.top > z).map((o) => edgesOf(m(o.poly)));
  // a course stops against a window or door: the stretch of wall each takes up between za and zb, as a block in plan
  const arches = archPlaced(v, doc), placed = (v.openings?.length ? placedOpenings(v, doc, shell(v, doc.cell, doc.volumes, roofLift(v, doc)).walls) : arches.map(() => [])).map((on, i) => [...on, ...(arches[i] ?? [])]);
  const holes = (za: number, zb: number): Edge[][] => placed.flatMap((on, i) => on.flatMap((pl) => {
    const w = widthAt(pl, za, zb), e = es[i];
    // runs cuts a course 8 cm inside a block's edge, so the block is that much wider than the opening
    return w && e ? [edgesOf([along(e, w[0] - 0.08, 2), along(e, w[1] + 0.08, 2), along(e, w[1] + 0.08, -0.6), along(e, w[0] - 0.08, -0.6)])] : [];
  }));

  for (const c of courses) {
    if (c.hidden) continue;
    const prof = profileOf(doc, c.profile).pts.map((p): Pt => [p[0] * c.scale, p[1] * c.scale]), faces: Face[] = [];
    for (const z0 of courseRows(c, v, doc)) {
      const h = Math.max(...prof.map((p) => p[1])), path = pathAt(v, piers, es, z0 + h / 2, c.wrap);
      for (const r of runs(path.pts, [...blockersAt(z0 + h / 2), ...(c.cross ? [] : holes(z0 + 0.01, z0 + h - 0.01))], (k) => !onWall(c, path.wall[k]))) {
        if (!c.dash) { faces.push(...sweep(r, prof, z0)); continue; }
        // blocks: as many as fit each straight stretch at the spacing, centred on it
        const w = Math.max(0.02, c.dash.width), every = Math.max(w + 0.01, c.dash.every), line = r.closed ? [...r.pts, r.pts[0]] : r.pts;
        for (let k = 0; k + 1 < line.length; k++) {
          const a = line[k], b = line[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len < w + 0.04) continue;
          const count = Math.floor((len - w - 0.04) / every) + 1, first = (len - (count - 1) * every) / 2, at = (t: number): Pt => [a[0] + ((b[0] - a[0]) * t) / len, a[1] + ((b[1] - a[1]) * t) / len];
          for (let j = 0; j < count; j++) faces.push(...sweep({ pts: [at(first + j * every - w / 2), at(first + j * every + w / 2)], closed: false }, prof, z0));
        }
      }
    }
    parts.push({ key: `c:${c.id}`, faces });
  }

  // a pier stops under the roof: its top is no higher than the slab's underside over any of its corners
  const roof = roofAt(v, doc.cell, doc.volumes, roofLift(v, doc)), covered = v.roof.kind !== 'flat' || v.roof.eave > 0.01;
  const under = (ps: Pt[]) => (covered ? Math.min(...ps.map(roof)) - v.roof.thick : Infinity);
  const at = (q: Pt, z: number): V3 => [q[0], q[1], z];
  /** One block of a pier: the plan outline i0 → i1 (in the wall) → o1 → o0 (its face), standing out along `out`. */
  const block = (i0: Pt, i1: Pt, o1: Pt, o0: Pt, out: Pt, s: Stage, blockers: Edge[][]): Face[] => {
    const mid: Pt = [(o0[0] + o1[0]) / 2 + out[0] * 0.02, (o0[1] + o1[1]) / 2 + out[1] * 0.02];
    if (blockers.some((b) => b.every((o) => (mid[0] - o.a[0]) * o.out[0] + (mid[1] - o.a[1]) * o.out[1] <= 0))) return [];   // buried in a neighbour
    const zb = Math.min(s.zb, under([i0, i1, o1, o0])), za = s.za;
    if (zb - za < 0.1) return [];
    const zo = zb - Math.min(s.slope, (zb - za) * 0.8), side: Pt = [o0[0] - o1[0], o0[1] - o1[1]];
    return [
      { pts: [at(o0, za), at(o1, za), at(o1, zo), at(o0, zo)], out: [out[0], out[1], 0] },
      { pts: [at(i0, za), at(o0, za), at(o0, zo), at(i0, zb)], out: [side[0], side[1], 0] },
      { pts: [at(o1, za), at(i1, za), at(i1, zb), at(o1, zo)], out: [-side[0], -side[1], 0] },
      { pts: [at(i0, zb), at(i1, zb), at(o1, zo), at(o0, zo)], out: [out[0] * s.slope, out[1] * s.slope, Math.max(s.depth, 0.01)] },
      { pts: [at(i0, za), at(i1, za), at(o1, za), at(o0, za)], out: [0, 0, -1] },
    ];
  };

  for (const p of piers) {
    if (p.hidden) continue;
    const faces: Face[] = [], corners = p.place !== 'spaced', style = p.corner ?? 'wrap';
    for (const s of stages(p, v)) {
      // buried only in a neighbour standing over both its foot and its middle: a turret corbelled out above a corner
      // pilaster leaves it standing (its upper part is hidden inside the turret), and a low wing doesn't hide one rising above it
      const lo = s.lo + 0.1, mid = (s.lo + s.zb) / 2, blockers = doc.volumes.filter((o) => o !== v && o.poly.length >= 3 && solidFrom(o) < Math.min(lo, mid) && o.top > Math.max(lo, mid)).map((o) => edgesOf(m(o.poly))), d = s.depth;
      es.forEach((e, i) => {
        const pi = (i - 1 + es.length) % es.length, ni = (i + 1) % es.length, prev = es[pi], next = es[ni];
        if (corners && style === 'diagonal' && (onWall(p, i) || onWall(p, pi))) {
          // one pier on the corner itself, standing out along the line that halves it
          const bx = prev.out[0] + e.out[0], by = prev.out[1] + e.out[1], bl = Math.hypot(bx, by) || 1, dir: Pt = [bx / bl, by / bl], w = p.width / 2, back = w + 0.05;
          const pt = (f: number, sd: number): Pt => [e.a[0] + dir[0] * f - dir[1] * sd, e.a[1] + dir[1] * f + dir[0] * sd];
          faces.push(...block(pt(-back, -w), pt(-back, w), pt(d, w), pt(d, -w), dir, s, blockers));
        }
        if (!onWall(p, i)) return;
        for (const [t0, t1] of spans(p, e.len)) {
          // wrapped: at a corner the pier turns it with its neighbour on the next wall, their faces meeting on the corner's mitre
          const mitre0 = style === 'wrap' && corners && t0 <= 1e-6 && onWall(p, pi), mitre1 = style === 'wrap' && corners && t1 >= e.len - 1e-6 && onWall(p, ni);
          const made = block(along(e, t0, -0.03), along(e, t1, -0.03), mitre1 ? corner(e, d, next, d) : along(e, t1, d), mitre0 ? corner(prev, d, e, d) : along(e, t0, d), e.out, s, blockers);
          faces.push(...made);
          if (p.strip && p.kind === 'pilaster' && made.length && !mitre0 && !mitre1) {
            // a raised strip down the pilaster's face, clear of its edges and ends
            const mg = (t1 - t0) * 0.24, pr = 0.03, za = s.za + 0.35, zb = Math.min(s.zb, under([along(e, t0, d), along(e, t1, d)])) - 0.35;
            const q = [along(e, t0 + mg, d), along(e, t1 - mg, d), along(e, t1 - mg, d + pr), along(e, t0 + mg, d + pr)];
            if (zb - za > 0.3) faces.push({ pts: [at(q[3], za), at(q[2], za), at(q[2], zb), at(q[3], zb)], out: [e.out[0], e.out[1], 0] }, { pts: [at(q[0], za), at(q[3], za), at(q[3], zb), at(q[0], zb)], out: [-e.d[0], -e.d[1], 0] },
              { pts: [at(q[2], za), at(q[1], za), at(q[1], zb), at(q[2], zb)], out: [e.d[0], e.d[1], 0] }, { pts: q.map((x) => at(x, zb)), out: [0, 0, 1] }, { pts: q.map((x) => at(x, za)), out: [0, 0, -1] });
          }
        }
      });
    }
    // pinnacles: on the cornice above each pier that reaches the wall top, out as far as the cornice or the roof's edge
    const pin = p.pinnacle ?? 0;
    if (pin > 0.05 && pierTop(p, v) >= v.top - 0.01) {
      const top = p.kind === 'buttress' ? pierTiers(p, 1).at(-1)!.depth : p.depth, stone = stoneOf(v, doc), blockers = blockersAt(v.top + pin / 4);
      const edge = v.roof.kind === 'flat' ? v.roof.eave : Math.max(v.roof.eave, v.roof.verge);
      const reach = Math.max(top + corniceOut(stone, doc, true), corniceOut(stone, doc), edge) + 0.03, diag = Math.max(top + corniceOut(stone, doc, true), corniceOut(stone, doc) * 1.42, edge * 1.42) + 0.03;
      const clear = (q: Pt) => !blockers.some((b) => b.every((o) => (q[0] - o.a[0]) * o.out[0] + (q[1] - o.a[1]) * o.out[1] <= 0));
      es.forEach((e, i) => {
        const pi = (i - 1 + es.length) % es.length, prev = es[pi];
        if (corners && style === 'diagonal' && (onWall(p, i) || onWall(p, pi))) {
          const bx = prev.out[0] + e.out[0], by = prev.out[1] + e.out[1], bl = Math.hypot(bx, by) || 1, dir: Pt = [bx / bl, by / bl], w = p.width / 2;
          const pt = (f: number, sd: number): Pt => [e.a[0] + dir[0] * f - dir[1] * sd, e.a[1] + dir[1] * f + dir[0] * sd];
          if (clear(pt(diag + 0.02, 0))) faces.push(...pinnacleFaces([pt(-w, -w), pt(diag, -w), pt(diag, w), pt(-w, w)], v.top, pin, dir));
        }
        // wrapped round a corner: one pinnacle over the corner itself
        const turned = corners && style === 'wrap' && onWall(p, i) && onWall(p, pi);
        if (turned && clear(corner(prev, reach + 0.02, e, reach + 0.02))) {
          const w = Math.min(p.width, e.len / 2, prev.len / 2);
          faces.push(...pinnacleFaces([along(prev, prev.len - w, -0.1), along(prev, prev.len - w, reach), corner(prev, reach, e, reach), along(e, w, reach), along(e, w, -0.1)], v.top, pin, e.d));
        }
        if (!onWall(p, i)) return;
        for (const [t0, t1] of spans(p, e.len)) {
          if (corners && style === 'wrap' && ((t0 <= 1e-6 && onWall(p, pi)) || (t1 >= e.len - 1e-6 && onWall(p, (i + 1) % es.length)))) continue;
          if (clear(along(e, (t0 + t1) / 2, reach + 0.02))) faces.push(...pinnacleFaces([along(e, t0, -0.1), along(e, t1, -0.1), along(e, t1, reach), along(e, t0, reach)], v.top, pin, e.d));
        }
      });
    }
    parts.push({ key: `p:${p.id}`, faces });
  }
  return parts;
}
/** One volume's courses and piers, in metres. */
export const trim = (v: Volume, doc: Building): Face[] => trimParts(v, doc).flatMap((p) => p.faces);
export { heightOf as profileHeight };
