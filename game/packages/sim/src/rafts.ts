/**
 * What running water does (on the lands one can wade, wade.ts): it pushes whoever stands in it, and it breaks up the ice laid on it. The ice
 * is made of plates. The current works at every plate whose downstream side lies open, hardest where it runs hardest, so the
 * first to give is mid-river at the downstream edge, and what clings to the banks goes last. A plate that gives floats off as
 * a raft that melts from its rim, carries whoever stands on it, and is smashed at a fall. Ice that touches no bank floats off
 * a moment after the last Cold on it. Water that hardly runs, a lake's, leaves its ice in peace.
 *
 * How worn each cell is lies with the floor's live cells (surf-state.ts); the rafts are a pool of the mode's (w.rafts).
 * why: design/2026-12-28-wade-and-freeze, code/2026-12-28-one-current
 */
import { ARCHETYPES } from './archetypes';
import { BODY, CELL, T, WADE } from './config';
import { DT } from './world';
import { len } from './geom';
import { chillSlowOf } from './hit';
import { cosTurns, sinTurns } from './trig';
import { cellAt } from './surfaces';
import { KIND, MAX_BODIES, SURF, alive, type Rafts, type World } from './world';
import { workAdd } from './work';

/** Rafts at once, and corners each has at the most; a corner is kept in 1/16 u from the raft's middle. */
const RAFTS = 40, CORNERS = 12;
export const RAFT_FINE = 16;
/** Ticks between two looks at the ice. */
const LOOK = 6;
/** The wear at which a plate gives. Over it, a cell's wear counts how long its sheet has touched no bank. */
export const RAFT_WORN = 60000;
const LOOSE = 65535;
/** s that ice touching no bank stays put after the last Cold on it; the mean pull it takes to move it (a lake's current, 0.4 at the most, never does); and the most of its own wading pace the water pushes a body with. */
const LETS_GO = 0.8, MOVES = 0.3, AGAINST = 0.6;
/** Of 255, how deep water has to be for a raft: its banks slope out under it. */
const SHALLOW = 55;

export const newRafts = (): Rafts => ({
  x: new Float64Array(RAFTS), y: new Float64Array(RAFTS), vx: new Float64Array(RAFTS), vy: new Float64Array(RAFTS), a: new Float64Array(RAFTS), spin: new Float64Array(RAFTS), size: new Float64Array(RAFTS), reach: new Float64Array(RAFTS),
  t: new Int32Array(RAFTS), lasts: new Int32Array(RAFTS), n: new Uint8Array(RAFTS), hull: new Int8Array(RAFTS * CORNERS * 2),
});

/** A plate's own number out of its place on the plates' grid (a, b); the client's shader draws the cracks by the same sum (view3d/wade.ts). */
const hash = (a: number, b: number): number => { let h = Math.imul(a, 0x27d4eb2d) ^ Math.imul(b, 0x165667b1); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return (h ^ (h >>> 12)) >>> 0; };
/** The plate that floor cell (i, j) belongs to: the nearest of the scattered middles, one in each square of WADE.plate u. */
function plateOf(i: number, j: number): number {
  const x = ((i + 0.5) * CELL) / WADE.plate, y = ((j + 0.5) * CELL) / WADE.plate, a = Math.floor(x), b = Math.floor(y);
  let best = 9, at = 0;
  for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) {
    const h = hash(a + u, b + v), dx = a + u + 0.15 + (0.7 * (h & 1023)) / 1024 - x, dy = b + v + 0.15 + (0.7 * ((h >>> 10) & 1023)) / 1024 - y, d = dx * dx + dy * dy;
    if (d < best) { best = d; at = (b + v + 1) * 65536 + a + u + 1; }
  }
  return at;
}

/** How much of raft k's breadth is left, 1 when new. */
export const raftLeft = (r: Rafts, k: number): number => { const u = Math.min(1, r.t[k] / r.lasts[k]); return 1 - 0.75 * u * u; };
/** The raft under (x, y), or -1. */
export function raftAt(w: World, x: number, y: number): number {
  const r = w.rafts;
  if (!r) return -1;
  for (let k = 0; k < RAFTS; k++) {
    const dx = x - r.x[k], dy = y - r.y[k], far = r.reach[k];
    if (!r.lasts[k] || dx > far || dy > far || dx < -far || dy < -far) continue;
    const s = RAFT_FINE / raftLeft(r, k), c = cosTurns(r.a[k]), n = sinTurns(r.a[k]), px = (dx * c + dy * n) * s, py = (dy * c - dx * n) * s, h = k * CORNERS * 2, m = r.n[k];
    let on = true;
    for (let q = 0; on && q < m; q++) { const i = h + q * 2, o = h + ((q + 1) % m) * 2; on = (r.hull[o] - r.hull[i]) * (py - r.hull[i + 1]) - (r.hull[o + 1] - r.hull[i + 1]) * (px - r.hull[i]) >= 0; }
    if (on) return k;
  }
  return -1;
}
/** Raft k's corner q as it lies now: [x, y] from its middle. */
export function raftCorner(r: Rafts, k: number, q: number): [number, number] {
  const s = raftLeft(r, k) / RAFT_FINE, c = cosTurns(r.a[k]), n = sinTurns(r.a[k]), x = r.hull[(k * CORNERS + q) * 2] * s, y = r.hull[(k * CORNERS + q) * 2 + 1] * s;
  return [x * c - y * n, x * n + y * c];
}

/** The current at (x, y): 1 is a river's plain one. */
export function currentAt(w: World, x: number, y: number): readonly [number, number] {
  const f = w.terrain.current;
  if (!f) return STILL;
  const i = Math.floor(x + w.dims.w / 2), j = Math.floor(y + w.dims.h / 2), c = j * f.nx + i;
  return i < 0 || j < 0 || i >= f.nx || j >= f.ny ? STILL : [f.x[c], f.y[c]];
}
const STILL = [0, 0] as const;
/** How near mid-stream (x, y) lies, 0 at the bank to 1: the current drags along its banks, so it works at the ice there the least. */
function midway(w: World, x: number, y: number): number { const f = w.terrain.current!, i = Math.floor(x + w.dims.w / 2), j = Math.floor(y + w.dims.h / 2); return i < 0 || j < 0 || i >= f.nx || j >= f.ny ? 0 : f.mid[j * f.nx + i]; }

/** What moves body `i` along though it doesn't walk, u/s: the raft it stands on, or the water it stands in (the deeper the more, but never as fast as it wades itself; none in the churn under a fall, or nobody could climb one, and none for a wizard who is down, whom a friend has to reach). */
export function carried(w: World, i: number): readonly [number, number] {
  const r = w.rafts, b = w.bodies, x = b.x[i], y = b.y[i], c = cellAt(w, x, y);
  if (!r || c < 0 || !w.terrain.depth[c] || w.surf.kind[c] === SURF.floe) return STILL;
  const k = raftAt(w, x, y);
  if (k >= 0) return [r.vx[k], r.vy[k]];
  if (w.terrain.churn[c] || b.down[i] || b.downed[i]) return STILL;
  const [vx, vy] = currentAt(w, x, y), v = len(vx, vy), deep = w.terrain.depth[c] / 255, own = (b.kind[i] === KIND.wizard ? BODY.walkSpeed : ARCHETYPES[b.arch[i]].speed) * BODY.pace * (1 - WADE.slow * deep) * (1 - chillSlowOf(b.chill[i])), by = v ? Math.min(Math.min(v, 1.5) * WADE.push * WADE.current * deep, AGAINST * own) / v : 0;
  return [vx * by, vy * by];
}

/** Fire on the cell at (x, y) eats at the raft there. */
export function thawRaft(w: World, x: number, y: number): void { const k = raftAt(w, x, y); if (k >= 0) w.rafts!.t[k] += T(0.2); }

/** Does the water go on at (x, y), `deep` enough (0 to 255): open, or under a bridge? */
function floats(w: World, x: number, y: number, deep = 1): boolean {
  const c = cellAt(w, x, y);
  return c >= 0 && (w.terrain.depth[c] >= deep || under(w, x, y));
}
function under(w: World, x: number, y: number): boolean { const f = w.terrain.current!, i = Math.floor(x + w.dims.w / 2), j = Math.floor(y + w.dims.h / 2); return i >= 0 && j >= 0 && i < f.nx && j < f.ny && f.under[j * f.nx + i] === 1; }

/** Every tick, before the bodies move: the rafts drift, and the ice is looked over now and then. */
export function tickRafts(w: World): void {
  if (!w.rafts) return;
  if (w.live.n && w.clock[0] % LOOK === 0) breakUp(w);
  drift(w, w.rafts);
}

function drift(w: World, r: Rafts): void {
  for (let k = 0; k < RAFTS; k++) {
    if (!r.lasts[k]) continue;
    workAdd('rafts', 1);
    const x = r.x[k], y = r.y[k], c = cellAt(w, x, y);
    if (!floats(w, x, y, SHALLOW)) r.t[k] += 4;   // (aground)
    if (++r.t[k] >= r.lasts[k] || c < 0) { r.lasts[k] = 0; continue; }
    if (w.terrain.churn[c]) { r.lasts[k] = 0; continue; }   // (it breaks on its way down a fall)
    let [a, b] = currentAt(w, x, y);
    a *= WADE.current; b *= WADE.current;
    const wide = r.size[k] * raftLeft(r, k), v = len(a, b);
    // round what stands in its way, and off the banks
    let px = 0, py = 0, stuck = false;
    for (let q = 0; q < r.n[k]; q++) {
      const [ox, oy] = raftCorner(r, k, q), d = len(ox, oy) || 1, dx = ox / d, dy = oy / d, far = d + 0.2, at = cellAt(w, x + dx * far, y + dy * far), dry = !floats(w, x + dx * far, y + dy * far, SHALLOW);
      if (dry || (at >= 0 && w.surf.kind[at] === SURF.floe)) { px -= dx; py -= dy; if (dry && v && (dx * a + dy * b) / v > 0.6) stuck = true; }
    }
    const p = len(px, py);
    if (p > 1e-6) {
      if (stuck) { const side = -px * b + py * a < 0 ? 1 : -1, s = side * 1.2; const sa = (-b / v) * s, sb = (a / v) * s; a = a * 0.35 + sa; b = b * 0.35 + sb; }
      a += (px / p) * 1.6; b += (py / p) * 1.6;
    }
    const l = len(a, b);
    if (l) { const ahead = cellAt(w, x + (a / l) * (wide + 0.25), y + (b / l) * (wide + 0.25)); if (ahead >= 0 && w.surf.kind[ahead] === SURF.floe) a = b = 0; }
    for (let o = 0; o < RAFTS; o++) if (o !== k && r.lasts[o]) {
      const dx = r.x[o] - x, dy = r.y[o] - y, d = len(dx, dy), e = (wide + r.size[o] * raftLeft(r, o)) * 1.1 - d;
      if (e > 0 && d > 1e-6) { a -= (dx / d) * e * 4; b -= (dy / d) * e * 4; }
    }
    const grip = DT * 2.2;
    r.vx[k] += (a - r.vx[k]) * grip; r.vy[k] += (b - r.vy[k]) * grip;
    r.x[k] += r.vx[k] * DT; r.y[k] += r.vy[k] * DT;
    r.a[k] += r.spin[k] * DT * Math.min(1, r.t[k] * DT);
  }
}

/** The corners of the smallest hull round some cells (indices into `cells`, by x and then y), as x, y pairs in floor cells. */
function hullOf(at: readonly number[], gw: number): number[] {
  const pts: number[] = [];
  for (const c of at) { const x = c % gw, y = Math.floor(c / gw); pts.push(x, y, x + 1, y, x + 1, y + 1, x, y + 1); }
  const order = Array.from({ length: pts.length / 2 }, (_, k) => k).sort((p, q) => pts[p * 2] - pts[q * 2] || pts[p * 2 + 1] - pts[q * 2 + 1] || p - q);
  const half = (list: readonly number[]): number[] => {
    const h: number[] = [];
    for (const p of list) { const x = pts[p * 2], y = pts[p * 2 + 1]; for (let n = h.length; n > 3 && (h[n - 2] - h[n - 4]) * (y - h[n - 3]) - (h[n - 1] - h[n - 3]) * (x - h[n - 4]) <= 0; n = h.length) h.length = n - 2; h.push(x, y); }
    h.length -= 2;
    return h;
  };
  return [...half(order), ...half(order.reverse())];
}
const areaOf = (h: readonly number[]): number => { let a = 0; for (let i = 0; i < h.length; i += 2) { const o = (i + 2) % h.length; a += h[i] * h[o + 1] - h[o] * h[i + 1]; } return a / 2; };

/** These cells' ice leaves the floor and floats off as one raft. */
function cut(w: World, at: readonly number[]): void {
  const s = w.surf, r = w.rafts!, gw = w.dims.gw;
  for (const c of at) { s.kind[c] = SURF.none; s.life[c] = 0; s.heat[c] = 0; s.wear[c] = 0; }
  at = at.filter((c) => w.terrain.depth[c] >= SHALLOW);   // (what lies on the bank's slope just goes)
  if (at.length < 4) return;
  let h = hullOf(at, gw), x = 0, y = 0;
  // (the corners that say least go, down to as many as a raft keeps)
  while (h.length > CORNERS * 2) {
    let least = Infinity, gone = 0; const n = h.length;
    for (let i = 0; i < n; i += 2) { const p = (i + n - 2) % n, q = (i + 2) % n, a = Math.abs((h[i] - h[p]) * (h[q + 1] - h[p + 1]) - (h[i + 1] - h[p + 1]) * (h[q] - h[p])); if (a < least) { least = a; gone = i; } }
    h = h.filter((_, i) => i !== gone && i !== gone + 1);
  }
  for (const c of at) { x += (c % gw) + 0.5; y += Math.floor(c / gw) + 0.5; }
  x /= at.length; y /= at.length;
  // a free place, or that of the raft with the least left, one that carries somebody last of all
  const ridden = new Uint8Array(RAFTS);
  if (r.lasts.every((l) => l > 0)) for (let i = 0; i < MAX_BODIES; i++) if (alive(w, i)) { const on = raftAt(w, w.bodies.x[i], w.bodies.y[i]); if (on >= 0) ridden[on] = 1; }
  let k = 0, left = Infinity;
  for (let q = 0; q < RAFTS && left >= 0; q++) { const l = r.lasts[q] ? r.lasts[q] - r.t[q] + ridden[q] * 1e6 : -1; if (l < left) { left = l; k = q; } }
  const size = Math.sqrt((at.length * CELL * CELL) / 3.14159);
  let reach = 0;
  for (let q = 0; q < h.length; q += 2) for (const [o, m] of [[0, x], [1, y]] as const) r.hull[k * CORNERS * 2 + q + o] = Math.max(-127, Math.min(127, Math.round((h[q + o] - m) * CELL * RAFT_FINE * 0.97)));
  for (let q = 0; q < h.length; q += 2) reach = Math.max(reach, len(r.hull[k * CORNERS * 2 + q], r.hull[k * CORNERS * 2 + q + 1]) / RAFT_FINE);
  r.n[k] = h.length / 2; r.x[k] = x * CELL - w.dims.w / 2; r.y[k] = y * CELL - w.dims.h / 2; r.vx[k] = r.vy[k] = r.a[k] = 0;
  r.spin[k] = ((hash(at[0], at.length) % 7) - 3) * 0.008; r.size[k] = size; r.reach[k] = reach; r.t[k] = 0; r.lasts[k] = T(4.5 + 1.6 * size);
}

/** Wears the river's ice for LOOK ticks, and cuts loose what gives. */
function breakUp(w: World): void {
  const s = w.surf, t = w.terrain, { gw, gh } = w.dims, ice: number[] = [];
  for (let k = 0; k < w.live.n; k++) { const c = w.live.cells[k]; if (s.kind[c] === SURF.floe && t.depth[c] && !w.mode.brittle?.(w, c)) ice.push(c); }
  const n = ice.length;
  if (!n) return;
  workAdd('river ice cells', n);
  ice.sort((a, b) => a - b);   // (the list's own order differs between peers)
  const mid = (c: number): [number, number] => [((c % gw) + 0.5) * CELL - w.dims.w / 2, (Math.floor(c / gw) + 0.5) * CELL - w.dims.h / 2];
  const find = (c: number): number => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (ice[m] < c) a = m + 1; else b = m; } return a < n && ice[a] === c ? a : -1; };
  const fx = new Float64Array(n), fy = new Float64Array(n), pull = new Float64Array(n);
  for (let q = 0; q < n; q++) { const [x, y] = mid(ice[q]), [vx, vy] = currentAt(w, x, y), v = len(vx, vy); if (v) { fx[q] = vx / v; fy[q] = vy / v; } const off = 1 - midway(w, x, y); pull[q] = Math.max(0, Math.min(1, v) - WADE.still) / (1 - WADE.still) * (1 - 0.8 * off * off); }

  // the sheets, each held by the bank it touches, or by water that doesn't run
  const sheet = new Int32Array(n).fill(-1), held: boolean[] = [], sheets: number[][] = [];
  for (let q0 = 0; q0 < n; q0++) if (sheet[q0] < 0) {
    const id = sheets.length, list = [q0]; let hold = false, runs = 0;
    sheet[q0] = id;
    for (let h = 0; h < list.length; h++) {
      const c = ice[list[h]], i = c % gw, j = Math.floor(c / gw); runs += pull[list[h]];
      for (let e = 0; e < 4; e++) {
        const a = i + (e === 0 ? 1 : e === 1 ? -1 : 0), b = j + (e === 2 ? 1 : e === 3 ? -1 : 0);
        if (a < 0 || b < 0 || a >= gw || b >= gh) continue;
        const o = b * gw + a;
        if (!t.water[o]) { if (!under(w, ...mid(o))) hold = true; continue; }
        const p = s.kind[o] === SURF.floe ? find(o) : -1;
        if (p >= 0 && sheet[p] < 0) { sheet[p] = id; list.push(p); }
      }
    }
    held.push(hold || runs / list.length < MOVES); sheets.push(list);
  }
  // (a loose sheet waits till no Cold has fallen on it for a moment, or a spray would make a stream of crumbs and never a floor)
  const gone = new Uint8Array(n), waits: boolean[] = [];
  sheets.forEach((list, id) => {
    waits.push(false);
    if (held[id]) { for (const q of list) if (s.wear[ice[q]] > RAFT_WORN) s.wear[ice[q]] = 0; return; }
    let least = LOOSE;
    for (const q of list) { const c = ice[q]; s.wear[c] = Math.min(LOOSE, Math.max(RAFT_WORN, s.wear[c]) + Math.ceil(((LOOSE - RAFT_WORN) * LOOK * DT) / LETS_GO)); least = Math.min(least, s.wear[c]); }
    if (least < LOOSE) { waits[id] = true; return; }
    if (list.length >= 170) return;
    const at = list.map((q) => ice[q]), h = hullOf(at, gw);
    let far = 0; for (let i = 0; i < h.length; i += 2) far = Math.max(far, Math.abs(h[i] - h[0]), Math.abs(h[i + 1] - h[1]));
    if (at.length <= 0.8 * areaOf(h) || far * CELL > 7.5) return;
    for (const q of list) gone[q] = 1;
    cut(w, at);
  });

  // the plates
  const plate = new Float64Array(n), order: number[] = [];
  for (let q = 0; q < n; q++) { if (gone[q] || waits[sheet[q]]) continue; plate[q] = plateOf(ice[q] % gw, Math.floor(ice[q] / gw)); order.push(q); }
  order.sort((a, b) => plate[a] - plate[b] || sheet[a] - sheet[b] || a - b);
  for (let from = 0; from < order.length;) {
    let to = from; const key = plate[order[from]], id = sheet[order[from]];
    let pulls = 0, thick = 0, front = 0, open = 0;
    for (; to < order.length && plate[order[to]] === key && sheet[order[to]] === id; to++) {
      const q = order[to], [x, y] = mid(ice[q]), ox = x + fx[q] * CELL * 1.1, oy = y + fy[q] * CELL * 1.1, o = cellAt(w, ox, oy);
      pulls += pull[q]; thick += s.heat[ice[q]] / 16;
      if (o < 0 || o === ice[q] || (o >= 0 && t.water[o] && plateOf(o % gw, Math.floor(o / gw)) === key)) continue;
      front++;
      if (floats(w, ox, oy) && s.kind[o] !== SURF.floe && raftAt(w, x + fx[q] * 0.8, y + fy[q] * 0.8) < 0) open++;
    }
    const list = order.slice(from, to), m = list.length, v = pulls / m, way = front ? open / front : 0;
    from = to;
    if (!held[id]) { cut(w, list.map((q) => ice[q])); continue; }
    if (!v) continue;
    let worst = 0;
    const more = way < 0.45 ? 0 : (RAFT_WORN * LOOK * DT * v * v * way) / (WADE.gives * Math.max(1, thick / m));
    for (const q of list) {
      const c = ice[q];
      s.life[c] = Math.max(1, s.life[c] - Math.round(LOOK * (m < 6 && way > 0.3 ? 9 : 0.42 * v)));
      s.wear[c] = Math.min(RAFT_WORN, s.wear[c] + Math.round(more)); worst = Math.max(worst, s.wear[c]);
    }
    if (worst >= RAFT_WORN) cut(w, list.map((q) => ice[q]));
  }
}
