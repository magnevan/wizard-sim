/**
 * Lakes, rivers and streams of open country (a scene with country roads: kit-ground.ts grCountry), in place of
 * kit-water.ts's sea and kit-bank.ts's banks: a shore that bends instead of following the land's grid, grass and earth
 * sloping down under the water, a current that follows the river's own bends, and colour by depth.
 * - easeShores rounds the floors' shared outlines where water lies, before anything is built from them;
 * - riverSystem works out, on a grid of 1 u, the water's half width, which way it runs (potential flow from the springs
 *   and the inflows at the map's edge to the lowest way out) and its stream function;
 * - riverMesh carries those as points' attributes, so the pattern lies along the current and is never sheared;
 * - riverBanks slopes the shore, riverDress says where its stones, tufts and plants stand, and waterPlants draws those.
 * why: code/2026-12-27-rivers-that-run
 */
import * as THREE from 'three';
import { lightCards } from './card-light';
import { GROUND_U, type Scree } from './kit-ground';
import type { FootTuft } from './kit-steps';
import { LAND_U, landName } from './land-look';
import { WATER_LIVE } from './kit-water';
import { MOOD_U, moodLit } from './mood';
import { cullOnceDrawn } from './seen-once';

type Ring = number[][];
export type RiverFloor = { h: number; mat: string; polys: Ring[][] };

/** m under a lawn that a bank covers, least and most (a deeper drop is a cliff's: compile.py CLIFF_MIN). */
const DROP = [0.35, 2] as const, UPM = 1 / 0.6;
/** The shore: u its points may move when it is rounded, and how often; the bank's reach out over the water as a share of the water's half width, its least and most (u). */
export const RIVER = { ease: 1.1, passes: 10, reach: 0.42, least: 0.3, most: 2.1, /** m of depth a u out from the waterline, and the deepest */ fall: 0.42, deepest: 5, /** u a second the current runs where it runs plainly */ speed: 1.7, tile: 32 };

const ART = import.meta.glob<string>(['../../../../content/generated/textures/water-plants.webp', '../../../../content/generated/textures/stream-bed.webp'], { eager: true, query: '?url', import: 'default' });
type Painting = 'water-plants' | 'stream-bed';
const art: Partial<Record<Painting, THREE.Texture>> = {};
/** Fetch the waterside's paintings, once: wait for it before a land with rivers is built, or its reeds and pebbles come in late. One that fails leaves its plants or its bed out. */
export async function loadRiverArt(): Promise<void> {
  await Promise.all((['water-plants', 'stream-bed'] as const).map(async (name) => {
    if (art[name]) return;
    const t = await new THREE.TextureLoader().loadAsync(ART[`../../../../content/generated/textures/${name}.webp`]).catch(() => null); if (!t) return;
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (name === 'stream-bed') t.wrapS = t.wrapT = THREE.RepeatWrapping;
    art[name] = t;
  }));
}

const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Smooth noise, 0 to 1. */
const soft = (x: number, y: number): number => {
  const i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};
const key = (p: readonly number[]) => `${p[0]},${p[1]}`;

/** Is every ring's closing point left out? (a ring that repeats its first point is read without it) */
const open = (r: Ring): Ring => (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r);

/**
 * The floors with the water's outline rounded: each point it shares with the land is moved toward its neighbours', in
 * every floor that has it, so no gap opens. Left where they are: the map's edge, a bridge, a fall's lip and whatever `keep` names.
 */
export function easeShores<F extends RiverFloor>(floors: readonly F[], size: readonly number[], keep: (x: number, y: number) => boolean, lawn: (mat: string) => boolean): F[] {
  const near = new Map<string, Set<string>>(), at = new Map<string, number[]>(), wet = new Map<string, number>(), hard = new Set<string>();
  floors.forEach((f, n) => { for (const r of f.polys.flat()) { const ring = open(r), small = f.mat === 'water' && [0, 1].some((a) => { const v = ring.map((p) => p[a]); return Math.max(...v) - Math.min(...v) < RIVER.ease * 4; }); ring.forEach((p, i) => {
    const k = key(p); if (small) hard.add(k);   // (a puddle would close up)
    if (f.mat !== 'water') { if (!lawn(f.mat)) hard.add(k); return; }
    if (wet.has(k) && wet.get(k) !== n) hard.add(k);
    wet.set(k, n); at.set(k, [p[0], p[1]]);
    const s = near.get(k) ?? new Set<string>(); near.set(k, s); s.add(key(ring[(i + 1) % ring.length])).add(key(ring[(i + ring.length - 1) % ring.length]));
  }); } });
  const fixed = (k: string, p: number[]) => hard.has(k) || p[0] < 0.01 || p[1] < 0.01 || p[0] > size[0] - 0.01 || p[1] > size[1] - 0.01 || keep(p[0], p[1]);
  const free = [...at].filter(([k, p]) => !fixed(k, p)).map(([k, p]) => ({ k, from: [...p] }));
  for (let n = 0; n < RIVER.passes; n++) {
    const next = free.map(({ k, from }) => {
      const p = at.get(k)!, s = [...near.get(k)!].map((q) => at.get(q)!); let x = 0, y = 0; for (const q of s) { x += q[0] / s.length; y += q[1] / s.length; }
      let dx = p[0] + (x - p[0]) * 0.6 - from[0], dy = p[1] + (y - p[1]) * 0.6 - from[1]; const l = Math.hypot(dx, dy); if (l > RIVER.ease) { dx *= RIVER.ease / l; dy *= RIVER.ease / l; }
      return [from[0] + dx, from[1] + dy];
    });
    free.forEach(({ k }, i) => at.set(k, next[i]));
  }
  return floors.map((f) => (f.polys.flat().some((r) => r.some((p) => at.has(key(p)))) ? { ...f, polys: f.polys.map((poly) => poly.map((r) => r.map((p) => at.get(key(p)) ?? p))) } : f));
}

/** Every cell of a grid (cells of `cell` u from x0, y0) whose middle lies in a polygon. */
function fill(poly: readonly Ring[], x0: number, y0: number, cell: number, nx: number, ny: number, on: (i: number, j: number) => void): void {
  const rows = new Map<number, number[]>();
  for (const r of poly) for (let i = 0; i < r.length; i++) {
    const [ax, ay] = r[i], [bx, by] = r[(i + 1) % r.length]; if (ay === by) continue;
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by) - y0) / cell - 0.5)), j1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) - y0) / cell - 0.5) - 1);
    for (let j = j0; j <= j1; j++) { const y = y0 + (j + 0.5) * cell, x = ax + ((bx - ax) * (y - ay)) / (by - ay); (rows.get(j) ?? rows.set(j, []).get(j)!).push(x); }
  }
  for (const [j, xs] of rows) { xs.sort((a, b) => a - b); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - x0) / cell - 0.5)); i < nx && x0 + (i + 0.5) * cell < xs[q + 1]; i++) on(i, j); }
}

export interface Rivers {
  nx: number; ny: number;
  /** the water floor in each cell of 1 u, + 1 (0: dry; -1: a bridge over it) */ body: Int16Array;
  /** u from each cell to land */ far: Float32Array;
  /** the water's half width round each cell, u */ half: Float32Array;
  /** at each cell corner ((nx + 1) x (ny + 1)): the potential, the stream function (u of plain current) and the speed (1: plain current) */ along: Float32Array; across: Float32Array; speed: Float32Array;
}

/** Solves for x: what flows out of each cell to its four neighbours (by `through`, 1 without it) is what comes in from outside. x holds the first guess. */
function settle(x: Float64Array, source: Float64Array, next: Int32Array, through: Float64Array | null): void {
  const n = x.length, r = new Float64Array(n), d = new Float64Array(n), Ad = new Float64Array(n);
  const out = (a: Float64Array, to: Float64Array): void => { for (let c = 0; c < n; c++) { let v = 0; for (let s = c * 4; s < c * 4 + 4; s++) { const o = next[s]; if (o >= 0) v += through ? (a[c] - a[o]) * through[s] : a[c] - a[o]; } to[c] = v; } };
  out(x, Ad); let rr = 0, all = 0;
  for (let c = 0; c < n; c++) { d[c] = r[c] = source[c] - Ad[c]; rr += r[c] * r[c]; all += source[c] * source[c]; }
  const enough = all * 1e-5;
  for (let it = 0; it < 6000 && rr > enough && rr > 0; it++) {
    out(d, Ad); let dA = 0; for (let c = 0; c < n; c++) dA += Ad[c] * d[c];
    const a = rr / dA, was = rr; rr = 0;
    for (let c = 0; c < n; c++) { x[c] += a * d[c]; r[c] -= a * Ad[c]; rr += r[c] * r[c]; }
    const b = rr / was; for (let c = 0; c < n; c++) d[c] = r[c] + b * d[c];
  }
}

let drawn: Rivers | null = null;
/** Says which water the scene just built has, for `currentAt`; null where none runs. */
export const setCurrent = (runs: Rivers | null): void => { drawn = runs; bankTops.clear(); };
/** How fast the water of the scene last built runs at scene point (x, z): 1 is a river's plain current, 0 where there is none. */
export function currentAt(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z);
  return drawn && i >= 0 && j >= 0 && i < drawn.nx && j < drawn.ny && drawn.body[j * drawn.nx + i] ? drawn.speed[j * (drawn.nx + 1) + i] : 0;
}

/** Where the water of a scene runs, and how wide it is. */
export function riverSystem(floors: readonly RiverFloor[], size: readonly number[], lawn: (mat: string) => boolean): Rivers {
  const nx = Math.ceil(size[0]), ny = Math.ceil(size[1]), N = nx * ny, body = new Int16Array(N);
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  floors.forEach((f, n) => { if (f.mat === 'water') for (const p of f.polys) fill(p, 0, 0, 1, nx, ny, (i, j) => { body[j * nx + i] = n + 1; box[0] = Math.min(box[0], i); box[1] = Math.min(box[1], j); box[2] = Math.max(box[2], i); box[3] = Math.max(box[3], j); }); });
  // (under a bridge the river runs on)
  floors.forEach((f) => { if (f.mat !== 'water' && !lawn(f.mat) && f.mat !== 'hidden') for (const p of f.polys) { const x = p[0].map((q) => q[0]), y = p[0].map((q) => q[1]); if (Math.max(...x) - Math.min(...x) < 60 && Math.max(...y) - Math.min(...y) < 60) fill(p, 0, 0, 1, nx, ny, (i, j) => { if (!body[j * nx + i]) body[j * nx + i] = -1; }); } });
  const cells: number[] = [], slot = new Int32Array(N).fill(-1);
  for (let k = 0; k < N; k++) if (body[k]) { slot[k] = cells.length; cells.push(k); }
  const n = cells.length, next = new Int32Array(n * 4).fill(-1);
  cells.forEach((k, c) => { const i = k % nx, j = Math.floor(k / nx); if (i < nx - 1) next[c * 4] = slot[k + 1]; if (j < ny - 1) next[c * 4 + 1] = slot[k + nx]; if (i > 0) next[c * 4 + 2] = slot[k - 1]; if (j > 0) next[c * 4 + 3] = slot[k - nx]; });
  const rim = (c: number) => { const k = cells[c], i = k % nx, j = Math.floor(k / nx); return i === 0 || j === 0 || i === nx - 1 || j === ny - 1; };
  // u to land (the map's edge is none), then the half width: the greatest of those near by, less the way there
  const far = new Float32Array(N), half = new Float32Array(N);
  for (let k = 0; k < N; k++) far[k] = body[k] ? 1e3 : 0;
  const pass = (a: Float32Array, better: (v: number, o: number, d: number) => number) => {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (!body[k]) continue; if (i) a[k] = better(a[k], a[k - 1], 1); if (j) { a[k] = better(a[k], a[k - nx], 1); if (i) a[k] = better(a[k], a[k - nx - 1], 1.414); if (i < nx - 1) a[k] = better(a[k], a[k - nx + 1], 1.414); } }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; if (!body[k]) continue; if (i < nx - 1) a[k] = better(a[k], a[k + 1], 1); if (j < ny - 1) { a[k] = better(a[k], a[k + nx], 1); if (i < nx - 1) a[k] = better(a[k], a[k + nx + 1], 1.414); if (i) a[k] = better(a[k], a[k + nx - 1], 1.414); } }
  };
  pass(far, (v, o, d) => Math.min(v, o + d));
  half.set(far); pass(half, (v, o, d) => Math.max(v, o - 0.6 * d));

  // each water by itself: where it comes in and where it leaves
  const source = new Float64Array(n), face = new Int8Array(n).fill(-1), group = new Int32Array(n).fill(-1), groups: number[][] = [];
  for (let c = 0; c < n; c++) if (group[c] < 0) { const g = [c], id = groups.length; group[c] = id; for (let q = 0; q < g.length; q++) for (let s = 0; s < 4; s++) { const o = next[g[q] * 4 + s]; if (o >= 0 && group[o] < 0) { group[o] = id; g.push(o); } } groups.push(g); }
  const steps = new Int32Array(n), from = (list: readonly number[]) => { const q = [...list]; steps.fill(-1); for (const c of q) steps[c] = 0; for (let h = 0; h < q.length; h++) for (let s = 0; s < 4; s++) { const o = next[q[h] * 4 + s]; if (o >= 0 && steps[o] < 0) { steps[o] = steps[q[h]] + 1; q.push(o); } } return q; };
  const height = (c: number) => { const b = body[cells[c]]; return b > 0 ? floors[b - 1].h : Infinity; };
  /** The cells of a way in or out that have a side to the outside. */
  const shoreOf = (list: readonly number[]) => list.filter((c) => { for (let s = 0; s < 4; s++) if (next[c * 4 + s] < 0) { face[c] = s; return true; } return false; });
  for (const g of groups) {
    if (g.length < 24) continue;
    type End = { cells: number[]; h: number; wide: number; edge: boolean };
    const ends: End[] = [], seen = new Set<number>();
    for (const c of g) if (rim(c) && !seen.has(c)) {
      const run = [c]; seen.add(c);
      for (let q = 0; q < run.length; q++) for (let s = 0; s < 4; s++) { const o = next[run[q] * 4 + s]; if (o >= 0 && rim(o) && !seen.has(o)) { seen.add(o); run.push(o); } }
      ends.push({ cells: run, h: height(c), wide: run.length, edge: true });
    }
    // (the ends inside the map: the farthest place from the ends known so far, again and again)
    // (how wide the water is a little way in from it: a stream's tip is slim, a pool's corner isn't)
    const inland = (c: number): End => { const all = from([c]), by = all.filter((o) => steps[o] < 10); return { cells: by.filter((o) => steps[o] < 4), h: height(c), wide: 2 * by.reduce((v, o) => Math.max(v, half[cells[o]]), 0), edge: false }; };
    if (!ends.length) { const q = from([g[0]]); ends.push(inland(q[q.length - 1])); }
    /** Does the water go on to one side only from c? (half way between two ends it goes on to both) */
    const tip = (c: number): boolean => {
      const all = from([c]), r = 4 + Math.ceil(3.2 * all.reduce((v, o) => (steps[o] < 10 ? Math.max(v, half[cells[o]]) : v), 0)), ring = all.filter((o) => steps[o] >= r && steps[o] < r + 3), left = new Set(ring), line = ring.slice(0, 1); left.delete(ring[0]);
      for (let h = 0; h < line.length; h++) for (let s = 0; s < 4; s++) { const o = next[line[h] * 4 + s]; if (left.delete(o)) line.push(o); }
      return !left.size;
    };
    const known = ends.flatMap((e) => e.cells);
    for (let tries = 0; tries < 16; tries++) {
      const q = from(known), c = q[q.length - 1];
      if (steps[c] < 26 || steps[c] < half[cells[c]] * 3) break;
      known.push(c); if (tip(c)) { const e = inland(c); ends.push(e); known.push(...e.cells); }
    }
    // it leaves at the lowest end: off the map before into the woods, and a wide one before a narrow; a round pool inside the map is a spring
    const spring = (e: End) => !e.edge && e.wide > 7;
    if (ends.length < 2 || ends.every(spring)) continue;   // (a pool stands still)
    const out = [...ends].sort((a, b) => a.h - b.h || Number(spring(a)) - Number(spring(b)) || Number(b.edge) - Number(a.edge) || b.wide - a.wide)[0];
    let sum = 0;
    for (const e of ends) if (e !== out) { const on = shoreOf(e.cells), q = Math.max(1.5, Math.min(e.wide, 14)) * (e.edge ? 1 : 0.7); for (const c of on) source[c] += q / on.length; if (on.length) sum += q; }
    const on = shoreOf(out.cells); if (!on.length) { for (const c of g) source[c] = 0; continue; }
    for (const c of on) source[c] -= sum / on.length;
  }
  // the potential: what flows into a cell flows out of it (conjugate gradients; first on blocks of 4 x 4 cells, which the cells
  // start from: a long river then settles in a few dozen rounds instead of many hundreds)
  const block = new Int32Array(n), blocks = new Map<number, number>();
  for (let c = 0; c < n; c++) { const k = cells[c], at = (group[c] * (nx >> 2) + group[c] + Math.floor((k % nx) / 4)) * (ny + 1) + Math.floor(Math.floor(k / nx) / 4); let b = blocks.get(at); if (b === undefined) blocks.set(at, (b = blocks.size)); block[c] = b; }
  const m = blocks.size, into = new Float64Array(m), rough = new Float64Array(m), beside = new Int32Array(m * 4).fill(-1), through = new Float64Array(m * 4);
  for (let c = 0; c < n; c++) {
    into[block[c]] += source[c];
    for (let s = 0; s < 4; s++) { const o = next[c * 4 + s]; if (o >= 0 && block[o] !== block[c]) { beside[block[c] * 4 + s] = block[o]; through[block[c] * 4 + s] += 0.25; } }
  }
  settle(rough, into, beside, through);
  const phi = new Float64Array(n); for (let c = 0; c < n; c++) phi[c] = rough[block[c]];
  settle(phi, source, next, null);
  // (flow runs from high phi to low; `along` grows downstream)
  const flux = (c: number, s: number): number => { const o = next[c * 4 + s]; if (o >= 0) return phi[c] - phi[o]; return face[c] === s ? -source[c] : 0; };
  // each river's plain current is 1: so fast runs the middle one of its cells (a lake's fastest reaches half that)
  const pace = (c: number) => Math.hypot(flux(c, 0) - flux(c, 2), flux(c, 1) - flux(c, 3)) / 2;
  for (const g of groups) {
    const slim = g.filter((c) => half[cells[c]] <= 11), lake = slim.length < g.length * 0.15, v = (lake ? g : slim).map(pace).sort((a, b) => a - b), mid = v[Math.floor(v.length * (lake ? 0.95 : 0.5))], by = mid > 1e-6 ? (lake ? 0.4 : 0.85) / mid : 0;
    for (const c of g) { phi[c] *= by; source[c] *= by; }
  }
  const cx = nx + 1, C = cx * (ny + 1), along = new Float32Array(C), across = new Float32Array(C), speed = new Float32Array(C), count = new Uint8Array(C), known = new Uint8Array(C);
  cells.forEach((k, c) => {
    const i = k % nx, j = Math.floor(k / nx), vx = (flux(c, 0) - flux(c, 2)) / 2, vy = (flux(c, 1) - flux(c, 3)) / 2, v = Math.hypot(vx, vy);
    for (const q of [j * cx + i, j * cx + i + 1, (j + 1) * cx + i, (j + 1) * cx + i + 1]) { along[q] -= phi[c]; speed[q] += v; count[q]++; }
  });
  for (let q = 0; q < C; q++) if (count[q]) { along[q] /= count[q]; speed[q] /= count[q]; }
  // the stream function, corner to corner along the cells' sides: it grows by what crosses each
  for (const k0 of cells) {
    const q0 = Math.floor(k0 / nx) * cx + (k0 % nx); if (known[q0]) continue;
    known[q0] = 1; const line = [q0];
    for (let h = 0; h < line.length; h++) {
      const q = line[h], i = q % cx, j = Math.floor(q / cx), at = (a: number, b: number) => (a < 0 || b < 0 || a >= nx || b >= ny ? -1 : slot[b * nx + a]);
      const go = (o: number, one: number, two: number, side: number, sign: number) => { // `one`, `two`: the cells either side; `side`: from one to two
        if ((one < 0 && two < 0) || known[o]) return;
        known[o] = 1; across[o] = across[q] + sign * (one >= 0 ? flux(one, side) : -flux(two, (side + 2) % 4)); line.push(o);
      };
      go(q + 1, at(i, j - 1), at(i, j), 1, -1); go(q - 1, at(i - 1, j - 1), at(i - 1, j), 1, 1);
      go(q + cx, at(i - 1, j), at(i, j), 0, 1); go(q - cx, at(i - 1, j - 1), at(i, j - 1), 0, -1);
    }
  }
  return { nx, ny, body, far, half, along, across, speed };
}

/** The half width of the water at a point, u. */
const halfAt = (w: Rivers, x: number, y: number): number => {
  let best = 0; const i = Math.floor(x), j = Math.floor(y);
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = i + a, q = j + b; if (p >= 0 && q >= 0 && p < w.nx && q < w.ny) best = Math.max(best, w.half[q * w.nx + p]); }
  return best;
};
/** How far (u) a bank reaches out from the land's edge at a point, before the water starts. */
export const reachAt = (w: Rivers, x: number, y: number): number => { const half = halfAt(w, x, y); return Math.min(half * 0.36, Math.max(RIVER.least, Math.min(RIVER.most, half * RIVER.reach)) * (0.45 + 0.75 * soft(x * 0.16 + 3, y * 0.16) + 0.35 * soft(x * 0.55, y * 0.55 + 9))); };

/** One edge of water, and what lies over it: a lawn at `top` (m), or null (a bridge, a cliff, a drop into other water). */
export type Shore = { ax: number; ay: number; bx: number; by: number; /** the way out over the water */ nx: number; ny: number; top: number | null; lip: boolean };

/** The shores of each piece of water, ring by ring in order; none along the map's edge. */
export function shoresOf(floors: readonly RiverFloor[], f: RiverFloor, poly: readonly Ring[], size: readonly number[], lawn: (mat: string) => boolean, lip: (ax: number, ay: number, bx: number, by: number) => boolean): Shore[][] {
  const over = new Map<string, number>();
  for (const g of floors) if (lawn(g.mat) && g.h - f.h > DROP[0] && g.h - f.h < DROP[1]) for (const r of g.polys.flat()) { const q = open(r); q.forEach((p, i) => { const o = q[(i + 1) % q.length]; over.set(`${key(p)}|${key(o)}`, g.h); over.set(`${key(o)}|${key(p)}`, g.h); }); }
  return poly.map((ring0) => {
    const ring = open(ring0), out: Shore[] = []; let area = 0;
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; area += a[0] * b[1] - b[0] * a[1]; });
    const turn = (area > 0 ? 1 : -1) * (ring0 === poly[0] ? 1 : -1);
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return;
      const edge = [0, 1].some((k) => (a[k] < 0.01 && b[k] < 0.01) || (a[k] > size[k] - 0.01 && b[k] > size[k] - 0.01)); if (edge) return;
      out.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], nx: (-(b[1] - a[1]) / l) * turn, ny: ((b[0] - a[0]) / l) * turn, top: over.get(`${key(a)}|${key(b)}`) ?? null, lip: lip(a[0], a[1], b[0], b[1]) });
    });
    return out;
  });
}

/** How far the shore field reaches, u. */
const SEE = 6;
/** The water's field over a box, every half u: R u to the waterline (SEE either side), G past a fall's lip, B how deep it is (its root, to RIVER.deepest), A the water's half width (to 12 u). */
function field(w: Rivers, shores: readonly Shore[][], poly: readonly Ring[], x0: number, y0: number, W: number, H: number): THREE.DataTexture {
  const d = new Float32Array(W * H).fill(SEE), lip = new Float32Array(W * H).fill(SEE), bank = new Uint8Array(W * H), inside = new Uint8Array(W * H), data = new Uint8Array(W * H * 4);
  fill(poly, x0 - 0.25, y0 - 0.25, 0.5, W, H, (i, j) => { inside[j * W + i] = 1; });
  for (const s of shores.flat()) {
    const dx = s.bx - s.ax, dy = s.by - s.ay, L = dx * dx + dy * dy, to = s.lip ? lip : d;
    const i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - SEE - x0) * 2)), i1 = Math.min(W - 1, Math.ceil((Math.max(s.ax, s.bx) + SEE - x0) * 2)), j0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - SEE - y0) * 2)), j1 = Math.min(H - 1, Math.ceil((Math.max(s.ay, s.by) + SEE - y0) * 2));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + i / 2 - s.ax, py = y0 + j / 2 - s.ay, t = Math.max(0, Math.min(1, (px * dx + py * dy) / L)), v = Math.hypot(px - t * dx, py - t * dy), k = j * W + i;
      if (v < to[k]) { to[k] = v; if (!s.lip) bank[k] = s.top === null ? 0 : 1; }
    }
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!inside[j * W + i] && d[j * W + i] >= SEE && lip[j * W + i] >= SEE) continue;   // (land, far from any shore: 0)
    const k = j * W + i, x = x0 + i / 2, y = y0 + j / 2, past = !inside[k] && lip[k] < d[k], q = Math.min(w.ny - 1, Math.max(0, Math.floor(y))) * w.nx + Math.min(w.nx - 1, Math.max(0, Math.floor(x)));
    const land = inside[k] || past ? d[k] : -d[k], out = land - (bank[k] && d[k] < SEE ? reachAt(w, x, y) : 0), wide = Math.max(out, d[k] >= SEE - 0.01 && inside[k] ? w.far[q] - 2 : 0);
    // (it deepens fast off its edge and then slowly, a narrow stream never far, with shoals here and there)
    const most = Math.min(RIVER.deepest, 0.35 + w.half[q] * 0.32), deep = out <= 0 ? 0 : most * (1 - Math.exp((-wide * RIVER.fall) / most)) * (0.62 + 0.76 * soft(x * 0.085 + 40, y * 0.085)) ;
    data[k * 4] = Math.round((0.5 + 0.5 * Math.max(-1, Math.min(1, out / SEE))) * 255);
    data[k * 4 + 1] = Math.round((inside[k] ? 0.5 - 0.5 * Math.min(1, lip[k]) : past ? 0.5 + 0.5 * Math.min(1, lip[k]) : 0) * 255);
    data[k * 4 + 2] = Math.round(Math.sqrt(Math.min(1, deep / RIVER.deepest)) * 255); data[k * 4 + 3] = Math.round(Math.min(1, w.half[q] / 12) * 255);
  }
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

let grain: THREE.DataTexture | null = null;
/** The water's painted grain, a tile of 256: R lumps, G threads drawn out along x, B and A the ripples' lean. */
function grainMap(): THREE.DataTexture {
  if (grain) return grain;
  const S = 256, lat = (px: number, py: number, seed: number) => { const g = Float32Array.from({ length: px * py }, (_, k) => hash(k * 1.37 + seed, seed * 7.1 + (k % 97))); return (u: number, v: number) => { const x = u * px, y = v * py, i = Math.floor(x), j = Math.floor(y), s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10), a = s(x - i), b = s(y - j), at = (p: number, q: number) => g[(((q % py) + py) % py) * px + (((p % px) + px) % px)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const lump = [lat(8, 8, 1), lat(17, 17, 2), lat(35, 35, 3), lat(71, 71, 4)], thread = [lat(5, 26, 5), lat(9, 53, 6), lat(19, 107, 7)], bend = [lat(4, 4, 8), lat(7, 7, 9)], wave = [lat(11, 14, 10), lat(23, 29, 11), lat(47, 59, 12)];
  const high = new Float32Array(S * S), data = new Uint8Array(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = i / S, v = j / S; high[j * S + i] = wave[0](u, v) * 0.55 + wave[1](u, v) * 0.3 + wave[2](u, v) * 0.15; }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const u = i / S, v = j / S, k = j * S + i, w = v + 0.05 * (bend[0](u, v) - 0.5) + 0.02 * (bend[1](u, v) - 0.5), h = (a: number, b: number) => high[((b + S) % S) * S + ((a + S) % S)];
    // (a thread lies where smooth noise passes its half: thin, bending, never a blob)
    const line = (f: (u: number, v: number) => number, thin: number) => Math.max(0, 1 - Math.abs(f(u, w) - 0.5) * thin);
    data[k * 4] = 255 * (lump[0](u, v) * 0.42 + lump[1](u, v) * 0.29 + lump[2](u, v) * 0.18 + lump[3](u, v) * 0.11);
    data[k * 4 + 1] = 255 * Math.min(1, line(thread[0], 9) * 0.55 + line(thread[1], 7) * 0.4 * (0.4 + lump[0](u, v)) + line(thread[2], 5) * 0.2);
    data[k * 4 + 2] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (h(i + 1, j) - h(i - 1, j)) * 9)); data[k * 4 + 3] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (h(i, j + 1) - h(i, j - 1)) * 9));
  }
  grain = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true;
  return grain;
}

const DECL = /* glsl */ `
varying vec3 vWPos; varying vec3 vRun;   // along, across, speed
`;
const FRAG_DECL = /* glsl */ `${DECL}
uniform sampler2D rvField, rvGrain, rvBed; uniform vec4 rvBox, mdSun; uniform float wTime, grLand; uniform vec3 wShallow, wDeep, wSky;
vec3 rvN; float rvFoam, rvStill; vec3 rvSheen;
`;
const FRAG = /* glsl */ `
vec4 rf = texture2D(rvField, (vWPos.xz - rvBox.xy) / rvBox.zw);
float t = wTime, still = 1.0 - smoothstep(0.1, 0.34, vRun.z), run = min(vRun.z, 1.5); rvStill = still;
vec4 broad = texture2D(rvGrain, vWPos.xz * 0.017 + vec2(t * 0.004, -t * 0.003));
// the waterline breathes a little up and down the bank
float d = (rf.r - 0.5) * ${(SEE * 2).toFixed(1)} + 0.07 * sin(t * 1.1 + broad.r * 40.0), deep = rf.b * rf.b * ${RIVER.deepest.toFixed(1)};
float broadK = smoothstep(0.12, 0.45, rf.a);   // a stream has little room for foam, and shows its colour in little water
deep *= mix(2.6, 1.0, broadK);
if (rf.g > 0.5 || d < -0.12) discard;
// the current's own frame: along and across it, in u. The pattern is carried downstream in two turns that fade into each other, so
// each place moves at its own speed and nothing is ever drawn out of shape
vec2 q = vRun.xy; float turn = t * 0.38 + broad.g * 1.5, p0 = fract(turn), p1 = fract(turn + 0.5), mixK = abs(p0 * 2.0 - 1.0), go = ${(RIVER.speed / 0.38).toFixed(2)} * run * run;
vec2 q0 = q - vec2(go * (p0 - 0.5), 0.0), q1 = q - vec2(go * (p1 - 0.5), 0.0) + vec2(3.7, 1.3);
vec2 L = vec2(0.016, 0.08);
vec4 g0 = texture2D(rvGrain, q0 * L), g1 = texture2D(rvGrain, q1 * L), g = mix(g0, g1, mixK);
// where it stands nearly still (a lake): two sets of ripples crossing, on the wind
vec4 s0 = texture2D(rvGrain, vWPos.xz * 0.055 + vec2(t * 0.011, t * 0.006)), s1 = texture2D(rvGrain, vWPos.zx * 0.083 + vec2(-t * 0.009, t * 0.012));
vec2 lean = mix((g.ba - 0.5) * (0.7 + 0.7 * run), (s0.ba + s1.ba - 1.0) * 0.4, still);
rvN = normalize(vec3(-lean.x * 1.5, 1.0, -lean.y * 1.5));
// the bed: silt and stones, seen through the water; then the water's own colour, darker and bluer the deeper it is
vec3 bed = texture2D(rvBed, vWPos.xz * 0.14 + lean * 0.05).rgb * vec3(0.9, 0.76, 0.56) * (0.4 + 0.35 * broadK);
// (chalk's bed is pale, the pass's grey)
if (grLand > 0.5) bed = dot(bed, vec3(0.3, 0.59, 0.11)) * (grLand > 1.5 ? vec3(0.95, 0.97, 1.0) : vec3(1.5, 1.46, 1.3));
float ripple = min(s0.r, s1.r); bed *= 0.85 + 0.9 * smoothstep(0.47, 0.56, ripple) * (1.0 - smoothstep(0.1, 1.3, deep));
vec3 T = exp(-vec3(1.9, 0.8, 0.95) * deep), body = mix(wShallow * vec3(0.5, 0.52, 0.5), wDeep * vec3(0.4, 0.27, 0.4), 1.0 - exp(-deep * deep * 0.32));
vec3 c = bed * T + body * (1.0 - T);
c *= 0.88 + 0.24 * broad.r + mix(0.12, 0.2, still) * (mix(g.r, s0.r, still) - 0.5);
// threads of foam and light drawn out along the current, thicker where it runs fast; on a lake a few short glints
float thread = g.g * smoothstep(0.42, 0.62, broad.r + 0.16 * run) , fast = smoothstep(0.5, 1.3, run);
float lines = smoothstep(0.5 - 0.2 * fast * broadK, 0.85, thread) * (1.0 - still);
c = mix(c, wShallow * 0.5 + 0.35, lines * (0.34 + 0.2 * fast) * (0.2 + 0.8 * broadK));
// the edge: a thin broken line of foam at the waterline, scraps of it drifting off where the current is strong
float n = mix(g.r, s0.r, still) * 0.6 + texture2D(rvGrain, vWPos.xz * 0.21 - t * 0.008).r * 0.4;
float rim = smoothstep(0.02, 0.1, d) * (1.0 - smoothstep(0.12, 0.34, (d + (n - 0.5) * 1.3) / (0.55 + 0.45 * broadK)));
float scraps = smoothstep(0.55, 0.62, n + 0.1 * fast) * (1.0 - smoothstep(0.3, 1.5, d)) * (1.0 - still) * broadK;
rvFoam = max(rim * (0.3 + 0.45 * broadK) * smoothstep(0.42, 0.52, n + 0.08), scraps * 0.18);
c = mix(c, vec3(0.9, 0.95, 0.9), rvFoam);
diffuseColor.rgb = c; diffuseColor.a = smoothstep(-0.1, 0.55, d + 0.25 * rvFoam);
vec3 rvV = normalize(cameraPosition - vWPos); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(rvN, rvV), 0.0), 4.0);
rvSheen = wSky * fr * 0.6 * (1.0 - rvFoam);
if (mdSun.w > 0.0) {
  vec2 sH = normalize(mdSun.xz + vec2(1e-4)); float tip = smoothstep(0.12, 0.4, dot(rvN.xz, sH));
  rvSheen += vec3(1.0, 0.86, 0.64) * mdSun.w * tip * smoothstep(0.6, 0.7, mix(g.r, s1.r, 0.5) + 0.1 * (broad.r - 0.5)) * mix(1.0, 0.7 * smoothstep(0.48, 0.66, broad.r), still) * (0.2 + 0.25 * broadK) * (1.0 - rvFoam) * smoothstep(0.1, 0.8, d);
}
`;

function riverMat(tex: THREE.Texture, box: THREE.Vector4, time: { value: number }, clear: boolean): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0, transparent: clear });
  m.name = 'river'; m.userData.clear = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { rvField: { value: tex }, rvGrain: { value: grainMap() }, rvBed: { value: art['stream-bed'] ?? null }, rvBox: { value: box }, wTime: time, grLand: LAND_U.grLand, mdSun: MOOD_U.mdSun, ...WATER_LIVE });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aRun;${DECL}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vRun = aRun;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_DECL}`).replace('#include <map_fragment>', FRAG)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + 0.3 * rvStill, 0.8, rvFoam);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mat3(viewMatrix) * rvN);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += rvSheen * diffuseColor.a;');
  };
  m.customProgramCacheKey = () => 'river-8';
  return m;
}

const box3 = new THREE.Box3();
/** A tile of water, culled by its own box; its sphere is the whole body's, so three sorts all tiles of one water alike. */
class RiverTile extends THREE.Mesh {
  override intersectsFrustum(f: THREE.Frustum): boolean { return f.intersectsBox(box3.copy(this.geometry.boundingBox!).applyMatrix4(this.matrixWorld)); }
}

/** One piece of water: cells of 1 u over it and a cell on under its banks, in tiles. Only the cells at its edge let the ground show through; the rest are
 * solid and drawn before the land, so that the card never paints what lies under a lake. `n` is its floor's place; `y` in three's. */
export function riverMesh(w: Rivers, n: number, poly: readonly Ring[], shores: readonly Shore[][], y: number, time: { value: number }): THREE.Group {
  const xs = poly[0].map((p) => p[0]), ys = poly[0].map((p) => p[1]), x0 = Math.floor(Math.min(...xs)) - 1, y0 = Math.floor(Math.min(...ys)) - 1, x1 = Math.ceil(Math.max(...xs)) + 1, y1 = Math.ceil(Math.max(...ys)) + 1;
  const W = (x1 - x0) * 2 + 1, H = (y1 - y0) * 2 + 1, tex = field(w, shores, poly, x0, y0, W, H);
  // (a texel's middle lies on its point)
  const box = new THREE.Vector4(x0 - 0.25, y0 - 0.25, W / 2, H / 2), edge = riverMat(tex, box, time, true), mid = riverMat(tex, box, time, false), out = new THREE.Group(), cx = w.nx + 1, tiles = new Map<string, number[]>();
  // (the kit's own clearing frees geometry only)
  const free = () => { tex.dispose(); edge.dispose(); mid.dispose(); };
  const mine = new Set<number>(); fill(poly, 0, 0, 1, w.nx, w.ny, (i, j) => mine.add(j * w.nx + i));
  for (const [x, y] of poly[0]) { const i = Math.min(w.nx - 1, Math.floor(x)), j = Math.min(w.ny - 1, Math.floor(y)); mine.add(j * w.nx + i); }   // (a puddle may cover no cell's middle)
  const all = new Set(mine);
  for (const k of mine) for (const b of [-1, 0, 1]) for (const a of [-1, 0, 1]) { const i = (k % w.nx) + a, j = Math.floor(k / w.nx) + b, o = j * w.nx + i; if (i >= 0 && j >= 0 && i < w.nx && j < w.ny && (!w.body[o] || w.body[o] === n + 1)) all.add(o); }
  const texel = tex.image.data as Uint8Array;
  /** Is a cell wholly out where the water hides its bed? */
  const solid = (k: number): boolean => {
    const i = ((k % w.nx) - x0) * 2, j = (Math.floor(k / w.nx) - y0) * 2;
    for (let b = 0; b <= 2; b++) for (let a = 0; a <= 2; a++) { const t = ((j + b) * W + i + a) * 4; if (!((texel[t] / 255 - 0.5) * SEE * 2 > 0.9) || texel[t + 1] > 100) return false; }
    return true;
  };
  for (const k of all) { const t = `${Math.floor((k % w.nx) / RIVER.tile)},${Math.floor(Math.floor(k / w.nx) / RIVER.tile)}${solid(k) ? ',solid' : ''}`; (tiles.get(t) ?? tiles.set(t, []).get(t)!).push(k); }
  const reach = Math.max(x1 - x0, y1 - y0);
  for (const [name, list] of tiles) {
    const at = new Map<number, number>(), pos: number[] = [], aRun: number[] = [], nor: number[] = [], idx: number[] = [];
    const corner = (q: number): number => {
      const old = at.get(q); if (old !== undefined) return old;
      const v = pos.length / 3; at.set(q, v); pos.push(q % cx, y, Math.floor(q / cx)); nor.push(0, 1, 0);
      let o = q;
      // (a corner under the bank reads the nearest that has water)
      if (!w.speed[q] && !w.along[q]) for (const s of [1, -1, cx, -cx, cx + 1, cx - 1, -cx + 1, -cx - 1]) if (w.along[q + s]) { o = q + s; break; }
      aRun.push(w.along[o] ?? 0, w.across[o] ?? 0, w.speed[o] ?? 0);
      return v;
    };
    for (const k of list) { const q = Math.floor(k / w.nx) * cx + (k % w.nx), a = corner(q), b = corner(q + 1), c = corner(q + cx), e = corner(q + cx + 1); idx.push(a, c, b, b, c, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(aRun, 3)); g.setIndex(idx);
    g.computeBoundingBox(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, y, (y0 + y1) / 2), reach);
    const deep = name.endsWith('solid'), m = new RiverTile(g, deep ? mid : edge); m.userData.free = free; if (deep) m.renderOrder = -1; m.receiveShadow = true; m.matrixAutoUpdate = false; cullOnceDrawn(m); out.add(m);
  }
  return out;
}

/** The bank's cut: how far out (a share of its reach, then u past the waterline) and how far down (a share of its drop), with its earth (LIP_EARTH, from 4: 0 grass, 1 earth, 3 wet silt). */
const CUT: readonly (readonly [number, number, number, number])[] = [[0, 0, 0, 0], [0.14, 0, 0.1, 0.05], [0.36, 0, 0.4, 0.7], [0.66, 0, 0.76, 1.2], [0.9, 0, 0.94, 2], [1, 0.15, 1.08, 2.7], [1, 0.8, 1.32, 3], [1, 1.8, 1.8, 3]];
const LAP = 0.4, STEP = 0.7, TILE = 48;

type Spot = { x: number; y: number; nx: number; ny: number; top: number | null; reach: number };
/** A ring's shore as points about STEP apart, the way out over the water smoothed along it. */
function walkShore(w: Rivers, ring: readonly Shore[]): Spot[][] {
  const pts: Spot[] = [];
  for (const [i, s] of ring.entries()) {
    const l = Math.hypot(s.bx - s.ax, s.by - s.ay), n = Math.max(1, Math.round(l / STEP)), last = ring[(i + 1) % ring.length], ends = last.ax !== s.bx || last.ay !== s.by || last.top !== s.top;
    for (let k = 0; k < n + Number(ends); k++) { const t = k / n; pts.push({ x: s.ax + (s.bx - s.ax) * t, y: s.ay + (s.by - s.ay) * t, nx: s.nx, ny: s.ny, top: s.lip ? null : s.top, reach: 0 }); }
  }
  const m = pts.length, way = pts.map((p, i) => { let x = 0, y = 0; for (let k = -4; k <= 4; k++) { const q = pts[(((i + k) % m) + m) % m], v = 5 - Math.abs(k); if (Math.hypot(q.x - p.x, q.y - p.y) > 5) continue; x += q.nx * v; y += q.ny * v; } const l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
  pts.forEach((p, i) => { [p.nx, p.ny] = way[i]; let o = reachAt(w, p.x, p.y); for (let k = 0; k < 3; k++) o = reachAt(w, p.x + p.nx * o, p.y + p.ny * o); p.reach = o; });
  // runs of one lawn's edge
  const gap = pts.findIndex((p, i) => p.top !== pts[(i + m - 1) % m].top || Math.hypot(p.x - pts[(i + m - 1) % m].x, p.y - pts[(i + m - 1) % m].y) > 2.5), turned = gap < 0 ? [...pts, pts[0]] : [...pts.slice(gap), ...pts.slice(0, gap)], runs: Spot[][] = [];
  let run: Spot[] = [];
  for (const p of turned) { const b = run[run.length - 1]; if (b && (b.top !== p.top || Math.hypot(b.x - p.x, b.y - p.y) > 2.5)) { runs.push(run); run = []; } run.push(p); }
  runs.push(run);
  return runs.filter((r) => r[0].top !== null && r.length > 1);
}

const lumpAt = (p: Spot, c: number) => (c > 1 && c < 6 ? soft(p.x * 0.9 + c * 5, p.y * 0.9) - 0.5 : 0);
/** Where the bank's cut runs through its `c`th point at a place on the shore (u); `room`: how far the water goes on from there. */
function cutAt(p: Spot, low: number, room: number, c: number): [number, number, number] {
  const [share, more, down] = CUT[c], lump = lumpAt(p, c), o = p.reach * share * (1 + 0.25 * lump) + Math.min(more, room), top = p.top! * UPM;
  return [p.x + p.nx * o, top - (p.top! - low) * UPM * Math.max(0, down + (c < 5 ? 0.14 * lump : 0)) + (c ? 0 : 0.004), p.y + p.ny * o];
}

/** The drawn banks' heights (u) every half u, a tile of the map each; NaN where there is none. */
const bankTops = new Map<string, Float32Array>(), TOPS = TILE * 2;
const topsAt = (i: number, j: number): number => bankTops.get(`${Math.floor(i / TOPS)},${Math.floor(j / TOPS)}`)?.[(j - Math.floor(j / TOPS) * TOPS) * TOPS + i - Math.floor(i / TOPS) * TOPS] ?? NaN;
/** How high (u) the bank drawn at scene point (x, z) lies, NaN where there is none: it slopes out over the water's edge, which the floors don't know. */
export function bankAt(x: number, z: number): number {
  const i = Math.floor(x * 2), j = Math.floor(z * 2), u = x * 2 - i, v = z * 2 - j; let sum = 0, all = 0;
  for (const [a, b, k] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]]) { const h = topsAt(i + a, j + b); if (h === h) { sum += h * k; all += k; } }
  return all > 0.01 ? sum / all : NaN;
}
/** Note the heights of a bank's triangles. */
function noteTops(pos: readonly number[], idx: readonly number[]): void {
  for (let t = 0; t < idx.length; t += 3) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2].flatMap((q) => [pos[idx[t + q] * 3] * 2, pos[idx[t + q] * 3 + 1], pos[idx[t + q] * 3 + 2] * 2]), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(d) < 1e-9) continue;
    for (let j = Math.ceil(Math.min(az, bz, cz)); j <= Math.max(az, bz, cz); j++) for (let i = Math.ceil(Math.min(ax, bx, cx)); i <= Math.max(ax, bx, cx); i++) {
      const u = ((bz - cz) * (i - cx) + (cx - bx) * (j - cz)) / d, v = ((cz - az) * (i - cx) + (ax - cx) * (j - cz)) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const a = Math.floor(i / TOPS), b = Math.floor(j / TOPS), k = `${a},${b}`; let tile = bankTops.get(k); if (!tile) bankTops.set(k, (tile = new Float32Array(TOPS * TOPS).fill(NaN)));
      const q = (j - b * TOPS) * TOPS + i - a * TOPS, h = u * ay + v * by + (1 - u - v) * cy; if (!(tile[q] >= h)) tile[q] = h;
    }
  }
}

/** Every bank of one piece of water, as meshes in `mat` (the meadow's, which paints aSoil's earth), a tile of the map each. */
export function riverBanks(w: Rivers, shores: readonly Shore[][], low: number, mat: THREE.Material): THREE.Mesh[] {
  const tiles = new Map<string, { pos: number[]; soil: number[]; idx: number[]; nor: number[] }>(), R = CUT.length + 1;
  for (const ring of shores) if (ring.length) for (const run of walkShore(w, ring)) for (let i = 0; i + 1 < run.length; i++) {
    const k = `${Math.floor(run[i].x / TILE)},${Math.floor(run[i].y / TILE)}`, t = tiles.get(k) ?? { pos: [], soil: [], idx: [], nor: [] }; tiles.set(k, t);
    const base = t.pos.length / 3;
    for (const p of [run[i], run[i + 1]]) {
      const top = p.top! * UPM, room = Math.max(0.1, halfAt(w, p.x, p.y) - p.reach), green = soft(p.x * 0.1 + 70, p.y * 0.1);
      t.pos.push(p.x - p.nx * LAP, top + 0.004, p.y - p.ny * LAP); t.soil.push(4); t.nor.push(0, 1, 0);
      CUT.forEach(([, , , soil], c) => {
        const lump = lumpAt(p, c);
        t.pos.push(...cutAt(p, low, room, c));
        // (here and there the grass runs right down to the water)
        t.soil.push(4 + (c > 4 ? soil : Math.max(0, soil + 0.9 * lump - 2.6 * Math.max(0, green - 0.42))));
        const lie = c < 2 ? 0.1 : c < 5 ? 0.55 : 0.3, l = Math.hypot(lie, 1); t.nor.push((p.nx * lie) / l, 1 / l, (p.ny * lie) / l);
      });
    }
    const a = run[i], b = run[i + 1], flip = (b.x - a.x) * a.ny - (b.y - a.y) * a.nx > 0;
    // (rounded, a shore can lie a little out over the floors' own water: there the land's height counts)
    noteTops([a, b].flatMap((p) => [p.x - p.nx * (RIVER.ease + 0.5), p.top! * UPM, p.y - p.ny * (RIVER.ease + 0.5), p.x, p.top! * UPM, p.y]), [0, 1, 2, 2, 1, 3]);
    for (let r = 0; r + 1 < R; r++) { const p = base + r, q = base + R + r; t.idx.push(...(flip ? [p, p + 1, q, q, p + 1, q + 1] : [p, q, p + 1, q, q + 1, p + 1])); }
  }
  return [...tiles.values()].map((t) => {
    noteTops(t.pos, t.idx);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3)); g.setAttribute('aSoil', new THREE.Float32BufferAttribute(t.soil, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((t.pos.length / 3) * 2), 2)); g.setIndex(t.idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'bank'; m.userData.noFade = true;
    return m;
  });
}

/** Where along a shore its stones gather, 0 to 1. */
const heapAt = (p: { x: number; y: number }) => soft(p.x * 0.13 + 11, p.y * 0.13 + 5);
/** How thick the gravel lies on each point of the bank's CUT from the third on, and how wet it is there; and from which heaps on (HEAP) a shore has any. */
const GRAVEL = [[0, 0], [0.75, 0], [1, 0.25], [1, 0.8], [0.9, 1], [0, 1]] as const;
/** On the pass it begins lower, or it lies on the snow; and its slate chips are all of one grey, so the sheet is cut between its own darkest and lightest. */
const SLATE = { much: [0, 0.22, 0.7, 1, 0.9, 0], cut: [0.17, 0.6] }, GRAVEL_CUT = { value: new THREE.Vector2() };
const GRAVEL_TILE = 9, HEAP = [0.27, 0.5];
let gravelMat: THREE.MeshStandardMaterial | null = null;
/** The gravel bars: painted pebbles on the bank's own shape, a tile of the map each, thinning out a pebble at a time (alphaTest on the sheet's light and dark). `sheet` is textures/river-gravel.png, or the land's own (gravel-pass, gravel-chalk). */
export function riverGravel(w: Rivers, shores: readonly Shore[][], low: number, sheet: THREE.Texture | undefined): THREE.Mesh[] {
  if (!sheet) return [];
  if (!gravelMat) {
    gravelMat = new THREE.MeshStandardMaterial({ map: sheet, vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    gravelMat.customProgramCacheKey = () => 'river-gravel';   // (by default it goes by the text of the wrappers put on every material, and the earth steps were drawn with this shader)
    gravelMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n float gvL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); if (vColor.g < 1.0 - (gvL - gvCut.x) / (gvCut.y - gvCut.x)) discard; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.52, 0.55), vColor.r);')
        .replace('#include <color_fragment>', '').replace('void main() {', 'uniform vec2 gvCut;\nvoid main() {');
      sh.uniforms.gvCut = GRAVEL_CUT;
    };
  }
  gravelMat.map = sheet;   // (one land at a time is drawn)
  const slate = landName() === 'pass', [dark, light] = slate ? SLATE.cut : [0, 0.87]; GRAVEL_CUT.value.set(dark, light);
  const tiles = new Map<string, { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }>(), R = GRAVEL.length;
  for (const ring of shores) if (ring.length) for (const run of walkShore(w, ring)) {
    let along = 0;
    // (the sheet is laid along the shore and down over the bank, by the way there: laid from above, its pebbles were drawn out down the slope)
    const far = run.map((p, i) => (along += i ? Math.hypot(p.x - run[i - 1].x, p.y - run[i - 1].y) : hash(p.x, p.y) * GRAVEL_TILE));
    const thick = run.map((p) => Math.min(1, Math.max(0, (heapAt(p) - HEAP[0]) / (HEAP[1] - HEAP[0]))));
    for (let i = 0; i + 1 < run.length; i++) {
      if (!thick[i] && !thick[i + 1]) continue;
      const k = `${Math.floor(run[i].x / TILE)},${Math.floor(run[i].y / TILE)}`, t = tiles.get(k) ?? { pos: [], nor: [], uv: [], col: [], idx: [] }; tiles.set(k, t);
      const base = t.pos.length / 3, a = run[i], b = run[i + 1], flip = (b.x - a.x) * a.ny - (b.y - a.y) * a.nx > 0;
      for (const j of [i, i + 1]) {
        const p = run[j], room = Math.max(0.1, halfAt(w, p.x, p.y) - p.reach);
        let down = 0, was: number[] | null = null;
        GRAVEL.forEach(([most, wet], c) => {
          const much = slate ? SLATE.much[c] : most;
          const [x, y, z] = cutAt(p, low, room, c + 2), l = Math.hypot(0.3, 1);
          if (was) down += Math.hypot(x - was[0], y - was[1], z - was[2]);
          was = [x, y, z];
          t.pos.push(x, y + 0.012, z); t.nor.push((p.nx * 0.3) / l, 1 / l, (p.ny * 0.3) / l); t.uv.push(far[j] / GRAVEL_TILE, down / GRAVEL_TILE); t.col.push(wet, much * thick[j], 0);
        });
      }
      for (let r = 0; r + 1 < R; r++) { const p = base + r, q = base + R + r; t.idx.push(...(flip ? [p, p + 1, q, q, p + 1, q + 1] : [p, q, p + 1, q, q + 1, p + 1])); }
    }
  }
  return [...tiles.values()].map((t) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(t.col, 3)); g.setIndex(t.idx);
    const m = new THREE.Mesh(g, gravelMat!); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'gravel'; m.userData.noFade = true; m.raycast = () => undefined;
    return m;
  });
}

/** What lies along one water's shore: stones in loose heaps with bare stretches between, and tufts at the brim and down at the water. */
export function riverDress(w: Rivers, shores: readonly Shore[][], low: number): { stones: Scree[]; tufts: FootTuft[]; plants: WaterPlant[] } {
  const stones: Scree[] = [], tufts: FootTuft[] = [], plants: WaterPlant[] = [], bare = landName() === 'pass';   // (up on the pass only sedge and low reeds grow)
  for (const ring of shores) if (ring.length) for (const run of walkShore(w, ring)) for (const p of run) {
    // (clear of where a bridge or a fall ends the bank)
    const first = run[0], last = run[run.length - 1]; if (Math.hypot(first.x - last.x, first.y - last.y) > 0.01 && [first, last].some((e) => Math.hypot(e.x - p.x, e.y - p.y) < 0.9)) continue;
    const a = hash(p.x, p.y), b = hash(p.y + 3.1, p.x), heap = heapAt(p), out = (o: number) => [p.x + p.nx * o, p.y + p.ny * o], wide = halfAt(w, p.x, p.y);
    const lay = (r: number, o: number, side: number, seed: number) => { const [x, y] = out(o); stones.push({ x: x - p.ny * side, y: y + p.nx * side, h: low - 0.05 - 0.12 * r, r, seed, wet: low }); };
    if (heap > 0.6 && a < 0.55) lay(Math.max(0.16, Math.min(wide * 0.36, 0.25 + 0.8 * b * b)), p.reach * (0.7 + 0.7 * hash(p.x + 7, p.y)), 0, hash(p.x + 1.3, p.y + 9.1));
    else if (a < 0.05) { const [x, y] = out(p.reach + 0.2); stones.push({ x, y, h: low - 0.08, r: Math.max(0.16, Math.min(wide * 0.35, 0.2 + 0.4 * b)), seed: b, wet: low }); }
    // (small ones about them, thinning out along the shore, some of them out in the shallows; the pass and the chalk hills have no light stones to lay)
    if (!landName()) for (let k = 0; k < 3; k++) if (hash(p.x + k * 5.3, p.y - k * 2.1) < 0.07 + Math.max(0, heap - 0.46) * 4) lay(Math.min(wide * 0.2, 0.13 + 0.27 * hash(p.y + k, p.x * 1.7) ** 2), p.reach * 0.6 + (0.4 + 1.1 * hash(p.x - k * 1.9, p.y * 2.3)) * Math.min(1, wide / 3), 1.2 * hash(p.y * 1.1, p.x + k * 3.7) - 0.6, hash(p.x + k, p.y + 4.4));
    const tuft = (o: number, down: number, s: number) => { const [x, y] = out(o); tufts.push({ x, y, h: p.top! - (p.top! - low) * down, nx: p.nx, ny: p.ny, s, own: true }); };
    if (hash(p.x * 3.1, p.y * 1.7) < 0.6) tuft(p.reach * 0.1, 0.04, 0.9 + 0.7 * b);
    if (hash(p.x * 1.9, p.y * 4.3) < 0.45) tuft(p.reach * (0.3 + 0.3 * b), 0.3 + 0.36 * b, 0.7 + 0.5 * a);
    // reeds in thick groups with open shore between; each group mostly of one kind, sedge and iris higher up its bank
    const group = 0.68 * soft(p.x * 0.09 + 31, p.y * 0.09) + 0.32 * soft(p.x * 0.33, p.y * 0.33 + 12), kind = soft(p.x * 0.05 + 7, p.y * 0.05 + 60), room = Math.min(1, wide / 3);
    const plant = (cell: number, o: number, down: number, s: number) => { const [x, y] = out(o); plants.push({ x, y, h: Math.max(low, p.top! - (p.top! - low) * down), cell, s: s * (0.6 + 0.4 * room) }); };
    if (bare) { if (group > 0.66 && a < 0.4) plant(b < 0.6 ? 5 : 2, p.reach * (0.7 + 0.5 * b), 0.9, 0.7 + 0.3 * b); }
    else if (group > 0.6) {
      const thick = Math.min(1, (group - 0.6) / 0.1);
      if (a < 0.35 + 0.5 * thick) plant(b > 0.45 + 0.4 * thick ? 2 : kind > 0.55 && b < 0.3 ? 3 : b < 0.35 ? 0 : 1, p.reach + 0.1 + 0.7 * hash(p.x + 5, p.y + 2) * room, 1, 0.85 + 0.35 * b);
      if (hash(p.x + 8, p.y + 6) < 0.6 * thick) plant(b < 0.4 ? 0 : b < 0.6 ? 3 : 1, p.reach * 0.85, 0.92, 0.9 + 0.3 * a);
      if (hash(p.x + 2, p.y * 1.3) < 0.22) plant(kind < 0.45 ? 4 : 5, p.reach * 0.7, 0.75, 0.75 + 0.3 * a);
    } else if (a > 0.955) plant(5, p.reach * 0.8, 0.85, 0.6 + 0.4 * b);
    // lilies, on water that hardly moves
    if (!bare && wide > 5 && soft(p.x * 0.07 + 90, p.y * 0.07) > 0.62 && hash(p.x * 2.3, p.y * 2.9) < 0.3) {
      const [x, y] = out(p.reach + 1.4 + 2.2 * b), q = Math.floor(y) * (w.nx + 1) + Math.floor(x);
      if (w.half[Math.floor(y) * w.nx + Math.floor(x)] > 4 && w.speed[q] < 0.2) plants.push({ x, y, h: low + 0.02, cell: a < 0.6 ? 6 : 7, s: 0.8 + 0.4 * a });
    }
  }
  return { stones, tufts, plants };
}

/** A plant at the water's edge: its foot (h in m), its cell on the painted sheet (0 to 3 reeds, tall, middle, young, and bulrushes; 4 iris, 5 sedge, 6 and 7 lilies) and its size. */
export type WaterPlant = { x: number; y: number; h: number; cell: number; s: number };
/** u a cell of the sheet is wide at size 1. */
const CARD = 3.1;
let plantMat: THREE.MeshLambertMaterial | null = null;
/** The plants' cards: each faces the camera, leaning back as the foot grass does, and sways from its foot (a lily not at all). */
function plantMaterial(): THREE.Material {
  if (plantMat) return plantMat;
  const m = plantMat = new THREE.MeshLambertMaterial({ color: 0xffffff, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.wpMap = { value: art['water-plants'] ?? null }; sh.uniforms.grLand = LAND_U.grLand; sh.uniforms.grTime = GROUND_U.grTime; sh.uniforms.grWind = GROUND_U.grWind;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRoot; attribute vec2 aKind; attribute vec2 aCorner; uniform float grTime, grWind; varying vec3 vWpL; varying vec2 vWpUv; varying float vWpUp, vWpX;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        vec3 wpR = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0])), wpU = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
        float cell = abs(aKind.x) - 1.0, up = aCorner.y, side = aKind.x < 0.0 ? -aCorner.x : aCorner.x;
        float sway = cell > 5.5 ? 0.0 : up * up * aKind.y * (0.02 + 0.05 * grWind) * sin(grTime * 1.3 + aRoot.x * 0.7 + aRoot.z * 0.4);
        vec3 transformed = aRoot + wpR * (aCorner.x * aKind.y + sway) + wpU * (up * aKind.y);
        vWpUp = cell > 5.5 ? 1.0 : up; vWpX = aCorner.x; vWpUv = (vec2(mod(cell, 4.0), 1.0 - floor(cell / 4.0)) + clamp(vec2(side + 0.5, up), 0.01, 0.99)) / vec2(4.0, 2.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D wpMap; uniform float grLand; varying vec3 vWpL; varying vec2 vWpUv; varying float vWpUp, vWpX;')
      .replace('#include <map_fragment>', `vec4 tx = texture2D(wpMap, vWpUv); diffuseColor.a = clamp((tx.a - 0.45) / max(fwidth(tx.a), 0.0001) + 0.5, 0.0, 1.0);
        // (a clump's foot is round, not cut off straight; its leaves are the land's green, its flowers and heads as painted)
        if (diffuseColor.a < 0.02 || vWpUp < 3.0 * vWpX * vWpX + 0.012) discard;
        float leaf = (1.0 - smoothstep(0.16, 0.26, tx.r - tx.g)) * (1.0 - smoothstep(0.35, 0.55, tx.b));
        diffuseColor.rgb = tx.rgb * mix(vec3(0.95), grLand > 1.5 ? vec3(0.62, 0.56, 0.32) : vec3(0.38, 0.6, 0.24), leaf) * mix(0.5, 1.1, smoothstep(0.0, 0.45, vWpUp));`)
      .replace('#include <opaque_fragment>', 'outgoingLight = diffuseColor.rgb * vWpL;\n#include <opaque_fragment>');
    lightCards(sh, `vWpL = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
      #ifdef MOOD_LOCAL
        vWpL += lampLight((inverse(viewMatrix) * vec4(-vViewPosition, 1.0)).xyz, inverseTransformDirection(normal, viewMatrix)) * RECIPROCAL_PI;
      #endif`, 'vec3(0.12, 0.16, 0.04)');
  };
  m.customProgramCacheKey = () => 'water-plants-4';
  moodLit(m, true);
  return m;
}
/** The plants as cards, one draw a tile of the map. */
export function waterPlants(list: readonly WaterPlant[]): THREE.Mesh[] {
  const tiles = new Map<string, WaterPlant[]>();
  for (const p of list) { const k = `${Math.floor(p.x / TILE)},${Math.floor(p.y / TILE)}`; (tiles.get(k) ?? tiles.set(k, []).get(k)!).push(p); }
  return [...tiles.values()].map((of) => {
    of.sort((a, b) => a.y - b.y);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Array(12).fill(0), 3)); g.setAttribute('aCorner', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aRoot', new THREE.InstancedBufferAttribute(new Float32Array(of.flatMap((p) => [p.x, p.h * UPM, p.y])), 3));
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(of.flatMap((p) => [(p.cell + 1) * (hash(p.x, p.y + 4) < 0.5 ? -1 : 1), p.s * CARD])), 2)); g.instanceCount = of.length;
    g.boundingSphere = new THREE.Sphere(); const box = new THREE.Box3(); for (const p of of) box.expandByPoint(new THREE.Vector3(p.x, p.h * UPM, p.y)); box.expandByScalar(CARD * 1.3).getBoundingSphere(g.boundingSphere);
    const m = new THREE.Mesh(g, plantMaterial()); m.receiveShadow = true; m.raycast = () => undefined; m.matrixAutoUpdate = false; m.name = 'water plants';
    return m;
  });
}
