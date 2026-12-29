/**
 * Lays a volume in its building's look (looks.ts): logs, beams, boards and rough stones on its walls, casings, shutters
 * and plank doors round its openings, shingles, straw or turf on its roof. Plain geometry, no three.js, in metres as
 * model.ts has it. Every piece is a little different in size, place and colour, dealt from the volume's own name, so a
 * house looks the same every time it is drawn and never like its neighbour.
 *
 * The pieces stand on the shell (model.ts), which stays behind them as the dark between the logs or the plaster between
 * the beams. Colours go on the faces (Face.tint), so two materials, wood and rough stone, draw nearly all of it.
 */
import { arcadeBays, archPlaced, withArches, type Bay } from './arcade';
import { colonnade } from './columns';
import { atFoot } from './foot';
import type { Look, Stones, Tints } from './looks';
import { edgeKinds, leans, offset, onPosts, roofAt, shell, solidFrom, wound, type Building, type Face, type Pt, type V3, type Volume } from './model';
import { cutOpenings, inset, placedOpenings, widthAt, type Placed } from './openings';
import { roofLines, roofParts } from './roofs';
import { rimSnow, snowcap } from './snowcap';
import { roofLift, trimParts } from './trim';

/** One mesh's worth: its faces, the material they wear, and the part of the building they are (model.ts PAINTABLE, or an opening set's key). */
export type DressPart = { mat: 'wood' | 'rough' | 'turf' | 'snow' | 'pane'; faces: Face[]; key: string; /** openings.ts OpeningPart.stay */ stay?: boolean };

export type P2 = [number, number];
/** A wall in its own plane: t metres along it from `a`, z up, `out` metres off its face. */
export type Wall = { i: number; a: Pt; d: Pt; n: Pt; len: number; gable: boolean; at: (t: number, z: number, out?: number) => V3 };

// ---- chance and colour ----
export type Rnd = () => number;
/** Numbers from 0 to 1, the same ones for the same words. */
export function dice(seed: string): Rnd {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** The mean colour (linear) of each material's own picture, which a tint is divided by, so a look's colour comes out as written. */
const PAPER: Record<DressPart['mat'], V3> = { wood: [0.62, 0.62, 0.62], rough: [0.873, 0.59, 0.327], turf: [0.21, 0.266, 0.047], snow: [1, 1, 1], pane: [1, 1, 1] };
export const colour = (hex: string, mat: DressPart['mat'], by = 1): V3 => [1, 3, 5].map((k, j) => (linear(parseInt(hex.slice(k, k + 2), 16) / 255) / PAPER[mat][j]) * by) as V3;
const pick = <T>(list: T[], r: Rnd): T => list[Math.min(list.length - 1, Math.floor(r() * list.length))];
/** One of the colours, a shade lighter or darker. */
export const shade = (tints: Tints, mat: DressPart['mat'], r: Rnd, by = 0.16): V3 => colour(pick(tints, r), mat, 1 + (r() - 0.5) * 2 * by);
export const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Slow patches over a plane, from 0 to 1. */
export function patches(x: number, y: number, seed: number): number {
  const h = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 17.3) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, a = u * u * (3 - 2 * u), b = w * w * (3 - 2 * w);
  return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b;
}

// ---- pieces ----
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const add = (p: V3, ...by: [V3, number][]): V3 => { const o: V3 = [...p]; for (const [d, s] of by) { o[0] += d[0] * s; o[1] += d[1] * s; o[2] += d[2] * s; } return o; };

/** A round log from p to q, `r` thick, with its cut ends in `end`. */
export function log(p: V3, q: V3, r: number, tint: V3, end: V3, rnd: Rnd): Face[] {
  const d = unit(sub(q, p)), up: V3 = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], s = unit(crs(d, up)), w = crs(s, d), len = Math.hypot(...sub(q, p)), N = 8, u0 = rnd() * 9, v0 = rnd() * 9, out: Face[] = [];
  const dir = (k: number): V3 => { const a = (2 * Math.PI * k) / N; return [0, 1, 2].map((j) => s[j] * Math.cos(a) + w[j] * Math.sin(a)) as V3; };
  for (let k = 0; k < N; k++) {
    const e = dir(k), f = dir(k + 1), v = v0 + (k * 2 * Math.PI * r) / N, v2 = v0 + ((k + 1) * 2 * Math.PI * r) / N;
    out.push({ pts: [add(p, [e, r]), add(q, [e, r]), add(q, [f, r]), add(p, [f, r])], out: dir(k + 0.5), nor: [e, e, f, f], uv: [[u0, v], [u0 + len, v], [u0 + len, v2], [u0, v2]], tint });
  }
  for (const [c, o] of [[p, [-d[0], -d[1], -d[2]]], [q, d]] as [V3, V3][]) out.push({ pts: Array.from({ length: N }, (_, k) => add(c, [dir(k), r])), out: o, tint: end });
  return out;
}
/** A squared piece of timber from p to q (the middles of its ends), `w` wide across and `h` deep along `face`, its grain running with it. */
export function beam(p: V3, q: V3, w: number, h: number, face: V3, tint: V3, rnd: Rnd): Face[] {
  const d = unit(sub(q, p)), s = unit(crs(d, face)), f = unit(crs(s, d)), len = Math.hypot(...sub(q, p)), u0 = rnd() * 9, v0 = rnd() * 9, out: Face[] = [];
  const c = (e: V3, a: number, b: number) => add(e, [s, (a * w) / 2], [f, (b * h) / 2]);
  for (const [o, by, a0, b0, a1, b1, wide] of [[f, 1, -1, 1, 1, 1, w], [f, -1, -1, -1, 1, -1, w], [s, 1, 1, -1, 1, 1, h], [s, -1, -1, -1, -1, 1, h]] as [V3, number, number, number, number, number, number][])
    out.push({ pts: [c(p, a0, b0), c(q, a0, b0), c(q, a1, b1), c(p, a1, b1)], out: [o[0] * by, o[1] * by, o[2] * by], uv: [[u0, v0], [u0 + len, v0], [u0 + len, v0 + wide], [u0, v0 + wide]], tint });
  for (const [e, by] of [[p, -1], [q, 1]] as [V3, number][]) out.push({ pts: [c(e, -1, -1), c(e, 1, -1), c(e, 1, 1), c(e, -1, 1)], out: [d[0] * by, d[1] * by, d[2] * by], tint: mix(tint, [0, 0, 0], 0.25) });
  return out;
}
/** A stone standing `proud` of a wall: its four corners there (counter-clockwise), worn off unevenly, its face drawn in by a rough bevel. */
function stone(w: Wall, box: P2[], proud: number, bevel: number, tint: V3, rnd: Rnd): Face[] {
  const least = Math.min(...box.map((p, k) => { const q = box[(k + 1) % box.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }));
  const toward = (p: P2, q: P2): P2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, k = Math.min(l * 0.45, least * (0.06 + rnd() * 0.26)); return [p[0] + ((q[0] - p[0]) / l) * k, p[1] + ((q[1] - p[1]) / l) * k]; };
  const c = box.flatMap((p, k): P2[] => [toward(p, box[(k + 3) % 4]), toward(p, box[(k + 1) % 4])]);
  const mt = c.reduce((s, p) => s + p[0], 0) / c.length, mz = c.reduce((s, p) => s + p[1], 0) / c.length, out: Face[] = [], wo: V3 = [w.n[0], w.n[1], 0];
  const face = c.map(([t, z]): P2 => { const l = Math.hypot(t - mt, z - mz) || 1, k = Math.min(0.5, (bevel * (0.8 + rnd() * 0.7)) / l); return [t + (mt - t) * k, z + (mz - z) * k]; });
  const u = rnd() * 9, q = (p: P2): P2 => [p[0] + u, p[1] + u * 0.7];
  out.push({ pts: face.map((p) => w.at(p[0], p[1], proud)), out: wo, uv: face.map(q), tint });
  c.forEach((p, k) => {
    const j = (k + 1) % c.length, n = c[j], o: P2 = [n[1] - p[1], p[0] - n[0]], l = Math.hypot(...o) || 1;
    out.push({ pts: [w.at(p[0], p[1], -0.02), w.at(n[0], n[1], -0.02), w.at(face[j][0], face[j][1], proud), w.at(face[k][0], face[k][1], proud)], out: [w.d[0] * (o[0] / l), w.d[1] * (o[0] / l), o[1] / l], tint: mix(tint, [0, 0, 0], 0.12) });
  });
  return out;
}

// ---- walls ----
export const inPoly = (pl: Pt[], p: Pt) => { let c = false; for (let i = 0, j = pl.length - 1; i < pl.length; j = i++) { const a = pl[i], b = pl[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };

/** What a volume's walls leave to be dressed: where its openings and its neighbours are. */
export type Site = { v: Volume; doc: Building; walls: Wall[]; holes: Placed[][]; top: (w: Wall, t: number) => number; /** the roof's underside over a point `out` metres off a wall */ under: (w: Wall, t: number, out: number) => number; free: (w: Wall, za: number, zb: number, pad?: number) => P2[] };

function siteOf(v: Volume, doc: Building, faces: Face[]): Site {
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), kinds = edgeKinds(v.poly, v.roof, leans(v, doc.volumes)), sloped = v.roof.kind !== 'flat';
  const walls = poly.map((a, i): Wall => {
    const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n: Pt = [d[1], -d[0]];
    return { i, a, d, n, len, gable: sloped && kinds[i] === 'gable', at: (t, z, out = 0) => [a[0] + d[0] * t + n[0] * out, a[1] + d[1] * t + n[1] * out, z] };
  });
  const own = placedOpenings(v, doc, faces), arches = archPlaced(v, doc), holes = walls.map((_, i) => [...(own[i] ?? []), ...(arches[i] ?? [])]);
  const roof = roofAt(v, doc.cell, doc.volumes, roofLift(v, doc)), others = doc.volumes.filter((o) => o !== v && o.of !== v.id && o.poly.length >= 3).map((o) => ({ o, poly: o.poly.map((q): Pt => [q[0] * doc.cell, q[1] * doc.cell]) }));
  const top = (w: Wall, t: number) => (w.gable ? Math.max(v.top, roof([w.a[0] + w.d[0] * t, w.a[1] + w.d[1] * t]) - 0.03) : v.top);
  const under = (w: Wall, t: number, o: number) => { const p = w.at(t, 0, o); return sloped ? roof([p[0], p[1]]) - v.roof.thick : Infinity; };
  // the stretches of a wall between two heights that show: beside its openings, and out of its neighbours
  const site: Site = { v, doc, walls, holes, top, under, free: (w, za, zb, pad = 0) => {
    let left: P2[] = [[0, w.len]];
    const cut = (x0: number, x1: number) => { left = left.flatMap(([a, b]): P2[] => (x1 <= a || x0 >= b ? [[a, b]] : ([[a, x0], [x1, b]] as P2[]).filter(([p, q]) => q - p > 0.04))); };
    for (const h of site.holes[w.i]) { const at = widthAt(h, za, zb); if (at) cut(at[0] - pad, at[1] + pad); }
    const step = 0.1, n = Math.ceil(w.len / step), near = others.filter(({ o }) => solidFrom(o) < zb - 0.02 && o.top > za + 0.02);
    if (near.length) for (let k = 0; k < n; k++) { const t = ((k + 0.5) * w.len) / n, p = w.at(t, za, 0.05); if (near.some(({ o, poly: pl }) => solidFrom(o) <= za + 0.05 && o.top >= zb - 0.05 && inPoly(pl, [p[0], p[1]]))) cut((k * w.len) / n, ((k + 1) * w.len) / n); }
    return left;
  } };
  return site;
}

/** Rough stone on a wall from z0 to z1 (or up to the roof): rows that run level round the house, each stone its own length. */
function masonry(s: Site, w: Wall, st: Stones, z0: number, z1: number, seed: string, bevel = st.worn ?? 0.035): Face[] {
  const out: Face[] = [], rnd = dice(`${seed}/${w.i}`), rows = dice(`${seed}/rows`), uneven = Math.min(2.5, st.uneven ?? 1), n = Math.max(1, Math.round((z1 - z0) / st.size[1])), cuts = [z0];
  for (let k = 1; k < n; k++) cuts.push(z0 + ((z1 - z0) * k) / n + (rows() - 0.5) * st.size[1] * 0.3 * uneven);
  cuts.push(z1);
  for (let k = 0; k < n; k++) {
    const za = cuts[k], zb = cuts[k + 1];
    for (const [a, b] of s.free(w, za + 0.01, zb - 0.01)) {
      let t = a;
      while (t < b - 0.02) {
        let q = t + st.size[0] * (0.5 + rnd() * rnd() * 1.6);
        if (b - q < st.size[0] * 0.45) q = b;
        // a stone at the wall's end turns the corner; every other one in the rows reaches past it
        const proud = st.proud * (0.6 + rnd() * 0.7); let e0 = t < 0.01 ? -proud * 0.9 : t + 0.012, e1 = q > w.len - 0.01 ? w.len + proud * 0.9 : q - 0.012; const lie = () => (rnd() - 0.5) * st.size[1] * 0.2 * uneven;
        const up = (x: number) => Math.min(zb - 0.012, s.top(w, Math.max(0, Math.min(w.len, x))) - 0.13), foot = za + (k ? 0.012 : -0.1);
        // (up in a gable its low end stops where the roof comes down to the row)
        if (w.gable) { while (e0 < e1 && up(e0) < foot + 0.1) e0 += 0.04; while (e1 > e0 && up(e1) < foot + 0.1) e1 -= 0.04; }
        const u0 = up(e0), u1 = up(e1);
        if (e1 - e0 > 0.05 && Math.max(u0, u1) - foot > 0.09) out.push(...stone(w, [[e0, foot + (k ? lie() : 0)], [e1, foot + (k ? lie() : 0)], [e1, Math.max(foot + 0.05, u1 + lie())], [e0, Math.max(foot + 0.05, u0 + lie())]], proud, bevel, shade(st.tints, 'rough', rnd), rnd));
        t = q;
      }
    }
  }
  return out;
}
/** Upright boards on a wall from z0 up to z1 (or the roof). */
function boards(s: Site, w: Wall, size: number, tints: Tints, z0: number, z1: number, proud: number, seed: string): Face[] {
  const out: Face[] = [], rnd = dice(`${seed}/${w.i}`), wo: V3 = [w.n[0], w.n[1], 0], n = Math.max(1, Math.round(w.len / size));
  for (let k = 0; k < n; k++) {
    const t0 = (w.len * k) / n, t1 = (w.len * (k + 1)) / n, mid = (t0 + t1) / 2, tint = shade(tints, 'wood', rnd), p = proud * (0.75 + rnd() * 0.5), u0 = rnd() * 9, v0 = rnd() * 9;
    const a = Math.min(z1, s.top(w, t0)), b = Math.min(z1, s.top(w, t1)), peak = Math.min(z1, s.top(w, mid));
    if (Math.max(a, b, peak) - z0 < 0.05) continue;
    // the heights it runs between, broken by the openings in its way
    let runs: P2[] = [[z0 - rnd() * 0.05, Infinity]];
    for (const h of s.holes[w.i]) { const at = widthAt(h, -1e3, 1e3); if (at && at[0] < t1 - 0.02 && at[1] > t0 + 0.02) { const lo = Math.min(...h.shape.map((q) => q[1])), hi = Math.max(...h.shape.map((q) => q[1])); runs = runs.flatMap(([x, y]): P2[] => (hi <= x || lo >= y ? [[x, y]] : ([[x, lo], [hi, y]] as P2[]).filter(([c, d]) => d - c > 0.03))); } }
    for (const [lo, hi] of runs) {
      if (!s.free(w, Math.max(lo, z0) + 0.02, Math.max(lo, z0) + 0.1).some(([x, y]) => x < mid && y > mid)) continue;
      const g = 0.01, ha = Math.min(hi, a), hb = Math.min(hi, b), hm = Math.min(hi, peak), line: P2[] = [[t0 + g, lo], [t1 - g, lo], ...(hb > lo ? [[t1 - g, hb] as P2] : []), ...(hm > Math.max(ha, hb) + 0.01 ? [[mid, hm] as P2] : []), ...(ha > lo ? [[t0 + g, ha] as P2] : [])];
      if (line.length < 3 || hm - lo < 0.04) continue;
      out.push({ pts: line.map((q) => w.at(q[0], q[1], p)), out: wo, uv: line.map((q) => [q[1] + u0, q[0] + v0]), tint });
      for (const [t, z, sg] of [[t0 + g, ha, -1], [t1 - g, hb, 1]] as const) if (z > lo) out.push({ pts: [w.at(t, lo), w.at(t, lo, p), w.at(t, z, p), w.at(t, z)], out: [w.d[0] * sg, w.d[1] * sg, 0], tint: mix(tint, [0, 0, 0], 0.45) });
      out.push({ pts: [w.at(t0 + g, lo), w.at(t1 - g, lo), w.at(t1 - g, lo, p), w.at(t0 + g, lo, p)], out: [0, 0, -1], tint });
    }
  }
  return out;
}
/** Leaves cut from thick boards, fanned out from the gable's beam and thinner toward the sides, from a round boss. */
function carving(s: Site, w: Wall, by: number, tint: V3, rnd: Rnd): Face[] {
  const mid = w.len / 2, z0 = s.v.top - 0.05, tall = Math.min(1.5, (s.top(w, mid) - s.v.top) * 0.62), out: Face[] = [], wo: V3 = [w.n[0], w.n[1], 0], dark = mix(tint, [0, 0, 0], 0.45);
  if (tall < 0.5 || s.holes[w.i].some((h) => h.shape.some((p) => p[1] > s.v.top))) return out;
  for (const [turn, f] of [[0, 1], [0.55, 0.86], [-0.55, 0.86], [1.05, 0.72], [-1.05, 0.72]]) {
    const L = tall * f, at = (u: number, x: number, o: number) => w.at(mid + Math.sin(turn) * u + Math.cos(turn) * x, z0 + Math.cos(turn) * u - Math.sin(turn) * x, by + o), wide = L * 0.17, line: P2[] = [[0.05, 0.25], [0.35, 0.8], [0.62, 1], [0.85, 0.55], [1, 0]];
    for (const sg of [-1, 1]) for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = [line[k], line[k + 1]], edge = (p: P2, o: number) => at(p[0] * L, p[1] * wide * sg, o);
      out.push({ pts: [at(a[0] * L, 0, 0.12), at(b[0] * L, 0, k === 3 ? 0.06 : 0.12), edge(b, 0.06), edge(a, 0.06)], out: add(wo, [[w.d[0], w.d[1], 0], 0.4 * sg]), tint }, { pts: [edge(a, 0.06), edge(b, 0.06), edge(b, -0.05), edge(a, -0.05)], out: [w.d[0] * sg * Math.cos(turn), w.d[1] * sg * Math.cos(turn), -Math.sin(turn) * sg], tint: dark });
    }
  }
  const p = w.at(mid, z0 + 0.03, by - 0.05), q = w.at(mid, z0 + 0.03, by + 0.17);
  out.push(...log(p, q, 0.13, tint, tint, rnd));
  return out;
}
/** Whole logs up a wall. Two walls that meet lie half a log apart, so their ends cross at the corner. */
function logs(s: Site, w: Wall, l: Extract<Look['walls'], { kind: 'logs' }>, z0: number, z1: number, casing: number, seed: string): Face[] {
  const out: Face[] = [], rnd = dice(`${seed}/${w.i}`), n = Math.max(1, Math.round((z1 - z0) / l.size)), size = (z1 - z0) / n, r = size * 0.54, half = w.i % 2 ? size / 2 : 0;
  for (let k = half ? -1 : 0; k < n; k++) {
    const z = z0 + size * (k + 0.5) + half;
    if (z + r > z1 + 0.06 || (!w.gable && z + r * 0.4 > s.under(w, w.len / 2, 0.05 + r))) continue;
    for (let [a, b] of s.free(w, z - r * 0.8, z + r * 0.8, casing * 0.5)) {
      // (up in a gable a log ends at the roof)
      if (w.gable) { while (a < b && s.top(w, a) < z + r * 0.7) a += 0.05; while (b > a && s.top(w, b) < z + r * 0.7) b -= 0.05; if (b - a < 0.2) continue; }
      const run = (at: boolean) => { const x = l.cross * (0.75 + rnd() * 0.5); return !at ? 0 : z + r < s.under(w, -x, 0) ? x : 0.03; }, rr = r * (0.94 + rnd() * 0.1), lie = () => (rnd() - 0.5) * 0.03;
      out.push(...log(w.at(a - run(a < 0.01), z + lie(), 0.05), w.at(b + run(b > w.len - 0.01), z + lie(), 0.05), rr, shade(l.tints, 'wood', rnd, 0.2), shade(l.ends, 'wood', rnd, 0.12), rnd));
    }
  }
  return out;
}
/** A frame of beams: a sill, a plate, a rail to each storey's middle, posts between them, braces in the end bays, and a gable's struts. */
function frame(s: Site, w: Wall, l: Extract<Look['walls'], { kind: 'frame' }>, z0: number, casing: number, seed: string): Face[] {
  const out: Face[] = [], rnd = dice(`${seed}/${w.i}`), v = s.v, b = l.size, p = 0.07, wo: V3 = [w.n[0], w.n[1], 0], tint = () => shade(l.tints, 'wood', rnd);
  const piece = (t0: number, a: number, t1: number, c: number, wide = b, by = p) => out.push(...beam(w.at(t0, a, by - 0.09), w.at(t1, c, by - 0.09), wide * (0.92 + rnd() * 0.16), 0.18, wo, tint(), rnd));
  const rail = (z: number, wide = b) => { for (const [x, y] of s.free(w, z - wide / 2, z + wide / 2, casing * 0.6)) piece(x < 0.01 ? -p : x, z + (rnd() - 0.5) * 0.03, y > w.len - 0.01 ? w.len + p : y, z + (rnd() - 0.5) * 0.03, wide, p + 0.02); };
  const h = v.top - z0, storeys = Math.max(1, Math.round(h / 2.7)), levels = [z0 + b / 2, ...Array.from({ length: storeys - 1 }, (_, k) => z0 + (h * (k + 1)) / storeys), v.top - b / 2 - 0.1 * Math.max(1, v.roof.kind === 'flat' ? 1 : Math.tan((v.roof.pitch * Math.PI) / 180))];
  for (const z of levels) rail(z, b * 1.1);
  const n = Math.max(1, Math.round(w.len / l.every)), posts = Array.from({ length: n + 1 }, (_, k) => (k === 0 ? b * 0.42 : k === n ? w.len - b * 0.42 : (w.len * k) / n + (rnd() - 0.5) * 0.2));
  for (let j = 0; j + 1 < levels.length; j++) {
    const lo = levels[j] + b / 2, hi = levels[j + 1] - b / 2, clear = (t: number, a: number, c: number) => s.free(w, a + 0.01, c - 0.01, casing * 0.8).some(([x, y]) => x <= t - b * 0.4 && y >= t + b * 0.4);
    posts.forEach((t, k) => {
      const end = k === 0 || k === n;
      if (end ? s.free(w, lo, hi).some(([x, y]) => x < t && y > t) : clear(t, lo, hi)) piece(t, lo - 0.03, t + (rnd() - 0.5) * 0.04, hi + 0.03, end ? b * 1.15 : b, end ? p + 0.03 : p);
      // the bay beside it: a brace in the end ones, a middle rail in a tall one
      if (k === n) return;
      const x0 = t + b / 2, x1 = posts[k + 1] - b / 2, open = s.free(w, lo, hi, casing).some(([x, y]) => x <= x0 && y >= x1);
      if (open && l.braces && (k === 0 || k === n - 1)) { if (k === 0) piece(x0, hi, x1, lo, b * 0.8, p - 0.02); else piece(x0, lo, x1, hi, b * 0.8, p - 0.02); } else if (open && hi - lo > 1.6) piece(x0, (lo + hi) / 2, x1, (lo + hi) / 2, b * 0.8, p - 0.01);
    });
  }
  if (w.gable) {
    const mid = w.len / 2, peak = s.top(w, mid), rise = peak - v.top;
    if (rise > 0.6) {
      const z = v.top + rise * 0.45, reach = (z2: number) => { let t = mid; while (t > 0 && s.top(w, t) > z2) t -= 0.05; return mid - t; }, k = reach(z + b * 0.75);
      piece(mid - k, z, mid + k, z); piece(mid, v.top, mid, peak - 0.12);
      for (const sg of [-1, 1]) piece(mid + sg * k * 0.95, v.top, mid + sg * k * 0.5, z, b * 0.85, p - 0.01);
    }
  }
  return out;
}

// ---- a roof on posts ----
/** The open front of a shed: posts on pad stones where the arcade has its piers, a plate along their heads, and braces between. `taken`: the corners other walls have stood a post at. */
function posts(s: Site, w: Wall, bays: Bay[], thick: number, look: Look, taken: Set<string>, seed: string): { wood: Face[]; rough: Face[] } {
  const wood: Face[] = [], rough: Face[] = [], rnd = dice(`${seed}/${w.i}`), v = s.v, round = look.walls.kind === 'logs', L = look.walls, tints = L.kind === 'stones' ? look.openings.tints : L.tints, wo: V3 = [w.n[0], w.n[1], 0], tint = () => shade(tints, 'wood', rnd, 0.14), size = Math.min(0.32, thick + 0.04), into = -thick / 2, z1 = v.top - 0.05, pads = look.foot ?? look.chimney;
  const ends = bays.map((b) => b.t0).sort((a, b) => a - b), piers = [thick / 2, ...ends.slice(1).map((t, k) => (t + bays[k].t1) / 2), w.len - thick / 2];
  const timber = (t0: number, a: number, t1: number, b: number, wide: number) => { const p = w.at(t0, a, into), q = w.at(t1, b, into), c = tint(); wood.push(...(round ? log(p, q, wide / 2, c, L.kind === 'logs' ? shade(L.ends, 'wood', rnd, 0.12) : c, rnd) : beam(p, q, wide, wide, wo, c, rnd))); };
  const over = w.gable ? 0 : round ? 0.22 : 0.08;   // (on past the corners under the eaves, not under a gable, whose roof falls away there)
  timber(-over, z1 - size / 2, w.len + over, z1 - size / 2, size);
  piers.forEach((t, k) => {
    const at = w.at(t, 0, into), id = `${at[0].toFixed(2)},${at[1].toFixed(2)}`, brace = Math.min(0.75, (z1 - v.base) * 0.28);
    if (!taken.has(id)) {
      taken.add(id); timber(t, v.base + 0.16, t, z1 - size * 0.8, size);
      const r0 = size * 0.82, c = shade(pads.tints, 'rough', rnd), low = 0.2, ring = (z: number, by: number): V3[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => w.at(t + a * r0 * by, v.base + z, into + b * r0 * by)), a = ring(-0.05, 1.08), b = ring(low, 0.92);
      rough.push({ pts: b, out: [0, 0, 1], tint: c });
      a.forEach((p, j) => { const n = (j + 1) % 4, m = mix(p, a[n], 0.5); rough.push({ pts: [p, a[n], b[n], b[j]], out: unit([m[0] - at[0], m[1] - at[1], 0]), tint: mix(c, [0, 0, 0], 0.12) }); });
    }
    for (const sg of [-1, 1]) if (k + sg >= 0 && k + sg < piers.length) timber(t + sg * size * 0.3, z1 - size - brace, t + sg * (brace + size * 0.3), z1 - size * 0.8, size * 0.62);
  });
  return { wood, rough };
}

// ---- openings ----
/** The boards, shutters, doorstep and door leaf round one opening, `wall` metres being how far the wall's own dressing stands out. */
function surround(s: Site, w: Wall, h: Placed, look: Look, wall: number, rnd: Rnd): { wood: Face[]; rough: Face[] } {
  const o = look.openings, wood: Face[] = [], rough: Face[] = [], [x0, z0] = h.shape[0], x1 = h.shape[1][0], z1 = Math.max(...h.shape.map((p) => p[1])), wo: V3 = [w.n[0], w.n[1], 0], c = o.casing, p = wall + 0.05, door = h.o.kind !== 'window', tint = () => shade(o.tints, 'wood', rnd, 0.12);
  // (under a low roof the head comes down over the opening's top rather than through the roof; the posts lap the opening's edge)
  const head = Math.min(z1 + c * 0.6, s.under(w, (x0 + x1) / 2, p + 0.1) - c * 0.7), lap = 0.03, deep = p + (h.o.depth ?? 0.12), bar = (t0: number, a: number, t1: number, b: number, wide: number, by = 0) => wood.push(...beam(w.at(t0, a, by + p - deep / 2), w.at(t1, b, by + p - deep / 2), wide, deep, wo, tint(), rnd));
  bar(x0 - c / 2 + lap, z0 - (door ? 0 : 0.02), x0 - c / 2 + lap, head, c); bar(x1 + c / 2 - lap, z0 - (door ? 0 : 0.02), x1 + c / 2 - lap, head, c);
  bar(x0 - c * 1.5, head, x1 + c * 1.5, head + (rnd() - 0.5) * 0.03, c * 1.3, 0.03);
  if (!door) bar(x0 - c * 1.3, z0 - c * 0.4, x1 + c * 1.3, z0 - c * 0.4 + lap, c * 0.8, 0.06);
  if (h.o.kind === 'door') {
    // a leaf of upright planks on two iron straps, set back in the frame
    const n = Math.max(2, Math.round((x1 - x0) / 0.24)), back = -h.o.depth + 0.06;
    for (let k = 0; k < n; k++) { const t = x0 + ((x1 - x0) * (k + 0.5)) / n; wood.push(...beam(w.at(t, z0 + 0.05, back - 0.03), w.at(t, z1, back - 0.03), (x1 - x0) / n - 0.015, 0.08 + rnd() * 0.02, wo, shade(o.door, 'wood', rnd), rnd)); }
    const iron = colour('#2b2a2c', 'wood');
    for (const f of [0.22, 0.78]) wood.push(...beam(w.at(x0 + 0.03, z0 + (z1 - z0) * f, back + 0.02), w.at(x0 + (x1 - x0) * 0.8, z0 + (z1 - z0) * f, back + 0.02), 0.08, 0.05, wo, iron, rnd));
    wood.push(...beam(w.at(x1 - 0.18, z0 + (z1 - z0) * 0.44, back + 0.05), w.at(x1 - 0.18, z0 + (z1 - z0) * 0.54, back + 0.05), 0.05, 0.06, wo, iron, rnd));
    if (h.o.sill <= 0.6 && s.v.base < 0.05) {
      const step = shade(look.foot?.tints ?? look.chimney.tints, 'rough', rnd), box = (a: number, b: number, t: number, out: number) => { rough.push({ pts: [w.at(a, z0 + t, -0.1), w.at(b, z0 + t, -0.1), w.at(b - 0.04, z0 + t, out), w.at(a + 0.05, z0 + t, out)], out: [0, 0, 1], tint: step }, { pts: [w.at(a + 0.05, z0 + t, out), w.at(b - 0.04, z0 + t, out), w.at(b, -0.05, out + 0.03), w.at(a, -0.05, out + 0.03)], out: wo, tint: step }); for (const [x, k, sg] of [[a, 0.05, -1], [b, -0.04, 1]]) rough.push({ pts: [w.at(x, -0.05, -0.1), w.at(x, -0.05, out + 0.03), w.at(x + k, z0 + t, out), w.at(x, z0 + t, -0.1)], out: [w.d[0] * sg, w.d[1] * sg, 0], tint: step }); };
      // one stone at a door on the ground, and a step more for each foot it is raised
      const steps = Math.round(h.o.sill / 0.2);
      for (let k = 0; k <= steps; k++) box(x0 - c * 1.4 - k * 0.1, x1 + c * 1.4 + k * 0.1, steps ? -0.2 * k : 0.13, p + 0.42 + k * 0.3);
    }
  } else if (h.o.kind === 'window' && o.shutters !== 'none') {
    const mode = o.shutters === 'mixed' ? (rnd() < 0.55 ? 'shut' : 'open') : o.shutters, half = (x1 - x0) / 2, tints = o.shutterTints ?? o.tints, clear = (a: number, b: number) => s.free(w, z0, z1).some(([x, y]) => x <= a && y >= b);
    for (const sg of [-1, 1]) {
      const a = mode === 'shut' ? (sg < 0 ? x0 : x0 + half) : sg < 0 ? x0 - c - half : x1 + c, b = a + half;
      if (mode === 'open' && !clear(Math.max(0, a), Math.min(w.len, b)) || a < 0 || b > w.len) continue;
      const by = mode === 'shut' ? p + 0.02 : p - 0.01, zt = Math.min(z1, head), m = Math.max(2, Math.round(half / 0.2));
      for (let k = 0; k < m; k++) { const t = a + (half * (k + 0.5)) / m; wood.push(...beam(w.at(t, z0, by), w.at(t, zt, by), half / m - 0.012, 0.05, wo, shade(tints, 'wood', rnd), rnd)); }
      for (const f of [0.2, 0.8]) wood.push(...beam(w.at(a + 0.02, z0 + (zt - z0) * f, by + 0.04), w.at(b - 0.02, z0 + (zt - z0) * f, by + 0.04), 0.09, 0.04, wo, tint(), rnd));
    }
  }
  return { wood, rough };
}
/** A lit pane: amber, brighter toward its middle. */
function glow(f: Face): Face[] {
  const c = f.pts.reduce((s, p) => add(s, [p, 1 / f.pts.length]), [0, 0, 0] as V3), rim = colour('#c9772c', 'pane'), mid = colour('#ffd98a', 'pane');
  return f.pts.map((p, i) => ({ pts: [p, f.pts[(i + 1) % f.pts.length], c], out: f.out, tint: [rim, rim, mid] }));
}
/** A round window set on the wall: a ring of wood, a cross, and its pane; lower than the file has it where a low roof would cut it. */
function roundel(s: Site, w: Wall, h: Placed, look: Look, wall: number, lit: boolean, rnd: Rnd): { wood: Face[]; pane: Face[] } {
  const xs = h.shape.map((p) => p[0]), zs = h.shape.map((p) => p[1]), t = (Math.min(...xs) + Math.max(...xs)) / 2, mid = (Math.min(...zs) + Math.max(...zs)) / 2, r = Math.min(Math.max(...xs) - t, Math.max(...zs) - mid), c = look.openings.casing, z = Math.min(mid, s.under(w, t, wall + 0.1) - r - c - 0.03), N = 14, wo: V3 = [w.n[0], w.n[1], 0], wood: Face[] = [], p = wall + 0.08;
  const at = (k: number, rr: number, out: number) => { const a = (2 * Math.PI * k) / N; return w.at(t + rr * Math.cos(a), z + rr * Math.sin(a), out); }, dir = (k: number, sg: number): V3 => { const a = (2 * Math.PI * k) / N; return [w.d[0] * Math.cos(a) * sg, w.d[1] * Math.cos(a) * sg, Math.sin(a) * sg]; };
  for (let k = 0; k < N; k++) {
    const tint = shade(look.openings.tints, 'wood', rnd, 0.1), u = rnd() * 9;
    wood.push({ pts: [at(k, r, p), at(k + 1, r, p), at(k + 1, r + c, p), at(k, r + c, p)], out: wo, uv: [[u, 0], [u + 0.3, 0], [u + 0.3, c], [u, c]], tint }, { pts: [at(k, r + c, p), at(k + 1, r + c, p), at(k + 1, r + c, 0), at(k, r + c, 0)], out: dir(k + 0.5, 1), tint }, { pts: [at(k, r, p), at(k + 1, r, p), at(k + 1, r, p - 0.06), at(k, r, p - 0.06)], out: dir(k + 0.5, -1), tint });
  }
  const tint = shade(look.openings.tints, 'wood', rnd, 0.1);
  wood.push(...beam(w.at(t - r, z, p - 0.03), w.at(t + r, z, p - 0.03), 0.06, 0.05, wo, tint, rnd), ...beam(w.at(t, z - r, p - 0.03), w.at(t, z + r, p - 0.03), 0.06, 0.05, wo, tint, rnd));
  const pane: Face = { pts: Array.from({ length: N }, (_, k) => at(k, r, p - 0.05)), out: wo };
  if (!lit) return { wood: [...wood, { ...pane, tint: colour('#17161a', 'wood') }], pane: [] };
  return { wood, pane: glow(pane) };
}

// ---- roofs ----
/** The part of a polygon where f <= 0. */
export function clip(poly: P2[], f: (p: P2) => number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= 1e-9) out.push(a);
    if ((fa < -1e-9 && fb > 1e-9) || (fa > 1e-9 && fb < -1e-9)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
/** Lowers a roof's points toward the middle of its ridge, more the higher they are: an old roof's sag, `share` of its length up to about a foot. Nothing moves at the walls. */
function sagOf(v: Volume, doc: Building, share: number): (p: V3) => V3 {
  const ridge = roofLines(v, doc).filter((l) => l.kind === 'ridge').sort((x, y) => Math.hypot(y.b[0] - y.a[0], y.b[1] - y.a[1]) - Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]))[0];
  if (!ridge || share <= 0) return (p) => p;
  const len = Math.hypot(ridge.b[0] - ridge.a[0], ridge.b[1] - ridge.a[1]) || 1, u: Pt = [(ridge.b[0] - ridge.a[0]) / len, (ridge.b[1] - ridge.a[1]) / len], on = (p: Pt) => (p[0] - ridge.a[0]) * u[0] + (p[1] - ridge.a[1]) * u[1];
  const ts = v.poly.map((p) => on([p[0] * doc.cell, p[1] * doc.cell])), t0 = Math.min(...ts), t1 = Math.max(...ts), rise = Math.max(0.1, ridge.a[2] - v.top), drop = Math.min(share * (t1 - t0), rise * 0.22, 0.35);
  return (p) => { const t = Math.max(0, Math.min(1, (on([p[0], p[1]]) - t0) / (t1 - t0))), h = Math.max(0, Math.min(1, (p[2] - v.top) / rise)); return [p[0], p[1], p[2] - drop * Math.sin(Math.PI * t) * h]; };
}
/** A slope in its own plane: a level axis along it, one up it, and its outline there. */
export type Slope = { o: V3; h: V3; s: V3; n: V3; poly: P2[] };
export function slopeOf(f: Face): Slope {
  let n: V3 = [0, 0, 0];
  f.pts.forEach((a, i) => { const b = f.pts[(i + 1) % f.pts.length]; n = add(n, [crs(a, b), 1]); });
  n = unit(n); if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
  const h = unit(Math.hypot(n[0], n[1]) < 1e-6 ? [1, 0, 0] : [-n[1], n[0], 0]), s = crs(n, h), o = f.pts.reduce((l, p) => (p[2] < l[2] ? p : l));
  return { o, h, s, n, poly: f.pts.map((p): P2 => [dot(sub(p, o), h), dot(sub(p, o), s)]) };
}
export const onSlope = (l: Slope, a: number, b: number, up = 0) => add(l.o, [l.h, a], [l.s, b], [l.n, up]);
export const around = (poly: P2[]) => { const a = poly.map((p) => p[0]), b = poly.map((p) => p[1]); return { a0: Math.min(...a), a1: Math.max(...a), b0: Math.min(...b), b1: Math.max(...b) }; };

/** Split shingles, or slabs of stone, laid in rows from the eave up, each lapping the row below it. */
function shingles(l: Slope, r: Look['roof'], sunk: (p: V3) => V3, seed: string): { laid: Face[]; moss: Face[] } {
  // the lowest rows hang down over the eave
  const sag = (p: V3): V3 => { const q = sunk(p), up = dot(sub(p, l.o), l.s), k = Math.max(0, 1 - up / 1.1); return [q[0], q[1], q[2] - (r.droop ?? 0) * k * k]; };
  const mat = r.cover === 'slabs' ? 'rough' : 'wood', laid: Face[] = [], moss: Face[] = [], rnd = dice(seed), { a0, a1, b0, b1 } = around(l.poly), rows = Math.max(1, Math.ceil((b1 - b0) / r.row)), row = (b1 - b0) / rows;
  const poly = l.poly.reduce((s, p, i) => { const q = l.poly[(i + 1) % l.poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...l.poly].reverse() : l.poly;
  for (let k = 0; k < rows; k++) {
    let a = a0 - rnd() * r.width[1];
    while (a < a1) {
      const w = r.width[0] + rnd() * (r.width[1] - r.width[0]), lo = b0 + k * row + (k ? (rnd() - 0.5) * row * 0.32 : -rnd() * 0.16), hi = b0 + (k + 1) * row + row * 0.35, skew = (rnd() - 0.5) * 0.06, t = r.deep * (0.75 + rnd() * 0.5);
      const c = Math.min(w * 0.3, row * 0.3) * (0.6 + rnd() * 0.7);
      // (its lower corners worn round)
      let q: P2[] = [[a + 0.008, lo + skew + c * 0.75], [a + c * 0.35, lo + skew + c * 0.2], [a + c, lo + skew], [a + w - c, lo - skew], [a + w - c * 0.35, lo - skew + c * 0.2], [a + w - 0.008, lo - skew + c * 0.75], [a + w - 0.008, hi], [a + 0.008, hi]];
      a += w;
      poly.forEach((p, i) => { const n = poly[(i + 1) % poly.length], e: P2 = [n[0] - p[0], n[1] - p[1]], len = Math.hypot(...e) || 1; if (Math.abs(e[1]) < 1e-6 && Math.abs(p[1] - b0) < 1e-6) return; q = clip(q, (x) => -((e[0] * (x[1] - p[1]) - e[1] * (x[0] - p[0])) / len)); });
      if (q.length < 3) continue;
      // thick at its lower edge, lying down on the row below at its upper one
      const up = (b: number) => 0.015 + t * Math.max(0, 1 - (b - lo) / (hi - lo)) + r.deep * 0.55, tint = shade(r.tints, mat, rnd, 0.14);
      const top = q.map((p) => sag(onSlope(l, p[0], p[1], up(p[1])))), u0 = rnd() * 9, v0 = rnd() * 9, dark = mix(tint, [0, 0, 0], mat === 'rough' ? 0.2 : 0.4);
      laid.push({ pts: top, out: l.n, uv: q.map((p) => [p[1] + u0, p[0] + v0]), tint });
      q.forEach((p, i) => { const j = (i + 1) % q.length, e: P2 = [q[j][0] - p[0], q[j][1] - p[1]]; if (e[0] < 0.01 && Math.abs(e[1]) < Math.abs(e[0])) return; laid.push({ pts: [top[i], top[j], sag(onSlope(l, q[j][0], q[j][1], -0.02)), sag(onSlope(l, p[0], p[1], -0.02))], out: add([0, 0, 0], [l.h, e[1]], [l.s, -e[0]]), tint: dark }); });
    }
  }
  if (r.moss) moss.push(...cushions(l, poly, r.moss, r.deep, sag, dice(`${seed}/moss`)));
  return { laid, moss };
}
/** Moss on shingles: flat cushions grown together in patches over the shingles' joints, most of them low down and on the side away from the game's sun (+x on an unturned house). */
function cushions(l: Slope, poly: P2[], m: NonNullable<Look['roof']['moss']>, deep: number, sag: (p: V3) => V3, rnd: Rnd): Face[] {
  const out: Face[] = [], { a0, a1, b0, b1 } = around(poly), own = Math.floor(rnd() * 99), step = 0.27, N = 9;
  const inside = (a: number, b: number, r: number) => poly.every((p, i) => { const n = poly[(i + 1) % poly.length], e: P2 = [n[0] - p[0], n[1] - p[1]]; return (e[0] * (b - p[1]) - e[1] * (a - p[0])) / (Math.hypot(...e) || 1) > r; });
  for (let b = b0; b < b1; b += step) for (let a = a0; a < a1; a += step) {
    const x = a + (rnd() - 0.5) * step, y = b + (rnd() - 0.5) * step, size = rnd(), spin = rnd() * 6, wide = 1 + rnd() * 0.5, tint = shade(m.tints, 'turf', rnd, 0.06), edge = Array.from({ length: N }, () => 0.85 + rnd() * 0.3);
    const grown = patches(x * 0.8, y * 0.9, own) * 0.75 + patches(x * 2.3, y * 2.1, own + 5) * 0.25 - ((y - b0) / (b1 - b0) - 0.35) * 0.3 + l.n[0] * 0.07 - (1 - m.share);
    if (grown < 0) continue;
    const r = 0.12 + Math.min(1, grown * 7) * 0.2 + size * 0.08;
    if (!inside(x, y, r * 0.75)) continue;
    const at = (k: number, f: number, up: number) => { const t = spin + (2 * Math.PI * k) / N; return sag(onSlope(l, x + Math.cos(t) * r * f * wide * edge[k % N], y + Math.sin(t) * r * f * edge[k % N], up)); };
    const lean = (k: number, f: number): V3 => { const t = spin + (2 * Math.PI * k) / N; return unit(add(l.n, [l.h, Math.cos(t) * f], [l.s, Math.sin(t) * f])); }, base = deep * 0.75, high = deep * 1.3 + 0.025 + size * 0.025, uv = (k: number, f: number): P2 => [x + Math.cos(k) * r * f, y + Math.sin(k) * r * f];
    out.push({ pts: Array.from({ length: N }, (_, k) => at(k, 0.55, high)), out: l.n, nor: Array.from({ length: N }, (_, k) => lean(k, 0.15)), uv: Array.from({ length: N }, (_, k) => uv(k, 0.55)), tint });
    for (let k = 0; k < N; k++) out.push({ pts: [at(k, 1, base), at(k + 1, 1, base), at(k + 1, 0.55, high), at(k, 0.55, high)], out: lean(k + 0.5, 0.8), nor: [lean(k, 0.5), lean(k + 1, 0.5), lean(k + 1, 0.15), lean(k, 0.15)], uv: [uv(k, 1), uv(k + 1, 1), uv(k + 1, 0.55), uv(k, 0.55)], tint });
  }
  return out;
}
/** A face cut into strips along its slope and sagged, so a long flat one bends with the roof. */
function bent(f: Face, along: V3, sag: (p: V3) => V3, tint: V3): Face[] {
  const t = f.pts.map((p) => dot(p, along)), t0 = Math.min(...t), t1 = Math.max(...t), n = Math.max(1, Math.ceil((t1 - t0) / 0.9)), out: Face[] = [];
  const cut = (pts: V3[], at: number, above: boolean) => { const r: V3[] = [], sg = above ? 1 : -1; pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], fa = (dot(a, along) - at) * sg, fb = (dot(b, along) - at) * sg; if (fa >= -1e-9) r.push(a); if ((fa > 1e-9 && fb < -1e-9) || (fa < -1e-9 && fb > 1e-9)) { const k = fa / (fa - fb); r.push(mix(a, b, k)); } }); return r; };
  for (let k = 0; k < n; k++) { let p = f.pts; if (k) p = cut(p, t0 + ((t1 - t0) * k) / n, true); if (k < n - 1) p = cut(p, t0 + ((t1 - t0) * (k + 1)) / n, false); if (p.length >= 3) out.push({ ...f, pts: p.map(sag), tint }); }
  return out;
}

/**
 * A deep soft roof over a four-cornered house, straw or turf: one skin over all its slopes, rounded over the ridge and
 * down over its edges. Straw lies in thick rows; turf is even, with blades hanging over its edge.
 */
function soft(v: Volume, doc: Building, r: Look['roof'], sag: (p: V3) => V3, seed: string, snow: Face[]): Face[] | null {
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]);
  if (poly.length !== 4) return null;
  const es = poly.map((a, i) => { const b = poly[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { a, b, d, out: [d[1], -d[0]] as Pt }; });
  if (es.some((e, i) => Math.abs(e.d[0] * es[(i + 1) % 4].d[0] + e.d[1] * es[(i + 1) % 4].d[1]) > 0.02)) return null;
  const lean = leans(v, doc.volumes), kinds = edgeKinds(v.poly, v.roof, lean), eaves = es.filter((_, i) => kinds[i] === 'eave'), straw = r.cover === 'thatch';
  if (!eaves.length) return null;
  const rim = offset(es, kinds.map((k, i) => (lean[i] ? 0.03 : k === 'eave' ? r.eave : r.verge))), tan = Math.tan((v.roof.pitch * Math.PI) / 180), rnd = dice(seed), own = Math.floor(rnd() * 99), lift = roofLift(v, doc);
  const inside = (e: (typeof es)[number], p: Pt) => -((p[0] - e.a[0]) * e.out[0] + (p[1] - e.a[1]) * e.out[1]), reach = kinds.map((k, i) => (lean[i] ? Infinity : k === 'eave' ? r.eave : r.verge));
  const R = r.deep * 1.15, K = straw ? 5 : 2.2;
  const plane = (p: Pt) => v.top + lift + tan * Math.min(...eaves.map((e) => inside(e, p)));
  // straw's rows end raggedly, and a thicker coat with a scalloped edge lies over the ridge
  const ragged = (p: Pt) => (patches(p[0] * 3.1, p[1] * 3.1, own + 3) - 0.5) * 0.18;
  const ridgeTo = (p: Pt) => { const d = eaves.map((e) => inside(e, p)).sort((x, y) => x - y); return d.length > 1 ? (d[1] - d[0]) / 2 : Infinity; };
  const along = (p: Pt) => (p[0] - eaves[0].a[0]) * eaves[0].d[0] + (p[1] - eaves[0].a[1]) * eaves[0].d[1];
  const capped = (p: Pt) => ridgeTo(p) < 0.42 + 0.12 * Math.abs(((along(p) / 0.8) % 1 + 1) % 1 * 2 - 1);
  // moss: 0 to 1, in patches, more toward the ridge; it stands up a little from the straw
  const mossy = (p: Pt) => { if (!r.moss) return 0; const g = patches(p[0] * 0.7, p[1] * 0.7, own + 7) * 0.8 + patches(p[0] * 2, p[1] * 2, own + 8) * 0.2 + 0.18 * Math.max(0, 1 - ridgeTo(p) / 1.6) - 0.1; return Math.max(0, Math.min(1, (g - (1 - r.moss.share * 0.9)) * 12)); };
  // the slopes run into one another over the ridge, and the skin rolls over at the rim
  const height = (p: Pt): number => {
    const zs = eaves.map((e) => tan * inside(e, p)), lo = Math.min(...zs), blend = lo - Math.log(zs.reduce((s, z) => s + Math.exp(-K * (z - lo)), 0)) / K;
    const edge = Math.min(...es.map((e, i) => (reach[i] === Infinity ? 1e3 : inside(e, p) + reach[i]))), k = Math.max(0, 1 - edge / R), roll = r.deep * 0.55 * (1 - Math.sqrt(Math.max(0, 1 - k * k)));
    let z = v.top + lift + blend + r.deep / Math.cos(Math.atan(tan)) - roll + (patches(p[0] * 0.8, p[1] * 0.8, own) - 0.5) * r.deep * 0.35;
    if (straw) { const run = (lo / tan + r.eave) / Math.cos(Math.atan(tan)), f = run / r.row + ragged(p); z -= (f - Math.floor(f)) * 0.24; z += (capped(p) ? 0.12 : 0) + 0.08 * mossy(p); }
    return z;
  };
  const e0 = [rim[1][0] - rim[0][0], rim[1][1] - rim[0][1]], e1 = [rim[3][0] - rim[0][0], rim[3][1] - rim[0][1]], l0 = Math.hypot(...e0), l1 = Math.hypot(...e1), at = (s: number, t: number): Pt => [rim[0][0] + e0[0] * s + e1[0] * t, rim[0][1] + e0[1] * s + e1[1] * t];
  // finer toward the rim, where it rolls over, and up the slope for straw's rows
  const cuts = (l: number, step: number): number[] => { const n = Math.max(4, Math.ceil(l / step)), c = Array.from({ length: n + 1 }, (_, k) => k / n); return [...new Set([...c, 0.03 / l, 0.09 / l, 0.2 / l, 1 - 0.03 / l, 1 - 0.09 / l, 1 - 0.2 / l])].filter((x) => x >= 0 && x <= 1).sort((x, y) => x - y); };
  const up0 = kinds[0] === 'gable', S = cuts(l0, straw ? (up0 ? 0.11 : 0.24) : 0.4), T = cuts(l1, straw ? (up0 ? 0.24 : 0.11) : 0.4), mat = straw ? 'wood' : 'turf';
  const skin = (p: Pt): V3 => sag([p[0], p[1], height(p)]), nor = (p: Pt): V3 => { const h = 0.04, dx = (skin([p[0] + h, p[1]])[2] - skin([p[0] - h, p[1]])[2]) / (2 * h), dy = (skin([p[0], p[1] + h])[2] - skin([p[0], p[1] - h])[2]) / (2 * h); return unit([-dx, -dy, 1]); };
  type Pn = { p: Pt; q: V3; n: V3; uv: P2; tint: V3 };
  const lay = (p: Pt): Pn => {
    const zs = eaves.map((e) => inside(e, p)), e = eaves[zs.indexOf(Math.min(...zs))], run = Math.min(...zs) / Math.cos(Math.atan(tan)), side = (p[0] - e.a[0]) * e.d[0] + (p[1] - e.a[1]) * e.d[1], m = r.moss;
    const k = patches(p[0] * 0.6, p[1] * 0.6, own + 1), f = k * (r.tints.length - 1), i = Math.min(r.tints.length - 1, Math.floor(f)), j = Math.min(r.tints.length - 1, i + 1);
    let tint = mix(colour(r.tints[i], mat), colour(r.tints[j], mat), f - i); tint = tint.map((x) => x * (0.86 + patches(side * 6, run * 0.8, own + 2) * 0.28)) as V3;
    // the shade under the row above, and under the ridge's coat
    if (straw) { const x = (run + r.eave / Math.cos(Math.atan(tan))) / r.row + ragged(p), f2 = x - Math.floor(x), by = capped(p) ? 1.1 : (0.46 + 0.58 * Math.min(1, (1 - f2) * 3.6)) * (1 + 0.1 * (1 - f2)); tint = tint.map((c) => c * by) as V3; }
    if (m) tint = mix(tint, colour(m.tints[own % m.tints.length], mat).map((c) => c * (0.8 + patches(p[0] * 4, p[1] * 4, own + 9) * 0.4)) as V3, 0.9 * mossy(p));
    return { p, q: skin(p), n: nor(p), uv: straw ? [run * 1.1, side * 6.5] : [p[0], p[1]], tint };
  };
  const made: Pn[][] = S.map((s) => T.map((t) => lay(at(s, t)))), toned = (p: Pt): V3 => lay(p).tint;
  const out: Face[] = [], quad = (c: Pn[], n: V3) => {
    // (each half its own flat triangle, since the skin bends)
    for (const t of [[0, 1, 2], [0, 2, 3]]) { const q = t.map((k) => c[k]); out.push({ pts: q.map((x) => x.q), out: n, nor: q.map((x) => x.n), uv: q.map((x) => x.uv), tint: q.map((x) => x.tint) }); }
  };
  for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j + 1 < T.length; j++) quad([made[i][j], made[i + 1][j], made[i + 1][j + 1], made[i][j + 1]], [0, 0, 1]);
  // its edge, from the roll down past the timber under it
  const rimRun = [made.map((c) => c[0]), made[made.length - 1], [...made].reverse().map((c) => c[T.length - 1]), [...made[0]].reverse()];
  rimRun.forEach((line, i) => {
    if (reach[i] === Infinity) return;
    const o: V3 = [es[i].out[0], es[i].out[1], 0], foot = line.map((c): Pn => { const z = sag([c.p[0], c.p[1], plane(c.p) - r.thick - 0.03])[2], q: V3 = [c.p[0] - o[0] * 0.05, c.p[1] - o[1] * 0.05, Math.min(z, c.q[2] - 0.05)]; return { ...c, q, n: unit(add(o, [[0, 0, 1], -0.35])), uv: straw ? [c.uv[0] - 0.4, c.uv[1]] : [c.uv[0] + (c.q[2] - q[2]) * o[0], c.uv[1] + (c.q[2] - q[2]) * o[1]], tint: mix(c.tint, [0, 0, 0], 0.35) }; });
    for (let k = 0; k + 1 < line.length; k++) quad([line[k], line[k + 1], foot[k + 1], foot[k]], o);
    // blades or straw ends over the edge, uneven
    const len = Math.hypot(line[line.length - 1].p[0] - line[0].p[0], line[line.length - 1].p[1] - line[0].p[1]), n = Math.round(len / (straw ? 0.055 : 0.06)), d = es[i].d, side: V3 = [d[0], d[1], 0];
    for (let k = 0; k < n; k++) {
      const s = rnd() * 0.999, a = line[0], b = line[line.length - 1], back = straw ? 0.04 : 0.08, p: Pt = [a.p[0] + (b.p[0] - a.p[0]) * s - o[0] * back, a.p[1] + (b.p[1] - a.p[1]) * s - o[1] * back], q = skin(p), w = straw ? 0.03 + rnd() * 0.04 : 0.05 + rnd() * 0.06, h = straw ? 0.3 + rnd() * 0.3 : 0.06 + rnd() * 0.2, tip = add(q, [o, straw ? 0.07 + rnd() * 0.05 : 0.16 + rnd() * 0.16], [[0, 0, 1], -h], [side, (rnd() - 0.5) * 0.15]), t = shade(r.tints, mat, rnd, 0.22), tint: V3 = straw ? toned(p).map((c) => c * (0.78 + rnd() * 0.3)) as V3 : [t[0] * 1.25, t[1] * 1.25, t[2] * 1.25], u: P2 = [rnd() * 6, rnd() * 6];
      out.push({ pts: [add(q, [side, -w]), add(q, [side, w]), tip], out: add(o, [[0, 0, 1], 0.6]), nor: [[0, 0, 1], [0, 0, 1], unit(add(o, [[0, 0, 1], 1.2]))], uv: [u, [u[0], u[1] + 0.1], [u[0] + 0.3, u[1]]], tint });
    }
  });
  // each row's lower edge: bundles of straw hanging over the row below
  if (straw) for (const e of eaves) {
    const cos = Math.cos(Math.atan(tan)), i = es.indexOf(e), down: V3 = [e.out[0] * cos, e.out[1] * cos, -Math.sin(Math.atan(tan))], side: V3 = [e.d[0], e.d[1], 0], long = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) + 2 * Math.max(r.verge, r.eave);
    const on = (t: number, run: number): Pt => { const d = run * cos - reach[i]; return [e.a[0] + e.d[0] * t - e.out[0] * d, e.a[1] + e.d[1] * t - e.out[1] * d]; };
    const mine = (p: Pt) => es.every((x, j) => inside(x, p) > 0.1 - (reach[j] === Infinity ? 0 : reach[j])) && Math.min(...eaves.map((x) => inside(x, p))) === inside(e, p) && ridgeTo(p) > 0.75;
    if (reach[i] !== Infinity) for (let row = 1; row < 20; row++) for (let t = -Math.max(r.verge, r.eave); t < long; t += 0.04 + rnd() * 0.05) {
      const w = 0.045 + rnd() * 0.05, h = 0.16 + rnd() * 0.24, edge = row * r.row - ragged(on(t, row * r.row)) * r.row, p = on(t, edge + 0.1);
      if (!mine(p)) continue;
      // (in the straw's own colour where it leaves the row, so only its hanging end shows)
      const q = add(skin(p), [[0, 0, 1], 0.004]), tip = add(q, [down, h], [side, (rnd() - 0.5) * 0.12], [[0, 0, 1], 0.03]), n = nor(on(t, edge + 0.3)), c = toned(p), end = c.map((x) => x * (0.8 + rnd() * 0.3)) as V3, u: P2 = [rnd() * 6, rnd() * 6];
      out.push({ pts: [add(q, [side, -w]), tip, add(q, [side, w])], out: n, nor: [n, n, n], uv: [u, [u[0] + 0.3, u[1]], [u[0], u[1] + 0.2]], tint: [c, end, c] });
    }
  }
  if (!straw) out.push(...grass(() => at(0.02 + rnd() * 0.96, 0.02 + rnd() * 0.96), skin, l0 * l1, r.tints, rnd));
  // snow in patches on it, a skin that dives under the turf where none lies (snowcap.ts), short of the edge the grass hangs over
  if (r.snow) {
    const s = r.snow, n = Math.ceil(l0 / 0.22), m = Math.ceil(l1 / 0.22), tints = s.tints.map((t) => colour(t, 'snow'));
    const lies = (p: Pt) => Math.min((s.share + 0.12 * Math.max(0, 1 - ridgeTo(p) / 0.8) - patches(p[0] * 0.75, p[1] * 0.75, own + 21) * 0.7 - patches(p[0] * 2.2, p[1] * 2.2, own + 22) * 0.3) * 1.6, ...es.map((e, i) => (reach[i] === Infinity ? 1 : inside(e, p) + reach[i] - 0.12)));
    const deep = (d: number) => (d <= 0 ? Math.max(-0.2, d) - 0.02 : 0.05 + s.deep * Math.sqrt(1 - (1 - Math.min(1, d / 0.24)) ** 2)), top = (p: Pt): V3 => add(skin(p), [[0, 0, 1], deep(lies(p))]);
    const lean = (p: Pt): V3 => { const h = 0.05; return unit([(top([p[0] - h, p[1]])[2] - top([p[0] + h, p[1]])[2]) / (2 * h), (top([p[0], p[1] - h])[2] - top([p[0], p[1] + h])[2]) / (2 * h), 1]); };
    const pts = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => { const p = at(i / n, j / m); return { d: lies(p), q: top(p), n: lean(p) }; }));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const c = [pts[i][j], pts[i + 1][j], pts[i + 1][j + 1], pts[i][j + 1]], tint = tints[(i + j) % tints.length];
      if (c.some((x) => x.d > -0.04)) for (const t of [[0, 1, 2], [0, 2, 3]]) snow.push({ pts: t.map((k) => c[k].q), out: [0, 0, 1], nor: t.map((k) => c[k].n), tint: mix(tint, tints[0], 0.8) });
    }
  }
  // small flowers in the turf
  if (!straw && r.flowers) for (let k = Math.round(l0 * l1 * 3); k > 0; k--) {
    const p = at(0.05 + rnd() * 0.9, 0.05 + rnd() * 0.9), g = patches(p[0] * 0.9, p[1] * 0.9, own + 11), w = 0.035 + rnd() * 0.03, tint = colour(pick(r.flowers!, rnd), 'turf'), q = add(skin(p), [[0, 0, 1], 0.04]);
    if (g > 0.55) out.push({ pts: Array.from({ length: 5 }, (_, j): V3 => add(q, [[Math.cos(j * 1.2566), Math.sin(j * 1.2566), 0], w])), out: [0, 0, 1], tint });
  }
  return out;
}

/** Tufts of longer grass standing in turf, `area` m² of it: three blades each; `fine`: more, shorter and nearer the turf's own colour. */
function grass(where: () => Pt, skin: (p: Pt) => V3, area: number, tints: Tints, rnd: Rnd, fine = false): Face[] {
  const out: Face[] = [];
  for (let k = Math.round(area * (fine ? 20 : 9)); k > 0; k--) {
    const q = skin(where()), t = shade(tints, 'turf', rnd, fine ? 0.08 : 0.2), by = fine ? 1.12 : 1.3, tint: V3 = [t[0] * by, t[1] * by, t[2] * by], turn = rnd() * 6, lean = rnd() * 0.12, u: P2 = [rnd() * 6, rnd() * 6];
    for (let b = 0; b < 3; b++) {
      const a = turn + b * 2.1, d: V3 = [Math.cos(a), Math.sin(a), 0], w = 0.035 + rnd() * 0.03, h = (0.08 + rnd() * 0.13) * (fine ? 0.65 : 1), s: V3 = [-d[1], d[0], 0];
      out.push({ pts: [add(q, [s, -w]), add(q, [s, w]), add(q, [d, 0.06 + lean + rnd() * 0.08], [[0, 0, 1], h])], out: unit([-d[0], -d[1], 0.8]), nor: [[0, 0, 1], [0, 0, 1], [0, 0, 1]], uv: [u, [u[0] + 0.1, u[1]], [u[0], u[1] + 0.3]], tint });
    }
  }
  return out;
}
/** A loose round stone lying on a roof at `c`, about `r` across the middle, with a rope tied over it both ways. */
export function boulder(c: V3, r: number, tint: V3, rnd: Rnd): { rough: Face[]; wood: Face[] } {
  const N = 9, rings = [-0.5, 0, 0.45, 0.8], turn = rnd() * 6, wide = 1.05 + rnd() * 0.3, tall = 0.6 + rnd() * 0.15, lump = Array.from({ length: N * rings.length }, () => 0.9 + rnd() * 0.2), rough: Face[] = [], wood: Face[] = [];
  const at = (a: number, up: number, f: number): V3 => { const x = Math.cos(a) * r * wide * f, y = Math.sin(a) * r * f; return [c[0] + x * Math.cos(turn) - y * Math.sin(turn), c[1] + x * Math.sin(turn) + y * Math.cos(turn), c[2] + up * r * tall]; };
  const P = rings.map((z, i) => Array.from({ length: N }, (_, k) => at((2 * Math.PI * k) / N + i * 0.2, z, Math.sqrt(1 - z * z) * lump[i * N + k]))), nor = (p: V3): V3 => unit([p[0] - c[0], p[1] - c[1], (p[2] - c[2]) / (tall * tall)]);
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < N; k++) { const q = [P[i][k], P[i][(k + 1) % N], P[i + 1][(k + 1) % N], P[i + 1][k]]; for (const t of [[0, 1, 2], [0, 2, 3]]) { const f = t.map((x) => q[x]), m = f.reduce((a, p) => add(a, [p, 1 / 3]), [0, 0, 0] as V3); rough.push({ pts: f, out: nor(m), nor: f.map(nor), tint: mix(tint, [0, 0, 0], i ? 0 : 0.15) }); } }
  rough.push({ pts: P[rings.length - 1], out: [0, 0, 1], nor: P[rings.length - 1].map(nor), tint });
  const rope = colour('#a98a5a', 'wood');
  for (const a of [0.3, 0.3 + Math.PI / 2]) { const pts = Array.from({ length: 9 }, (_, k) => { const t = -0.35 + ((Math.PI + 0.7) * k) / 8, f = Math.cos(t); return at(a, Math.sin(t) * 1.06, f * 1.1); }); for (let k = 0; k < 8; k++) wood.push(...beam(pts[k], pts[k + 1], 0.06, 0.05, nor(mix(pts[k], pts[k + 1], 0.5)), rope, rnd)); }
  return { rough, wood };
}
/** Moss or snow over the top of a stone (boulder) at `c`, `r` across the middle. */
export const capOf = (c: V3, r: number, tint: V3, rnd: Rnd): Face[] => boulder(add(c, [[0, 0, 1], r * 0.16]), r * 0.86, tint, rnd).rough.filter((f) => f.pts.length > 3 || f.pts.some((p) => p[2] > c[2] + r * 0.2));
/** A round house's roof: turf in one low mound over a footprint of six corners or more, hanging shaggy over its edge. */
function mound(v: Volume, doc: Building, r: Look['roof'], seed: string): Face[] | null {
  const poly = wound(v.poly).map((p): Pt => [p[0] * doc.cell, p[1] * doc.cell]), n = poly.length;
  if (n < 6 || v.roof.kind === 'flat' || v.roof.kind === 'shed') return null;
  const es = poly.map((a, i) => { const b = poly[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { a, b, d, out: [d[1], -d[0]] as Pt }; });
  if (es.some((e, i) => e.d[0] * es[(i + 1) % n].d[1] - e.d[1] * es[(i + 1) % n].d[0] < 0) || leans(v, doc.volumes).some(Boolean)) return null;
  const rnd = dice(seed), own = Math.floor(rnd() * 99), c: Pt = [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n];
  // the edge, its corners cut twice so it runs round
  let rim = offset(es, es.map(() => r.eave + 0.12));
  for (let k = 0; k < 2; k++) rim = rim.flatMap((p, i): Pt[] => { const q = rim[(i + 1) % rim.length]; return [[p[0] + (q[0] - p[0]) * 0.25, p[1] + (q[1] - p[1]) * 0.25], [p[0] + (q[0] - p[0]) * 0.75, p[1] + (q[1] - p[1]) * 0.75]]; });
  const across = Math.min(...rim.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))), rise = across * 0.5, N = rim.length, dip = rim.map((p) => (patches(p[0] * 1.3, p[1] * 1.3, own + 4) - 0.5) * 0.36), F = [0, 0.2, 0.4, 0.58, 0.74, 0.86, 0.94, 1];
  const point = (i: number, f: number): V3 => { const p = rim[i % N], x = c[0] + (p[0] - c[0]) * f, y = c[1] + (p[1] - c[1]) * f; return [x, y, v.top - 0.12 + r.deep * 0.6 + rise * Math.sqrt(Math.max(0, 1 - (f * 0.97) ** 2)) + (patches(x * 0.9, y * 0.9, own) - 0.5) * 0.16 * (1 - f * f) + dip[i % N] * f ** 6]; };
  const nor = (i: number, f: number): V3 => { const p = rim[i % N], x = p[0] - c[0], y = p[1] - c[1], l = Math.hypot(x, y) || 1, k = (rise * f * 0.94) / Math.sqrt(1 - (f * 0.97) ** 2) / l; return unit([(x / l) * k, (y / l) * k, 1]); };
  const tone = (p: V3): V3 => { const k = patches(p[0] * 0.8, p[1] * 0.8, own + 1) * (r.tints.length - 1), i = Math.min(r.tints.length - 2, Math.floor(k)); return mix(colour(r.tints[i], 'turf'), colour(r.tints[i + 1], 'turf'), k - i); };
  const out: Face[] = [], quad = (q: V3[], ns: V3[], o: V3, by = 1) => { for (const t of [[0, 1, 2], [0, 2, 3]]) { const f = t.map((x) => q[x]); if (Math.hypot(...crs(sub(f[1], f[0]), sub(f[2], f[0]))) < 1e-7) continue; out.push({ pts: f, out: o, nor: t.map((x) => ns[x]), uv: f.map((p): P2 => [p[0] + p[2] * 0.5, p[1]]), tint: f.map((p) => { const a = tone(p); return [a[0] * by, a[1] * by, a[2] * by] as V3; }) }); } };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j + 1 < F.length; j++) quad([point(i, F[j]), point(i, F[j + 1]), point(i + 1, F[j + 1]), point(i + 1, F[j])], [nor(i, F[j]), nor(i, F[j + 1]), nor(i + 1, F[j + 1]), nor(i + 1, F[j])], nor(i, (F[j] + F[j + 1]) / 2));
    const a = point(i, 1), b = point(i + 1, 1), o = unit([nor(i, 1)[0], nor(i, 1)[1], 0]), low = (p: V3): V3 => [p[0] - o[0] * 0.1, p[1] - o[1] * 0.1, Math.min(p[2] - 0.12, v.top - 0.3)], back = (p: V3): V3 => [c[0] + (p[0] - c[0]) * 0.7, c[1] + (p[1] - c[1]) * 0.7, v.top - 0.1];
    quad([a, b, low(b), low(a)], [nor(i, 1), nor(i + 1, 1), o, o], o, 0.92); quad([low(a), low(b), back(b), back(a)], [[0, 0, -1], [0, 0, -1], [0, 0, -1], [0, 0, -1]], [0, 0, -1], 0.4);
    // long grass hanging down over the edge
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), side = unit(sub(b, a));
    for (let k = Math.round(len / 0.03); k > 0; k--) { const f = 1 - 0.16 * rnd() ** 1.5, q = add(mix(point(i, f), point(i + 1, f), rnd()), [[0, 0, 1], 0.015]), w = 0.04 + rnd() * 0.05, h = 0.2 + rnd() * 0.28, t = mix(tone(q), shade(r.tints, 'turf', rnd, 0.2), 0.5), u: P2 = [rnd() * 6, rnd() * 6]; out.push({ pts: [add(q, [side, -w]), add(q, [side, w]), add(q, [o, 0.1 + rnd() * 0.14], [[0, 0, 1], -h], [side, (rnd() - 0.5) * 0.2])], out: add(o, [[0, 0, 1], 0.6]), nor: [[0, 0, 1], [0, 0, 1], unit(add(o, [[0, 0, 1], 0.8]))], uv: [u, [u[0] + 0.1, u[1]], [u[0], u[1] + 0.3]], tint: t }); }
  }
  out.push(...grass(() => { const i = Math.floor(rnd() * N), f = Math.sqrt(rnd()) * 0.97, p = point(i, f); return [p[0], p[1]]; }, (p) => { const d = Math.hypot(p[0] - c[0], p[1] - c[1]), a = Math.atan2(p[1] - c[1], p[0] - c[0]); let best = 0, e = 9; rim.forEach((q, i) => { const x = Math.abs(Math.atan2(Math.sin(Math.atan2(q[1] - c[1], q[0] - c[0]) - a), Math.cos(Math.atan2(q[1] - c[1], q[0] - c[0]) - a))); if (x < e) { e = x; best = i; } }); return point(best, Math.min(1, d / Math.hypot(rim[best][0] - c[0], rim[best][1] - c[1]))); }, Math.PI * across * across, r.tints, rnd, true));
  return out;
}

/** The volume's roof in its look. */
function roofing(v: Volume, doc: Building, look: Look, tops: Face[], rest: Face[], seed: string): DressPart[] {
  const r = look.roof, rnd = dice(`${seed}/roof`), sag = sagOf(v, doc, r.sag), wood: Face[] = [], under = colour(r.under, 'wood'), snow: Face[] = [], skin = r.cover === 'shingles' || r.cover === 'slabs' ? null : (r.cover === 'turf' ? mound(v, doc, r, `${seed}/mound`) : null) ?? soft(v, doc, r, sag, `${seed}/soft`, snow);
  const round = !!skin && r.cover === 'turf' && v.poly.length >= 6;
  // the timber under it: its underside, and its edges
  if (!round) for (const f of rest) { const long = f.pts.reduce((b, p, i) => { const e = sub(f.pts[(i + 1) % f.pts.length], p); return Math.hypot(e[0], e[1]) > Math.hypot(b[0], b[1]) ? e : b; }, [0, 0, 0] as V3), flat = unit([long[0], long[1], 0]); wood.push(...bent(f, flat, sag, f.out[2] < -0.5 ? mix(under, [0, 0, 0], 0.35) : under)); }
  if (skin) {
    const rough: Face[] = [];
    if (r.weights && !round) {
      // roped stones along the roof, dealt left and right of its middle, clear of a chimney
      const b = around(v.poly.map((p): P2 => [p[0] * doc.cell, p[1] * doc.cell])), area = (b.a1 - b.a0) * (b.b1 - b.b0), n = Math.min(Math.round(r.weights.count[0] + rnd() * (r.weights.count[1] - r.weights.count[0])), Math.max(2, Math.round(area / 3))), wide = b.a1 - b.a0 > b.b1 - b.b0, others = doc.volumes.filter((o) => o.of === v.id || (o.base >= v.base && o !== v && o.top > v.top)).map((o) => around(o.poly.map((p): P2 => [p[0] * doc.cell, p[1] * doc.cell])));
      // (the second of them sunk into the turf)
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) / n + (rnd() - 0.5) * 0.1, t = 0.5 + (k % 2 ? 0.24 : -0.24) + (rnd() - 0.5) * 0.12, x = b.a0 + (b.a1 - b.a0) * (wide ? s : t), y = b.b0 + (b.b1 - b.b0) * (wide ? t : s), size = (0.34 + rnd() * 0.2) * Math.min(1, 0.55 + area / 25);
        if (others.some((o) => x > o.a0 - 0.6 && x < o.a1 + 0.6 && y > o.b0 - 0.6 && y < o.b1 + 0.6)) continue;
        const top = Math.max(...skin.flatMap((f) => f.pts).filter((p) => Math.hypot(p[0] - x, p[1] - y) < 0.35).map((p) => p[2]), v.top), st = boulder([x, y, top + size * (k === 1 ? -0.28 : 0.1)], size, shade(r.weights.tints, 'rough', rnd), rnd);
        rough.push(...st.rough); wood.push(...st.wood);
        if (r.snow) snow.push(...capOf([x, y, top + size * (k === 1 ? -0.28 : 0.1)], size, colour(r.snow.tints[0], 'snow'), rnd));
      }
    }
    return [{ mat: r.cover === 'thatch' ? 'wood' : 'turf', faces: skin, key: 'r:roof' }, { mat: 'wood', faces: wood, key: 'r:roof' }, { mat: 'rough', faces: rough, key: 'r:roof' }, ...(snow.length ? [{ mat: 'snow' as const, faces: snow, key: 'r:roof' }] : [])];
  }
  // straw and turf that can't lie on this roof's outline: split shingles in their colours
  const laidIn = r.cover === 'shingles' || r.cover === 'slabs' ? r : { ...r, deep: Math.min(r.deep, 0.1), row: Math.min(r.row, 0.6), width: [0.35, 0.7] as [number, number] };
  const lean = leans(v, doc.volumes), moss: Face[] = [], rough: Face[] = [], mat = r.cover === 'slabs' ? 'rough' : 'wood', pieces = mat === 'rough' ? rough : wood;
  tops.forEach((f, i) => {
    const l = slopeOf(f), on = shingles(l, laidIn, sag, `${seed}/slope${i}`);
    wood.push(...bent(f, l.h, sag, mix(under, [0, 0, 0], 0.6)));   // the dark between them
    pieces.push(...on.laid); moss.push(...on.moss);
    // boards along the gables, under the shingles' ends
    f.pts.forEach((p, k) => {
      const q = f.pts[(k + 1) % f.pts.length], e = sub(q, p), flat = Math.hypot(e[0], e[1]);
      if (Math.abs(e[2]) < 0.05 || flat < 0.1) return;
      const o: V3 = unit([e[1], -e[0], 0]), mid = mix(p, q, 0.5), c = f.pts.reduce((s, x) => add(s, [x, 1 / f.pts.length]), [0, 0, 0] as V3), away = dot(sub(mid, c), o) > 0 ? o : ([-o[0], -o[1], 0] as V3);
      // (only on the outline: a hip or a valley runs across it)
      if (!rest.some((x) => Math.abs(x.out[2]) < 0.1 && dot(x.out, away) > 0.99 && Math.abs(dot(sub(x.pts[0], p), away)) < 0.01)) return;
      const n = Math.max(1, Math.round(Math.hypot(...e) / 1.4)), t = shade([r.under], 'wood', rnd, 0.2);
      for (let j = 0; j < n; j++) { const a = sag(mix(p, q, j / n)), b = sag(mix(p, q, (j + 1) / n)), drop = -r.thick * 0.5 - 0.02; wood.push(...beam(add(a, [away, 0.02], [[0, 0, 1], drop]), add(b, [away, 0.02], [[0, 0, 1], drop]), r.thick + 0.14, 0.09, away, t, rnd)); }
    });
  });
  // a lean-to with no wall over it: a board along its high edge, over the upper ends of the shingles
  if (v.roof.kind === 'shed') for (const f of tops) f.pts.forEach((p, k) => {
    const q = f.pts[(k + 1) % f.pts.length], hi = Math.max(...f.pts.map((x) => x[2])), e = sub(q, p);
    if (Math.min(p[2], q[2]) < hi - 0.02 || lean.some(Boolean)) return;
    const c = f.pts.reduce((s, x) => add(s, [x, 1 / f.pts.length]), [0, 0, 0] as V3), n = unit([e[1], -e[0], 0]), away: V3 = dot(sub(mix(p, q, 0.5), c), n) > 0 ? n : [-n[0], -n[1], 0], t = shade([r.under], 'wood', rnd, 0.2), up = r.deep * 0.9;
    wood.push(...beam(add(p, [away, 0.03], [[0, 0, 1], up - 0.1]), add(q, [away, 0.03], [[0, 0, 1], up - 0.1]), 0.24 + up, 0.14, away, t, rnd));
  });
  if (r.ridge === 'log') for (const l of roofLines(v, doc)) {
    const len = Math.hypot(...sub(l.b, l.a)), n = Math.max(1, Math.round(len / 1.1)), over = l.kind === 'ridge' && !lean.some(Boolean) ? 0.12 : 0, d = unit(sub(l.b, l.a)), t = shade(r.tints, mat, rnd, 0.1), end = mix(t, [0, 0, 0], 0.25), lies = r.deep * (r.snow ? 0.2 : 0.9), R = (r.deep * 1.1 + 0.05) * (r.snow ? 0.75 : 1);   // (under snow it only closes the ridge)
    for (let k = 0; k < n; k++) { const a = add(sag(mix(l.a, l.b, k / n)), [d, k ? -0.03 : -over], [[0, 0, 1], lies]), b = add(sag(mix(l.a, l.b, (k + 1) / n)), [d, k < n - 1 ? 0.03 : over], [[0, 0, 1], lies]); pieces.push(...log(a, b, R * (l.kind === 'ridge' ? 1 : 0.8), t, end, rnd)); }
  }
  return [{ mat: 'wood', faces: wood, key: 'r:roof' }, { mat: 'rough', faces: rough, key: 'r:roof' }, { mat: 'turf', faces: moss, key: 'r:roof' }, ...snowcap(v, doc, look, tops, rest, roofLines(v, doc), sag, `${seed}/snow`)].filter((p) => p.faces.length) as DressPart[];
}

/** The floor of a hollow building with doorways, a barn: dark within, and going over into the yard's earth in each doorway, so that it reads as a deep room from above. why: code/2026-12-29-dark-inside-an-open-barn */
function within(site: Site, bays: Bay[], thick: number, z: number): Face[] {
  const dark = colour('#120d09', 'wood'), earth = colour('#5a3a22', 'wood'), up: V3 = [0, 0, 1], inner = inset(site.walls.map((w): Pt => [w.a[0], w.a[1]]), thick);
  return [{ pts: inner.map((p: Pt): V3 => [p[0], p[1], z + 0.04]), out: up, tint: dark },
    ...bays.map((b): Face => { const w = site.walls.find((x) => x.i === b.wall)!; return { pts: [w.at(b.t0, z + 0.05, 0), w.at(b.t1, z + 0.05, 0), w.at(b.t1, z + 0.05, -thick - 1.3), w.at(b.t0, z + 0.05, -thick - 1.3)], out: up, tint: [earth, earth, dark, dark] }; })];
}

/** How far each kind of wall's dressing stands out of the wall. */
const proudOf = (w: Look['walls']) => (w.kind === 'logs' ? 0.05 + w.size * 0.52 : w.kind === 'frame' ? 0.09 : w.kind === 'stones' ? w.proud : 0.05);
const tinted = (faces: Face[], tint: V3): Face[] => faces.map((f) => ({ ...f, tint }));

/** Every piece of one volume, laid in the look. `doc` is the building grown (features.ts expand) from plainFor's. */
export function dress(v: Volume, doc: Building, look: Look): DressPart[] {
  const seed = `${doc.name}/${v.id}`, out: DressPart[] = [], put = (mat: DressPart['mat'], key: string, faces: Face[], stay = false) => { if (faces.length) out.push({ mat, key, faces, ...(stay ? { stay } : {}) }); };
  const s = shell(v, doc.cell, doc.volumes, roofLift(v, doc)), flat = v.roof.kind === 'flat', grown = !!v.stack, low = flat && (v.top - v.base <= 0.75 || v.id.endsWith('~footing')), stones = look.foot ?? look.chimney;
  if (grown || low) {
    // a chimney (its pots only its hollow); a landing and its steps, or a footing
    const site = siteOf(v, doc, s.walls), wide = Math.min(...site.walls.map((w) => w.len)), st = grown ? look.chimney : stones, mean = colour(st.tints[0], 'rough'), dark = mix(mean, [0, 0, 0], 0.5);
    if (grown && wide < 0.3) return out;
    put('rough', 'w:walls', tinted(s.walls, dark));
    const size: Stones = grown ? { ...st, size: [Math.min(st.size[0], wide * 0.75), Math.min(st.size[1], 0.28)] } : st;
    for (const w of site.walls) put('rough', 'w:walls', masonry(site, w, size, v.base, v.top - (grown ? 0.12 : 0), `${seed}/stones`, 0.03));
    put('rough', 'r:roof', tinted(s.roof, grown ? mean : colour(st.tints[st.tints.length - 1], 'rough')));
    if (grown) put('wood', 'r:roof', [{ pts: site.walls.map((w): V3 => { const m = site.walls.reduce((a, x): Pt => [a[0] + x.a[0] / site.walls.length, a[1] + x.a[1] / site.walls.length], [0, 0] as Pt); return [m[0] + (w.a[0] - m[0]) * 0.55, m[1] + (w.a[1] - m[1]) * 0.55, v.top + 0.015]; }), out: [0, 0, 1], tint: colour('#16130f', 'wood') }]);
    if (grown && look.roof.snow) put('snow', 'r:roof', rimSnow(site.walls.map((w) => w.a), v.top, colour(look.roof.snow.tints[0], 'snow'), `${seed}/rim`));
    if (v.steps) put('rough', 'w:walls', trimParts(v, doc).flatMap((p) => tinted(p.faces, mean)));
    return out;
  }
  const L = look.walls, o = look.openings, proud = proudOf(L), rnd = dice(`${seed}/openings`), behind = L.kind === 'frame' ? L.fill : L.behind, backing: DressPart['mat'] = L.kind === 'frame' || L.kind === 'stones' ? 'rough' : 'wood';
  if (v.colonnade) {
    const col = colonnade(v, doc, s.walls), t = colour((L.kind === 'stones' ? o.tints : L.tints)[0], 'wood');
    put('wood', 'k:columns', tinted([...col.walls, ...col.faces], t));
  } else {
    const site = siteOf(v, doc, s.walls), isRound = (h: Placed) => o.window === 'round' && h.o.kind === 'window' && h.o.width <= 1.4, round = new Set((v.openings ?? []).filter((x) => x.kind === 'window' && o.window === 'round' && x.width <= 1.4).map((x) => x.id));
    // round windows sit on the wall, so nothing is cut for them
    const holed = round.size ? { ...v, openings: v.openings!.filter((x) => !round.has(x.id)) } : v, cut = withArches(holed, doc, cutOpenings(holed, doc, s.walls)), discs = site.holes.map((hs) => hs.filter(isRound));
    // an open shed: its open walls are posts, and what shows of the others inside is bare boards
    const A = onPosts(v) ? v.arcade! : null, bays = A ? arcadeBays(v, doc) : [], open = new Set(bays.map((b) => b.wall)), backed = new Set(A ? site.walls.filter((w) => !open.has(w.i) && !site.free(w, v.base + 0.1, v.top - 0.1).length).map((w) => w.i) : []), corners = new Set<string>();
    const inside = (f: Face) => (A ? site.walls.findIndex((w) => dot(f.out, [w.n[0], w.n[1], 0]) < -0.999 && f.pts.every((p) => Math.abs((p[0] - w.a[0]) * w.n[0] + (p[1] - w.a[1]) * w.n[1] + A.thick) < 0.01)) : -1), front = (f: Face) => (A ? site.walls.findIndex((w) => dot(f.out, [w.n[0], w.n[1], 0]) > 0.999 && f.pts.every((p) => Math.abs((p[0] - w.a[0]) * w.n[0] + (p[1] - w.a[1]) * w.n[1]) < 0.01)) : -1);
    const above = (f: Face): Face[] => { const pts: V3[] = []; f.pts.forEach((p, i) => { const q = f.pts[(i + 1) % f.pts.length], a = p[2] - v.top, b = q[2] - v.top; if (a >= 0) pts.push(p); if (a * b < 0) pts.push(mix(p, q, a / (a - b))); }); return pts.length >= 3 && Math.max(...pts.map((p) => p[2])) > v.top + 0.05 ? [{ ...f, pts }] : []; };
    for (const f of cut.walls) {
      const i = inside(f), j = front(f);
      if (i >= 0 && backed.has(i)) continue;   // (built against a house: the house's own wall is its back)
      if (i >= 0) put('wood', 'w:walls', tinted(open.has(i) ? above(f) : [f], mix(colour((L.kind === 'stones' ? o.tints : L.tints)[0], 'wood'), [0, 0, 0], 0.25)));
      else if (j >= 0 && open.has(j)) put('wood', 'w:gable', tinted(above(f), colour('#17120e', 'wood')));
      else put(backing, 'w:walls', tinted([f], colour(behind, backing)));
    }
    for (const p of cut.parts) {
      if (A && p.key === 'a:arcade') continue;
      if (p.mat === 'glass') {
        const lit = p.faces.filter(() => rnd() < o.lit), dark = p.faces.filter((f) => !lit.includes(f));
        put('pane', p.key, lit.flatMap(glow)); put('wood', p.key, tinted(dark, colour('#17161a', 'wood')));
      } else if (p.mat === 'wall' || p.mat === 'frame') put('wood', p.key, tinted(p.faces, colour(o.tints[0], 'wood')), p.stay);
    }
    if (v.arcade && !A) put('wood', 'w:walls', within(site, arcadeBays(v, doc), v.arcade.thick, v.base));
    const ground = v.base <= 0.05, foot = ground && look.foot ? look.foot.height : 0, z0 = v.base + foot;
    if (ground) { const a = atFoot(site, look, proud, open, backed, seed); put('wood', 'w:walls', a.wood); put('rough', 'w:walls', a.rough); put('turf', 'w:walls', a.turf); put('snow', 'w:walls', a.snow); }
    // (from here on a round window is no gap: the wall's dressing runs behind it)
    site.holes = site.holes.map((hs) => hs.filter((h) => !isRound(h)));
    for (const w of site.walls) {
      if (open.has(w.i)) {
        const a = posts(site, w, bays.filter((b) => b.wall === w.i), A!.thick, look, corners, `${seed}/posts`); put('wood', 'w:walls', a.wood); put('rough', 'w:walls', a.rough);
        if (w.gable) put('wood', 'w:gable', boards(site, w, look.gable?.size ?? 0.3, look.gable?.tints ?? o.tints, v.top - 0.1, Infinity, 0.05, `${seed}/gable`));
        continue;
      }
      if (foot) put('rough', 'w:walls', masonry(site, w, look.foot!, v.base, z0, `${seed}/foot`));
      const over = w.gable && !!look.gable, z1 = over ? v.top : Infinity;
      if (L.kind === 'logs') put('wood', 'w:walls', logs(site, w, L, z0, w.gable && !over ? Math.max(...[0.25, 0.5, 0.75].map((k) => site.top(w, w.len * k))) : v.top - 0.1, o.casing, `${seed}/logs`));
      else if (L.kind === 'frame') put('wood', 'w:walls', frame(site, w, L, z0, o.casing, `${seed}/frame`));
      else if (L.kind === 'stones') put('rough', 'w:walls', masonry(site, w, L, z0, over ? v.top : w.gable ? Math.max(...[0.25, 0.5, 0.75].map((k) => site.top(w, w.len * k))) : v.top - Math.max(0.06, flat ? 0 : L.proud * Math.tan((v.roof.pitch * Math.PI) / 180) + 0.05), `${seed}/wall`));
      else put('wood', 'w:walls', boards(site, w, L.size, L.tints, z0, z1, 0.05, `${seed}/boards`));
      if (over && L.kind !== 'frame') {
        put('wood', 'w:gable', boards(site, w, look.gable!.size, look.gable!.tints, v.top - 0.1, Infinity, proud * 0.55, `${seed}/gable`));
        // the beam the gable's boards stand on
        put('wood', 'w:gable', beam(w.at(0.05, v.top - 0.2, proud * 0.5), w.at(w.len - 0.05, v.top - 0.2, proud * 0.5), 0.26, proud + 0.1, [w.n[0], w.n[1], 0], shade(o.tints, 'wood', rnd), rnd));
        if (look.gable!.carved) put('wood', 'w:gable', carving(site, w, proud * 0.55 + 0.05, shade(L.kind === 'logs' ? L.ends : o.tints, 'wood', rnd), rnd));
      }
      for (const h of site.holes[w.i]) { const a = surround(site, w, h, look, proud, rnd), key = h.o.id ? `o:${h.o.id}` : 'w:walls'; put('wood', key, a.wood); put('rough', key, a.rough); }
      for (const h of discs[w.i]) { const a = roundel(site, w, h, look, proud, rnd() < o.lit, rnd); put('wood', `o:${h.o.id}`, a.wood); put('pane', `o:${h.o.id}`, a.pane); }
    }
  }
  if (flat) put('wood', 'r:roof', tinted(s.roof, colour(look.roof.under, 'wood')));
  else {
    out.push(...roofing(v, doc, look, s.roof.filter((f) => f.out[2] === 1), s.roof.filter((f) => f.out[2] !== 1), seed));
    for (const p of roofParts(v, doc)) {
      const lit = p.mat === 'glass' ? p.faces.filter(() => rnd() < o.lit) : [], rest = p.faces.filter((f) => !lit.includes(f));
      put('pane', p.key, lit.flatMap(glow)); put('wood', p.key, tinted(rest, colour(p.mat === 'glass' ? '#17161a' : p.roof ? look.roof.tints[0] : o.tints[0], 'wood')));
    }
  }
  return out;
}
