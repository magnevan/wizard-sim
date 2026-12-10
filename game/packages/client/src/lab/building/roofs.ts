/**
 * What stands on a roof: capping along its ridges and hips, finials on its peaks, and gable dormers on its slopes.
 * All of it follows the roof as model.ts builds it, so it moves when the volume, its pitch or its cornice does.
 */
import { edgeKinds, leans, roofAt, shell, solidFrom, wound, type Building, type Dormers, type Face, type Pt, type V3, type Volume } from './model';
import { roofLift } from './trim';
import { inset } from './openings';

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
function dormerFaces(d: Dormers, v: Volume, doc: Building): { walls: Face[]; roof: Face[]; glass: Face[]; frame: Face[]; dress: Face[]; key: Face[] } {
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), kinds = edgeKinds(v.poly, v.roof, leans(v, doc.volumes));
  const lift = roofLift(v, doc), tan = tanOf(v.roof.pitch), tan2 = tanOf(d.pitch), surface = roofAt(v, doc.cell, doc.volumes, lift);
  const buried = buriedIn(v, doc), walls: Face[] = [], roof: Face[] = [], glass: Face[] = [], frame: Face[] = [], dress: Face[] = [], key: Face[] = [], w = Math.max(0.3, d.width) / 2, h = Math.max(0.2, d.height), s0 = Math.max(0, d.back), th = 0.08;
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
      const fo: V3 = [out[0], out[1], 0], ww = d.window === false ? 0 : w - Math.max(0.22, w * 0.32), zb = z0 + 0.2;
      // its round head springs as high as keeps it, and the surround over it, under the gable's coping
      const rise = ww, zs = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => hc + (w - ww * k) * tan2 - 0.26 - ww * Math.sqrt(1 - k * k))), zt = zs + rise;
      if (ww < 0.15 || zs - zb < 0.2) walls.push({ pts: [P(-w, s0, z0), P(w, s0, z0), P(w, s0, hc), P(0, s0, hr), P(-w, s0, hc)], out: fo });
      else {
        // a window under a round head that rises into the gable, with a gilt keystone: the front is the pieces round it, with a reveal, a pane set back, a gilt frame of
        // bars and a moulded surround; x is metres along the front from its middle
        type P2 = [number, number];
        const R = (ww * ww + rise * rise) / (2 * rise), a0 = Math.asin(Math.min(1, ww / R)), N = 12, D = 0.1, Df = 0.07, f = 0.045;
        const head: P2[] = Array.from({ length: N + 1 }, (_, j): P2 => { const a = a0 - (2 * a0 * j) / N; return [R * Math.sin(a), zt - R + R * Math.cos(a)]; });
        const shape: P2[] = [[-ww, zb], [ww, zb], ...head], gz = (x: number) => hc + (w - Math.abs(x)) * tan2, Q = (p: P2, into = 0) => P(p[0], s0 + into, p[1]);
        const inward = (p: P2, q: P2): V3 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l; return [u[0] * nx, u[1] * nx, (q[0] - p[0]) / l]; };
        const piece = (c: P2[]) => walls.push({ pts: c.map((p) => Q(p)), out: fo });
        piece([[-w, z0], [-ww, z0], [-ww, gz(ww)], [-w, hc]]); piece([[ww, z0], [w, z0], [w, hc], [ww, gz(ww)]]); piece([[-ww, z0], [ww, z0], [ww, zb], [-ww, zb]]);
        for (let j = 0; j < N; j++) { const a = head[j], b = head[j + 1]; piece([b, a, [a[0], gz(a[0])], [b[0], gz(b[0])]]); }
        shape.forEach((p, j) => { const q = shape[(j + 1) % shape.length]; walls.push({ pts: [Q(p), Q(q), Q(q, D), Q(p, D)], out: inward(p, q) }); });
        // the pane tells its glass which window it is, as an opening's does (openings.ts)
        const tall = zt - zb, own = Math.abs(Math.round(a[0] * 13 + a[1] * 7 + t * 31 + i * 57)) % 200;
        glass.push({ pts: shape.map((p) => Q(p, D)), out: fo, uv: shape.map((p): [number, number] => [p[0] + 32 + 64 * own, p[1] - zb + 16 * Math.min(31, Math.round(tall * 2))]) });
        const inner = inset(shape, f), bar = (c: P2[]) => frame.push({ pts: c.map((p) => Q(p, Df)), out: fo }), top = (x: number) => zt - R + Math.sqrt(Math.max(0, R * R - x * x)) - f, th = 0.022;
        shape.forEach((p, j) => { const k = (j + 1) % shape.length; bar([p, shape[k], inner[k], inner[j]]); });
        for (const x of [-ww / 3, ww / 3]) bar([[x - th, zb + f], [x + th, zb + f], [x + th, top(x)], [x - th, top(x)]]);
        for (const z of [zb + (zs - zb) * 0.5, zs]) bar([[-ww + f, z - th], [ww - f, z - th], [ww - f, z + th], [-ww + f, z + th]]);
        const sw = 0.07, sp = 0.04, outer = inset(shape, -sw).map((p, j): P2 => (j === 0 ? [-ww - sw, zb] : j === 1 ? [ww + sw, zb] : p));
        for (let j = 1; j < shape.length; j++) {
          const k = (j + 1) % shape.length, p = shape[j], q = shape[k], n = inward(p, q);
          dress.push({ pts: [Q(p, -sp), Q(q, -sp), Q(outer[k], -sp), Q(outer[j], -sp)], out: fo }, { pts: [Q(outer[j], -sp), Q(outer[k], -sp), Q(outer[k]), Q(outer[j])], out: [-n[0], -n[1], -n[2]] }, { pts: [Q(p, -sp), Q(q, -sp), Q(q), Q(p)], out: n });
        }
        // the keystone, wider at its top, its face a painted panel as an opening's is (openings.ts)
        const ks = 0.55, kc: P2[] = [[-0.1 * ks, zt - 0.05], [0.1 * ks, zt - 0.05], [0.15 * ks, zt + 0.38 * ks], [-0.15 * ks, zt + 0.38 * ks]];
        kc.forEach((p, j) => { const q = kc[(j + 1) % 4], n = inward(p, q); frame.push({ pts: [Q(p, -0.11), Q(q, -0.11), Q(q), Q(p)], out: [-n[0], -n[1], -n[2]] }); });
        key.push({ pts: kc.map((p) => Q(p, -0.11)), out: fo, uv: [[1 / 6, 0], [5 / 6, 0], [1, 1], [0, 1]] });
      }
      // the front's dressing: a ledge along its foot, a pilaster with a cap up each side, and a stone coping up each side of
      // its gable, standing in front of the slates and a little above them, so the front is a pediment the roof ends behind
      const block = (xa: number, xb: number, za: number, zc: number, pr: number) => {
        const c: [number, number][] = [[xa, za], [xb, za], [xb, zc], [xa, zc]], outs: V3[] = [[0, 0, -1], [u[0], u[1], 0], [0, 0, 1], [-u[0], -u[1], 0]];
        dress.push({ pts: c.map((p) => P(p[0], s0 - pr, p[1])), out: fo });
        c.forEach((p, j) => { const q = c[(j + 1) % 4]; dress.push({ pts: [P(p[0], s0 - pr, p[1]), P(q[0], s0 - pr, q[1]), P(q[0], s0, q[1]), P(p[0], s0, p[1])], out: outs[j] }); });
      };
      const pw = Math.min(0.14, w * 0.2), zf = z0 + 0.2;
      if (hc - zf > 0.5) {
        block(-w - 0.04, w + 0.04, zf - 0.09, zf, 0.1);
        for (const sg of [-1, 1]) { const xa = sg > 0 ? w - pw : -w, xb = xa + pw; block(xa, xb, zf, hc - 0.22, 0.05); block(xa - 0.025, xb + 0.025, hc - 0.22, hc - 0.11, 0.08); block(xa - 0.02, xb + 0.02, zf, zf + 0.1, 0.075); }
        // a blind front's pediment has a foot: a band across at the eaves, kept inside the little roof
        if (d.window === false) block(-w + pw, w - pw, hc - 0.06, hc + 0.03, 0.07);
      }
      for (const sg of [-1, 1]) {
        const xe = sg * (w + over), sf = -0.085, sb = 0.1, up = 0.05, dn = -0.17, lean: V3 = [u[0] * sg * tan2, u[1] * sg * tan2, 1];
        const at = (end: boolean, s: number, dz: number): V3 => (end ? P(xe, s0 + s, zl + dz) : P(0, s0 + s, hr + dz));
        dress.push({ pts: [at(true, sf, dn), at(false, sf, dn), at(false, sf, up), at(true, sf, up)], out: fo }, { pts: [at(true, sb, dn), at(false, sb, dn), at(false, sb, up), at(true, sb, up)], out: [-fo[0], -fo[1], 0] },
          { pts: [at(true, sf, up), at(false, sf, up), at(false, sb, up), at(true, sb, up)], out: lean }, { pts: [at(true, sf, dn), at(false, sf, dn), at(false, sb, dn), at(true, sb, dn)], out: [-lean[0], -lean[1], -1] },
          { pts: [at(true, sf, dn), at(true, sf, up), at(true, sb, up), at(true, sb, dn)], out: [u[0] * sg, u[1] * sg, 0] });
      }
      for (const sg of [-1, 1]) {
        walls.push({ pts: [P(sg * w, s0, z0), P(sg * w, s0, hc), P(sg * w, s0 + h / tan, hc)], out: [u[0] * sg, u[1] * sg, 0] });
        const e = sg * (w + over), top: V3[] = [P(e, s0, zl), P(e, s0 + (zl - z0) / tan, zl), P(0, s0 + d2, hr), P(0, s0, hr)], low = (p: V3): V3 => [p[0], p[1], p[2] - th];
        roof.push({ pts: top, out: [u[0] * sg * tan2, u[1] * sg * tan2, 1] }, { pts: top.map(low), out: [-u[0] * sg * tan2, -u[1] * sg * tan2, -1] });
        roof.push({ pts: [top[0], top[3], low(top[3]), low(top[0])], out: [out[0], out[1], 0] }, { pts: [top[0], top[1], low(top[1]), low(top[0])], out: [u[0] * sg, u[1] * sg, 0] });
      }
      if (v.roof.finial) walls.push(...finial(P(0, s0 + 0.12, hr), v.roof.finial * 0.6, u));
    }
  });
  return { walls, roof, glass, frame, dress, key };
}

/** The gable walls of a volume: each one's sloped top lines (a → b, at the roof's upper surface), the way it faces, and its peak when it has one. */
function gables(v: Volume, doc: Building): { lines: [V3, V3][]; out: V3; peak: V3 | null; foot: number }[] {
  const lift = roofLift(v, doc), cell = doc.cell, out: { lines: [V3, V3][]; out: V3; peak: V3 | null; foot: number }[] = [];
  const others = doc.volumes.filter((o) => o !== v && o.poly.length >= 3).map((o) => ({ o, poly: o.poly.map((q): Pt => [q[0] * cell, q[1] * cell]) }));
  for (const f of shell(v, cell, doc.volumes, lift).walls) {
    const top = f.pts.slice(2), lines: [V3, V3][] = [];
    for (let k = 0; k + 1 < top.length; k++) if (Math.abs(top[k][2] - top[k + 1][2]) > 0.05) lines.push([top[k], top[k + 1]]);
    if (!lines.length) continue;
    // none on a wall that stands inside another volume
    const mid: Pt = [(f.pts[0][0] + f.pts[1][0]) / 2 + f.out[0] * 0.05, (f.pts[0][1] + f.pts[1][1]) / 2 + f.out[1] * 0.05], zm = Math.max(...top.map((p) => p[2]));
    if (others.some(({ o, poly }) => solidFrom(o) < zm && o.top > v.top && within(poly, mid))) continue;
    const hi = top.reduce((a, b) => (b[2] > a[2] ? b : a)), peak = top.length >= 3 && hi !== top[0] && hi !== top[top.length - 1] ? hi : null;
    out.push({ lines, out: f.out, peak, foot: Math.min(...top.map((p) => p[2])) });
  }
  return out;
}
/** A raking cornice `h` deep under the roof slab along one sloped line of a gable: two steps, the upper standing further out. */
function rake([a, b]: [V3, V3], n: V3, under: number, h: number): Face[] {
  const faces: Face[] = [], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: V3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, 0];
  const at = (p: V3, pr: number, dz: number): V3 => [p[0] + n[0] * pr, p[1] + n[1] * pr, p[2] + dz];
  for (const [zt, zb, pr] of [[under, under - h * 0.45, h * 0.6], [under - h * 0.45, under - h, h * 0.3]] as const) {
    faces.push({ pts: [at(a, pr, zb), at(b, pr, zb), at(b, pr, zt), at(a, pr, zt)], out: n }, { pts: [at(a, 0, zb), at(b, 0, zb), at(b, pr, zb), at(a, pr, zb)], out: [0, 0, -1] },
      { pts: [at(a, 0, zt), at(b, 0, zt), at(b, pr, zt), at(a, pr, zt)], out: [0, 0, 1] },
      { pts: [at(a, 0, zb), at(a, pr, zb), at(a, pr, zt), at(a, 0, zt)], out: [-d[0], -d[1], 0] }, { pts: [at(b, 0, zb), at(b, pr, zb), at(b, pr, zt), at(b, 0, zt)], out: d });
  }
  return faces;
}
/** A round emblem on a wall: a rim and a boss standing out of it, `w` across, centred on c. */
function emblem(c: V3, n: V3, w: number): Face[] {
  const faces: Face[] = [], u: V3 = [-n[1], n[0], 0], N = 20;
  const disc = (r: number, pr: number, from: number) => {
    const at = (k: number, p: number): V3 => { const t = (2 * Math.PI * k) / N, x = r * Math.cos(t); return [c[0] + u[0] * x + n[0] * p, c[1] + u[1] * x + n[1] * p, c[2] + r * Math.sin(t)]; };
    faces.push({ pts: Array.from({ length: N }, (_, k) => at(k, pr)), out: n });
    for (let k = 0; k < N; k++) { const t = (2 * Math.PI * (k + 0.5)) / N; faces.push({ pts: [at(k, from), at(k + 1, from), at(k + 1, pr), at(k, pr)], out: [u[0] * Math.cos(t), u[1] * Math.cos(t), Math.sin(t)] }); }
  };
  disc(w / 2, 0.05, 0); disc(w * 0.36, 0.11, 0.05);
  return faces;
}

/** One volume's roof extras, a part each: 'r:cap', 'r:rake', 'r:emblem', 'r:finial', and 'd:<id>' per dormer set (its walls, then its roofing marked `roof`, then its windows' panes and frames, marked by `mat`). */
export function roofParts(v: Volume, doc: Building): { key: string; faces: Face[]; roof?: boolean; mat?: 'glass' | 'frame' | 'keystone' }[] {
  const r = v.roof, parts: { key: string; faces: Face[]; roof?: boolean; mat?: 'glass' | 'frame' | 'keystone' }[] = [];
  if (r.kind === 'flat') return parts;
  if (r.cap) parts.push({ key: 'r:cap', faces: roofLines(v, doc).flatMap((l) => capping(l, r.cap!)), roof: true });
  if (r.rake || r.emblem) {
    const gs = gables(v, doc), under = 0.02 - r.thick;
    if (r.rake) parts.push({ key: 'r:rake', faces: gs.flatMap((g) => g.lines.flatMap((l) => rake(l, g.out, under, r.rake!))) });
    // an emblem sits a third of the way up its gable, and only where the gable is wide enough there to hold it
    if (r.emblem) parts.push({ key: 'r:emblem', faces: gs.flatMap((g) => {
      if (!g.peak) return [];
      const rise = g.peak[2] - g.foot, c: V3 = [g.peak[0], g.peak[1], g.foot + rise * Math.min(0.9, r.emblemAt ?? 0.36)], run = Math.max(...g.lines.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1])));
      const room = Math.min(c[2] - g.foot, (run * (g.peak[2] - c[2])) / Math.hypot(run, rise) - (r.rake ?? 0)) - 0.05;
      return !r.emblemArt && room >= r.emblem! / 2 ? emblem(c, g.out, r.emblem!) : [];
    }) });
    // a painted emblem: a panel twice as wide as tall, standing a little off the gable, its middle a third of the way up, where the gable's own middle is
    if (r.emblem && r.emblemArt) parts.push({ key: 'r:emblemArt', faces: gs.flatMap((g): Face[] => {
      if (!g.peak) return [];
      // kept whole inside the gable: its foot clear of the cornice, its top corners under the raking cornice
      // the face it sits on starts at the wall top, under where the lifted roof's edge meets it
      const foot = Math.min(g.foot, v.top), rise = g.peak[2] - foot, run = Math.max(...g.lines.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]))), slope = (g.peak[2] - g.foot) / Math.max(0.01, run), clear = 0.08 + (r.rake ?? 0) * Math.hypot(1, slope);
      const w = Math.min(r.emblem!, (rise - 0.08 - clear) / (0.5 + slope / 2)), lo = foot + 0.08 + w / 4, hi = Math.max(lo, g.peak[2] - clear - (w / 2) * slope - w / 4);
      const c: V3 = [g.peak[0] + g.out[0] * 0.05, g.peak[1] + g.out[1] * 0.05, Math.min(hi, Math.max(lo, foot + rise * Math.min(0.9, r.emblemAt ?? 0.34)))], u: V3 = [-g.out[1], g.out[0], 0];
      if (w < 0.2) return [];
      const at = (x: number, z: number): V3 => [c[0] + u[0] * x, c[1] + u[1] * x, c[2] + z];
      return [{ pts: [at(-w / 2, -w / 4), at(w / 2, -w / 4), at(w / 2, w / 4), at(-w / 2, w / 4)], out: g.out, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }];
    }) });
  }
  if (r.finial) parts.push({ key: 'r:finial', faces: peaks(v, doc).flatMap(({ p, ax }) => finial(p, r.finial!, ax)) });
  for (const d of r.dormers ?? []) {
    if (d.hidden) continue;
    const f = dormerFaces(d, v, doc);
    parts.push({ key: `d:${d.id}`, faces: f.walls }, { key: `d:${d.id}`, faces: f.roof, roof: true }, { key: `d:${d.id}`, faces: f.glass, mat: 'glass' }, { key: `d:${d.id}`, faces: f.frame, mat: 'frame' }, { key: `d:${d.id}`, faces: f.dress }, { key: `d:${d.id}`, faces: f.key, mat: 'keystone' });
  }
  return parts;
}
