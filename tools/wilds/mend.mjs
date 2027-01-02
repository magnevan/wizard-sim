/**
 * Lays today's brush (hem.mjs) on a land that was dealt earlier, read from the land as it stands: its room, its drawn scene and nothing else, since a seed gives
 * another land after every change to the generator. Nothing that stands there moves. Run by game/scripts/mend-lands.mjs.
 * why: code/2027-01-02-kept-lands-are-mended
 */
import { brush } from './hem.mjs';
import { LANDS, dressLand } from './lands.mjs';
import { dist } from './route.mjs';
import { shutWater, widthOf } from './shut-water.mjs';

const G = 2;
/** m that water lies under its banks (region-scene.mjs). */
const DEEP = 0.9;
/** m between two levels that are one to the eye. */
const LEVEL = 0.25;
/** `lake`: from half this wide (u) water is a lake, which is waded all over; `keep`: u round a marker whose water stays as it is. */
const SHUT = { lake: 10, keep: 10 };
/** u from a road within which no tall brush stands, where the land narrows to let it out. */
const BESIDE = 14;
/** u round the king's hollow where its own hill shows the end, and round the sun cult's pit where nothing lies, and where the ground is burnt. */
const BARE = { hollow: 39, pit: 11, burnt: 44 };
/** u between two pieces of brush that nobody takes for a way through (hem.mjs SHUT.gap): narrower than on a new land, whose line is smoother, and `GAPS[1]` where that isn't enough. */
export const GAPS = [0.45, 0.1];
const TIERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** A land's ground by the corners it was laid on, G u apart. `water(x, y)`: is water drawn there? */
function groundOf(room, water) {
  const W = room.w / G, H = room.h / G, row = W + 1, N = row * (H + 1), X = (k) => (k % row) * G - room.w / 2, Y = (k) => Math.floor(k / row) * G - room.h / 2;
  const open = new Uint8Array(N), wet = new Uint8Array(N), dry = new Uint8Array(N), past = new Uint8Array(N), level = new Float32Array(N), T = room.terrain, wades = T.some((r) => r.includes('~'));
  for (let k = 0; k < N; k++) {
    const i = (k % row) * 4, j = Math.floor(k / row) * 4, n = { '.': 0, '~': 0, '=': 0 };
    for (const b of [-1, 0]) for (const a of [-1, 0]) n[T[j + b]?.[i + a]]++;
    open[k] = +(n['.'] > 2); wet[k] = +(n['~'] + n['='] > 2); past[k] = +(wet[k] && n['='] > 1); dry[k] = +(!open[k] && !wet[k] && water(X(k), Y(k)));
    level[k] = room.height.metres[TIERS.indexOf(room.height.rows[Math.min(T.length - 1, j)][Math.min(T[0].length - 1, i)])] ?? 0;
    if (wet[k] || dry[k]) level[k] += DEEP;   // (as high as its banks)
  }
  // what one gets to from the start, wading
  const reach = new Uint8Array(N), to = [], on = (k, a, b) => { const i = (k % row) + a, j = Math.floor(k / row) + b; return i < 0 || j < 0 || i > W || j > H ? -1 : j * row + i; };
  const [sx, sy] = room.starts[0]; for (let k = 0; k < N; k++) if (open[k] && dist([X(k), Y(k)], [sx, sy]) < 4) { reach[k] = 1; to.push(k); }
  while (to.length) { const k = to.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = on(k, a, b); if (o >= 0 && !reach[o] && (open[o] || wet[o])) { reach[o] = 1; to.push(o); } } }
  return { W, H, N, row, X, Y, open, wet, dry, past, level, reach, wades };
}

/** u from every corner to the nearest that `is`. */
function away({ N, W, H, row }, is) {
  const d = new Float32Array(N).fill(1e9), D = G * Math.SQRT2;
  for (let k = 0; k < N; k++) if (is(k)) d[k] = 0;
  const via = (k, i, j, a, b, by) => { if (i + a >= 0 && i + a <= W && j + b >= 0 && j + b <= H) d[k] = Math.min(d[k], d[k + a + b * row] + by); };
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const k = j * row + i; via(k, i, j, -1, 0, G); via(k, i, j, 0, -1, G); via(k, i, j, -1, -1, D); via(k, i, j, 1, -1, D); }
  for (let j = H; j >= 0; j--) for (let i = W; i >= 0; i--) { const k = j * row + i; via(k, i, j, 1, 0, G); via(k, i, j, 0, 1, G); via(k, i, j, 1, 1, D); via(k, i, j, -1, 1, D); }
  return d;
}

/** Which water nobody gets to any more: that of rivers, past where the open ground beside them ends. */
function shutOf(room, g) {
  const { N, row, X, Y, open, wet, reach } = g, bankD = away(g, (k) => !wet[k]), wide = widthOf(bankD, row), kept = new Uint8Array(N);
  for (const m of room.markers) for (let k = 0; k < N; k++) if (wet[k] && Math.abs(X(k) - m.x) < SHUT.keep && Math.abs(Y(k) - m.y) < SHUT.keep) kept[k] = 1;
  const walk = open.map((v, k) => v && reach[k]);
  // (the land is compiled long since, so of the order of grounds only what is shut and what is open matters)
  return shutWater({ row, walk, water: wet, still: (k) => wide[k] >= SHUT.lake || kept[k], openD: away(g, (k) => walk[k]), bankD, rank: new Uint8Array(N) });
}

/** Closes that water in the room and says how many u² it was: rock to everybody, though the river runs on through it, and a wall across where it begins. */
function closeWater(room, { row, W, H, wet }, shut) {
  const T = room.terrain.map((r) => [...r]), at4 = (i, j) => (i <= W && j <= H ? j * row + i : 0);
  // (by the corner a cell is nearest to; a sliver along the bank by those near it that are water)
  const gone = (x, y) => { if (T[y][x] !== '~') return false; const u = (x + 0.5) / 4, v = (y + 0.5) / 4, k = at4(Math.round(u), Math.round(v)); if (wet[k]) return shut[k]; const by = [0, 1, 2, 3].map((q) => at4(Math.floor(u) + (q & 1), Math.floor(v) + (q >> 1))).filter((o) => wet[o]); return by.length > 0 && by.every((o) => shut[o]); }, cells = [];
  for (let y = 0; y < T.length; y++) for (let x = 0; x < T[0].length; x++) if (gone(x, y)) cells.push([x, y]);
  if (!cells.length) return 0;
  for (const [x, y] of cells) T[y][x] = '=';
  const walls = new Map(), C = 0.5, at = (x, y, d) => [x * C - room.w / 2, y * C - room.h / 2, x * C - room.w / 2 + (d ? 0 : C), y * C - room.h / 2 + (d ? C : 0)];
  for (const [x, y] of cells) for (const [ox, oy, wx, wy, d] of [[x - 1, y, x, y, 1], [x + 1, y, x + 1, y, 1], [x, y - 1, x, y, 0], [x, y + 1, x, y + 1, 0]]) if (T[oy]?.[ox] && !'#='.includes(T[oy][ox])) walls.set(`${wx},${wy},${d}`, [wx, wy, d]);
  // (pieces of one line in one)
  const run = [];
  for (const [x, y, d] of [...walls.values()].sort((a, b) => a[2] - b[2] || (a[2] ? a[0] - b[0] || a[1] - b[1] : a[1] - b[1] || a[0] - b[0]))) { const s = at(x, y, d), last = run.at(-1); if (last && last[2] === s[0] && last[3] === s[1] && (last[0] === last[2]) === !!d) { last[2] = s[2]; last[3] = s[3]; } else run.push(s); }
  room.propRock.push(...run); room.terrain = T.map((r) => r.join(''));
  return Math.round(cells.length * C * C);
}

/** What is drawn and stands there, as spots [x, y, how wide it looks]. `things`: land-stops.mjs drawn(). */
const spots = (things) => things.filter((t) => !t.walked && !t.low).flatMap((t) => {
  if (t.r !== undefined) return [[t.x, t.y, t.r]];
  const [ax, ay, bx, by, r] = t.seg ? [...t.seg, t.half] : (([x, y, ux, uy, vx, vy, hw, hd]) => (hw > hd ? [x - ux * (hw - hd), y - uy * (hw - hd), x + ux * (hw - hd), y + uy * (hw - hd), hd] : [x - vx * (hd - hw), y - vy * (hd - hw), x + vx * (hd - hw), y + vy * (hd - hw), hw]))(t.rect);
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)));
  return Array.from({ length: n + 1 }, (_, i) => [ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, r]);
});

/** Mends a land in place and says how many pieces of brush lie on it and how many u² of water are shut. `water(x, y)`: is water drawn there? `drawn`: land-stops.mjs. `gap`: one of GAPS. */
export function mendBrush({ room, kit }, { water, drawn, gap = GAPS[0] }) {
  kit.instances = kit.instances.filter((i) => !i.src?.startsWith('hem-'));
  const g = groundOf(room, water), { N, W, row, X, Y, open, wet, dry, past, level, reach } = g, shut = g.wades ? shutOf(room, g) : new Uint8Array(N), walk = open.map((v, k) => v && reach[k]);
  const closed = closeWater(room, g, shut);
  // (water shut by an earlier mending, or by the generator; where nobody wades any water is an end that shows itself)
  for (let k = 0; k < N; k++) if (past[k]) shut[k] = 1; else if (dry[k]) { if (g.wades) shut[k] = 1; else level[k] = -999; }
  const kind = Array.from({ length: N }, (_, k) => (wet[k] || (dry[k] && g.wades) ? 'W' : 'G')), sided = new Uint8Array(N), slopes = !!room.height.slopes, joined = (a, b) => Math.abs(level[a] - level[b]) < (slopes ? 50 : LEVEL);
  // (closed behind a bank: only tall brush shows over it)
  for (let k = 0; k < N - row; k++) if (!walk[k] && !wet[k] && walk[k + row] && level[k + row] > level[k] + LEVEL && !slopes) sided[k] = 3;
  // (where the roads are worn into the ground: the markers along them lie far apart, and the line between two cuts the bends)
  const roads = kit.instances.filter((i) => i.p === 'ground.wear' && /^(road|track)-/.test(i.src ?? '')).flatMap((i) => i.pts.slice(1).map((p, n) => [...i.pts[n], ...p].map((v, q) => v - kit.size[q % 2] / 2)));
  const roadNear = (x, y) => { let d = 1e9; for (const [ax, ay, bx, by] of roads) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, y - ay - dy * t)); } return d; };
  const of = (id) => room.markers.find((m) => m.id === id), hollow = of('hollow'), pit = of('pit'), to = (m, x, y) => (m ? dist([m.x, m.y], [x, y]) : Infinity);
  const bare = (x, y) => (to(hollow, x, y) < BARE.hollow || to(pit, x, y) < BARE.pit ? 'none' : to(pit, x, y) < BARE.burnt ? 'burnt' : '');
  const name = kit.land?.split('-')[0], own = LANDS[name] && { name, ...LANDS[name] }, objects = [];
  const wave = (x, y) => Math.sin(x * 0.043 + 1.3 * Math.sin(y * 0.031)) + Math.sin(y * 0.051 + 1.7 * Math.sin(x * 0.027 + 1));
  brush({ walk, kind, level, joined, sided, W, G, X, Y, high: (k) => level[k], at: (x, y) => [x, y], roadNear, wave, seed: room.id, bare, loose: (k) => roadNear(X(k), Y(k)) < BESIDE, shut, deep: DEEP, stony: name === 'pass', turned: Math.max(0, ...(own?.hem ?? []).map((q) => (Array.isArray(q) ? q[1] : 0))), there: spots(drawn(kit)), gap, foot: (x, y) => '.~'.includes(room.terrain[Math.floor((y + room.h / 2) * 2)]?.[Math.floor((x + room.w / 2) * 2)] ?? '#') }, objects);
  const laid = own ? dressLand(own, objects, room.id, () => false) : objects;
  for (const o of laid) kit.instances.push({ p: o.piece, x: +(o.at[0] + kit.size[0] / 2).toFixed(2), y: +(o.at[1] + kit.size[1] / 2).toFixed(2), h: o.h, rot: +((o.bearing * Math.PI) / 180).toFixed(4), src: o.id, up: 0.001, ...(o.scale !== 1 ? { scale: o.scale } : {}) });
  kit.pieces = kit.instances.reduce((n, i) => { n[i.p] = (n[i.p] ?? 0) + 1; return n; }, {});
  return { laid: laid.length, closed };
}
