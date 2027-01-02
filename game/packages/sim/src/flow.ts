/**
 * Which way the rivers and lakes of a land run, and how fast: potential flow from their springs and the inflows at the map's
 * edge to the lowest way out, worked out from the room when it is loaded. The sim's waders, its breaking ice, and the drawn
 * pattern on the water (client world/kit-river.ts) all go by it. Derived, never state. why: code/2026-12-28-one-current
 */
import type { RoomDef } from './room';

/** Where water comes in (q > 0) or leaves: cells of the grid of 1 u, and how much. */
export interface FlowEnd { cells: number[]; q: number }

export interface Flow {
  /** The cells (of 1 u) that hold water, and each cell's place in that list, or -1. */
  cells: number[]; slot: Int32Array;
  /** u from each cell to land, and the water's half width round it. */
  far: Float32Array; half: Float32Array;
  /** Per water cell the potential, falling downstream; and what flows out of water cell c on its side s (0 +x, 1 +y, 2 -x, 3 -y), 1 being a river's plain current. */
  phi: Float64Array; ends: FlowEnd[]; flux: (c: number, s: number) => number;
}

/** Solves for x: what flows out of each cell to its four neighbours (by `through`, 1 without it) is what comes in from outside. x holds the first guess. */
function settle(x: Float64Array, source: Float64Array, next: Int32Array, through: Float64Array | null): void {
  const n = x.length, r = new Float64Array(n), d = new Float64Array(n), Ad = new Float64Array(n);
  // (a side with no neighbour counts the cell itself as one: nothing flows between the two, and the loops need not ask. They run some hundred
  // times over every cell of water, which was most of a wide land's second or two before its picture came. why: code/2027-01-02-quicker-steps)
  const at = new Int32Array(n * 4); for (let c = 0; c < n; c++) for (let s = c * 4; s < c * 4 + 4; s++) at[s] = next[s] < 0 ? c : next[s];
  /** What flows out of each cell at the heights `a`, into `to`; returns the sum of both multiplied. */
  const out = (a: Float64Array, to: Float64Array): number => {
    let sum = 0;
    if (through) for (let c = 0, s = 0; c < n; c++, s += 4) { const v = a[c]; sum += (to[c] = (v - a[at[s]]) * through[s] + (v - a[at[s + 1]]) * through[s + 1] + (v - a[at[s + 2]]) * through[s + 2] + (v - a[at[s + 3]]) * through[s + 3]) * v; }
    else for (let c = 0, s = 0; c < n; c++, s += 4) { const v = a[c]; sum += (to[c] = (v - a[at[s]]) + (v - a[at[s + 1]]) + (v - a[at[s + 2]]) + (v - a[at[s + 3]])) * v; }
    return sum;
  };
  out(x, Ad); let rr = 0, all = 0;
  for (let c = 0; c < n; c++) { d[c] = r[c] = source[c] - Ad[c]; rr += r[c] * r[c]; all += source[c] * source[c]; }
  const enough = all * 1e-5;
  for (let it = 0; it < 6000 && rr > enough && rr > 0; it++) {
    const a = rr / out(d, Ad), was = rr; rr = 0;
    for (let c = 0; c < n; c++) { x[c] += a * d[c]; r[c] -= a * Ad[c]; rr += r[c] * r[c]; }
    const b = rr / was; for (let c = 0; c < n; c++) d[c] = r[c] + b * d[c];
  }
}

/** The flow of the water on a grid of nx x ny cells of 1 u. `body` per cell: 0 dry, -1 under a bridge, else which water it is, `heightOf` high. `given`: the ends another grid of the same water found, so that both run the same way. */
export function flowOf(nx: number, ny: number, body: Int16Array, heightOf: (b: number) => number, given?: readonly FlowEnd[]): Flow {
  const N = nx * ny;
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
  const height = (c: number) => { const b = body[cells[c]]; return b > 0 ? heightOf(b) : Infinity; };
  /** The cells of a way in or out that have a side to the outside (or, of one that lies out in the water, the nearest that have). */
  const shoreOf = (list: readonly number[]): number[] => {
    const side = (c: number): boolean => { for (let s = 0; s < 4; s++) if (next[c * 4 + s] < 0) { face[c] = s; return true; } return false; }, on = list.filter(side);
    if (on.length) return on;
    const all = from(list), first = all.findIndex(side);
    return first < 0 ? [] : all.filter((c) => steps[c] === steps[all[first]] && side(c));
  };
  const found: FlowEnd[] = [], pour = (list: readonly number[], q: number): number => { const on = shoreOf(list); for (const c of on) source[c] += q / on.length; if (!on.length) return 0; found.push({ cells: list.map((c) => cells[c]), q }); return q; };
  if (given) {
    for (const e of given) pour(e.cells.map((k) => slot[k]).filter((c) => c >= 0), e.q);
    for (const g of groups) { let more = 0, less = 0; for (const c of g) if (source[c] > 0) more += source[c]; else less -= source[c]; for (const c of g) source[c] = !more || !less ? 0 : source[c] < 0 ? (source[c] * more) / less : source[c]; }
  } else for (const g of groups) {
    if (g.length < 24) continue;
    type End = { cells: number[]; h: number; wide: number; edge: boolean };
    const ends: End[] = [], seen = new Uint8Array(n);
    for (const c of g) if (rim(c) && !seen[c]) {
      const run = [c]; seen[c] = 1;
      for (let q = 0; q < run.length; q++) for (let s = 0; s < 4; s++) { const o = next[run[q] * 4 + s]; if (o >= 0 && rim(o) && !seen[o]) { seen[o] = 1; run.push(o); } }
      ends.push({ cells: run, h: height(c), wide: run.length, edge: true });
    }
    // (the ends inside the map: the farthest place from the ends known so far, again and again)
    // (how wide the water is a little way in from it: a stream's tip is slim, a pool's corner isn't)
    const inland = (c: number): End => { const all = from([c]), by = all.filter((o) => steps[o] < 10); return { cells: by.filter((o) => steps[o] < 4), h: height(c), wide: 2 * by.reduce((v, o) => Math.max(v, half[cells[o]]), 0), edge: false }; };
    if (!ends.length) { const q = from([g[0]]); ends.push(inland(q[q.length - 1])); }
    /** Does the water go on to one side only from c? (half way between two ends it goes on to both) */
    const tip = (c: number): boolean => {
      const all = from([c]), r = 4 + Math.ceil(3.2 * all.reduce((v, o) => (steps[o] < 10 ? Math.max(v, half[cells[o]]) : v), 0)), ring = all.filter((o) => steps[o] >= r && steps[o] < r + 3), left = new Uint8Array(n), line = ring.slice(0, 1); let more = ring.length - line.length;
      for (const o of ring) left[o] = 1;
      if (line.length) left[line[0]] = 0;
      for (let h = 0; h < line.length; h++) for (let s = 0; s < 4; s++) { const o = next[line[h] * 4 + s]; if (o >= 0 && left[o]) { left[o] = 0; more--; line.push(o); } }
      return !more;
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
    for (const e of ends) if (e !== out) sum += pour(e.cells, Math.max(1.5, Math.min(e.wide, 14)) * (e.edge ? 1 : 0.7));
    pour(out.cells, -sum);
  }
  // the potential: what flows into a cell flows out of it (conjugate gradients; first on blocks of 4 x 4 cells, which the cells
  // start from: a long river then settles in a few dozen rounds instead of many hundreds)
  const at = new Float64Array(n), order: number[] = [], block = new Int32Array(n);
  for (let c = 0; c < n; c++) { const k = cells[c]; at[c] = (group[c] * ((nx >> 2) + 1) + Math.floor((k % nx) / 4)) * (ny + 1) + Math.floor(Math.floor(k / nx) / 4); order.push(c); }
  order.sort((a, b) => at[a] - at[b] || a - b);
  let m = 0; for (let q = 0; q < n; q++) { if (q && at[order[q]] !== at[order[q - 1]]) m++; block[order[q]] = m; }
  if (n) m++;
  const into = new Float64Array(m), rough = new Float64Array(m), beside = new Int32Array(m * 4).fill(-1), through = new Float64Array(m * 4);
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
  const pace = (c: number) => { const a = flux(c, 0) - flux(c, 2), b = flux(c, 1) - flux(c, 3); return Math.sqrt(a * a + b * b) / 2; };
  for (const g of groups) {
    const slim = g.filter((c) => half[cells[c]] <= 11), lake = slim.length < g.length * 0.15, v = (lake ? g : slim).map(pace).sort((a, b) => a - b), mid = v[Math.floor(v.length * (lake ? 0.95 : 0.5))], by = mid > 1e-6 ? (lake ? 0.4 : 0.85) / mid : 0;
    for (const c of g) { phi[c] *= by; source[c] *= by; }
  }
  return { cells, slot, far, half, phi, flux, ends: found };
}

/** The current per cell of 1 u, from the room's corner: 1 is a river's plain one. `mid`: how near the middle of the water a cell lies, 0 at the bank to 1. `under`: 1 where the water runs on under a bridge. */
export interface Current { nx: number; ny: number; x: Float32Array; y: Float32Array; mid: Float32Array; under: Uint8Array; ends: FlowEnd[] }

/** The widest deck of a bridge, u, how near the water comes to its rails, and the shortest rails. */
const DECK = 12, RAIL = 2, LONG = 6;

const TIERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** The last few rooms', kept, oldest out first: the sim and the drawn water ask for the same one, and so does every new match there. */
const known: { def: object; current: Current }[] = [];
const KNOWN = 12;
export function currentOf(def: Pick<RoomDef, 'propRock'> & Partial<Pick<RoomDef, 'terrain' | 'height' | 'spans'>>): Current {
  const had = known.find((k) => k.def === def);
  if (had) return had.current;
  const rows = def.terrain!, gw = rows[0].length, gh = rows.length, nx = Math.ceil(gw / 2), ny = Math.ceil(gh / 2), body = new Int16Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let wet = 0, tier = 0;
    for (let q = 0; q < 4; q++) { const x = i * 2 + (q & 1), y = j * 2 + (q >> 1); if (y < gh && (rows[y][x] === '~' || rows[y][x] === '=')) { wet++; tier = Math.max(0, TIERS.indexOf(def.height?.rows[y][x] ?? '0')); } }
    if (wet > 1) body[j * nx + i] = tier + 1;
  }
  // a bridge's deck: what lies between two rails side by side with water beyond each
  const rails: [boolean, number, number, number][] = [], under = new Uint8Array(nx * ny);   // (along x?, where across, from, to)
  for (const [ax, ay, bx, by] of def.propRock) if (ax === bx || ay === by) rails.push(ay === by ? [true, ay, Math.min(ax, bx), Math.max(ax, bx)] : [false, ax, Math.min(ay, by), Math.max(ay, by)]);
  rails.sort((p, q) => Number(p[0]) - Number(q[0]) || p[1] - q[1] || p[2] - q[2] || p[3] - q[3]);
  let n = 0;
  for (const r of rails) { const l = n ? rails[n - 1] : r; if (n && l[0] === r[0] && l[1] === r[1] && r[2] <= l[3] + 0.3) l[3] = Math.max(l[3], r[3]); else rails[n++] = [...r]; }
  rails.length = n;
  const cell = (flat: boolean, u: number, v: number): number => { const i = Math.floor((flat ? u : v) + gw / 4), j = Math.floor((flat ? v : u) + gh / 4); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
  /** From where to where along rail `r` there is water on that `side` of it. */
  const wetBy = (r: readonly [boolean, number, number, number], side: number): [number, number] | null => {
    let a = Infinity, b = -Infinity;
    for (let u = r[2] + 0.5; u < r[3]; u++) for (let v = 0; v <= RAIL; v++) if (body[cell(r[0], u, r[1] + side * v)] > 0) { a = Math.min(a, u); b = Math.max(b, u); }
    return b < a ? null : [a, b];
  };
  for (let p = 0; p < n; p++) { const near = rails[p][3] - rails[p][2] >= LONG ? wetBy(rails[p], -1) : null; if (near) for (let q = p + 1; q < n && rails[q][0] === rails[p][0] && rails[q][1] - rails[p][1] <= DECK; q++) {
    const from = Math.max(rails[p][2], rails[q][2]), to = Math.min(rails[p][3], rails[q][3]), flat = rails[p][0], far = wetBy(rails[q], 1), wide = rails[q][1] - rails[p][1];
    if (to - from < LONG || wide < RAIL || !far) continue;
    // (its banks run on under the deck, from where they meet the one rail to where they meet the other)
    for (let v = rails[p][1] - RAIL; v <= rails[q][1] + RAIL; v++) { const k = Math.max(0, Math.min(1, (v - rails[p][1]) / wide)), a = near[0] + (far[0] - near[0]) * k, b = near[1] + (far[1] - near[1]) * k; for (let u = from + 0.5; u < to; u++) if (u > a - 0.6 && u < b + 0.6) { const c = cell(flat, u, v); if (c >= 0 && !body[c]) under[c] = 1; } }
  } }
  // (and one laid at an angle, which the room names: its banks run on under it the same way)
  for (const [x, y, ux, uy, long, wide] of def.spans ?? []) {
    const cellAt = (u: number, v: number): number => { const i = Math.floor(x + ux * u - uy * v + gw / 4), j = Math.floor(y + uy * u + ux * v + gh / 4); return i < 0 || j < 0 || i >= nx || j >= ny ? -1 : j * nx + i; };
    const beside = (side: number): [number, number] | null => { let a = Infinity, b = -Infinity; for (let u = -long; u <= long; u += 0.5) if (body[cellAt(u, side * (wide + 1))] > 0) { a = Math.min(a, u); b = Math.max(b, u); } return b < a ? null : [a, b]; };
    const near = beside(-1), far = beside(1); if (!near || !far) continue;
    for (let v = -wide - 1; v <= wide + 1; v += 0.5) { const k = (v + wide + 1) / (2 * wide + 2), a = near[0] + (far[0] - near[0]) * k, b = near[1] + (far[1] - near[1]) * k; for (let u = -long; u <= long; u += 0.5) if (u > a - 0.6 && u < b + 0.6) { const c = cellAt(u, v); if (c >= 0 && !body[c]) under[c] = 1; } }
  }
  for (let c = 0; c < under.length; c++) if (under[c]) body[c] = -1;
  const f = flowOf(nx, ny, body, (b) => def.height?.metres[b - 1] ?? 0), x = new Float32Array(nx * ny), y = new Float32Array(nx * ny), mid = new Float32Array(nx * ny);
  for (let c = 0; c < f.cells.length; c++) { x[f.cells[c]] = (f.flux(c, 0) - f.flux(c, 2)) / 2; y[f.cells[c]] = (f.flux(c, 1) - f.flux(c, 3)) / 2; mid[f.cells[c]] = Math.min(1, f.far[f.cells[c]] / Math.max(1, f.half[f.cells[c]])); }
  const current = { nx, ny, x, y, mid, under, ends: f.ends };
  if (known.length >= KNOWN) known.shift();
  known.push({ def, current });
  return current;
}
