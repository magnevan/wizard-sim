/**
 * Lets a compiled land settle round what stands on it: years of rain, feet and falling leaves, worked out once here so the game
 * only reads the outcome (world/settled.ts).
 *   node tools/wilds/settle.mjs trip [trip2 ...]      # reads world/kit-<scene>.json, writes game/packages/client/public/settled/<scene>.bin
 *   node tools/wilds/settle.mjs --lands            # every dealt land beside the page that hasn't settled yet (public/lands/<id>.json): writes <id>.bin next to it
 * Run it after compile.py. How the weather goes where, by the people who built there: weathering.json.
 *   rain   drops run downhill, cut bare soil and drop it where they slow or meet a wall; eaves drip a line along the walls
 *   feet   people take the easiest way between the doors, the well and the road, and an easy way is one already trodden
 *          and between the villages and camps they keep to the roads, so a busy one is worn barer than a quiet one (traffic.mjs)
 *   leaves come down round the trees, blow downwind and stay where the air is still: behind walls, against stones, in hollows
 *   moss   grows where it stays wet and shaded and nobody walks
 * Nothing here moves the floor anybody stands on: the ground's own rise and fall is only drawn, as light on it.
 * why: code/2026-12-26-land-that-settles
 */
import fs from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { traffic } from './traffic.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.join(HERE, '..', '..'), CLIENT = path.join(REPO, 'game/packages/client');
const PIECES = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/kit/kit.json'), 'utf8')).pieces, RULES = JSON.parse(fs.readFileSync(path.join(HERE, 'weathering.json'), 'utf8'));
/** u per cell: the ground map's own (kit-ground.ts CELL), and the same corner, so the two lie on each other. */
export const CELL = 0.5;
/** Years, and how far from a road or a door the ground is worked at all (u). */
const YEARS = 8, REACH = 44;
/** How much easier a trodden way is than untrodden ground (people keep to one, so a yard has a few clear tracks and not a hundred), and how wide one is (u, half). */
const PULL = 9, STRIDE = 0.55;
/** How much a year's travellers tread a road: one hardly anybody takes, and the land's busiest. */
const TRAVEL = [0.02, 0.17];
/** The wind, and the way to the low sun, both on the ground. */
const WIND = [0.94, 0.34], SUN = [-0.95, 0.3], SUN_UP = 0.65;
/** A tree's trunk and crown (u) by its piece. */
const TREES = { 'setpiece.tree-pine': [0.6, 2.6], 'setpiece.tree-oak': [0.85, 3.9], 'setpiece.tree-birch': [0.35, 2.4] };
/** What people walk to besides their own doors, and how much. */
const VISITED = { 'dress.draw-well': 1, 'dress.feast-table': 0.6, 'dress.stew-table': 0.6, 'dress.cabbage-bed': 0.6, 'dress.goblin-kitchen': 0.9, 'dress.cauldron': 0.8, 'dress.goblin-tent': 0.7, 'dress.cult-tent': 0.7, 'dress.wayside-shrine': 0.4, 'dress.signpost': 0.25, 'dress.stone-bench': 0.3, 'dress.bench': 0.3, 'dress.chair-throne': 0.5, 'dress.weapon-rack': 0.4, 'dress.straw-bales': 0.4, 'dress.supply-table': 0.5, 'dress.lookout': 0.5, 'dress.camp-gate': 0.8, 'dress.old-boat': 0.2 };

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const dice = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function noise(seed) {
  const h = (x, y) => { let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  return (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
}

/** A scene's land after YEARS: { nx, ny, x0, y0, planes }, a byte per cell in each plane of PLANES. */
export const PLANES = ['worn', 'long', 'slopeX', 'slopeY', 'leaves', 'moss', 'damp'];
export function settle(kit, name = '') {
  let last = performance.now(); const lap = (what) => { if (process.env.LAPS) console.log(what, Math.round(performance.now() - last)); last = performance.now(); };
  // ---- the grid, as kit-ground.ts buildGround lays it
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const f of kit.floors) for (const p of f.polys) for (const q of p[0]) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
  x0 -= 2; y0 -= 2; x1 += 2; y1 += 2;
  const nx = Math.ceil((x1 - x0) / CELL), ny = Math.ceil((y1 - y0) / CELL), N = nx * ny, F = () => new Float32Array(N);
  const X = (q) => x0 + ((q % nx) + 0.5) * CELL, Y = (q) => y0 + (Math.floor(q / nx) + 0.5) * CELL, cellOf = (x, y) => clamp(Math.floor((y - y0) / CELL), 0, ny - 1) * nx + clamp(Math.floor((x - x0) / CELL), 0, nx - 1);
  const round = (x, y, r, fn) => { const i0 = Math.max(0, Math.floor((x - r - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((x + r - x0) / CELL)), j0 = Math.max(0, Math.floor((y - r - y0) / CELL)), j1 = Math.min(ny - 1, Math.floor((y + r - y0) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * nx + i, x0 + (i + 0.5) * CELL, y0 + (j + 0.5) * CELL); };
  /** The country's own weather: its land's (the scene's `land`), or the usual. */
  const OPEN = { ...RULES.open, ...RULES.lands[kit.land] };
  let seed = 7; for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) | 0;
  const R = dice(seed), roll = noise(seed), fine = noise(seed + 9);

  // ---- the shelves (which floor each cell is on) and the ramps between them
  const shelf = new Int16Array(N).fill(-1);
  { const b = kit.bake.heights, all = new Uint8Array(b.nx * b.ny); let k = 0; for (let i = 0; i < b.runs.length; i += 2) { all.fill(b.runs[i], k, k + b.runs[i + 1]); k += b.runs[i + 1]; }
    for (let q = 0; q < N; q++) { const i = Math.round(X(q) / b.step), j = Math.round(Y(q) / b.step); if (i >= 0 && j >= 0 && i < b.nx && j < b.ny) shelf[q] = all[j * b.nx + i] - 1; } }
  const ramps = kit.instances.filter((it) => it.p === 'connector.flight' && it.len);
  const onRamp = new Uint8Array(N);
  for (const r of ramps) { const cx = (r.x + r.x2) / 2 + (r.dx * r.len) / 2, cy = (r.y + r.y2) / 2 + (r.dy * r.len) / 2, w = Math.hypot(r.x2 - r.x, r.y2 - r.y) / 2 + 0.4; round(cx, cy, r.len, (q, x, y) => { if (Math.abs((x - cx) * r.dx + (y - cy) * r.dy) < r.len / 2 + 1 && Math.abs((x - cx) * r.dy - (y - cy) * r.dx) < w) onRamp[q] = 1; }); }

  // ---- what stands there: how far each cell is from it (u, below 0 inside), how high it is, whose crown is over it
  const sd = F().fill(9), top = F(), crown = F(), house = new Uint8Array(N), eaves = [], trees = [], spots = [], homes = [];
  const ways = kit.instances.filter((it) => it.p === 'ground.wear' && it.pts?.length > 1), roads = ways.filter((it) => /^road-/.test(it.src ?? ''));
  /** The signed distance to a ring of corners. */
  const ringD = (P, x, y) => { let d = 1e9, inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[j], [bx, by] = P[i], l = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l); d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))); if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; } return inside ? -d : d; };
  for (const b of kit.buildings ?? []) {
    const it = kit.instances.find((i) => i.src === b.src && i.p.startsWith('building.')), look = it?.look ?? 'open', f = it ? [Math.cos(it.rot), Math.sin(it.rot)] : [0, 1];
    for (const v of b.volumes) {
      const open = v.role === 'open', cx = v.poly.reduce((a, p) => a + p[0], 0) / v.poly.length, cy = v.poly.reduce((a, p) => a + p[1], 0) / v.poly.length, r = Math.max(...v.poly.map((p) => Math.hypot(p[0] - cx, p[1] - cy))), h = ((v.top ?? 3) + 1.5) / 0.6;
      round(cx, cy, r + 9, (q, x, y) => { const d = ringD(v.poly, x, y); if (d < sd[q] && !open) sd[q] = d; if (d < 0.7) top[q] = Math.max(top[q], h); if (d < 0.2) house[q] = 1; });
      for (let i = 0, j = v.poly.length - 1; i < v.poly.length; j = i++) { const [ax, ay] = v.poly[j], [px, py] = v.poly[i], l = Math.hypot(px - ax, py - ay) || 1; let n = [(py - ay) / l, -(px - ax) / l]; if ((ax + px) / 2 * n[0] + (ay + py) / 2 * n[1] < cx * n[0] + cy * n[1]) n = [-n[0], -n[1]]; eaves.push([ax + n[0] * 0.8, ay + n[1] * 0.8, px + n[0] * 0.8, py + n[1] * 0.8, l]); }
    }
    const v = b.volumes[0].poly, cx = v.reduce((a, p) => a + p[0], 0) / v.length, cy = v.reduce((a, p) => a + p[1], 0) / v.length, out = Math.max(...v.map((p) => (p[0] - cx) * f[0] + (p[1] - cy) * f[1])) + 1;
    homes.push({ x: cx, y: cy, look });
    // (the door: in a four-cornered house's third wall and the round house's fifth, as they are drawn; else the way the house faces)
    const k = v.length === 4 ? 2 : v.length === 8 && /round/.test(it?.p ?? '') ? 4 : -1;
    if (k < 0) { spots.push({ x: cx + f[0] * out, y: cy + f[1] * out, w: 1 }); continue; }
    const [a, c] = [v[k], v[k + 1]], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, l = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1, n = [(a[1] - c[1]) / l, (c[0] - a[0]) / l], to = (mx - cx) * n[0] + (my - cy) * n[1] < 0 ? -1 : 1;
    spots.push({ x: mx + n[0] * to, y: my + n[1] * to, w: 1 });
  }
  for (const it of kit.instances) {
    const K = PIECES[it.p], T = TREES[it.p] ?? (K?.rooted && K.crown ? [K.footprint[0] * 0.3, K.shade ?? K.crown] : undefined), s = it.scale ?? 1;   // (an old tree's roots are drawn as they lie: its trunk is what stands in the way)
    if (T) {
      trees.push({ x: it.x, y: it.y, crown: T[1] * s, pine: it.p.endsWith('pine') });
      round(it.x, it.y, T[1] * s + 2, (q, x, y) => { const d = Math.hypot(x - it.x, y - it.y); sd[q] = Math.min(sd[q], d - T[0] * s); if (d < T[1] * s) crown[q] = Math.max(crown[q], 1 - (d / (T[1] * s)) ** 2); });
      continue;
    }
    const k = PIECES[it.p]; if (!/^(dress|setpiece)\./.test(it.p) || !k || k.class === 'decal' || k.grow || !k.footprint) continue;
    const w = (k.footprint[0] * s) / 2, d = (k.footprint[1] * s) / 2, c = Math.cos(it.rot), n = Math.sin(it.rot), box = k.shape !== 'round', h = (k.height ?? 1) * s;
    round(it.x, it.y, Math.hypot(w, d) + 5, (q, x, y) => { const X_ = x - it.x, Y_ = y - it.y, a = Math.abs(X_ * n - Y_ * c), b = Math.abs(X_ * c + Y_ * n), e = box ? Math.hypot(Math.max(a - w, 0), Math.max(b - d, 0)) + Math.min(0, Math.max(a - w, b - d)) : Math.hypot(X_, Y_) - Math.min(w, d); if (e + 0.35 < sd[q]) sd[q] = e + 0.35; if (e < 0) top[q] = Math.max(top[q], h); });
    // (what stands in a yard is its own household's, and village.mjs has laid their way to it)
    const visit = /^yard-/.test(it.src ?? '') ? 0 : VISITED[it.p];
    if (/goblin|cauldron|camp-gate|lookout/.test(it.p)) homes.push({ x: it.x, y: it.y, look: 'goblin-camp' });
    if (visit) spots.push({ x: it.x + c * (d + 0.8), y: it.y + n * (d + 0.8), w: visit });
  }

  // (fences and walls: nobody walks through one, however short the way would be. A bridge's rail is no hindrance on the bridge)
  const fenced = new Uint8Array(N);
  for (const it of kit.instances) if (it.p === 'fence.run' && !/^bridge-/.test(it.src ?? '')) for (const [ax, ay, , bx, by] of it.spans ?? []) { const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 3); for (let i = 0; i <= n; i++) round(ax + ((bx - ax) * i) / (n || 1), ay + ((by - ay) * i) / (n || 1), 0.55, (q) => { fenced[q] = 1; }); }

  lap('things');
  // ---- which ground is worked, and the weather each cell has: the country's own, and round houses their people's
  const live = new Uint8Array(N), near = F().fill(1e6), onWay = new Uint8Array(N);
  /** A line's points, a step of `step` u apart at most. */
  const dense = (pts, step) => pts.flatMap(([x, y], i) => { if (!i) return [[x, y]]; const [a, b] = pts[i - 1], n = Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / step)); return Array.from({ length: n }, (_, k) => [a + ((x - a) * (k + 1)) / n, b + ((y - b) * (k + 1)) / n]); });
  for (const w of ways) for (const p of dense(w.pts, 0.8)) round(...p, Math.min(w.w ?? 1.2, 6) / 2, (q) => { onWay[q] = 1; });
  for (const w of ways) for (let i = 0; i < w.pts.length; i += 1) round(...w.pts[i], REACH, (q, x, y) => { const d = Math.hypot(x - w.pts[i][0], y - w.pts[i][1]); if (d < REACH && shelf[q] >= 0) live[q] = 1; if (d < near[q]) near[q] = d; });
  for (const s of spots) round(s.x, s.y, 24, (q) => { if (shelf[q] >= 0) live[q] = 1; });
  const cells = []; for (let q = 0; q < N; q++) { const i = q % nx; if (live[q] && i > 2 && i < nx - 3 && q > 3 * nx && q < N - 3 * nx) cells.push(q); }
  const keys = Object.keys(OPEN), W = Object.fromEntries(keys.map((k) => [k, F().fill(OPEN[k])])), pull = F();
  for (const h of homes) { const r = RULES[h.look] ?? OPEN; round(h.x, h.y, 34, (q, x, y) => { const v = 1 - smooth(14, 34, Math.hypot(x - h.x, y - h.y) + (roll(x / 9, y / 9) - 0.5) * 10); if (v <= pull[q]) return; pull[q] = v; for (const k of keys) W[k][q] = OPEN[k] * (1 - v) + r[k] * v; }); }

  lap('live');
  // ---- the ground's own rise and fall (drawn only), level under houses
  const base = F(), dH = F(), wear = F(), leaves = F(), flow = F(), acc = F(), H = F(), shade = F(), calm = F(), moss = F(), damp = F(), tmp = F();
  const blur = (src, out, r) => { for (const q of cells) { let s = 0; for (let k = -r; k <= r; k++) s += src[q + k]; tmp[q] = s / (2 * r + 1); } for (const q of cells) { let s = 0, n = 0; for (let k = -r; k <= r; k++) { const p = q + k * nx; if (live[p]) { s += tmp[p]; n++; } } out[q] = s / n; } };
  for (const q of cells) { const x = X(q), y = Y(q); base[q] = (roll(x / 19, y / 19) * 2.2 + roll(x / 8 + 40, y / 8) * 0.95 + roll(x / 3.6, y / 3.6 + 9) * 0.16) * W.relief[q]; }
  for (const q of cells) { let s = 0, w = 1; const x = X(q), y = Y(q);
    for (let i = 1; i < 18; i++) { const o = cellOf(x + SUN[0] * i * 0.7, y + SUN[1] * i * 0.7), up = i * 0.7 * SUN_UP; if (top[o] > up) { s = 1; break; } if (crown[o] > 0 && up > 2 && up < 9) s = Math.max(s, 0.7 * crown[o] + 0.2); }
    for (let i = 1; i < 14; i++) { const o = cellOf(x - WIND[0] * i * 0.5, y - WIND[1] * i * 0.5); if (top[o] > i * 0.12) { w = Math.min(w, smooth(0, 7, i * 0.5) * 0.9 + 0.05); break; } }
    shade[q] = Math.max(s, crown[q] > 0 ? 0.55 : 0); calm[q] = 1 - w; }
  blur(shade, shade, 1);
  const compose = () => { for (const q of cells) H[q] = base[q] + dH[q] - wear[q] * 0.2 + (sd[q] < 1.6 ? 0.28 * (1 - Math.max(0, sd[q]) / 1.6) ** 2 : 0); };

  lap('shade');
  // ---- feet: villages and camps apart, each in a window of its own
  const groups = [];
  for (const s of spots) { const g = groups.find((o) => o.some((p) => Math.hypot(p.x - s.x, p.y - s.y) < 26)); if (g) g.push(s); else groups.push([s]); }
  for (const g of groups) {
    // (where a footpath leads here, people come by it from where it leaves the road, and tread no second one beside it)
    const own = ways.filter((w) => /^glade-path-/.test(w.src ?? '') && g.some((s) => Math.hypot(w.pts.at(-1)[0] - s.x, w.pts.at(-1)[1] - s.y) < 9));
    if (own.length) { for (const w of own) g.push({ x: w.pts[0][0], y: w.pts[0][1], w: 0.9, road: true }); continue; }
    // (the roads that come to somebody's door, not one that only goes by over the meadow, unless there is no other)
    const doors = g.filter((s) => s.w === 1), close = (r) => r.pts.some((p) => doors.some((s) => Math.hypot(p[0] - s.x, p[1] - s.y) < 16)), from = roads.some(close) ? roads.filter(close) : roads;
    const near = from.flatMap((r) => r.pts).map((p) => [Math.min(...g.map((s) => Math.hypot(p[0] - s.x, p[1] - s.y))), p]).filter((p) => p[0] < 40).map((p) => p[1]);
    if (near.length) for (const p of near.length > 14 ? [near[2], near[near.length >> 1], near[near.length - 3]] : [near[near.length >> 1]]) g.push({ x: p[0], y: p[1], w: 0.9, road: true });
  }
  const tread = (P, w, half) => { for (const [x, y] of P) { const f = clamp(W.feet[cellOf(x, y)], 0, 2), hw = half * (0.8 + 0.5 * fine(x * 0.7, y * 0.7)); round(x, y, hw * 1.6, (q, a, b) => { if (sd[q] < 0.1 || shelf[q] < 0) return; const e = Math.hypot(a - x, b - y) / hw; if (e < 1.6) wear[q] += w * f * Math.exp(-e * e * 2) * (1 - Math.min(1, wear[q])); }); } };
  // ---- and the roads between them, trodden by who travels where (traffic.mjs): one step a unit, straying a little from the middle
  const trips = traffic(ways.filter((w) => /^(road|track|glade-path)-/.test(w.src ?? '')).map((w) => ({ pts: w.pts, half: w.w > 4 ? 1.4 : 0.6 })), groups.map((g) => g.filter((s) => !s.road)).map((g) => ({ x: g.reduce((a, s) => a + s.x, 0) / g.length, y: g.reduce((a, s) => a + s.y, 0) / g.length, n: g.reduce((a, s) => a + s.w, 0) })).filter((p) => p.n >= 1))
    .map((t) => { const P = []; let left = 0; for (let i = 1; i < t.pts.length; i++) { const [ax, ay] = t.pts[i - 1], [bx, by] = t.pts[i], l = Math.hypot(bx - ax, by - ay); if (!l) continue; for (; left < l; left += 1) { const x = ax + ((bx - ax) * left) / l, y = ay + ((by - ay) * left) / l, o = (roll(x / 9 + 30, y / 9) - 0.5) * 1.6 * t.half; P.push([x - ((by - ay) / l) * o, y + ((bx - ax) / l) * o]); } left -= l; } return { P, half: t.half, w: TRAVEL[0] + (TRAVEL[1] - TRAVEL[0]) * Math.sqrt(t.use) }; });
  const travel = () => { for (const t of trips) tread(t.P, t.w, t.half); };
  // (and the paths that were laid on purpose are kept by whoever they were laid for, so that nobody wears another beside them)
  const laid = ways.filter((w) => /^worn-/.test(w.src ?? '') && (w.w ?? 1.2) <= 4 && Math.hypot(w.pts[0][0] - w.pts.at(-1)[0], w.pts[0][1] - w.pts.at(-1)[1]) > 3).map((w) => ({ P: dense(w.pts, 1), half: (w.w ?? 1.2) * 0.33 }));
  const keep = () => { for (const l of laid) tread(l.P, 0.3, l.half); };
  const walk = (g, year) => {
    const xs = g.map((s) => s.x), ys = g.map((s) => s.y), i0 = clamp(Math.floor((Math.min(...xs) - 9 - x0) / CELL), 1, nx - 2), i1 = clamp(Math.ceil((Math.max(...xs) + 9 - x0) / CELL), 1, nx - 2), j0 = clamp(Math.floor((Math.min(...ys) - 9 - y0) / CELL), 1, ny - 2), j1 = clamp(Math.ceil((Math.max(...ys) + 9 - y0) / CELL), 1, ny - 2), n = i1 - i0 + 1, m = j1 - j0 + 1;
    const cost = new Float32Array(n * m), at = (s) => clamp(Math.floor((s.y - y0) / CELL) - j0, 0, m - 1) * n + clamp(Math.floor((s.x - x0) / CELL) - i0, 0, n - 1), glob = (k) => (Math.floor(k / n) + j0) * nx + (k % n) + i0;
    for (let k = 0; k < n * m; k++) { const q = glob(k); let step = 0; for (const o of [1, -1, nx, -nx]) if (shelf[q + o] !== shelf[q] && !onRamp[q]) step = 1; const sl = (Math.abs(H[q + 1] - H[q]) + Math.abs(H[q + nx] - H[q])) / CELL; cost[k] = shelf[q] < 0 || step ? 400 : sd[q] < 0.5 || fenced[q] ? 60 : (1 + sl * 1.6 + (sd[q] < 1.2 ? 1 : 0) + leaves[q] * 0.25) / (1 + PULL * Math.min(1, Math.max(wear[q], onWay[q] ? 1 : 0))); }
    const turn = year % g.length;
    for (let e = 0; e < Math.min(g.length, 6); e++) {
      const to = g[(turn + e * Math.max(1, Math.floor(g.length / 6))) % g.length], dist = new Float64Array(n * m).fill(1e9), heap = [];
      const push = (d, i) => { let k = heap.length; heap.push(null); while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= d) break; heap[k] = heap[p]; k = p; } heap[k] = [d, i]; };
      const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= l[0]) break; heap[k] = heap[c]; k = c; } heap[k] = l; } return r; };
      const s0 = at(to); dist[s0] = 0; push(0, s0);
      const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
      while (heap.length) { const [d, i] = pop(); if (d > dist[i]) continue; const a = i % n, b = (i - a) / n; for (const [p, r, l] of nb) { const c = a + p, e2 = b + r; if (c < 0 || e2 < 0 || c >= n || e2 >= m) continue; const j = e2 * n + c, v = d + (l * (cost[i] + cost[j])) / 2; if (v < dist[j]) { dist[j] = v; push(v, j); } } }
      for (const a of g) {
        const far = Math.hypot(a.x - to.x, a.y - to.y); if (a === to || far > 60 || (a.road && to.road) || (far > 34 && !a.road && !to.road)) continue;
        let k = at(a), P = [[a.x, a.y]]; if (dist[k] > 900) continue;
        for (let i = 0; i < 700 && k !== s0; i++) { const c = k % n, d = (k - c) / n; let best = k; for (const [p, r] of nb) { const e2 = c + p, f = d + r; if (e2 >= 0 && f >= 0 && e2 < n && f < m && dist[f * n + e2] < dist[best]) best = f * n + e2; } if (best === k) break; k = best; P.push([X(glob(k)), Y(glob(k))]); }
        for (let r = 0; r < 9; r++) for (let i = 1; i < P.length - 1; i++) P[i] = [(P[i - 1][0] + 2 * P[i][0] + P[i + 1][0]) / 4, (P[i - 1][1] + 2 * P[i][1] + P[i + 1][1]) / 4];
        tread(P, 0.1 * a.w * to.w, STRIDE);
      }
    }
    for (const s of g) if (!s.road) tread([[s.x, s.y], [s.x + 0.4, s.y + 0.2]], 0.3 * s.w, 1.3);
  };

  // ---- rain
  const add = (q, v) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const o = q + a + b * nx; if (!live[o] || sd[o] < -0.2) continue; const w = v * (a || b ? (a && b ? 0.06 : 0.12) : 0.28); dH[o] = clamp(dH[o] + w, -0.45, 0.5); H[o] += w; } };
  const wetWall = eaves.reduce((a, e) => a + e[4], 0);
  const drops = (n) => {
    acc.fill(0);
    for (let d = 0; d < n; d++) {
      let q;
      if (wetWall && d % 9 === 0) { const e = eaves[Math.floor(R() * eaves.length)], t = R(); q = cellOf(e[0] + (e[2] - e[0]) * t, e[1] + (e[3] - e[1]) * t); if (!live[q]) continue; add(q, -0.02); } else q = cells[Math.floor(R() * cells.length)];
      let x = (q % nx) + 0.5, y = Math.floor(q / nx) + 0.5, dx = 0, dy = 0, v = 1, soil = 0, water = 1; const k = W.rain[q];
      for (let i = 0; i < 60; i++) {
        const o = Math.floor(y) * nx + Math.floor(x); if (!live[o] || sd[o] < 0 || shelf[o] !== shelf[q]) break;
        dx = dx * 0.55 - (H[o + 1] - H[o - 1]) * 2.4; dy = dy * 0.55 - (H[o + nx] - H[o - nx]) * 2.4;
        if (sd[o] < 1) { const a = sd[o + 1] - sd[o - 1], b = sd[o + nx] - sd[o - nx], l = Math.hypot(a, b) || 1, into = (dx * a + dy * b) / l; if (into < 0) { dx -= (a / l) * into * 1.05; dy -= (b / l) * into * 1.05; const dep = soil * 0.35; soil -= dep; add(o, dep); } }
        const l = Math.hypot(dx, dy); if (l < 1e-4) break; dx /= l; dy /= l;
        const ax = x + dx, ay = y + dy, p = Math.floor(ay) * nx + Math.floor(ax); if (!live[p]) break; const h = H[o], fall = H[p] - h; acc[o] += water;
        const bare = clamp(0.14 + wear[o] * 1.1, 0.05, 1) * k, can = Math.max(-fall, 0.006) * v * water * 0.8;
        if (fall > 0 || soil > can) { const dep = fall > 0 ? Math.min(fall, soil) : (soil - can) * 0.25; soil -= dep; add(o, dep); } else { const cut = Math.min((can - soil) * 0.4 * bare, -fall * 0.6); soil += cut; add(o, -cut); }
        v = Math.min(2.2, Math.sqrt(Math.max(0.05, v * v - fall * 4))); water *= 0.985; x = ax; y = ay;
      }
    }
    for (const q of cells) flow[q] += (Math.min(1, acc[q] * 0.05 * (cells.length * 2 / n)) - flow[q]) * 0.35;
  };

  // ---- leaves
  const hollow = F();
  const fall = () => {
    blur(H, hollow, 3); for (const q of cells) { hollow[q] = hollow[q] - H[q]; leaves[q] *= 0.72 * (1 - 0.5 * Math.min(1, wear[q])); }
    for (const t of trees) {
      const q0 = cellOf(t.x, t.y); if (!live[q0]) continue;
      for (let c = 0, n = (t.pine ? 40 : 190) * W.leaves[q0]; c < n; c++) {
        const a = R() * 6.283, r = Math.sqrt(R()) * t.crown * 1.15; let x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r, dir = (R() - 0.5) * 0.9;
        for (let i = 0; i < 26; i++) {
          const o = cellOf(x, y); if (!live[o]) break;
          if (R() < calm[o] * 0.3 + clamp(hollow[o] * 2.4) * 0.3 + (sd[o] < 0.7 ? 0.35 : 0) + (crown[o] > 0 ? 0.13 : 0.035) - wear[o] * 0.1) { if (sd[o] > -0.1 && shelf[o] === shelf[q0]) leaves[o] = Math.min(2.4, leaves[o] + 0.3); break; }
          const u = 0.6 * (1.2 - calm[o]); x += (WIND[0] * Math.cos(dir) - WIND[1] * Math.sin(dir)) * u; y += (WIND[1] * Math.cos(dir) + WIND[0] * Math.sin(dir)) * u; dir += (R() - 0.5) * 0.7;
        }
      }
    }
  };

  compose();
  for (let year = 0; year < YEARS; year++) {
    for (const q of cells) { wear[q] *= 0.86; dH[q] *= 0.97; }
    keep();
    for (const g of groups) if (g.length > 1) { walk(g, year); lap(`walk ${g.length}`); }
    travel(); compose(); drops(Math.round(cells.length * 0.55)); lap('rain'); if (year >= YEARS - 5) { fall(); lap('leaves'); }
  }
  compose(); blur(H, hollow, 3); blur(leaves, leaves, 1);
  const wide = F(); blur(wear, wide, 2);
  for (const q of cells) {
    const x = X(q), y = Y(q), wall = sd[q] < 1.4 ? 1 - Math.max(0, sd[q]) / 1.4 : 0;
    moss[q] = clamp((shade[q] * 0.6 + flow[q] * 0.5 + clamp((hollow[q] - H[q]) * 2.5) * 0.45 + wall * 0.35 + (roll(x / 5 + 70, y / 5) - 0.5) * 0.7 - 0.42) * 1.7 * W.moss[q] * (0.5 + 0.5 * W.damp[q]) - wear[q] * 1.6);
  }

  blur(flow, hollow, 1);
  for (const q of cells) damp[q] = clamp((hollow[q] * 0.7 + clamp(-dH[q] * 2) * 0.3 + shade[q] * 0.3 + (sd[q] < 1.5 ? 0.12 : 0) + (roll(X(q) / 7 + 20, Y(q) / 7 + 90) - 0.5) * 0.9 - 0.12) * 0.75 * W.damp[q] + 0.8 * Math.max(0, W.damp[q] - 1));

  // (where it is too wet, shaded or churned for grass, the earth lies open: under what `barren` calls trodden, so paths still show in it)
  const barren = (q) => { const b = W.barren[q]; if (b < 0.02) return 0; const x = X(q), y = Y(q), v = roll(x / 6 + 11, y / 6 + 5) * 0.65 + roll(x / 2.3, y / 2.3 + 31) * 0.35 + shade[q] * 0.12 + (crown[q] > 0 ? 0.12 : 0); return 0.6 * smooth(1 - b, 1.16 - b, v) * (1 - Math.min(1, wear[q])); };

  // ---- the outcome, a byte a cell; the slope is what the light reads, so it is taken from a height smoothed once
  const S = F(); blur(H, S, 1);
  const planes = PLANES.map(() => new Uint8Array(N)), put = (k, q, v) => { planes[k][q] = Math.round(clamp(v) * 255); };
  planes[2].fill(128); planes[3].fill(128);
  for (const q of cells) {
    // (the worked ground ends softly, far from any road)
    const edge = Math.min(1, Math.max(1 - smooth(REACH - 12, REACH - 2, near[q]), pull[q])), lift = Math.max(0, wide[q] - wear[q]);
    // (inside a house it is all bare: an open shed's floor, and no grass comes up through the boards of a house cut away)
    put(0, q, house[q] ? 1 : Math.max(barren(q), 0.95 * smooth(0.12, 0.5, Math.min(1, wear[q]) - 0.3 * wide[q]) + (sd[q] < 1.3 && flow[q] > 0.25 ? flow[q] * 0.25 * W.rain[q] : 0) + clamp(-dH[q] * 1.5) * 0.4) * edge);
    put(1, q, ((sd[q] < 1.2 ? 0.75 * (1 - Math.max(0, sd[q]) / 1.2) : 0) + lift * 2.2 + flow[q] * 0.35 - wear[q] * 2) * edge);
    put(2, q, 0.5 + ((S[q + 1] - S[q - 1]) / (2 * CELL)) * 0.8 * edge); put(3, q, 0.5 + ((S[q + nx] - S[q - nx]) / (2 * CELL)) * 0.8 * edge);
    put(4, q, leaves[q] * 0.75 * edge * (house[q] ? 0 : 1)); put(5, q, moss[q] * edge); put(6, q, damp[q] * edge);
  }
  return { nx, ny, x0, y0, planes, notes: { cells: cells.length, places: groups.length, trees: trees.length } };
}

/** The file the game reads: a line of JSON, then the planes one after another, deflated. */
export const pack = (s) => Buffer.concat([Buffer.from(`${JSON.stringify({ v: 1, cell: CELL, nx: s.nx, ny: s.ny, x0: s.x0, y0: s.y0, planes: PLANES })}\n`), deflateRawSync(Buffer.concat(s.planes), { level: 9 })]);

const LANDS = path.join(CLIENT, 'public/lands'), unsettled = () => (fs.existsSync(LANDS) ? fs.readdirSync(LANDS).filter((f) => /^land[0-9a-f]{8}\.json$/.test(f)).map((f) => f.slice(0, -5)).filter((id) => !fs.existsSync(path.join(LANDS, `${id}.bin`))) : []);
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const name of process.argv.slice(2).flatMap((a) => (a === '--lands' ? unsettled() : [a]))) try {
  const dealt = /^land[0-9a-f]{8}$/.test(name), read = JSON.parse(fs.readFileSync(dealt ? path.join(LANDS, `${name}.json`) : path.join(CLIENT, `src/world/kit-${name}.json`), 'utf8'));
  const t = performance.now(), s = settle(dealt ? read.kit : read, name), out = path.join(dealt ? LANDS : path.join(CLIENT, 'public/settled'), `${name}.bin`), file = pack(s);
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, file);
  console.log(`${name}: ${s.nx} x ${s.ny} cells, ${s.notes.cells} worked round ${s.notes.places} places, ${s.notes.trees} trees, ${Math.round(file.length / 1024)} KB, ${((performance.now() - t) / 1000).toFixed(1)} s`);
  if (process.env.LOOK) fs.writeFileSync(process.env.LOOK, Buffer.concat(s.planes));
} catch (e) { console.error(`${name}: ${e.stack}`); process.exitCode = 1; }   // (one land's fault keeps none of the others from theirs)
