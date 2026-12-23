/**
 * The banks of a ravine: rugged rock that leans out as it drops, in place of the upright cliff run (kit-cliff.ts), along
 * every cliff.face the compiler marks `ravine` (a water whose terrace says `banks: "ravine"`). A rough skirt runs from
 * the rim to the foot, so no gap shows; ribs, shelves and rim stones stand in it, each the hull of a few points, all
 * dipping one way along a bank as beds of rock do; boulders lie at its foot and in the river. The slope takes its room
 * from the water, never from the lawn: the walkable edge stays where the scene has it. Pure geometry in three's units
 * (x and z in u, y in m times M); kit-render.ts gives it the cliff's painted rock.
 * why: code/2026-12-23-ravine-banks
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Scree } from './kit-ground';

const M = 1 / 0.6;
/**
 * The bank's shape. every: how far apart (u) its stations are; ease: over how many u its line is smoothed (the scene's
 * edge is a staircase on the grid); lean: how far out (u) the foot stands for each m of drop, least and most; gap: the
 * open water (u) always left between two banks' feet; shoulder: how far out (u) the ragged ledge under the rim stands;
 * wave: over how many u the bank swells and draws back; rib / shelf / rim: each kind of rock's spacing and width along
 * the bank (u) and how far down the drop its top starts (share), a rib's lower shoulders each `step` further down; low: a
 * second row of leaning rock down the wall's foot, standing `stand` u clear of it, so no plain face shows from above; back: where
 * the river is narrow, the share of its room the wall itself takes; reach: the share a rock may stand out to, each its own
 * (one limit for all would line their faces up into a plane); stone: how near (u) built stone the
 * rim's own rocks thin out; behind: how far (u) all rock stays behind that stone's line.
 */
export const RAVINE = {
  every: 1.6, ease: 7, lean: [0.22, 0.4], gap: 7, shoulder: [0.9, 2.3], wave: 11,
  rib: { every: [6, 11], wide: [3, 5.6], top: [0.03, 0.3], step: [0.1, 0.3] },
  shelf: { every: [3.2, 7], wide: [1.8, 4.4], top: [0.18, 0.6] },
  low: { every: [4, 8], wide: [2.8, 5.6], top: [0.4, 0.84], stand: [3.6, 6.5] },
  rim: { every: [1.3, 6.5], wide: [1.1, 5.2] },
  boulder: { every: 0.8, r: [0.3, 2.7] }, river: { every: 13, r: [0.8, 2.2] },
  back: 0.55, reach: [0.6, 1],
  stone: 2.4, behind: 0.5,
};

/** A bank as the scene gives it: its rim (u, the water on its right as it runs), its top and its water (m). */
export type Bank = { pts: number[][]; h: number; low: number };
type V2 = [number, number];
type Station = { p: V2; out: V2; way: V2; d: number; /** u: how far out the foot stands */ foot: number; /** u: the shoulder under the rim */ lip: number; /** 0 beside built stone, 1 clear of it */ free: number; /** u: as far out as any rock may stand here (half the river's room, less the gap) */ most: number };

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const mix = (r: readonly number[], t: number) => r[0] + (r[1] - r[0]) * t;
/** Smooth noise along a line, 0..1. */
const along = (d: number, every: number, k: number) => {
  const u = d / every, i = Math.floor(u), f = u - i, e = f * f * (3 - 2 * f);
  return hash(i, k) * (1 - e) + hash(i + 1, k) * e;
};
/** A bank's own number, from where it is, so an edit elsewhere never reshapes it. */
const seedOf = (b: Bank) => Math.floor(hash(Math.round(b.pts[0][0]), Math.round(b.pts[0][1])) * 997) + 1;

/** The distance (u) from p along unit d to the nearest of the segments, up to max. */
function ray(p: V2, d: V2, segs: readonly number[][], max: number): number {
  let best = max;
  for (const [ax, ay, bx, by] of segs) {
    const ex = bx - ax, ey = by - ay, c = d[0] * ey - d[1] * ex;
    if (Math.abs(c) < 1e-9) continue;
    const wx = ax - p[0], wy = ay - p[1], t = (wx * ey - wy * ex) / c, s = (wx * d[1] - wy * d[0]) / c;
    if (t > 0.5 && t < best && s >= 0 && s <= 1) best = t;
  }
  return best;
}
const segsOf = (pts: number[][]) => pts.slice(1).map((b, i) => [pts[i][0], pts[i][1], b[0], b[1]]);
const segD = (x: number, y: number, [ax, ay, bx, by]: number[]) => {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

/** The stations along a bank: its eased line, the way out, and how far the foot and the shoulder stand out there. */
export function ravineStations(b: Bank, others: readonly number[][], stone: readonly number[][] = []): Station[] {
  const R = RAVINE, at = [0], seed = seedOf(b), P = b.pts;
  for (let i = 1; i < P.length; i++) at.push(at[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = at[at.length - 1];
  if (L < 0.5) return [];
  const pos = (t: number): V2 => {
    const s = Math.max(1, at.findIndex((a, i) => i > 0 && a >= t - 1e-9)), f = (t - at[s - 1]) / Math.max(1e-9, at[s] - at[s - 1]);
    return [P[s - 1][0] + (P[s][0] - P[s - 1][0]) * f, P[s - 1][1] + (P[s][1] - P[s - 1][1]) * f];
  };
  // the line eased over a window that closes toward its ends, so it still starts and ends on its corners
  const eased = (t: number): V2 => {
    const w = Math.min(R.ease / 2, t, L - t), n = 8;
    let x = 0, y = 0;
    for (let k = 0; k <= n; k++) { const q = pos(t - w + (2 * w * k) / n); x += q[0]; y += q[1]; }
    return [x / (n + 1), y / (n + 1)];
  };
  const n = Math.max(2, Math.round(L / R.every)), ps = Array.from({ length: n + 1 }, (_, k) => eased((L * k) / n));
  return ps.map((p, k) => {
    const a = ps[Math.max(0, k - 2)], c = ps[Math.min(n, k + 2)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    const way: V2 = [(c[0] - a[0]) / l, (c[1] - a[1]) / l], out: V2 = [-way[1], way[0]], d = (L * k) / n;
    const near = stone.reduce((m, s) => Math.min(m, segD(p[0], p[1], s)), 99), free = Math.max(0, Math.min(1, (near - 0.6) / R.stone));
    const lean = mix(R.lean, along(d, R.wave, seed) * 0.65 + along(d, 4, seed + 1) * 0.35) * (b.h - b.low);
    // (the rock reaches past the scene's own stepped edge wherever that pokes out beyond the eased line)
    const poke = P.reduce((m, q) => { const x = q[0] - p[0], y = q[1] - p[1]; return Math.abs(x * way[0] + y * way[1]) < 1.8 ? Math.max(m, x * out[0] + y * out[1]) : m; }, 0);
    const room = ray(p, out, others, 60);
    return { p, out, way, d, foot: Math.max(1, Math.min(lean, ((room - R.gap) / 2) * R.back)), lip: Math.max(poke < 2.5 ? poke + 0.5 : 0, mix(R.shoulder, along(d, 3.4, seed + 2)) * (0.7 + 0.3 * free)), free, most: Math.max(1.5, (room - R.gap) / 2) };
  });
}

/** How far out (u) a bank stands at a share t of its drop: a shoulder, a steep upper face, and an easing foot. */
const outAt = (s: Station, t: number) => Math.min(s.lip, s.foot) + Math.max(0, s.foot - s.lip) * (0.75 * t + 0.25 * t * t * t);

/** Everything a scene's ravine is made of: its rock (non-indexed, flat faces), its boulders, and the feet the water breaks on. */
export type Ravine = { rock: Float32Array[]; /** each rock's own shade, -1 to 1 */ shade: number[]; boulders: Scree[]; /** segments and stones [ax, ay, bx, by] or [x, y, r] */ feet: number[][]; stones: number[][]; /** cracks a plant can root in: x, y (u), height (m), the way out */ roots: { x: number; y: number; h: number; out: V2; big: boolean }[] };

/** The ravine's banks (all of them at once: each leaves the river room against the others). `stone`: built stone's lines (u). */
export function ravine(banks: readonly Bank[], stone: readonly number[][] = []): Ravine {
  const R = RAVINE, out: Ravine = { rock: [], shade: [], boulders: [], feet: [], stones: [], roots: [] };
  const segs = banks.flatMap((b) => segsOf(b.pts));
  for (const b of banks) {
    const st = ravineStations(b, segs, stone), seed = seedOf(b), drop = b.h - b.low;
    if (st.length < 2) continue;
    const L = st[st.length - 1].d, y = (t: number) => (b.h - drop * t) * M;
    const at = (d: number): Station => {
      const u = Math.max(0, Math.min(st.length - 1.001, (d / L) * (st.length - 1))), i = Math.floor(u), f = u - i, a = st[i], c = st[i + 1], m = (p: number, q: number) => p + (q - p) * f;
      return { p: [m(a.p[0], c.p[0]), m(a.p[1], c.p[1])], out: a.out, way: a.way, d, foot: m(a.foot, c.foot), lip: m(a.lip, c.lip), free: m(a.free, c.free), most: m(a.most, c.most) };
    };
    // where an end of the bank meets a bridge or a stair, its rock stops behind the stone's line: no point crosses it
    const fences = [st[0], st[st.length - 1]].flatMap((e, i) => {
      const near = stone.filter((q) => segD(e.p[0], e.p[1], q) < 1.6).sort((q, r) => segD(e.p[0], e.p[1], q) - segD(e.p[0], e.p[1], r))[0], mid = st[Math.min(st.length - 1, Math.max(0, i ? st.length - 6 : 5))];
      if (!near) return [];
      const dx = near[2] - near[0], dy = near[3] - near[1], l = Math.hypot(dx, dy) || 1, side = Math.sign((mid.p[0] - near[0]) * -dy + (mid.p[1] - near[1]) * dx) || 1;
      return [{ x: near[0], y: near[1], nx: (-dy / l) * side, ny: (dx / l) * side, d: e.d }];
    });
    const put = (s: Station, o: number, a: number, h: number) => {
      let x = s.p[0] + s.out[0] * o + s.way[0] * a, z = s.p[1] + s.out[1] * o + s.way[1] * a;
      for (const f of fences) if (Math.abs(s.d - f.d) < 14) { const q = (x - f.x) * f.nx + (z - f.y) * f.ny - R.behind; if (q < 0) { x -= f.nx * q; z -= f.ny * q; } }
      return new THREE.Vector3(x, h, z);
    };

    // the skirt: rows down the bank, each point a little in or out and up or down
    const rows = [0, 0.012, 0.09, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1, 1.1];
    const grid = st.map((s, k) => rows.map((t, r) => {
      const j = (q: number) => hash(k * 3.1 + q * 17.7 + seed, r * 5.3) - 0.5, rough = r > 2 ? 1 : 0;
      const o = r === 0 ? -0.5 : r === 1 ? s.lip * 0.8 : r === 2 ? s.lip : outAt(s, t);
      return put(s, o + rough * j(1) * 1.5, rough * j(2) * 0.9, y(t) - (r === 0 ? 0.03 : r === 1 ? 0.12 + 0.5 * (j(3) + 0.5) : rough * j(3) * 1.1));
    }));
    const tri: number[] = [];
    for (let k = 0; k + 1 < grid.length; k++) for (let r = 0; r + 1 < rows.length; r++) {
      const a = grid[k][r], c = grid[k + 1][r], e = grid[k + 1][r + 1], f = grid[k][r + 1];
      for (const v of hash(k, r + seed) < 0.5 ? [a, c, e, a, e, f] : [a, c, f, c, e, f]) tri.push(v.x, v.y, v.z);
    }
    out.rock.push(new Float32Array(tri)); out.shade.push(0);

    const feet = st.map((s) => s.foot + 0.6);   // how far out the rock really stands at the water, station by station
    // one rock: a leaning block from its top's outline to a broader foot, its corners cut, the whole bank dipping one way
    const dip = (hash(seed, 3) < 0.5 ? -1 : 1) * mix([0.12, 0.3], hash(seed, 4));
    const block = (d: number, w: number, top: number, foot: number, stand: number, n: number, up = 0) => {
      const s = at(d), h = (q: number) => hash(d * 1.31 + q * 7.7, n + seed * 0.37), pts: THREE.Vector3[] = [];
      const yaw = (h(3) - 0.5) * 0.9, cy = Math.cos(yaw), sy = Math.sin(yaw);
      const most = s.most * mix(R.reach, h(60)), o1 = Math.min(outAt(s, top) + stand, most), o2 = Math.min(outAt(s, foot) + stand * 0.8, most), tall = drop * (foot - top) * M, lean = dip * tall * 0.35;
      for (const [t, o, ww, sh] of [[0, o1, w, 0], [1, o2, w * mix([1.05, 1.5], h(1)), lean]] as const) {
        const base = y(t ? foot : top) + (t ? 0 : up), back = Math.min(-0.6, -0.4 - 0.2 * w) + (t ? outAt(s, foot) - 1 : outAt(s, top) * 0.75);
        const fall = t ? 0 : (o - back) * mix([0.12, 0.42], h(2));   // the top tips down toward the river
        const side = t ? 0 : w * dip;
        // the front in three points with cut corners, the sides, the back
        const ring: V2[] = [[-0.5, 0.62], [-0.3, 0.95], [0.08, 1.04], [0.34, 0.9], [0.5, 0.5], [0.42, 0], [-0.42, 0]];
        ring.forEach(([a, f], i) => {
          const ja = (h(10 + i + t * 9) - 0.5) * 0.2, jf = f ? (h(30 + i + t * 9) - 0.5) * 0.28 : 0;
          const u = (o - back) * (f + jf), v = (a + ja) * ww;
          const go = back + u * cy - v * sy, a1 = u * sy + v * cy + sh;
          if (t && foot > 1) { const k = Math.round(((d + a1) / L) * (st.length - 1)); if (k >= 0 && k < feet.length) feet[k] = Math.max(feet[k], go); }
          pts.push(put(s, go, a1, base - fall * (f + jf) - side * a + (t ? 0 : (h(50 + i) - 0.5) * 0.35)));
        });
      }
      const g = new ConvexGeometry(pts);
      out.rock.push(g.getAttribute('position').array.slice() as Float32Array); out.shade.push(2 * h(77) - 1); g.dispose();
      return s;
    };
    const row = (every: readonly number[], k: number, lay: (d: number, n: number, r: (q: number) => number) => void) => {
      for (let d = mix(every, hash(seed, k)) * 0.4, n = 0; d < L - 0.4; n++) {
        const r = (q: number) => hash(n * 1.7 + q * 5.9 + seed, k);
        lay(d, n + k * 100, r); d += mix(every, r(0));
      }
    };
    row(R.rib.every, 1, (d, n, r) => {
      const s = at(d), top = mix(R.rib.top, r(2)) + (1 - s.free) * 0.12;
      block(d, mix(R.rib.wide, r(1)), top, 1.08, mix([1.6, 4.4], r(3)) * (drop / 17), n);
      // its lower shoulders, on either side, so a rib steps down and never stands as one plain post
      const w = mix(R.rib.wide, r(1));
      for (const [q, sgn] of [[6, -1], [7, 1]]) if (r(q) < 0.8) block(Math.max(0, Math.min(L, d + sgn * w * mix([0.4, 0.62], r(q + 2)))), w * mix([0.45, 0.8], r(q + 4)), top + mix(R.rib.step, r(q + 6)), 1.08, mix([1, 3], r(q + 8)) * (drop / 17), n + q * 1000);
      if (r(4) < 0.6) out.roots.push({ x: s.p[0] + s.out[0] * (outAt(s, top) + 0.5), y: s.p[1] + s.out[1] * (outAt(s, top) + 0.5), h: b.h - drop * top - 0.25, out: s.out, big: r(5) < 0.3 });
    });
    row(R.shelf.every, 2, (d, n, r) => { block(d, mix(R.shelf.wide, r(1)), mix(R.shelf.top, r(2)), 1.08, mix([1.2, 4], r(3)) * (drop / 17), n); });
    row(R.low.every, 6, (d, n, r) => { block(d, mix(R.low.wide, r(1)), mix(R.low.top, r(2)), 1.08, mix(R.low.stand, r(3)) * (drop / 17), n); });
    // (against a bridge the bank is cut short: a rib of its own there, so no bare face is left beside the stone)
    for (const [n, f] of fences.entries()) block(f.d ? L - 1.2 : 1.2, 4.4, 0.02, 1.08, 1.8, 900 + n, -0.2);
    // the rim's own stones, standing a hand above or below the turf, so its edge is broken rock
    row(R.rim.every, 3, (d, n, r) => {
      if (at(d).free < 0.25) return;
      block(d, mix(R.rim.wide, r(1)), 0.004, mix([0.1, 0.3], r(2)), mix([-0.2, 1.3], r(3)), n, mix([-0.6, 0.35], r(4)));
    });
    // boulders at the foot, thickest right against it: many small, a few large, and stretches with none
    row([R.boulder.every * 0.6, R.boulder.every * 1.4], 4, (d, n, r) => {
      const s = at(d), size = mix(R.boulder.r, r(1) ** 4), o = feet[Math.round((d / L) * (st.length - 1))] + 0.2 + 2.4 * r(2) * r(3);
      if (along(d, 7, seed + 9) < 0.42) return;
      out.boulders.push({ x: s.p[0] + s.out[0] * o, y: s.p[1] + s.out[1] * o, h: b.low + 0.05, r: size, seed: n + seed } as Scree);
      if (size > 0.7) out.stones.push([s.p[0] + s.out[0] * o, s.p[1] + s.out[1] * o, size]);
    });
    // and a few big ones out in the stream, where it is broad enough
    row([R.river.every * 0.6, R.river.every * 1.5], 5, (d, n, r) => {
      const s = at(d), room = ray(s.p, s.out, segs, 60);
      if (room > 50 || room < 12) return;
      const o = room * mix([0.36, 0.62], r(2)), size = mix(R.river.r, r(1)), x = s.p[0] + s.out[0] * o, yy = s.p[1] + s.out[1] * o;
      if (out.stones.some((q) => Math.hypot(q[0] - x, q[1] - yy) < q[2] + size + 1.5)) return;
      out.boulders.push({ x, y: yy, h: b.low + 0.15, r: size, seed: n + seed } as Scree); out.stones.push([x, yy, size]);
    });
    st.forEach((s, k) => { if (k) { const a = st[k - 1]; out.feet.push([a.p[0] + a.out[0] * feet[k - 1], a.p[1] + a.out[1] * feet[k - 1], s.p[0] + s.out[0] * feet[k], s.p[1] + s.out[1] * feet[k]]); } });
  }
  return out;
}

/**
 * A ravine's rock in tiles of `tile` u (culled out of view), each one non-indexed geometry. Its aSoil carries how deep in
 * the ravine each point is, 0 at the rim to -1 at the water (`span`: the two in three's y; below 0 it is never earth):
 * the rock's material cools and darkens it by that; `shade`: each rock's own a little more or less, so they part.
 */
export function ravineTiles(rock: readonly Float32Array[], tile: number, span?: [number, number], shade?: readonly number[]): THREE.BufferGeometry[] {
  const by = new Map<string, number[]>(), deep = new Map<number[], number[]>();
  rock.forEach((p, n) => { for (let i = 0; i < p.length; i += 9) {
    const k = `${Math.floor((p[i] + p[i + 3] + p[i + 6]) / 3 / tile)},${Math.floor((p[i + 2] + p[i + 5] + p[i + 8]) / 3 / tile)}`;
    let l = by.get(k); if (!l) { by.set(k, (l = [])); deep.set(l, []); }
    for (let j = 0; j < 9; j++) l.push(p[i + j]);
    // a ledge's top catches the sky: it stays lighter than the faces round it, however deep
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by_ = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const nx = ay * bz - az * by_, ny = az * bx - ax * bz, nz = ax * by_ - ay * bx, up = Math.max(0, ny / (Math.hypot(nx, ny, nz) || 1) - 0.45) * 0.9;
    for (let j = 0; j < 9; j += 3) deep.get(l)!.push(span ? Math.max(-1, Math.min(0, (p[i + j + 1] - span[0]) / (span[0] - span[1]) - 0.1 + 0.3 * (shade?.[n] ?? 0) + up)) : 0);
  } });
  return [...by.values()].map((pos) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aSoil', new THREE.Float32BufferAttribute(deep.get(pos)!, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  });
}
