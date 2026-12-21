/**
 * Arches you walk through: an open arcade (a hollow volume whose walls open in arches on piers, a cloister walk under a
 * lean-to roof) and gate passages (an arched way straight through a solid volume). Each arch is worked out in its
 * wall's own plane (t metres along the wall from its first corner, z up), as openings.ts does a window, and cut out of
 * the walls that are already cut for windows. Where the arches stand is mirrored line for line in tools/kit/compile.py
 * (arcade_bays, passage_cuts), which leaves them open to walk through; building-arcade.test.ts holds the two together.
 * why: code/2026-12-15-building-arcades
 */
import { inset, outline, type OpeningPart, type Placed } from './openings';
import { roofAt, wound, type Arcade, type Building, type Face, type Openings, type Passage, type Pt, type V3, type Volume } from './model';
import { roofLift } from './trim';

type P2 = [number, number];
const EPS = 1e-9;
/** How far a head rises above its springing, for its width (openings.ts riseOf). */
export const riseOf = (head: string, w: number) => (head === 'round' ? w / 2 : head === 'pointed' ? w * 0.866 : head === 'low' ? w * 0.56 : 0);
/** How wide a hood moulding round a head is, and how far it stands out of the wall. */
const HOOD = 0.14, PROUD = 0.08;

export const newArcade = (): Arcade => ({ bay: 2.6, pier: 0.6, thick: 0.6, spring: 2.0, head: 'round', hood: true, impost: true });
export const newPassage = (v: Volume): Passage => {
  const ps = v.passages ?? [];
  let n = 1; while (ps.some((p) => p.id === `g${n}`)) n++;
  return { id: `g${n}`, name: 'gate passage', wall: 0, width: 3.0, height: 4.0, head: 'round', hood: true, impost: true, keystone: true };
};

/** The footprint in metres, wound, and each wall's frame: its first corner, its direction and its outward normal. */
type Frame = { a: Pt; d: Pt; n: Pt; len: number };
function frames(v: Volume, doc: Building): Frame[] {
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    return { a, d, n: [d[1], -d[0]], len };
  });
}
/** A point of a wall's plane in the world: `into` metres in from the wall's face. */
const at = (f: Frame, p: P2, into = 0): V3 => [f.a[0] + f.d[0] * p[0] - f.n[0] * into, f.a[1] + f.d[1] * p[0] - f.n[1] * into, p[1]];

/** One arch of an arcade: on wall `wall`, open from t0 to t1, springing at zs (metres, absolute). */
export type Bay = { wall: number; t0: number; t1: number; zs: number };
/**
 * Where an arcade's arches stand. On each arcaded wall: end piers at least the wall's thickness and 0.15 m (so an arch
 * never runs into the wall it meets), then as many arches as come nearest one every `bay` metres, at least 0.6 m wide,
 * with `pier` between each two. Each springs at `spring`, lowered so its crown stays 0.2 m under the wall top; a wall
 * whose arches would spring under 0.8 m stays shut. compile.py arcade_bays mirrors this.
 */
export function arcadeBays(v: Volume, doc: Building): Bay[] {
  const a = v.arcade; if (!a || v.colonnade) return [];
  const out: Bay[] = [];
  frames(v, doc).forEach((f, i) => {
    if (a.walls && !a.walls.includes(i)) return;
    const e = Math.max(a.pier, a.thick + 0.15), span = f.len - 2 * e, pier = Math.max(0.2, a.pier);
    if (span < 0.6) return;
    let n = Math.max(1, Math.round((span + pier) / Math.max(0.5, a.bay))), w = (span - (n - 1) * pier) / n;
    while (n > 1 && w < 0.6) { n--; w = (span - (n - 1) * pier) / n; }
    if (w < 0.6) return;
    const rise = riseOf(a.head, w), zs = Math.min(a.spring + rise, v.top - v.base - 0.2) - rise;
    if (zs < 0.8) return;
    for (let k = 0; k < n; k++) { const t0 = e + k * (w + pier); out.push({ wall: i, t0, t1: t0 + w, zs: v.base + zs }); }
  });
  return out;
}

/** A gate passage as cut: on wall `wall` from t0 to t1, out through wall `far`, the way through `d0` deep at t0 and `d1` at t1. */
export type Cut = { p: Passage; wall: number; t0: number; t1: number; far: number; d0: number; d1: number };
/** How far a ray from o going along r runs inside the footprint before it leaves, and by which wall (not `skip`). */
function exit(fs: Frame[], o: Pt, r: Pt, skip: number): [number, number] | null {
  let best: [number, number] | null = null;
  fs.forEach((f, j) => {
    if (j === skip) return;
    // o + r s meets the wall's line a + d u (0 <= u <= len)
    const den = r[0] * f.d[1] - r[1] * f.d[0];
    if (Math.abs(den) < EPS) return;
    const wx = f.a[0] - o[0], wy = f.a[1] - o[1], s = (wx * f.d[1] - wy * f.d[0]) / den, u = (wx * r[1] - wy * r[0]) / den;
    if (s > 1e-6 && u > -1e-6 && u < f.len + 1e-6 && (!best || s < best[0])) best = [s, j];
  });
  return best;
}
/**
 * Where a volume's gate passages run. A passage stands at its wall's middle moved `shift` along it; it is left out where
 * it comes within 0.3 m of the wall's ends, is narrower than 0.6 m, reaches within 0.2 m of the wall top or springs
 * under 0.8 m, or where its two sides leave the volume by different walls. compile.py passage_cuts mirrors this.
 */
export function passageCuts(v: Volume, doc: Building): Cut[] {
  if (v.colonnade || v.arcade || !v.passages?.length) return [];
  const fs = frames(v, doc), out: Cut[] = [];
  for (const p of v.passages) {
    const f = fs[p.wall];
    if (p.hidden || !f || p.width < 0.6) continue;
    const tc = f.len / 2 + (p.shift ?? 0), t0 = tc - p.width / 2, t1 = tc + p.width / 2;
    if (t0 < 0.3 || t1 > f.len - 0.3 || p.height > v.top - v.base - 0.2 || p.height - riseOf(p.head, p.width) < 0.8) continue;
    const back: Pt = [-f.n[0], -f.n[1]], e0 = exit(fs, [f.a[0] + f.d[0] * t0, f.a[1] + f.d[1] * t0], back, p.wall), e1 = exit(fs, [f.a[0] + f.d[0] * t1, f.a[1] + f.d[1] * t1], back, p.wall);
    if (!e0 || !e1 || e0[1] !== e1[1]) continue;
    out.push({ p, wall: p.wall, t0, t1, far: e0[1], d0: e0[0], d1: e1[0] });
  }
  return out;
}

/** An arch's outline in its wall's plane, counter-clockwise from its foot's left: the foot, up the right side, over the head, down the left. */
const archShape = (t0: number, t1: number, z0: number, zs: number, head: string): P2[] => outline({ width: t1 - t0, height: zs - z0 + riseOf(head, t1 - t0), head } as Openings, (t0 + t1) / 2, z0);
/** The same outline seen on the far wall of a passage: its points carried through to that wall and read in its plane, in the same order (foot left, foot right, head right to left). */
function farShape(shape: P2[], near: Frame, far: Frame, depth: (t: number) => number): P2[] {
  const tf = (t: number) => { const w = at(near, [t, 0], depth(t)); return (w[0] - far.a[0]) * far.d[0] + (w[1] - far.a[1]) * far.d[1]; };
  const head = shape.slice(2).map((p): P2 => [tf(p[0]), p[1]]).reverse();
  return [[tf(shape[1][0]), shape[1][1]], [tf(shape[0][0]), shape[0][1]], ...head];
}

/** The part of a convex polygon where f <= 0 (f linear). */
function clip(poly: P2[], f: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= EPS) out.push(a);
    if ((fa < -EPS && fb > EPS) || (fa > EPS && fb < -EPS)) { const s = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]); }
  }
  return out;
}
const areaOf = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** A convex piece of wall with the arches taken out of it: the pieces left beside, below and over each (cutOpenings' way). */
function cutWall(wall: P2[], shapes: P2[][]): P2[][] {
  let pieces: P2[][] = [wall];
  for (const shape of shapes) {
    const [x0, z0] = shape[0], x1 = shape[1][0], head = shape.slice(2), next: P2[][] = [];
    for (const pc of pieces) {
      next.push(clip(pc, (p) => p[0] - x0), clip(pc, (p) => x1 - p[0]));
      const mid = clip(clip(pc, (p) => x0 - p[0]), (p) => p[0] - x1);
      next.push(clip(mid, (p) => p[1] - z0));
      for (let k = 0; k + 1 < head.length; k++) {
        const p = head[k], q = head[k + 1];
        if (p[0] - q[0] < 1e-6) continue;
        const strip = clip(clip(mid, (s) => q[0] - s[0]), (s) => s[0] - p[0]);
        next.push(clip(strip, (s) => p[1] + ((q[1] - p[1]) * (s[0] - p[0])) / (q[0] - p[0]) - s[1]));
      }
    }
    pieces = next.filter((pc) => pc.length >= 3 && Math.abs(areaOf(pc)) > 1e-6);
  }
  return pieces;
}

/** Each wall's arches as openings.ts places windows, so courses stop either side of them (trim.ts). Their hoods run over the head only, so a course at the foot stops at the jamb. */
export function archPlaced(v: Volume, doc: Building): Placed[][] {
  const fs = frames(v, doc), out: Placed[][] = fs.map(() => []), a = v.arcade;
  for (const b of arcadeBays(v, doc)) out[b.wall].push({ o: {} as Openings, shape: archShape(b.t0, b.t1, v.base, b.zs, a!.head) });
  for (const c of passageCuts(v, doc)) {
    const shape = archShape(c.t0, c.t1, v.base, v.base + c.p.height - riseOf(c.p.head, c.t1 - c.t0), c.p.head), o = {} as Openings;
    out[c.wall].push({ o, shape });
    out[c.far].push({ o, shape: farShape(shape, fs[c.wall], fs[c.far], (t) => c.d0 + ((c.d1 - c.d0) * (t - c.t0)) / (c.t1 - c.t0)) });
  }
  return out;
}

/** A box in a wall's frame: t0..t1 along it, z0..z1 up, i0..i1 in from its face. */
function box(f: Frame, t0: number, t1: number, z0: number, z1: number, i0: number, i1: number): Face[] {
  const P = (t: number, z: number, i: number) => at(f, [t, z], i), out: V3 = [f.n[0], f.n[1], 0], back: V3 = [-f.n[0], -f.n[1], 0];
  return [
    { pts: [P(t0, z0, i0), P(t1, z0, i0), P(t1, z1, i0), P(t0, z1, i0)], out }, { pts: [P(t0, z0, i1), P(t1, z0, i1), P(t1, z1, i1), P(t0, z1, i1)], out: back },
    { pts: [P(t0, z0, i0), P(t0, z0, i1), P(t0, z1, i1), P(t0, z1, i0)], out: [-f.d[0], -f.d[1], 0] }, { pts: [P(t1, z0, i0), P(t1, z0, i1), P(t1, z1, i1), P(t1, z1, i0)], out: [f.d[0], f.d[1], 0] },
    { pts: [P(t0, z1, i0), P(t1, z1, i0), P(t1, z1, i1), P(t0, z1, i1)], out: [0, 0, 1] }, { pts: [P(t0, z0, i0), P(t1, z0, i0), P(t1, z0, i1), P(t0, z0, i1)], out: [0, 0, -1] },
  ];
}
/** The way into an arch's hole from its edge p → q (the arch counter-clockwise), as the world sees it. */
const inward = (f: Frame, p: P2, q: P2): V3 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ut = -(q[1] - p[1]) / l, uz = (q[0] - p[0]) / l; return [f.d[0] * ut, f.d[1] * ut, uz]; };
const neg = (x: V3): V3 => [-x[0], -x[1], -x[2]];
/** A hood moulding over an arch's head on a wall's face, ending level at the springing on both sides. */
function hood(f: Frame, shape: P2[]): Face[] {
  const outer = inset(shape, -HOOD), m = shape.length, faces: Face[] = [], wallOut: V3 = [f.n[0], f.n[1], 0], pr = PROUD;
  for (let k = 2; k + 1 < m; k++) {
    const p = shape[k], q = shape[k + 1], op = outer[k], oq = outer[k + 1];
    faces.push({ pts: [at(f, p, -pr), at(f, q, -pr), at(f, oq, -pr), at(f, op, -pr)], out: wallOut }, { pts: [at(f, op, -pr), at(f, oq, -pr), at(f, oq), at(f, op)], out: neg(inward(f, p, q)) }, { pts: [at(f, p, -pr), at(f, q, -pr), at(f, q), at(f, p)], out: inward(f, p, q) });
  }
  // its two ends, level, where the head springs
  for (const k of [2, m - 1]) { const s = shape[k], o: P2 = [outer[k][0], s[1]]; faces.push({ pts: [at(f, s, -pr), at(f, o, -pr), at(f, o), at(f, s)], out: [0, 0, -1] }); }
  return faces;
}
/**
 * A wall lantern, as the street lamps' iron lantern (kit-lights.ts) hung on a wall: an iron back plate and a bracket
 * arm with a diagonal brace, a short rod down to the lantern's finial, a pyramid cap over a flared brim, iron corner
 * bars round glass lit from inside (its own pane picture on each face: uv 0..1), an iron floor plate on a gilt band, a
 * gilt knob at the arm's end, and its warm light on the wall round it ('glow'). On the wall at `t` of frame `f`, standing out toward `w` (1: +t), its glass's middle at
 * `zc` and `s` in from the face, its bay `room` either side of it. It stands about 0.7 m out of the wall and reaches 0.9 m above `zc` (LAMP.top keeps
 * it 0.1 m under the vault's springing) and 0.4 m below it.
 */
export const LAMP = { out: 0.42, glass: 0.18, tall: 0.25, cap: 0.27, capTall: 0.28, arm: 0.72, top: 1.0 };
function wallLantern(f: Frame, t: number, w: 1 | -1, zc: number, s: number, room = 0.9): { iron: Face[]; lit: Face[]; gilt: Face[]; glow: Face } {
  const L = LAMP, T = (a: number) => t + a * w, bx = (a0: number, a1: number, z0: number, z1: number, h: number) => box(f, Math.min(T(a0), T(a1)), Math.max(T(a0), T(a1)), z0, z1, s - h, s + h);
  const c = L.out, g = L.glass, za = zc + L.arm, iron: Face[] = [], gilt: Face[] = [];
  const lit = bx(c - g, c + g, zc - L.tall, zc + L.tall, g).map((fc): Face => ({ ...fc, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }));
  iron.push(...bx(-0.02, 0.04, zc + 0.1, za + 0.18, 0.08));                                   // the back plate
  iron.push(...bar(f, [T(-0.02), za], [T(c + 0.05), za], s, 0.03));                           // the arm
  iron.push(...bar(f, [T(0.02), zc + 0.24], [T(c * 0.62), za], s, 0.02));                      // its brace
  iron.push(...bx(c - 0.015, c + 0.015, zc + L.tall + L.capTall - 0.04, za, 0.015));            // the hanging rod
  for (const a of [-1, 1]) for (const b of [-1, 1]) iron.push(...bx(c + a * g - 0.02, c + a * g + 0.02, zc - L.tall, zc + L.tall, 0.02).map((fc) => shift(fc, f, b * g)));   // corner bars
  iron.push(...bx(c - g - 0.04, c + g + 0.04, zc - L.tall - 0.06, zc - L.tall, g + 0.04));     // the floor plate
  iron.push(...bx(c - L.cap, c + L.cap, zc + L.tall, zc + L.tall + 0.04, L.cap));              // the brim
  iron.push(...pyramid(f, T(c), s, zc + L.tall + 0.04, zc + L.tall + L.capTall, L.cap - 0.02)); // the cap
  iron.push(...bx(c - 0.04, c + 0.04, zc - L.tall - 0.16, zc - L.tall - 0.06, 0.04));         // a drop under the plate
  gilt.push(...bx(c - g - 0.03, c + g + 0.03, zc - L.tall, zc - L.tall + 0.04, g + 0.03));     // the band under the glass
  gilt.push(...bx(c - 0.035, c + 0.035, zc + L.tall + L.capTall - 0.06, zc + L.tall + L.capTall + 0.02, 0.035));   // the finial
  gilt.push(...bx(c + 0.04, c + 0.12, za - 0.01, za + 0.07, 0.04));                            // the arm's knob
  // its light on the wall: a square of the glow picture up to 1.8 m across (no wider than its bay, `room` either side,
  // so it never hangs past the passage's face or doubles over the next one's), a hair off the stone, round the glass
  const G = Math.min(0.9, room), P = (a: number, z: number, i: number) => at(f, [T(a), z], i);
  const glow: Face = { pts: [P(0.012, zc - G, s - G), P(0.012, zc - G, s + G), P(0.012, zc + G, s + G), P(0.012, zc + G, s - G)], out: [f.d[0] * w, f.d[1] * w, 0], uv: [[0, 0], [1, 0], [1, 1], [0, 1]] };
  return { iron, lit, gilt, glow };
}
/** A face moved `ds` along the passage (into the wall's plane: its frame's -n). */
function shift(fc: Face, f: Frame, ds: number): Face { return { ...fc, pts: fc.pts.map((p): V3 => [p[0] - f.n[0] * ds, p[1] - f.n[1] * ds, p[2]]) }; }
/** A square bar from p to q ((t, z) in the wall's plane), `h` either side of its line and of `s` in from the face. */
function bar(f: Frame, p: P2, q: P2, s: number, h: number): Face[] {
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nt = (-(q[1] - p[1]) / l) * h, nz = ((q[0] - p[0]) / l) * h;
  const c = [[p[0] - nt, p[1] - nz], [q[0] - nt, q[1] - nz], [q[0] + nt, q[1] + nz], [p[0] + nt, p[1] + nz]] as P2[], P = (k: number, i: number) => at(f, c[k], i);
  return solid([0, 1, 2, 3].map((k) => P(k, s - h)), [0, 1, 2, 3].map((k) => P(k, s + h)));
}
/** A four-sided pyramid: its square base `h` either side of (t, s) at z0, its point at z1. */
function pyramid(f: Frame, t: number, s: number, z0: number, z1: number, h: number): Face[] {
  const base: V3[] = [[t - h, z0, s - h], [t + h, z0, s - h], [t + h, z0, s + h], [t - h, z0, s + h]].map(([a, z, i]) => at(f, [a, z], i)), top = at(f, [t, z1], s), mid = at(f, [t, (z0 + z1) / 2], s);
  return [...base.map((a, k): Face => tri([a, base[(k + 1) % 4], top], mid)), tri([base[0], base[1], base[2]], top), tri([base[0], base[2], base[3]], top)];
}
/** A prism between two quads (each a loop of the same four corners): its six faces, each facing away from its middle. */
function solid(a: V3[], b: V3[]): Face[] {
  const mid = [...a, ...b].reduce((m, p) => [m[0] + p[0] / 8, m[1] + p[1] / 8, m[2] + p[2] / 8] as V3, [0, 0, 0] as V3);
  return [quad(a, mid), quad(b, mid), ...[0, 1, 2, 3].map((k) => quad([a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]], mid))];
}
/** A flat face of these corners, facing away from `from`. */
function tri(pts: V3[], from: V3): Face { return quad(pts, from); }
function quad(pts: V3[], from: V3): Face {
  const [a, b, c] = pts, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1, m = pts.reduce((q, p) => [q[0] + p[0] / pts.length, q[1] + p[1] / pts.length, q[2] + p[2] / pts.length] as V3, [0, 0, 0] as V3);
  n = [n[0] / l, n[1] / l, n[2] / l];
  if (n[0] * (m[0] - from[0]) + n[1] * (m[1] - from[1]) + n[2] * (m[2] - from[2]) < 0) n = [-n[0], -n[1], -n[2]];
  return { pts, out: n };
}
/** A grand entrance's archivolt: how wide each order is, how much prouder each is than the next one out, a shaft's radius, and a rib's width and depth. */
const ORDER = 0.45, STEP = 0.16, SHAFT = 0.17, RIB = 0.28, RIB_D = 0.4;
/** m: a gate passage's cutaway pier past its archivolt's outer order (withArches). */
const PIER = 0.6;
/** m: the coping slab on a cutaway pier's top: how far it overhangs, and how thick it is. */
const COPE_OUT = 0.08, COPE_H = 0.2;
/** An upright octagonal shaft in a wall's frame: centred at t along the wall and `into` in from its face, z0 to z1. */
function shaft(f: Frame, t: number, into: number, r: number, z0: number, z1: number): Face[] {
  const pts = Array.from({ length: 8 }, (_, k): [number, number] => { const a = (k + 0.5) * (Math.PI / 4); return [t + r * Math.cos(a), into + r * Math.sin(a)]; });
  return pts.map(([t0, i0], k) => {
    const [t1, i1] = pts[(k + 1) % 8], a = (k + 1) * (Math.PI / 4), dt = Math.cos(a), di = Math.sin(a);
    return { pts: [at(f, [t0, z0], i0), at(f, [t1, z0], i1), at(f, [t1, z1], i1), at(f, [t0, z1], i0)], out: [f.d[0] * dt - f.n[0] * di, f.d[1] * dt - f.n[1] * di, 0] };
  });
}
/**
 * why: code/2026-12-18-grand-passages
 * A grand entrance round an arch on one face (Passage `orders`): rings of archivolt round its head, order k standing
 * out STEP less than the one inside it, and under each ring's two ends a jamb shaft from a plain base to a gilt
 * capital at the springing. Returns the stone and the gilt faces.
 */
function portal(f: Frame, shape: P2[], orders: number): { stone: Face[]; gilt: Face[] } {
  const stone: Face[] = [], gilt: Face[] = [], m = shape.length, wallOut: V3 = [f.n[0], f.n[1], 0];
  const z0 = shape[0][1], zs = shape[2][1], tl = shape[0][0], tr = shape[1][0];
  for (let k = 0; k < orders; k++) {
    const d0 = k * ORDER, d1 = d0 + ORDER, pr = STEP * (orders - k) + 0.06, inner = inset(shape, -d0), outer = inset(shape, -d1);
    for (let j = 2; j + 1 < m; j++) {
      const p = inner[j], q = inner[j + 1], op = outer[j], oq = outer[j + 1];
      stone.push({ pts: [at(f, p, -pr), at(f, q, -pr), at(f, oq, -pr), at(f, op, -pr)], out: wallOut }, { pts: [at(f, op, -pr), at(f, oq, -pr), at(f, oq), at(f, op)], out: neg(inward(f, shape[j], shape[j + 1])) });
      if (k === 0) stone.push({ pts: [at(f, p, -pr), at(f, q, -pr), at(f, q), at(f, p)], out: inward(f, shape[j], shape[j + 1]) });
    }
    // the shafts, their bases and capitals, under the ring's two ends
    for (const t of [tl - (d0 + d1) / 2, tr + (d0 + d1) / 2]) {
      const i = -pr + SHAFT + 0.02;
      stone.push(...box(f, t - ORDER / 2, t + ORDER / 2, z0, z0 + 0.55, -pr - 0.04, 0));
      if (zs - 0.43 > z0 + 0.65) stone.push(...shaft(f, t, i, SHAFT, z0 + 0.55, zs - 0.43));
      gilt.push(...capital(f, t, i, zs, pr));
    }
    // the ring's two ends, level at the springing, where it sits on its capital (else the hollow ring shows a dark slot)
    for (const j of [2, m - 1]) { const a = inner[j], o: P2 = [outer[j][0], a[1]]; stone.push({ pts: [at(f, a, -pr), at(f, o, -pr), at(f, o), at(f, a)], out: [0, 0, -1] }); }
  }
  return { stone, gilt };
}
/**
 * A jamb shaft's gilt capital under an order's end, its top at the springing zs: a square abacus slab the order's width,
 * over a bell that narrows to the shaft (centred `i` in from the face, SHAFT round), and a thin necking ring where it
 * meets the shaft. `pr`: how far the order stands out of the wall (the abacus runs back to the wall, and rises 5 cm
 * into the ring's foot, prouder and wider than it, so no seam shows between them).
 */
function capital(f: Frame, t: number, i: number, zs: number, pr: number): Face[] {
  const A = 0.11, top = zs - A, foot = zs - 0.38, h = ORDER / 2, n = SHAFT + 0.03, P = (a: number, z: number, d: number) => at(f, [a, z], d);
  const bell = solid([P(t - n, foot, i - n), P(t + n, foot, i - n), P(t + n, foot, i + n), P(t - n, foot, i + n)], [P(t - h, top, -pr - 0.03), P(t + h, top, -pr - 0.03), P(t + h, top, 0), P(t - h, top, 0)]);
  return [...box(f, t - h - 0.05, t + h + 0.05, top, zs + 0.05, -pr - 0.08, 0), ...bell, ...box(f, t - SHAFT - 0.04, t + SHAFT + 0.04, foot - 0.05, foot, i - SHAFT - 0.04, i + SHAFT + 0.04)];
}
/** A transverse rib under a passage's vault and down its walls, `s0` to `s1` in from the face it was cut on. */
function rib(f: Frame, shape: P2[], s0: number, s1: number): Face[] {
  const m = shape.length, inner = inset(shape, RIB), faces: Face[] = [], front: V3 = [f.n[0], f.n[1], 0], back: V3 = [-f.n[0], -f.n[1], 0];
  for (let j = 1; j < m; j++) {
    const p = shape[j], q = shape[(j + 1) % m], into = inward(f, p, q);
    // the inset lifts the foot corners off the floor: drop them back so the rib stands on the floor
    const ip: P2 = j === 1 ? [inner[1][0], shape[1][1]] : inner[j], iq: P2 = (j + 1) % m === 0 ? [inner[0][0], shape[0][1]] : inner[(j + 1) % m];
    faces.push({ pts: [at(f, p, s0), at(f, ip, s0), at(f, iq, s0), at(f, q, s0)], out: front }, { pts: [at(f, q, s1), at(f, iq, s1), at(f, ip, s1), at(f, p, s1)], out: back },
      { pts: [at(f, ip, s0), at(f, ip, s1), at(f, iq, s1), at(f, iq, s0)], out: into });
  }
  return faces;
}
/** A gilt keystone at an arch's crown, as openings.ts sets one: its sides in the frame's gold, its face a painted panel. */
function keystone(f: Frame, shape: P2[], w: number): { sides: Face[]; face: Face } {
  const az = Math.max(...shape.map((p) => p[1])), tk = (shape[0][0] + shape[1][0]) / 2, ks = Math.max(0.7, Math.min(1.4, w / 1.7));
  const c: P2[] = [[tk - 0.1 * ks, az - 0.06], [tk + 0.1 * ks, az - 0.06], [tk + 0.15 * ks, az + 0.38 * ks], [tk - 0.15 * ks, az + 0.38 * ks]];
  const sides = c.map((p, k): Face => { const q = c[(k + 1) % 4]; return { pts: [at(f, p, -0.25), at(f, q, -0.25), at(f, q), at(f, p)], out: neg(inward(f, p, q)) }; });
  return { sides, face: { pts: c.map((p) => at(f, p, -0.25)), out: [f.n[0], f.n[1], 0], uv: [[1 / 6, 0], [5 / 6, 0], [1, 1], [0, 1]] } };
}

/**
 * The volume's walls (as cutOpenings left them) with its arches cut through, and the arches' own parts: the stone of
 * each arch's soffit or tunnel, imposts and hoods ('a:arcade' for the arcade, 'g:<id>' per passage), and keystones.
 * An arcade is hollow: its inner walls stand `thick` in from the outside, up to the roof's underside, cut by the same
 * arches, and join the walls (so they wear the wall's stone).
 */
export function withArches(v: Volume, doc: Building, cut: { walls: Face[]; parts: OpeningPart[] }): { walls: Face[]; parts: OpeningPart[] } {
  const bays = arcadeBays(v, doc), cuts = passageCuts(v, doc);
  if (!bays.length && !cuts.length && !v.arcade) return cut;
  const fs = frames(v, doc), holes: P2[][][] = fs.map(() => []), parts: OpeningPart[] = [...cut.parts], bucket = new Map<string, OpeningPart>();
  const add = (key: string, mat: OpeningPart['mat'], faces: Face[], stay = false) => { const k = `${key}:${mat}:${stay}`; if (!bucket.has(k)) { const p: OpeningPart = { key, faces: [], mat, ...(stay ? { stay } : {}) }; bucket.set(k, p); parts.push(p); } bucket.get(k)!.faces.push(...faces); };
  const a = v.arcade, T = a ? Math.max(0.1, a.thick) : 0;

  for (const b of bays) {
    const f = fs[b.wall], shape = archShape(b.t0, b.t1, v.base, b.zs, a!.head), m = shape.length;
    holes[b.wall].push(shape);
    // the arch's soffit and jambs, through the wall's thickness (none along its foot)
    for (let k = 1; k < m; k++) { const p = shape[k], q = shape[(k + 1) % m]; add('a:arcade', 'wall', [{ pts: [at(f, p), at(f, q), at(f, q, T), at(f, p, T)], out: inward(f, p, q) }]); }
    if (a!.impost) add('a:arcade', 'wall', [...box(f, b.t0 - 0.2, b.t0 + 0.06, b.zs - 0.18, b.zs, -0.06, T + 0.06), ...box(f, b.t1 - 0.06, b.t1 + 0.2, b.zs - 0.18, b.zs, -0.06, T + 0.06)]);
    if (a!.hood) add('a:arcade', 'wall', hood(f, shape));
    if (a!.keystone) { const k = keystone(f, shape, b.t1 - b.t0); add('a:arcade', 'frame', k.sides); add('a:arcade', 'keystone', [k.face]); }
  }
  for (const c of cuts) {
    const f = fs[c.wall], g = fs[c.far], key = `g:${c.p.id}`, depth = (t: number) => c.d0 + ((c.d1 - c.d0) * (t - c.t0)) / (c.t1 - c.t0);
    const zs = v.base + c.p.height - riseOf(c.p.head, c.t1 - c.t0), shape = archShape(c.t0, c.t1, v.base, zs, c.p.head), far = farShape(shape, f, g, depth), m = shape.length;
    holes[c.wall].push(shape); holes[c.far].push(far);
    // the tunnel: its sides and vault, from the near face to the far one (the sides, to the springing, stay in the game's
    // cutaway; the vault goes with the volume)
    for (let k = 1; k < m; k++) { const p = shape[k], q = shape[(k + 1) % m]; add(key, 'wall', [{ pts: [at(f, p), at(f, q), at(f, q, depth(q[0])), at(f, p, depth(p[0]))], out: inward(f, p, q) }], p[1] <= zs + 1e-6 && q[1] <= zs + 1e-6 && Math.abs(q[0] - p[0]) < 1e-6); }   // (a side: upright; a flat head's soffit is the vault)
    if (c.p.impost) for (const [t, s] of [[c.t0, -1], [c.t1, 1]] as const) add(key, 'wall', box(f, s < 0 ? t - 0.2 : t - 0.06, s < 0 ? t + 0.06 : t + 0.2, zs - 0.18, zs, -0.06, depth(t) + 0.06), true);
    // the cutaway: the passage's two side walls as solid piers to the springing, PIER thick (an order's reach past its
    // shafts) and a hair in from both faces (0.1 m), so they show only once the volume round them has faded
    // (each pier's face on the way is the tunnel's side, above; and none underneath)
    // (kept 0.1 m inside the wall's ends, so a passage near a corner doesn't push one out of the building)
    const pier = PIER + ORDER * (c.p.orders ?? 0), dIn = (t: number) => depth(t) - 0.1, zp = c.p.impost ? zs - 0.18 : zs;
    for (const [t0, t1, way] of [[Math.max(0.1, c.t0 - pier), c.t0, 3], [c.t1, Math.min(f.len - 0.1, c.t1 + pier), 2]] as const) {
      if (t1 - t0 < 0.2) continue;
      const i1 = Math.min(dIn(t0), dIn(t1)), lo = way === 3 ? t0 - COPE_OUT : t0, hi = way === 3 ? t1 : t1 + COPE_OUT;
      add(key, 'wall', box(f, t0, t1, v.base, zp, 0.1, i1).filter((fc, i) => i !== way && i !== 5), true);
      // a coping slab over the pier overhanging its outer end and both faces, and a string course half way up (the pier reads as masonry, not a strip)
      add(key, 'wall', box(f, lo, hi, zp, zp + COPE_H, 0.1 - COPE_OUT, i1 + COPE_OUT).filter((fc, i) => i !== way && i !== 5), true);
      add(key, 'wall', box(f, lo, hi, v.base + (zp - v.base) * 0.5, v.base + (zp - v.base) * 0.5 + 0.16, 0.1 - 0.06, i1 + 0.06).filter((fc, i) => i !== way && i !== 5), true);
    }
    // a grand entrance: ribs down the tunnel and lamps between them (on the near face's frame), archivolts on both faces
    const deep = Math.min(c.d0, c.d1);
    if (c.p.ribs && c.p.ribs >= 1 && deep > 2 * RIB_D) {
      const n = Math.max(1, Math.round(deep / c.p.ribs)), gap = deep / n, zl = Math.min(zs - LAMP.top, Math.max(v.base + 2.0, zs - 1.6));   // the lanterns' glass: under the springing, high as fits
      for (let k = 1; k < n; k++) {
        const s0 = k * gap - RIB_D / 2, s1 = k * gap + RIB_D / 2;
        // each rib on a plain base at the foot of both walls
        add(key, 'wall', [...rib(f, shape, s0, s1), ...box(f, c.t0, c.t0 + RIB + 0.1, v.base, v.base + 0.5, s0 - 0.08, s1 + 0.08), ...box(f, c.t1 - RIB - 0.1, c.t1, v.base, v.base + 0.5, s0 - 0.08, s1 + 0.08)]);   // (with the vault: no hoops over open paving)
      }
      if (c.p.lamps) for (let k = 0; k < n; k++) {
        const s = (k + 0.5) * gap;
        // a wall lantern on each side wall between the ribs: an iron bracket, lit glass, a cap (wallLantern)
        for (const [t, w] of [[c.t0, 1], [c.t1, -1]] as const) { const l = wallLantern(f, t, w, zl, s, gap / 2); add(key, 'iron', l.iron, true); add(key, 'lit', l.lit, true); add(key, 'frame', l.gilt, true); add(key, 'glow', [l.glow], true); }
      }
    }
    for (const [fr, sh] of [[f, shape], [g, far]] as const) {
      if (c.p.orders && c.p.orders > 0 && c.p.head !== 'flat') { const pt = portal(fr, sh, Math.min(4, Math.round(c.p.orders))); add(key, 'wall', pt.stone, true); add(key, 'frame', pt.gilt, true); }
      if (c.p.hood) add(key, 'wall', hood(fr, sh), true);
      if (c.p.keystone && c.p.head !== 'flat') { const k = keystone(fr, sh, c.t1 - c.t0); add(key, 'frame', k.sides, true); add(key, 'keystone', [k.face], true); }
    }
  }

  // the walls: each face found on its wall's plane and cut there
  const walls: Face[] = [];
  for (const face of cut.walls) {
    const i = Math.abs(face.out[2]) > 0.1 ? -1 : fs.findIndex((f, j) => holes[j].length && face.out[0] * f.n[0] + face.out[1] * f.n[1] > 0.999 && face.pts.every((p) => Math.abs((p[0] - f.a[0]) * f.n[0] + (p[1] - f.a[1]) * f.n[1]) < 1e-3));
    if (i < 0) { walls.push(face); continue; }
    const f = fs[i];
    let w = face.pts.map((p): P2 => [(p[0] - f.a[0]) * f.d[0] + (p[1] - f.a[1]) * f.d[1], p[2]]);
    if (areaOf(w) < 0) w = w.reverse();
    for (const pc of cutWall(w, holes[i])) walls.push({ pts: pc.map((p) => at(f, p)), out: face.out });
  }
  if (a) {
    // a hollow volume: its inner walls, up to the roof's underside, and a ceiling where the roof has no slab to show
    const lift = roofLift(v, doc), top = roofAt(v, doc.cell, doc.volumes, lift), slab = v.roof.thick, under = (p: Pt) => (v.roof.kind === 'flat' ? v.top : top(p)) - slab + 0.01;
    const inner = inset(fs.map((f) => f.a), T);
    fs.forEach((f, i) => {
      const A = inner[i], B = inner[(i + 1) % inner.length], tA = (A[0] - f.a[0]) * f.d[0] + (A[1] - f.a[1]) * f.d[1], tB = (B[0] - f.a[0]) * f.d[0] + (B[1] - f.a[1]) * f.d[1];
      if (tB - tA < 0.05) return;
      const N = 12, tops = Array.from({ length: N + 1 }, (_, k): P2 => { const s = 1 - k / N, p: Pt = [A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s]; return [tA + (tB - tA) * s, under(p)]; });
      for (const pc of cutWall([[tA, v.base], [tB, v.base], ...tops], holes[i].filter((s) => s[0][0] > tA - 1e-6 && s[1][0] < tB + 1e-6))) walls.push({ pts: pc.map((p) => at(f, p, T)), out: [-f.n[0], -f.n[1], 0] });
    });
    if (slab < 0.02) add('a:arcade', 'wall', [{ pts: inner.map((p): V3 => [p[0], p[1], under(p)]), out: [0, 0, -1] }]);
  }
  return { walls, parts };
}

/**
 * The parts of a volume's ground plan that stand in the way, in metres: an arcade's piers and unopened walls (each
 * wall's strip of thickness, less its arches), or a pierced volume less its passages' ways. Null when the whole
 * footprint stands in the way as before. compile.py `solid` gives the same pieces in the scene.
 */
export function walkSolids(v: Volume, doc: Building): Pt[][] | null {
  const bays = arcadeBays(v, doc), cuts = passageCuts(v, doc);
  if (!v.arcade && !cuts.length) return null;
  const fs = frames(v, doc), out: Pt[][] = [];
  const pclip = (pl: Pt[], f: (p: Pt) => number) => clip(pl, f) as Pt[];
  // keeps the parts of a convex plan piece outside each of the stretches [t0, t1] of wall f, cut straight across it
  const gaps = (pc: Pt[], f: Frame, spans: [number, number][]) => {
    const tOf = (p: Pt) => (p[0] - f.a[0]) * f.d[0] + (p[1] - f.a[1]) * f.d[1];
    let pieces = [pc];
    for (const [t0, t1] of spans) pieces = pieces.flatMap((q) => [pclip(q, (p) => tOf(p) - t0), pclip(q, (p) => t1 - tOf(p))]).filter((q) => q.length >= 3 && Math.abs(areaOf(q)) > 1e-6);
    return pieces;
  };
  if (v.arcade) {
    const inner = inset(fs.map((f) => f.a), Math.max(0.1, v.arcade.thick));
    fs.forEach((f, i) => {
      const strip: Pt[] = [f.a, fs[(i + 1) % fs.length].a, inner[(i + 1) % inner.length], inner[i]];
      out.push(...gaps(strip, f, bays.filter((b) => b.wall === i).map((b) => [b.t0, b.t1])));
    });
    return out;
  }
  // a passage's way runs straight across the volume: cut the footprint along each one's two sides, in turn
  let pieces: Pt[][] = [fs.map((f) => f.a)];
  for (const c of cuts) pieces = pieces.flatMap((pc) => gaps(pc, fs[c.wall], [[c.t0, c.t1]]));
  return pieces;
}
