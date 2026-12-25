/**
 * One trip through a generated land as a kit scene, so the game can play it: a road from the wilds to the big village, with a
 * goblin camp, an ambush, the shadow town and quiet stretches between them.
 *   node tools/wilds/trip-scene.mjs [seed] [name]     # writes tools/kit/scenes/<name>.scene.json ("trip"), prints the map
 * Then: python3 tools/kit/compile.py trip --room, and in game/ npm run content:build.
 * route.mjs picks the road; STOPS says what lies along it. The land rolls and the game stands on level ground, so the road is cut
 * into level stretches STEP metres apart, joined by ramps that run straight along x or y, and the ground beside it follows.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Terrain, dist, evenly, land, route } from './route.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), [seed = 'trip 23', name = 'trip'] = process.argv.slice(2);
/** Metres between shelves; the ramps' rise over run; u per kit corner; u per metre; u a ramp takes. */
const STEP = 1.5, GRADE = 0.18, G = 2, U = 1 / 0.6, LEN = (STEP / GRADE) * U;
/** What lies along the road, in order: how far along (share of the road), its size, and how far off the road its middle is. */
const STOPS = {
  camp: { at: 0.21, r: 17, off: 40 },
  ambush: { at: 0.46, r: 20, off: 0 },
  town: { at: 0.69, r: 38, off: 0 },
  village: { at: 1, r: 58, off: 0 },
};
/** How much of the land's own rise and fall is kept: its hills are taller than the walk needs. */
const RELIEF = 0.55;
/** u beside the road: the open verge, where the trees stand, and how far the ground is made at all. */
const VERGE = 11, WOOD = 36, SEEN = 46;
/** Trees nearer than this south of ground you walk on stand between it and the camera. */
const VEIL = 16;

const L = land(seed), way = route(L);
if (!way) throw new Error(`land ${seed} has no road for a trip`);
const rnd = Terrain.mulberry(Terrain.hashSeed(`${seed}/trip`)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- the road: smoothed, then level stretches with a straight ramp between each two
let road = way.pts;
for (let pass = 0; pass < 6; pass++) road = road.map((p, i) => (i && i < road.length - 1 ? [(road[i - 1][0] + 2 * p[0] + road[i + 1][0]) / 4, (road[i - 1][1] + 2 * p[1] + road[i + 1][1]) / 4] : p));
road = evenly(road, 2);
const last = road.length - 1, stopAt = (s) => Math.round(s.at * last);
/** No ramp within this many u of a stop's place on the road. */
const flat = (i) => Object.values(STOPS).some((s) => Math.abs(i - stopAt(s)) * 2 < s.r + LEN / 2 + 12);
const high = road.map((p) => (L.height(...p) / U) * RELIEF), low = [...high].sort((a, b) => a - b)[Math.floor(high.length * 0.3)];
const smooth = high.map((_, i) => { let sum = 0, n = 0; for (let k = -12; k <= 12; k++) if (high[i + k] !== undefined) { sum += high[i + k]; n++; } return (sum / n - low) / STEP; });
const ramps = [];
{
  let level = Math.round(smooth[0]), since = 0;
  road.first = level;
  for (let i = 1; i < last - 20; i++) {
    const want = smooth[i] > level + 0.6 ? 1 : smooth[i] < level - 0.6 ? -1 : 0;
    if (!want || (i - since) * 2 < LEN + 34 || i * 2 < 30 || flat(i)) continue;
    ramps.push({ i, from: level, to: (level += want) });
    since = i;
  }
}
// each ramp lies along x or y, whichever the road is nearer to there; the road bends to meet it
const rampHalf = Math.ceil((LEN / 2 + 5) / 2);
for (const r of ramps) {
  const a = road[r.i - rampHalf], b = road[r.i + rampHalf], c = road[r.i], alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
  const s = Math.sign(alongX ? b[0] - a[0] : b[1] - a[1]) || 1, snap = (v) => Math.round(v / G) * G;
  Object.assign(r, { alongX, s, x: snap(c[0]), y: snap(c[1]) });
  const line = (d) => (alongX ? [r.x + s * d, r.y] : [r.x, r.y + s * d]);
  for (let k = -rampHalf - 10; k <= rampHalf + 10; k++) {
    const q = road[r.i + k];
    if (!q) continue;
    const keep = clamp((Math.abs(k) - rampHalf) / 10, 0, 1), e = keep * keep * (3 - 2 * keep), p = line(k * 2);
    road[r.i + k] = [q[0] * e + p[0] * (1 - e), q[1] * e + p[1] * (1 - e)];
  }
}
/** The road's level at point i: a ramp's low ground takes its whole length. */
const levelAt = road.map((_, i) => { let v = road.first; for (const r of ramps) if (i > r.i - (r.to < r.from ? 1 : -1) * (LEN / 4)) v = r.to; return v; });

// ---- where the stops are
const dir = (i) => { const a = road[Math.max(0, i - 4)], b = road[Math.min(last, i + 4)], d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
const spots = Object.entries(STOPS).map(([id, s]) => {
  const i = stopAt(s), [ux, uy] = dir(i), [x, y] = road[i];
  // off the road means up the screen from it: the fight is then not behind the runes' panel, nor the road's trees in front of it
  const side = ux > 0 ? 1 : -1;
  return { id, ...s, i, level: levelAt[i], ux, uy, nx: uy * side, ny: -ux * side, x: x + uy * side * s.off, y: y - ux * side * s.off, on: [x, y] };
});
const spot = Object.fromEntries(spots.map((s) => [s.id, s]));
/** The camp's two tracks from the road, one either side of the cutting. */
const camp = spot.camp, tracks = [-1, 1].map((q) => {
  const a = road[camp.i + q * 13], d = dist([camp.x, camp.y], a), k = (d - camp.r + 1) / d, g = [a[0] + (camp.x - a[0]) * k, a[1] + (camp.y - a[1]) * k];
  return { pts: evenly([a, [(a[0] + g[0]) / 2 + q * camp.ux * 5, (a[1] + g[1]) / 2 + q * camp.uy * 5], g], 2), gate: Math.atan2(g[1] - camp.y, g[0] - camp.x) };
});

// ---- the ground: which level and what kind each corner is
const every = [...road, ...spots.flatMap((s) => [[s.x - s.r, s.y - s.r], [s.x + s.r, s.y + s.r]])], xs = every.map((p) => p[0]), ys = every.map((p) => p[1]), RIM = 38, snap = (v) => Math.round(v / G) * G;
const x0 = snap(Math.min(...xs) - RIM), y0 = snap(Math.min(...ys) - RIM), W = Math.ceil((Math.max(...xs) + RIM - x0) / G), H = Math.ceil((Math.max(...ys) + RIM - y0) / G), N = (W + 1) * (H + 1);
const id = (i, j) => j * (W + 1) + i, X = (k) => x0 + (k % (W + 1)) * G, Y = (k) => y0 + Math.floor(k / (W + 1)) * G, cell = (x, y) => [Math.round((x - x0) / G), Math.round((y - y0) / G)];
const level = new Int8Array(N), kind = new Array(N).fill('F'), roadD = new Float32Array(N).fill(1e9), roadI = new Int32Array(N);
road.forEach((p, i) => { const [a, b] = cell(...p), R = Math.ceil(SEEN / G); for (let j = Math.max(0, b - R); j <= Math.min(H, b + R); j++) for (let q = Math.max(0, a - R); q <= Math.min(W, a + R); q++) { const k = id(q, j), d = dist(p, [X(k), Y(k)]); if (d < roadD[k]) { roadD[k] = d; roadI[k] = i; } } });
const trackD = (x, y) => Math.min(...tracks.map((t) => Math.min(...t.pts.map((p) => dist(p, [x, y])))));
/** Ground you can walk: the verge, wider here and there, the camp with its tracks, the town, the village. */
const glade = [camp.on[0] + camp.nx * 9, camp.on[1] + camp.ny * 9], wide = (i) => VERGE + 2.5 * Math.sin(i * 0.11) + 1.5 * Math.sin(i * 0.043 + 2);
const open = (k) => {
  const x = X(k), y = Y(k);
  if (roadD[k] < (ramps.some((r) => Math.abs(roadI[k] - r.i) <= rampHalf + 2) ? 8 : wide(roadI[k]))) return true;
  if (spots.some((s) => dist([s.x, s.y], [x, y]) < s.r)) return true;
  return dist(glade, [x, y]) < 16 || (dist([camp.x, camp.y], [x, y]) < 62 && trackD(x, y) < 5);
};
const walk = new Uint8Array(N), inner = (k) => { const i = k % (W + 1), j = Math.floor(k / (W + 1)); return i > 2 && j > 2 && i < W - 2 && j < H - 2; };
for (let k = 0; k < N; k++) walk[k] = inner(k) && open(k) ? 1 : 0;
/** Is there ground you walk on up to VEIL u north of this corner? */
const veils = (k) => { for (let q = 1; q <= VEIL / G; q++) if (k - q * (W + 1) >= 0 && walk[k - q * (W + 1)]) return true; return false; };
for (let k = 0; k < N; k++) {
  const x = X(k), y = Y(k), near = spots.find((s) => dist([s.x, s.y], [x, y]) < s.r + 7) ?? (dist([camp.x, camp.y], [x, y]) < 62 && (dist(glade, [x, y]) < 22 || trackD(x, y) < 12) ? camp : null);
  const far = near ? 0 : Math.max(0, roadD[k] - VERGE - 6), base = near ? near.level : levelAt[roadI[k]];
  if (roadD[k] > 1e8 && !near) { level[k] = -9; continue; }
  // beside the road the land rises and falls as it does in the land itself, a shelf or two at most
  const [px, py] = road[roadI[k]], own = ((L.height(x, y) - L.height(px, py)) / U) * RELIEF / STEP;
  level[k] = base + (far ? clamp(Math.round(own * Math.min(1, far / 14)), -1, 2) : 0);
  const reach = near ? 0 : roadD[k];
  kind[k] = walk[k] ? 'G' : reach > WOOD ? 'F' : veils(k) ? 'B' : 'T';
}
// what nobody sees is one flat floor, at the level of the ground it meets
for (let again = true; again;) { again = false; for (let k = 0; k < N; k++) if (level[k] === -9) for (const q of [k - 1, k + 1, k - W - 1, k + W + 1]) if (q >= 0 && q < N && level[q] !== -9 && kind[q] !== undefined) { level[k] = level[q]; again = true; break; } }
// lone corners join their neighbours, off the walked ground
for (let pass = 0; pass < 3; pass++) { const was = level.slice(); for (let k = 0; k < N; k++) if (!walk[k] && inner(k)) { const n = {}; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = was[k + a + b * (W + 1)]; n[v] = (n[v] || 0) + 1; } level[k] = +Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; } }
/** The land's own big village: its houses, its fields, and the ways out of its square. */
const own = L.sights.find((o) => o.f.id === 'village' && o.spot.place === 1).spot, lanes = own.ways.map((l) => evenly(l, 2));
// the road itself, trodden earth where people live, and the walls of ground beside a ramp
for (let k = 0; k < N; k++) {
  if (!walk[k]) continue;
  const p = [X(k), Y(k)];
  if (dist([camp.x, camp.y], p) < camp.r + 1 || (roadD[k] > 5 && dist([camp.x, camp.y], p) < 62 && trackD(...p) < 2.6)) kind[k] = 'C';
  if (dist([spot.town.x, spot.town.y], p) < 13 || dist([spot.village.x, spot.village.y], p) < 13) kind[k] = 'C';
  if (roadD[k] < 2.7 || (dist([spot.village.x, spot.village.y], p) < spot.village.r - 2 && lanes.some((l) => l.some((q) => dist(q, p) < 2.3)))) kind[k] = 'R';
}
const flights = [];
ramps.forEach((r, n) => {
  // the flight's head: the upper side is flat ground, the ramp lies on the lower
  const down = r.to < r.from ? r.s : -r.s, edge = snap((r.alongX ? r.x : r.y) - down * LEN / 2);
  for (let k = 0; k < N; k++) {
    const u = ((r.alongX ? X(k) : Y(k)) - edge) * down, v = Math.abs(r.alongX ? Y(k) - r.y : X(k) - r.x);
    if (v > 9 || u < -10 || u > LEN + 10) continue;
    level[k] = u <= 0 ? Math.max(r.from, r.to) : Math.min(r.from, r.to);
    // (the ground at a head is one kind for more than the ramp's width, or the ramp has no whole edge to start from)
    if (u > 0 && u <= LEN + 1) kind[k] = v <= 4.9 ? 'R' : 'B'; else if (v <= 7) kind[k] = v <= (u <= 0 && u > -5 ? 7 : u > 0 && u < LEN + 9 ? 4.9 : 2.9) ? 'R' : 'G';
    walk[k] = 'RG'.includes(kind[k]) ? 1 : 0;
  }
  const line = (edge + down - (r.alongX ? x0 : y0)) / G, mid = ((r.alongX ? r.y : r.x) - (r.alongX ? y0 : x0)) / G;
  flights.push({ id: `ramp-${n}`, kind: 'flight', style: 'ramp', gradient: GRADE, mat: 'dirt', bare: true, name: `the road, ${r.to > r.from ? 'up' : 'down'} a shelf`, head: r.alongX ? [[line, mid - 2], [line, mid + 2]] : [[mid - 2, line], [mid + 2, line]] });
});

// two grounds that meet only at a corner's point can't be drawn: one of the four gives way
const glyphOf = (k) => `${kind[k]}${level[k]}`;
for (let again = true, pass = 0; again && pass < 30; pass++) {
  again = false;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], g = q.map(glyphOf);
    const cross = (g[0] === g[2] && g[1] !== g[0] && g[3] !== g[0]) || (g[1] === g[3] && g[0] !== g[1] && g[2] !== g[1]);
    if (!cross) continue;
    // the one that nobody walks on takes its neighbour's ground
    const n = [0, 1, 2, 3].sort((a, b) => walk[q[a]] - walk[q[b]] || 'RCGBTF'.indexOf(kind[q[b]]) - 'RCGBTF'.indexOf(kind[q[a]]))[0], from = q[(n + 1) % 4];
    kind[q[n]] = kind[from]; level[q[n]] = level[from]; walk[q[n]] = walk[from]; again = true;
  }
}
const MAT = { G: ['ground', 'the open ground', 'meadow', true], T: ['wood', 'the wood', 'meadow'], B: ['bank', 'the open bank', 'meadow'], F: ['far', 'the wood nobody sees into', 'woods'], R: ['road', 'the road', 'dirt', true], C: ['yard', 'the trodden earth', 'dirt', true] };
const GLYPHS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'], seen = new Map(), terraces = [], corners = [];
for (let j = 0; j <= H; j++) {
  let row = '';
  for (let i = 0; i <= W; i++) {
    const k = id(i, j), key = glyphOf(k);
    if (!seen.has(key)) {
      const [slug, what, mat, on] = MAT[kind[k]], lv = level[k];
      seen.set(key, GLYPHS[seen.size]);
      terraces.push({ id: `t-${slug}-${lv < 0 ? `m${-lv}` : lv}`, glyph: seen.get(key), name: `${what}, shelf ${lv}`, h: +(lv * STEP).toFixed(2), mat, edge: 'open', ...(on ? {} : { walk: false }) });
    }
    row += seen.get(key);
  }
  corners.push(row);
}

// ---- what stands there
const objects = [], taken = [], at = (x, y) => [+((x - x0) / G).toFixed(2), +((y - y0) / G).toFixed(2)], kindAt = (x, y) => kind[id(...cell(x, y))];
const roadNear = (x, y) => Math.min(...road.map((p) => dist(p, [x, y])));
const clear = (x, y, r) => taken.every((t) => dist(t, [x, y]) > t[2] + r);
/** Is all the ground within r u one level, and walked on? */
const even = (x, y, r, same = false) => { const g = new Set(); for (let a = -r; a <= r; a += G) for (let b = -r; b <= r; b += G) { const k = id(...cell(x + a, y + b)); g.add(walk[k] ? (same ? glyphOf(k) : level[k]) : 'no'); } return g.size === 1 && !g.has('no'); };
let n = 0;
/** u from a house's middle to its sides, and to its front and back, its eaves in (tools/kit/buildings; it stands on the middle of its plan). */
const HALF = { 'river-cottage': [5.9, 4.4], 'river-cottage-wing': [6.6, 6.5], 'river-mill': [6.4, 5.5], 'academy-lodge': [9.8, 9.8] };
/** Points over the ground a house takes, `turn` the bearing its front looks along (0 north, 90 east). */
function plan(building, x, y, turn) {
  const [w, d] = HALF[building], a = (turn * Math.PI) / 180, f = [Math.sin(a), -Math.cos(a)], out = [];
  for (const i of [-1, -0.5, 0, 0.5, 1]) for (const j of [-1, -0.33, 0.33, 1]) out.push([x + f[0] * d * j - f[1] * w * i, y + f[1] * d * j + f[0] * w * i]);
  return out;
}
/** Stands a piece if there is room for it: r u clear of everything else, on level ground, off the road by `keep`. A house's room is its plan. */
function put(piece, x, y, r, { turn = 'S', keep = 3.6, ...more } = {}) {
  const small = piece.startsWith('dress.'), ground = piece.startsWith('house.') ? plan(piece.slice(6), x, y, turn) : null;
  if (ground ? !ground.every((p) => clear(...p, 1.2) && even(...p, 1) && roadNear(...p) > 3.8) : !clear(x, y, r) || !even(x, y, clamp(r + 1, 2.4, 4), small) || roadNear(x, y) < r * 0.8 + keep) return false;
  for (const p of ground ?? [[x, y]]) taken.push([...p, ground ? 1.6 : r]);
  const house = piece.startsWith('house.'), big = piece.startsWith('setpiece');
  objects.push({ id: `${piece.split('.')[1]}-${n++}`, kind: house ? 'building' : big ? 'setpiece' : 'vignette', ...(house ? { building: piece.slice(6) } : { piece }), at: at(x, y), ...(typeof turn === 'number' ? { turn: Math.round(turn) } : { front: turn }), ...more });
  return true;
}
for (const r of ramps) for (let d = -LEN / 2 - 6; d <= LEN / 2 + 10; d += 4) for (const e of [-1, 1]) taken.push(r.alongX ? [r.x + d * e, r.y, 6] : [r.x, r.y + d * e, 6]);
const mark = (mid, x, y, r = 0) => { if (r) taken.push([x, y, r]); objects.push({ id: mid, kind: 'marker', at: at(x, y) }); };
const facing = (a) => 'ESWN'[((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4], ring = (s, a, r) => [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r];
/** A point beside the road: d u further along than stop s, o u to its up-screen side. */
const beside = (s, d, o) => { const i = clamp(s.i + Math.round(d / 2), 0, last), [ux, uy] = dir(i), k = Math.sign(ux * s.ux + uy * s.uy) || 1, m = s.nx * uy - s.ny * ux > 0 ? 1 : -1; return [road[i][0] + uy * m * o * k * k, road[i][1] - ux * m * o]; };

// the party comes in at the road's start
[0, 1, 2, 3].forEach((q) => { const i = 9 + (q >> 1), [ux, uy] = dir(i), e = q % 2 ? 0.9 : -0.9; mark(`start-${q}`, road[i][0] - uy * e, road[i][1] + ux * e, 0.5); });

// where the party gets up again, and how far along they are
for (const s of spots) { const i = clamp(s.i - Math.round((s.r + 26) / 2), 6, last); mark(`before-${s.id}`, ...road[i]); }
const WAYS = 24;
for (let q = 0; q <= WAYS; q++) mark(`way-${q}`, ...road[Math.round((q / WAYS) * last)]);

// the goblins: woodcutters by the road, and the camp their wood is for
put('dress.mossy-log', camp.x, camp.y, 1.4, { turn: 'E', scale: 0.42, name: 'the fire (view3d/campfire.ts lays the rest and lights it)' });
mark('fire', camp.x, camp.y);
const inward = Math.atan2(-camp.ny, -camp.nx), away = inward + Math.PI, offGate = (a) => Math.min(...tracks.map((t) => Math.abs(Math.atan2(Math.sin(a - t.gate), Math.cos(a - t.gate)))));
mark('chief', ...ring(camp, away, 7.5), 1); mark('shaman', ...ring(camp, away + 0.8, 7), 1);
for (let i = 0; i < 6; i++) mark(`camp-${i}`, ...ring(camp, inward + 0.6 + i * 0.95, 4.6), 0.8);
tracks.forEach((t, q) => mark(`guard-${q}`, ...ring(camp, t.gate + 0.15, camp.r - 2.5), 1));
[[-6, 8], [-1, 12], [4, 8], [7, 13]].forEach(([d, o], i) => mark(`cut-${i}`, ...beside(camp, d, o), 0.8));
mark('watch', ...beside(camp, -9, 5.5), 0.8);
for (const q of [-1.1, -0.35, 0.4, 1.15]) if (offGate(away + q) > 0.5) put('dress.tent-canvas', ...ring(camp, away + q, camp.r * 0.7), 2.6, { turn: facing(away + q + Math.PI) });
for (const [piece, a, d] of [['weapon-rack', away + 1.7, 0.74], ['crates', away - 1.6, 0.74], ['barrel', away - 1.85, 0.62], ['cart', inward, 0.72], ['straw-bales', away + 2.1, 0.78], ['camp-stool', inward + 0.3, 0.34], ['camp-stool', away - 0.2, 0.3]]) if (offGate(a) > 0.35) put(`dress.${piece}`, ...ring(camp, a, camp.r * d), 1.1, { turn: facing(a + Math.PI) });
for (const t of tracks) for (const q of [-0.32, 0.32]) put('dress.spiked-barricade', ...ring(camp, t.gate + q, camp.r - 0.8), 0.6, { turn: facing(t.gate) });
const cuts = tracks.map((t) => t.gate).sort((a, b) => a - b);
cuts.forEach((g, i) => { const b = g + 0.24, e = (cuts[i + 1] ?? cuts[0] + Math.PI * 2) - 0.24, k = Math.max(3, Math.round((e - b) / 0.32)); objects.push({ id: `palisade-${i}`, kind: 'fence', name: "the camp's palisade", style: 'paling', h: 1.9, pts: Array.from({ length: k + 1 }, (_, q) => at(...ring(camp, b + ((e - b) * q) / k, camp.r - 1.6))) }); });
for (const [d, o] of [[1, 7], [-5, 14], [9, 9]]) put('dress.mossy-log', ...beside(camp, d, o), 1.4, { turn: 'E' });

// the ambush: a cart stands across the road, and they wait behind what lies beside it
const trap = spot.ambush;
mark('trap', ...trap.on, 0);
put('dress.cart', ...beside(trap, 3, 0), 1.4, { turn: 'E', keep: -9, name: 'the cart left on the road' });
for (const [d, o] of [[5, -3], [8, 4]]) put('dress.crates', ...beside(trap, d, o), 1, { keep: -9 });
[[-8, 11], [-1, 12.5], [7, 12], [12, 10], [-6, -10], [8, -10.5]].forEach(([d, o], i) => { put(i % 2 ? 'dress.mossy-log' : 'dress.dry-boulder', ...beside(trap, d, o - Math.sign(o) * 3.4), 1.3, { turn: 'E' }); mark(`trap-${i}`, ...beside(trap, d, o), 0.8); });

/** Houses along the road through a place, their doors to it: closest together at its middle, with the square left open. */
function houses(s, most, kinds, square, extra) {
  let got = 0;
  for (let q = 0; q < 800 && got < most; q++) {
    const side = q % 2 ? 1 : -1, d = (q % 4 < 2 ? 1 : -1) * (square * 0.75 + ((q % 400) >> 2) * 1.5), i = s.i + Math.round(d / 2);
    if (!road[i]) continue;
    const [ux, uy] = dir(i), [building, r] = kinds[(got * 7 + (got >> 1)) % kinds.length], o = (Math.hypot(d) < square ? square : 0) + r + 4.4 + (q >= 400 ? 3 : 0), x = road[i][0] - uy * side * o, y = road[i][1] + ux * side * o;
    if (dist([x, y], [s.x, s.y]) > s.r - r) continue;
    // (a bearing: 0 is north, 90 east)
    if (put(`house.${building}`, x, y, r, { keep: 0.5, turn: (Math.atan2(uy * side, ux * side) * 180 / Math.PI + 360) % 360, ...extra })) got++;
  }
  return got;
}
const HOUSES = [['river-cottage', 5.8], ['river-cottage-wing', 7], ['river-cottage', 5.8], ['river-mill', 6.6]];

// the shadow town: five lamps, two still burning, and people who keep to their light
const town = spot.town;
mark('town', town.x, town.y);
[[0, 8.5], [-15, -3.4], [15, 3.4], [-28, 3.4], [29, -3.4]].forEach(([d, o], i) => { const [x, y] = beside(town, d, o); mark(`lamp-${i}`, x, y, 1); }); // (before the houses, which keep off them: a lamp nobody can walk up to can't be lit)
for (const [q, [d, o]] of [[-3, 9.5], [3, 10], [12, 7]].entries()) mark(`folk-${q}`, ...beside(town, d, o), 0.6);
const inTown = houses(town, 12, HOUSES, 11, { name: 'a house of the shadow town' });
// the shades come out from between the houses, wherever there is room for one
for (let q = 0, a = 0.3; q < 12 && a < 20; a += 0.37) { const p = ring(town, a, town.r - 3 - (q % 3) * 3); if (clear(...p, 1.2) && even(...p, 1)) mark(`shade-${q++}`, ...p, 0.8); }
for (const [d, o, piece] of [[-7, -8, 'dress.cart'], [8, -8.5, 'dress.crates'], [5, 7, 'dress.barrel'], [-10, 7.5, 'dress.bench']]) put(piece, ...beside(town, d, o), 1.2);

// the village at the end: its square, the houses of the land's own village where they stand on level ground, and its fields
const hub = spot.village;
mark('village', hub.x, hub.y);
put('dress.well-head', ...beside(hub, -8, 8), 2);
for (const [q, [d, o]] of [[-6, 4.5], [-12, -5], [-20, 4.5]].entries()) mark(`villager-${q}`, ...beside(hub, d, o), 0.8);
// the goblins who have come down on it: three at the first houses, the rest in the square
for (const [q, [d, o]] of [[-38, 1.5], [-36, -2], [-33, 3], [-11, 1.5], [-9, -3], [-13, -1], [-3, 4], [-4, 0], [-1, -4]].entries()) mark(`raid-${q}`, ...beside(hub, d, o));
let inVillage = 0;
for (const l of own.lots) { const big = l.kind === 'inn' || l.kind === 'chapel', [b, r] = big ? ['academy-lodge', 11] : l.kind === 'smithy' ? ['river-mill', 7] : l.kind === 'barn' ? ['river-cottage-wing', 7.6] : ['river-cottage', 6.6]; if (put(`house.${b}`, l.x, l.y, r * 0.8, { keep: 0, turn: (180 - l.f * 180 / Math.PI + 360) % 360, name: `the village's ${l.kind}` })) inVillage++; }
inVillage += houses(hub, 10, HOUSES, 11, { name: 'a village house' });
for (const f of own.fields) put(['setpiece.field-wheat', 'setpiece.field-greens', 'setpiece.field-beans'][f.crop], f.x, f.y, 9, { turn: Math.abs(Math.sin(f.f)) > 0.7 ? 'S' : 'E' });
for (const d of [-26, -14, 0]) put('dress.lamp', ...beside(hub, d, 4.2), 0.6, { keep: 1 });
// (one lantern of the shadow town's kind: a scene ships only the models it stands somewhere, and view3d/town-lamps.ts hangs that town's own)
for (let d = -44, got = 0; d < 0 && got < 3; d += 2) if (put('dress.hook-lamp', ...beside(hub, d, -5.4), 0.8, { keep: 1 })) { got++; d += 8; }

// quiet stretches: something to look at now and then, never a fight
const QUIET = [[0.07, 'dress.wayside-shrine', 1.2, 6], [0.34, 'setpiece.meadow-ruin', 3.6, 9], [0.56, 'dress.standing-stone', 1.2, 7], [0.83, 'dress.wayside-shrine', 1.2, 6], [0.38, 'dress.stone-bench', 1.2, 5]];
for (const [share, piece, r, o] of QUIET) for (let k = 0; k < 30; k++) { const i = Math.round(share * last) + (k % 2 ? 1 : -1) * k, [ux, uy] = dir(i), side = ux > 0 ? 1 : -1; if (put(piece, road[i][0] + uy * side * o, road[i][1] - ux * side * o, r)) break; }
// the land's own trees that stand on open ground, and the wood behind them
let trees = 0;
for (const t of L.trees) if (t[0] > x0 + 8 && t[1] > y0 + 8 && t[0] < x0 + W * G - 8 && t[1] < y0 + H * G - 8 && kindAt(t[0], t[1]) === 'G' && !veils(id(...cell(t[0], t[1]))) && !spots.some((s) => dist([s.x, s.y], t) < s.r) && dist(glade, t) > 16 && put(t[5] ? 'setpiece.tree-pine' : 'setpiece.tree-oak', t[0], t[1], 2.4, { keep: 4 })) trees++;
for (const t of terraces.filter((q) => q.id.startsWith('t-wood'))) objects.push({ id: `trees-${t.id}`, kind: 'scatter', name: 'the wood', terrace: t.id, pieces: ['setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-pine', 'setpiece.tree-birch'], spacing: 5.4, margin: 1.4, seed: 5 });
objects.push(...flights);

const scene = { schema: 1, name, G, notes: `Generated by tools/wilds/trip-scene.mjs from land "${seed}" (${L.story.kind}). Change the script, not this file. Sim x, y = the scene's u less (${(W * G) / 2}, ${(H * G) / 2}).`, terraces, corners, objects };
// The one layout every scene file has (tools/kit/scene.py dump()): one terrace, corner row or object to a line.
const line = (v) => (Array.isArray(v) ? `[${v.map(line).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${line(x)}`).join(', ')}}` : JSON.stringify(v));
const lists = Object.entries({ terraces, corners, objects }), settings = Object.entries(scene).filter(([k]) => !['terraces', 'corners', 'objects'].includes(k));
const out = ['{', ...settings.map(([k, v]) => `  ${JSON.stringify(k)}: ${line(v)},`), ...lists.flatMap(([k, rows], i) => [`  "${k}": [`, ...rows.map((v, q) => `    ${line(v)}${q < rows.length - 1 ? ',' : ''}`), i < lists.length - 1 ? '  ],' : '  ]']), '}', ''];
fs.writeFileSync(path.join(HERE, '..', 'kit', 'scenes', `${name}.scene.json`), out.join('\n'));

console.log(`${name}: land "${seed}", ${W * G} x ${H * G} u, ${Math.round(last * 2)} u of road, ${ramps.length} ramps, ${terraces.length} grounds, ${objects.length} objects (${trees} lone trees, ${inTown} houses in the town, ${inVillage} in the village)`);
console.log(spots.map((s) => `${s.id} at ${Math.round(s.x - x0 - W * G / 2)}, ${Math.round(s.y - y0 - H * G / 2)} on shelf ${s.level}`).join('; '));
if (process.env.MAP) fs.writeFileSync(process.env.MAP, JSON.stringify({ W, H, kind: kind.join(''), level: [...level], objects: objects.filter((o) => o.at).map((o) => [o.kind, ...o.at, o.id]), flights: flights.map((f) => f.head) }));
