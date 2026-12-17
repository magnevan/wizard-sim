/**
 * A cliff's lip where a lawn tops it: the turf rolled over the edge, rounded and uneven, onto a band of dark earth
 * that tucks back into the rock, and tufts of grass rooted along it that hang over (kit-ground.ts marginGrass, by
 * setStepFeet), so the lawn no longer meets the rock in a ruled right angle. Laid once when the kit is built, along
 * every cliff face (cliff.face) whose top is lawn, as part of that lawn's own floor mesh (kit-render.ts: no mesh of its
 * own; the floor's shader draws the turf, and the earth where aSoil says); drawing only: the walkable edge and its
 * collision stay where the scene has them.
 * why: code/2026-12-16-cliff-lip
 */
import * as THREE from 'three';
import type { Pt } from './building/model';
import type { FootTuft } from './kit-steps';

const M = 1 / 0.6;
/**
 * The lip (m): its reach out over the edge, least and most (wandering along the run); how deep its earth band goes,
 * least and most; how far apart its stations are along the run; how far its ends taper in; how near a wall or
 * pier (u) a station may come; the drop (m) that gets the whole lip, and the least share a low bank gets (dropScale); the share of reach and earth an inset face gets.
 */
export const LIP = { reach: [0.35, 0.95] as [number, number], soil: [0.3, 0.7] as [number, number], step: 0.25, taper: 0.7, wall: 0.9, full: 4, least: 0.15, inset: 0.6 };
/**
 * The lip's cross-section, outward from the edge: [how far out (a share of the reach; negative: metres back under the
 * lawn), how far down (m; past the third row a share of the band's depth added), how much earth (0 turf, 1 soil)].
 */
const ROWS: [number, number, number][] = [
  [-0.02, -0.004, 0], [0.35, -0.03, 0], [0.7, -0.1, 0], [0.92, -0.2, 0.15], [1, -0.3, 0.7],
  // the earth band, hanging near upright on the face below the turf where the camera sees it (a band that tucks back
  // under faces down and reads as a black slit), then into the rock: past the turf, the second number is a share of the band's depth
  [0.98, 0, 1], [0.94, 0.45, 1], [0.85, 0.8, 1], [0.65, 1, 1],
];

/** How much of the full lip a face dropping `drop` m gets (all of it from LIP.full down, and at least LIP.least). */
export const dropScale = (drop = Infinity) => Math.max(LIP.least, Math.min(1, (drop - 0.5) / (LIP.full - 0.5)));
/** A hash of two numbers, 0..1. */
const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise along a run, 0..1: hashed every `every` m of its length and eased between; `k` picks one of several. */
function along(d: number, every: number, k: number): number {
  const u = d / every, i = Math.floor(u), f = u - i, e = f * f * (3 - 2 * f);
  return hash(i, k * 7.7) * (1 - e) + hash(i + 1, k * 7.7) * e;
}

/** A cliff top as the scene gives it: its edge line (u, the drop on its right as it runs) and the floor's height (m). */
export type LipRun = { pts: number[][]; h: number; /** m: how far the face drops (a low bank gets a smaller lip) */ drop?: number; /** an inland face over ground people walk on (its rock stands only CLIFF.inset out, kit-render.ts): LIP.inset of the reach and earth, so its rock still shows */ inset?: boolean };
/** The lawn a station's lip belongs to (its floor and polygon, `fi:pi`), or null where it may have none: no lawn on the top just behind it (x, y u; at height h m), or a wall or pier near. */
export type LipTest = (x: number, y: number, h: number) => string | null;

/**
 * Stations along a line every LIP.step m (u in, u out), each with its way out (unit, the drop's side: right of the
 * way it runs), the normals eased over a few stations so the grid's stair-stepped diagonals read as one bearing.
 */
export function stations(pts: number[][]): { p: Pt; out: Pt; d: number }[] {
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = at[at.length - 1], step = LIP.step * M, n = Math.max(1, Math.round(L / step)), out: { p: Pt; out: Pt; d: number }[] = [];
  if (L < 1e-6) return out;
  let s = 0;
  const pos = (t: number): Pt => {
    while (s < at.length - 2 && at[s + 1] < t) s++;
    const f = (t - at[s]) / Math.max(1e-9, at[s + 1] - at[s]);
    return [pts[s][0] + (pts[s + 1][0] - pts[s][0]) * f, pts[s][1] + (pts[s + 1][1] - pts[s][1]) * f];
  };
  const ps = Array.from({ length: n + 1 }, (_, k) => pos((L * k) / n));
  const W = 3;
  for (let k = 0; k <= n; k++) {
    const a = ps[Math.max(0, k - W)], b = ps[Math.min(n, k + W)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    // (the cliff kit lays its face on the left of the way of +z... the water on the run's right: (-dy, dx) with y down the plan)
    out.push({ p: ps[k], out: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l], d: (L * k) / n / M });
  }
  return out;
}

/**
 * Every lip, by the lawn it belongs to (`fi:pi`, LipTest): a geometry in world units with attribute aSoil (0 turf, 1
 * earth), for kit-render.ts to add to that lawn's floor mesh; and the tufts that hang over them. A run is broken wherever
 * `ok` fails (paving on top, a wall or a ramp at hand), and each piece tapers to nothing over LIP.taper at its ends, so
 * it dies into the masonry rather than poking through it.
 */
export function cliffLips(runs: LipRun[], ok: LipTest): { geos: Map<string, THREE.BufferGeometry>; tufts: FootTuft[]; stations: number; tris: number } {
  const by = new Map<string, { pos: number[]; soil: number[]; idx: number[] }>(), tufts: FootTuft[] = [];
  const R = ROWS.length;
  let count = 0, tris = 0;
  runs.forEach((run, ri) => {
    const st = stations(run.pts);
    // pieces: runs of stations that pass, on one lawn
    const pieces: { key: string; st: typeof st }[] = [];
    let cur: typeof st = [], curKey = '';
    const close = () => { if (cur.length > 1) pieces.push({ key: curKey, st: cur }); cur = []; };
    for (const s of st) {
      const key = ok(s.p[0] - s.out[0] * 0.4, s.p[1] - s.out[1] * 0.4, run.h);
      if (key !== curKey) { close(); curKey = key ?? ''; }
      if (key) cur.push(s);
    }
    close();
    for (const { key, st: pc } of pieces) {
      let b = by.get(key);
      if (!b) by.set(key, (b = { pos: [], soil: [], idx: [] }));
      const { pos, soil, idx } = b, d0 = pc[0].d, d1 = pc[pc.length - 1].d, b0 = pos.length / 3, y0 = run.h;
      pc.forEach((s, k) => {
        // (a low bank's lip in scale with it: full from a 4 m drop, a sixth of it on a knee-high one)
        const end = Math.min(1, (s.d - d0) / LIP.taper, (d1 - s.d) / LIP.taper), tt = Math.sqrt(Math.max(0, end)), t = tt * dropScale(run.drop);
        const reach = (LIP.reach[0] + (LIP.reach[1] - LIP.reach[0]) * along(s.d, 1.3, ri)) * t * (run.inset ? LIP.inset : 1);
        const band = (LIP.soil[0] + (LIP.soil[1] - LIP.soil[0]) * along(s.d, 0.9, ri + 50)) * t * (run.inset ? LIP.inset : 1);
        ROWS.forEach(([a, dy, e], r) => {
          const out = a < 0 ? a : a * reach, down = r < 3 ? dy * Math.max(t, 0.3) : r < 5 ? dy * t : -0.3 * t - band * dy;
          pos.push(s.p[0] + s.out[0] * out * M, (y0 + down) * M, s.p[1] + s.out[1] * out * M);
          soil.push(e);
        });
        if (k) for (let r = 0; r < R - 1; r++) { const a0 = b0 + (k - 1) * R + r, a1 = b0 + k * R + r; idx.push(a0, a0 + 1, a1, a1, a0 + 1, a1 + 1); }
        // tufts rooted on the lawn just behind the edge, hanging over it: fuller where the lip dips low and short
        const dip = 1 - along(s.d, 1.3, ri), rx = s.p[0] - s.out[0] * 0.5, ry = s.p[1] - s.out[1] * 0.5;
        if (tt > 0.5 && hash(s.p[0] * 3.1, s.p[1] * 1.7) < 0.2 + 0.45 * dip) tufts.push({ x: rx + s.out[0] * 0.15 * M, y: ry + s.out[1] * 0.15 * M, h: run.h, nx: s.out[0], ny: s.out[1], s: 0.9 + 0.5 * dip * hash(s.p[1] * 2.3, s.p[0] * 0.9) + 0.3 * dip });
      });
      count += pc.length;
    }
  });
  const geos = new Map<string, THREE.BufferGeometry>();
  for (const [key, { pos, soil, idx }] of by) {
    if (!idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSoil', new THREE.Float32BufferAttribute(soil, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geos.set(key, geo);
    tris += idx.length / 3;
  }
  return { geos, tufts, stations: count, tris };
}

/** A scene as the lip reads it: its floors and the instances standing in it (kit-render.ts KitData). */
type Scene = { floors: { h: number; mat: string; polys: number[][][][] }[]; instances: { p: string; x: number; y: number; x2?: number; y2?: number; h: number; low?: number; inset?: number | boolean; pts?: number[][] }[] };

/** A ring for quick inside tests: its edges binned by the 1 u band of y they cross (a lawn's ring runs to over a thousand points). */
type Ring = { pts: number[][]; rows: Map<number, number[]> };
const ringOf = (pts: number[][]): Ring => {
  const rows = new Map<number, number[]>();
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = Math.floor(Math.min(pts[i][1], pts[j][1])), b = Math.floor(Math.max(pts[i][1], pts[j][1]));
    for (let r = a; r <= b; r++) { const l = rows.get(r); if (l) l.push(i); else rows.set(r, [i]); }
  }
  return { pts, rows };
};
const inRing = (x: number, y: number, ring: Ring) => {
  let inside = false;
  const p = ring.pts, n = p.length;
  for (const i of ring.rows.get(Math.floor(y)) ?? []) {
    const [xi, yi] = p[i], [xj, yj] = p[(i + n - 1) % n];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/**
 * Every cliff top in a scene that may get a lip (cliff.face), and the test each station must pass: the floor just
 * behind it at the cliff's height is lawn (`meadow`), and no wall, parapet, pier, steps or ramp (edge, sweep, joint,
 * connector) stands within LIP.wall u of it.
 */
export function lipPlan(scene: Scene): { runs: LipRun[]; ok: LipTest } {
  const runs = scene.instances.filter((i) => i.p === 'cliff.face' && i.pts && i.pts.length >= 2).map((i) => ({ pts: i.pts!, h: i.h, drop: i.low != null ? i.h - i.low : undefined, inset: !!i.inset }));
  // each lawn's rings with their boxes, so a station only walks the rings round it
  const lawns = scene.floors.flatMap((f, fi) => (f.mat !== 'meadow' ? [] : f.polys.map(([o, ...hs], pi) => {
    const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]);
    return { key: `${fi}:${pi}`, h: f.h, o: ringOf(o), hs: hs.map(ringOf), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  })));
  // the walls and their kin, binned by C u, as segments (a point is a segment of no length)
  const C = 4, bins = new Map<string, number[][]>();
  for (const i of scene.instances) {
    if (!/^(edge|sweep|joint|connector)\./.test(i.p)) continue;
    const s = [i.x, i.y, i.x2 ?? i.x, i.y2 ?? i.y];
    for (let a = Math.floor((Math.min(s[0], s[2]) - LIP.wall) / C); a <= Math.floor((Math.max(s[0], s[2]) + LIP.wall) / C); a++)
      for (let b = Math.floor((Math.min(s[1], s[3]) - LIP.wall) / C); b <= Math.floor((Math.max(s[1], s[3]) + LIP.wall) / C); b++) {
        const k = `${a},${b}`; bins.set(k, [...(bins.get(k) ?? []), s]);
      }
  }
  const nearWall = (x: number, y: number) => (bins.get(`${Math.floor(x / C)},${Math.floor(y / C)}`) ?? []).some(([ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    return Math.hypot(x - ax - dx * t, y - ay - dy * t) < LIP.wall;
  });
  const ok: LipTest = (x, y, h) => {
    const l = lawns.find((l) => Math.abs(l.h - h) < 0.05 && x >= l.box[0] && x <= l.box[2] && y >= l.box[1] && y <= l.box[3] && inRing(x, y, l.o) && !l.hs.some((r) => inRing(x, y, r)));
    return l && !nearWall(x, y) ? l.key : null;
  };
  return { runs, ok };
}
