/**
 * What stands on a roof: capping along its ridges and hips, finials on its peaks, and gable dormers on its slopes.
 * All of it follows the roof as model.ts builds it, so it moves when the volume, its pitch or its cornice does.
 */
import { edgeKinds, leans, roofAt, shell, wound, type Building, type Dormers, type Face, type Pt, type V3, type Volume } from './model';
import { roofLift } from './trim';

/** A line where two of a roof's planes meet: level along a ridge, climbing along a hip. */
export type RoofLine = { a: V3; b: V3; kind: 'ridge' | 'hip' };

const tanOf = (deg: number) => Math.tan((Math.max(1, Math.min(80, deg)) * Math.PI) / 180);

/** A roof's ridges and hips: every stretch that two of its top faces share. */
export function roofLines(v: Volume, doc: Building): RoofLine[] {
  if (v.roof.kind === 'flat') return [];
  const tops = shell(v, doc.cell, doc.volumes, roofLift(v, doc)).roof.filter((f) => f.out[2] === 1), out: RoofLine[] = [];
  for (let i = 0; i < tops.length; i++) for (let j = i + 1; j < tops.length; j++) {
    const fa = tops[i].pts, fb = tops[j].pts;
    for (let k = 0; k < fa.length; k++) {
      const a = fa[k], b = fa[(k + 1) % fa.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 1e-6) continue;
      const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const off = (p: V3) => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]), on = (p: V3) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
      for (let m = 0; m < fb.length; m++) {
        const c = fb[m], d = fb[(m + 1) % fb.length];
        if (off(c) > 1e-4 || off(d) > 1e-4) continue;
        const lo = Math.max(0, Math.min(on(c), on(d))), hi = Math.min(len, Math.max(on(c), on(d)));
        if (hi - lo < 0.02) continue;
        const at = (t: number): V3 => [a[0] + u[0] * t, a[1] + u[1] * t, a[2] + ((b[2] - a[2]) * t) / len], p = at(lo), q = at(hi);
        out.push({ a: p, b: q, kind: Math.abs(p[2] - q[2]) < 0.01 ? 'ridge' : 'hip' });
      }
    }
  }
  return out;
}

/** A square block standing on the plan point `c`, turned to face along `ax`. */
function box(c: Pt, half: number, z0: number, z1: number, ax: Pt): Face[] {
  const n: Pt = [-ax[1], ax[0]], k = (sa: number, sn: number): Pt => [c[0] + ax[0] * half * sa + n[0] * half * sn, c[1] + ax[1] * half * sa + n[1] * half * sn];
  const q = [k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)], at = (p: Pt, z: number): V3 => [p[0], p[1], z];
  const faces: Face[] = [{ pts: q.map((p) => at(p, z1)), out: [0, 0, 1] }, { pts: q.map((p) => at(p, z0)), out: [0, 0, -1] }];
  q.forEach((p, i) => { const r = q[(i + 1) % 4], m: Pt = [(p[0] + r[0]) / 2 - c[0], (p[1] + r[1]) / 2 - c[1]]; faces.push({ pts: [at(p, z0), at(r, z0), at(r, z1), at(p, z1)], out: [m[0], m[1], 0] }); });
  return faces;
}
/** A finial `h` metres tall standing on `p`: a block, a collar and a spire. */
export function finial(p: V3, h: number, ax: Pt = [1, 0]): Face[] {
  const c: Pt = [p[0], p[1]], b = h * 0.11, z = p[2], faces = [...box(c, b, z - b * 1.5, z + h * 0.24, ax), ...box(c, b * 1.5, z + h * 0.24, z + h * 0.31, ax)];
  const n: Pt = [-ax[1], ax[0]], k = (sa: number, sn: number): V3 => [c[0] + (ax[0] * sa + n[0] * sn) * b * 0.9, c[1] + (ax[1] * sa + n[1] * sn) * b * 0.9, z + h * 0.31];
  const q = [k(-1, -1), k(1, -1), k(1, 1), k(-1, 1)], tip: V3 = [c[0], c[1], z + h];
  q.forEach((s, i) => { const r = q[(i + 1) % 4]; faces.push({ pts: [s, r, tip], out: [(s[0] + r[0]) / 2 - c[0], (s[1] + r[1]) / 2 - c[1], b * 0.3] }); });
  return faces;
}

/** Capping `s` metres wide along one roof line: a low ridged strip sunk a little into the roof. */
function capping(l: RoofLine, s: number): Face[] {
  const len = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  if (len < 1e-6) return [];
  const u: Pt = [(l.b[0] - l.a[0]) / len, (l.b[1] - l.a[1]) / len], n: Pt = [-u[1], u[0]];
  const sec: Pt[] = [[-0.5, -0.35], [-0.5, 0.2], [0, 0.5], [0.5, 0.2], [0.5, -0.35]];
  const at = (e: V3, o: Pt): V3 => [e[0] + n[0] * o[0] * s, e[1] + n[1] * o[0] * s, e[2] + o[1] * s], faces: Face[] = [];
  for (let k = 0; k + 1 < sec.length; k++) {
    const p = sec[k], q = sec[k + 1], dx = q[0] - p[0], dz = q[1] - p[1];
    let nx = dz, nz = -dx;
    if (nx * (p[0] + q[0]) + nz * (p[1] + q[1]) < 0) { nx = -nx; nz = -nz; }
    faces.push({ pts: [at(l.a, p), at(l.b, p), at(l.b, q), at(l.a, q)], out: [n[0] * nx, n[1] * nx, nz] });
  }
  faces.push({ pts: sec.map((o) => at(l.a, o)), out: [-u[0], -u[1], 0] }, { pts: sec.map((o) => at(l.b, o)), out: [u[0], u[1], 0] });
  return faces;
}

const key = (p: V3) => `${p[0].toFixed(2)},${p[1].toFixed(2)},${p[2].toFixed(2)}`;
function within(poly: Pt[], p: Pt): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/** Whether a point is inside another volume: within its footprint and under its roof (or its walls' top). */
function buriedIn(v: Volume, doc: Building): (p: V3) => boolean {
  const others = doc.volumes.filter((o) => o !== v && o.poly.length >= 3).map((o) => ({ o, poly: o.poly.map((q): Pt => [q[0] * doc.cell, q[1] * doc.cell]), top: roofAt(o, doc.cell, doc.volumes, roofLift(o, doc)) }));
  return (p) => others.some(({ o, poly, top }) => o.base < p[2] && within(poly, [p[0], p[1]]) && Math.max(o.top, top([p[0], p[1]])) > p[2] - 0.3);
}
/**
 * Where a roof's finials stand, with the way each ridge runs there: the open end of every ridge (a gable's peak, set a
 * little in from the roof's edge) and every point where only hips meet (a spire's tip). None where the roof runs into
 * another volume.
 */
export function peaks(v: Volume, doc: Building): { p: V3; ax: Pt }[] {
  const lines = roofLines(v, doc), ends = new Map<string, { p: V3; lines: [RoofLine, V3][] }>();
  for (const l of lines) for (const [p, o] of [[l.a, l.b], [l.b, l.a]] as [V3, V3][]) { const e = ends.get(key(p)) ?? { p, lines: [] }; e.lines.push([l, o]); ends.set(key(p), e); }
  const buried = buriedIn(v, doc);
  const out: { p: V3; ax: Pt }[] = [];
  for (const { p, lines: at } of ends.values()) {
    const [l, far] = at[0], len = Math.hypot(far[0] - p[0], far[1] - p[1]) || 1, ax: Pt = [(far[0] - p[0]) / len, (far[1] - p[1]) / len];
    if (at.length === 1 && l.kind === 'ridge') {
      const q: V3 = [p[0] + ax[0] * Math.min(0.25, len / 2), p[1] + ax[1] * Math.min(0.25, len / 2), p[2]];
      if (!buried(q)) out.push({ p: q, ax });
    } else if (at.length >= 3 && at.every(([o, f]) => o.kind === 'hip' && f[2] < p[2]) && !buried(p)) out.push({ p, ax });
  }
  return out;
}

export const newDormers = (v: Volume): Dormers => {
  const ds = v.roof.dormers ?? [];
  let n = 1; while (ds.some((d) => d.id === `d${n}`)) n++;
  return { id: `d${n}`, name: 'dormers', count: 2, width: 1.4, height: 1.3, back: 0.6, pitch: 50 };
};

/** One set of dormers: each a small gabled front standing on the slope `back` metres in from the wall, its roof running back into the main one. */
function dormerFaces(d: Dormers, v: Volume, doc: Building): { walls: Face[]; roof: Face[] } {
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), kinds = edgeKinds(v.poly, v.roof, leans(v, doc.volumes));
  const lift = roofLift(v, doc), tan = tanOf(v.roof.pitch), tan2 = tanOf(d.pitch), surface = roofAt(v, doc.cell, doc.volumes, lift);
  const buried = buriedIn(v, doc), walls: Face[] = [], roof: Face[] = [], w = Math.max(0.3, d.width) / 2, h = Math.max(0.2, d.height), s0 = Math.max(0, d.back), th = 0.08;
  poly.forEach((a, i) => {
    if (kinds[i] !== 'eave' || (d.walls && !d.walls.includes(i))) return;
    const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d.count));
    if (len < 1e-6) return;
    const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], out: Pt = [u[1], -u[0]];
    const z0 = v.top + lift + tan * s0, hc = z0 + h, hr = hc + w * tan2, d2 = (hr - z0) / tan, over = Math.min(0.15, (h - 0.05) / tan2), zl = hc - over * tan2;
    for (let k = 0; k < n; k++) {
      const t = (len * (k + 0.5)) / n, P = (du: number, s: number, z: number): V3 => [a[0] + u[0] * (t + du) - out[0] * s, a[1] + u[1] * (t + du) - out[1] * s, z];
      // only where the slope is this wall's own plane all the way back to the dormer's ridge, and clear of other volumes
      const fits = ([x, y, z]: V3) => Math.abs(surface([x, y]) - z) < 0.03;
      if (t - w < 0 || t + w > len || [P(-w, s0, hc), P(w, s0, hc), P(0, s0, hr)].some(buried) || ![P(-w, s0, z0), P(w, s0, z0), P(0, s0 + d2, hr)].every(fits)) continue;
      walls.push({ pts: [P(-w, s0, z0), P(w, s0, z0), P(w, s0, hc), P(0, s0, hr), P(-w, s0, hc)], out: [out[0], out[1], 0] });
      for (const sg of [-1, 1]) {
        walls.push({ pts: [P(sg * w, s0, z0), P(sg * w, s0, hc), P(sg * w, s0 + h / tan, hc)], out: [u[0] * sg, u[1] * sg, 0] });
        const e = sg * (w + over), top: V3[] = [P(e, s0 - over, zl), P(e, s0 + (zl - z0) / tan, zl), P(0, s0 + d2, hr), P(0, s0 - over, hr)], low = (p: V3): V3 => [p[0], p[1], p[2] - th];
        roof.push({ pts: top, out: [u[0] * sg * tan2, u[1] * sg * tan2, 1] }, { pts: top.map(low), out: [-u[0] * sg * tan2, -u[1] * sg * tan2, -1] });
        roof.push({ pts: [top[0], top[3], low(top[3]), low(top[0])], out: [out[0], out[1], 0] }, { pts: [top[0], top[1], low(top[1]), low(top[0])], out: [u[0] * sg, u[1] * sg, 0] });
      }
      if (v.roof.finial) walls.push(...finial(P(0, s0 + 0.12, hr), v.roof.finial * 0.6, u));
    }
  });
  return { walls, roof };
}

/** One volume's roof extras, a part each: 'r:cap', 'r:finial', and 'd:<id>' per dormer set (its walls, then its roofing marked `roof`). */
export function roofParts(v: Volume, doc: Building): { key: string; faces: Face[]; roof?: boolean }[] {
  const r = v.roof, parts: { key: string; faces: Face[]; roof?: boolean }[] = [];
  if (r.kind === 'flat') return parts;
  if (r.cap) parts.push({ key: 'r:cap', faces: roofLines(v, doc).flatMap((l) => capping(l, r.cap!)), roof: true });
  if (r.finial) parts.push({ key: 'r:finial', faces: peaks(v, doc).flatMap(({ p, ax }) => finial(p, r.finial!, ax)) });
  for (const d of r.dormers ?? []) {
    if (d.hidden) continue;
    const f = dormerFaces(d, v, doc);
    parts.push({ key: `d:${d.id}`, faces: f.walls }, { key: `d:${d.id}`, faces: f.roof, roof: true });
  }
  return parts;
}
