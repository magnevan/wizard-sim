/**
 * One trip through a generated land as a kit scene, so the game can play it: a road from the wilds to the big village, with people and
 * creatures who are there for a reason (roads.mjs), and quiet stretches between them.
 *   node tools/wilds/trip-scene.mjs [road] [seed] [story]     # writes tools/kit/scenes/<road>.scene.json ("trip"), prints the map
 * A road that ROADS doesn't have, or a seed given by hand, is dealt what lies along it.
 * Then: python3 tools/kit/compile.py <road> --room, and in game/ npm run content:build.
 * route.mjs picks the road, places.mjs lays what lies along it. The land rolls and the game stands on level ground, so the road is cut
 * into level stretches STEP metres apart, joined by ramps that run straight along x or y, and the ground beside it follows.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brush } from './hem.mjs';
import { lay } from './places.mjs';
import { strewFinds } from './finds.mjs';
import { dressLand, landOf } from './lands.mjs';
import { layOldWood, oldWood } from './old-wood.mjs';
import { PLACES, ROADS, deal } from './roads.mjs';
import { layRoadside } from './roadside.mjs';
import { Terrain, dist, evenly, land, route } from './route.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), [name = 'trip', given, story] = process.argv.slice(2), known = given ? null : ROADS[name], seed = given ?? known?.seed ?? name;
/** Metres between shelves; the ramps' rise over run; u per kit corner; u per metre; u a ramp takes. */
const STEP = 1.5, GRADE = 0.18, G = 2, U = 1 / 0.6, LEN = (STEP / GRADE) * U;
/** How wide the open wood to either side of the track inside the bend is, u. */
const WIDE = 27;
/** How much of the land's own rise and fall is kept: its hills are taller than the walk needs. */
const RELIEF = 0.55;
/** u beside the road: the open verge, where the trees stand, and how far the ground is made at all. */
const VERGE = 11, WOOD = 36, SEEN = 46;
/** Trees nearer than this south of ground you walk on stand between it and the camera. */
const VEIL = 16;
/** u from what the camera looks at to where it hangs, over the ground, and the picture's upper half: a trunk taller than the camera must not stand within it. */
const CAMERA = 34;

const L = land(seed), way = route(L), dressed = landOf(name);
if (!way) throw new Error(`land ${seed} has no road for a trip`);
const rnd = Terrain.mulberry(Terrain.hashSeed(`${seed}/trip`)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** What lies along the road, in order: how far along (share of the road), its size, and how far off the road its middle is. */
const laid = !!known?.stops, about = laid ? known : deal(rnd, story ?? known?.story), STOPS = Object.fromEntries(Object.entries(about.stops).map(([id, at]) => [id, { off: 0, ...PLACES[id], at }]));

// ---- the road: smoothed, then level stretches with a straight ramp between each two
let road = way.pts;
for (let pass = 0; pass < 6; pass++) road = road.map((p, i) => (i && i < road.length - 1 ? [(road[i - 1][0] + 2 * p[0] + road[i + 1][0]) / 4, (road[i - 1][1] + 2 * p[1] + road[i + 1][1]) / 4] : p));
road = evenly(road, 2);
const last = road.length - 1, stopAt = (s) => Math.round(s.at * last);
/** No ramp within this many u of a stop's place on the road. */
const joinsAt = laid ? [{ at: known.back.from, r: 6 }, { at: known.back.to, r: 6 }] : [];
const flat = (i) => [...Object.values(STOPS), ...joinsAt].some((s) => Math.abs(i - stopAt(s)) * 2 < s.r + LEN / 2 + 12);
/** The points where a slope is wanted, whatever the land does there: its foot is before the stop that waits at its head. */
const climbs = Object.values(STOPS).filter((s) => s.on === 'slope').map((s) => stopAt(s) - Math.round((s.r + LEN / 2 - 6) / 2));
const high = road.map((p) => (L.height(...p) / U) * RELIEF), low = [...high].sort((a, b) => a - b)[Math.floor(high.length * 0.3)];
const smooth = high.map((_, i) => { let sum = 0, n = 0; for (let k = -12; k <= 12; k++) if (high[i + k] !== undefined) { sum += high[i + k]; n++; } return (sum / n - low) / STEP; });
const ramps = [];
{
  let level = Math.round(smooth[0]), since = 0;
  road.first = level;
  for (let i = 1; i < last - 20; i++) {
    const want = climbs.includes(i) ? 1 : climbs.some((c) => Math.abs(c - i) * 2 < LEN + 34) ? 0 : smooth[i] > level + 0.6 ? 1 : smooth[i] < level - 0.6 ? -1 : 0;
    if (!want || (!climbs.includes(i) && ((i - since) * 2 < LEN + 34 || i * 2 < 30 || flat(i)))) continue;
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
const dir = (i, on = road) => { const a = on[Math.max(0, i - 4)], b = on[Math.min(on.length - 1, i + 4)], d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
const spots = Object.entries(STOPS).map(([id, s]) => {
  const i = stopAt(s), [ux, uy] = dir(i), [x, y] = road[i];
  // off the road means up the screen from it: the fight is then not behind the runes' panel, nor the road's trees in front of it
  const side = ux > 0 ? 1 : -1;
  return { id, ...s, i, level: levelAt[i], ux, uy, nx: uy * side, ny: -ux * side, x: x + uy * side * s.off, y: y - ux * side * s.off, on: [x, y] };
});
const spot = Object.fromEntries(spots.map((s) => [s.id, s])), hub = spots.find((s) => PLACES[s.id].on === 'end');
/** The bend a track can cut across: the road well longer than the track, the stop on it out of sight of the road, at most one ramp between its ends, and clear of what lies on the road. */
function findBack() {
  let best = null;
  const free = (i) => i > 24 && !spots.some((s) => Math.abs(s.i - i) * 2 < s.r + 16 || dist(road[i], [s.x, s.y]) < s.r + 12) && !ramps.some((r) => Math.abs(r.i - i) * 2 < LEN / 2 + 14);
  for (let a = 24; a < last - 90; a += 4) if (free(a)) for (let b = a + 90; b < last - 40; b += 4) {
    const long = dist(road[a], road[b]);
    if (long < 120 || long > 290 || !free(b) || Math.abs(levelAt[a] - levelAt[b]) > 1) continue;
    for (const along of [0.36, 0.42, 0.5, 0.58, 0.64]) {
      const p = [road[a][0] + (road[b][0] - road[a][0]) * along, road[a][1] + (road[b][1] - road[a][1]) * along], down = along > 0.5 ? 0.24 : 0.76;
      if (Math.min(along, 1 - along) * long < PLACES[about.back.stop].r + 24 || Math.abs(down - along) * long < PLACES[about.back.stop].r + LEN / 2 + 8) continue;
      const off = Math.min(...road.map((q) => dist(q, p))), apart = Math.min(...spots.map((s) => dist([s.x, s.y], p) - s.r));
      if (off < PLACES[about.back.stop].r + 22 || apart < PLACES[about.back.stop].r + 18) continue;
      const score = Math.min(off, 60) + Math.min(apart, 60) * 0.5 + Math.min(30, ((b - a) * 2 - long) * 0.2) - long * 0.05;
      if (!best || score > best.score) best = { score, from: a / last, to: b / last, along, down };
    }
  }
  if (!best) throw new Error('no bend for a track to cut across');
  return best;
}
// ---- the track through the country inside the bend, straight along y or x at its ramp, and the camp on it
const BACK = { r: PLACES[about.back.stop].r, ...about.back, ...(laid ? {} : findBack()) }, joins = [BACK.from, BACK.to].map((q) => Math.round(q * last)), [away0, away1] = joins.map((i) => road[i]), rise = levelAt[joins[1]] - levelAt[joins[0]];
if (Math.abs(rise) > 1) throw new Error('the track through the bend would need two ramps');
let track = [];
{
  const dx = away1[0] - away0[0], dy = away1[1] - away0[1], q = (u, o) => [away0[0] + dx * u - dy * o, away0[1] + dy * u + dx * o];
  track = evenly([away0, q(0.14, 0.05), q(0.28, 0.1), q(0.42, 0.08), q(0.55, 0), q(0.7, -0.06), q(0.86, -0.04), away1], 2);
  for (let pass = 0; pass < 10; pass++) track = track.map((p, i) => (i && i < track.length - 1 ? [(track[i - 1][0] + 2 * p[0] + track[i + 1][0]) / 4, (track[i - 1][1] + 2 * p[1] + track[i + 1][1]) / 4] : p));
}
const slope = rise ? (() => {
  const i = Math.round(BACK.down * (track.length - 1)), a = track[i - rampHalf], b = track[i + rampHalf], alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]), s = Math.sign(alongX ? b[0] - a[0] : b[1] - a[1]) || 1, on = (v) => Math.round(v / G) * G;
  const r = { alongX, s, x: on(track[i][0]), y: on(track[i][1]), from: levelAt[joins[0]], to: levelAt[joins[1]], i };
  for (let k = -rampHalf - 8; k <= rampHalf + 8; k++) { const p = track[i + k]; if (!p) continue; const keep = clamp((Math.abs(k) - rampHalf) / 8, 0, 1), c = alongX ? [r.x + s * k * 2, r.y] : [r.x, r.y + s * k * 2]; track[i + k] = [p[0] * keep + c[0] * (1 - keep), p[1] * keep + c[1] * (1 - keep)]; }
  return r;
})() : null;
const campAt = Math.round(BACK.along * (track.length - 1)), camp = { id: BACK.stop, r: BACK.r, i: joins[0], level: levelAt[joins[BACK.down < BACK.along ? 1 : 0]], x: track[campAt][0], y: track[campAt][1], ux: 0, uy: -1, nx: 1, ny: 0 };
spots.push(camp); spot[camp.id] = camp;
/** Where the track goes through the camp's fence, there and back: the way it lies from the camp's middle. */
const gates = [-1, 1].map((q) => { const p = track[campAt + q * Math.round(camp.r / 2)]; return Math.atan2(p[1] - camp.y, p[0] - camp.x); });
Object.assign(camp, { track, campAt, gates });

// ---- clearings in the wood beside the road, each with something to find for whoever leaves it (FINDS in places.mjs)
/** u from the road to a clearing's middle, its size, half the width of the way in, and how many a road has at the most. */
const GLADE = { off: 28, r: 12.5, way: 5, most: 4 };
const glades = [], dice = Terrain.mulberry(Terrain.hashSeed(`${seed}/glades`));
for (let q = 0; q < 1500 && glades.length < GLADE.most; q++) {
  const i = Math.round((0.06 + dice() * 0.84) * last), [ux, uy] = dir(i), side = ux > 0 ? 1 : -1, x = road[i][0] + uy * side * GLADE.off, y = road[i][1] - ux * side * GLADE.off;
  // (up the screen, like the stops: down it the trees before a clearing would hide it)
  if (Math.abs(ux) < 0.55 || road.some((p) => dist(p, [x, y]) < GLADE.off - 3) || track.some((p) => dist(p, [x, y]) < WIDE + GLADE.r + 10)) continue;
  if (ramps.some((o) => Math.abs(o.i - i) * 2 < LEN / 2 + 26) || spots.some((s) => dist([s.x, s.y], [x, y]) < s.r + GLADE.r + 12 || dist(s.on ?? [s.x, s.y], road[i]) < s.r + 12) || glades.some((g) => Math.abs(g.i - i) * 2 < 90)) continue;
  glades.push({ id: 'glade', i, r: GLADE.r, level: levelAt[i], ux, uy, nx: uy * side, ny: -ux * side, x, y, on: road[i] });
}
glades.sort((a, b) => a.i - b.i);
/** u from a point to the nearest clearing's edge or the edge of the way into it, below 0 inside. */
const gladeD = (x, y) => Math.min(1e9, ...glades.map((g) => { const t = clamp(((x - g.on[0]) * g.nx + (y - g.on[1]) * g.ny) / GLADE.off, 0, 1); return Math.min(dist([g.x, g.y], [x, y]) - g.r, dist([g.on[0] + g.nx * t * GLADE.off, g.on[1] + g.ny * t * GLADE.off], [x, y]) - GLADE.way); }));
const gladeOf = (x, y) => (gladeD(x, y) < 7 ? glades.reduce((a, b) => (dist([a.x, a.y], [x, y]) < dist([b.x, b.y], [x, y]) ? a : b)) : null);

// ---- the gate the party has come out of, in a land that has one (lands.mjs `gate`): up the screen from the road's start
/** u from the road to the gate's wall, and how much ground is made level round it. */
const GATE = { off: 12.5, r: 11, round: 34 };
const door = (() => { const i = 12, [ux] = dir(i), y = road[i][1] - GATE.off; return dressed?.gate && Math.abs(ux) > 0.75 && !ramps.some((r) => (r.i - i) * 2 < LEN / 2 + GATE.round) ? { x: road[i][0], y, i, level: levelAt[i] } : null; })();
const byDoor = (x, y) => door && Math.abs(x - door.x) < GATE.round && y < door.y + GATE.off && y > door.y - 24;
// ---- the old wood, in the longest stretch of road where nothing else is (old-wood.mjs)
// (a land of its own kind has none)
const wood = dressed ? null : oldWood(last, [...spots.filter((s) => s.id !== camp.id).map((s) => [s.i, s.r + 12]), ...joins.map((i) => [i, WIDE + 4]), ...ramps.map((r) => [r.i, LEN / 2 + 10])]);
const inWood = (i) => !!wood && i >= wood[0] && i <= wood[1];

// ---- the ground: which level and what kind each corner is
const every = [...road, ...track, ...[...spots, ...glades].flatMap((s) => [[s.x - s.r, s.y - s.r], [s.x + s.r, s.y + s.r]]), ...(door ? [[door.x - GATE.round, door.y - 12], [door.x + GATE.round, door.y]] : [])], xs = every.map((p) => p[0]), ys = every.map((p) => p[1]), RIM = 38, snap = (v) => Math.round(v / G) * G;
const x0 = snap(Math.min(...xs) - RIM), y0 = snap(Math.min(...ys) - RIM), W = Math.ceil((Math.max(...xs) + RIM - x0) / G), H = Math.ceil((Math.max(...ys) + RIM - y0) / G), N = (W + 1) * (H + 1);
const id = (i, j) => j * (W + 1) + i, X = (k) => x0 + (k % (W + 1)) * G, Y = (k) => y0 + Math.floor(k / (W + 1)) * G, cell = (x, y) => [Math.round((x - x0) / G), Math.round((y - y0) / G)];
const level = new Int8Array(N), kind = new Array(N).fill('F'), roadD = new Float32Array(N).fill(1e9), roadI = new Int32Array(N);
road.forEach((p, i) => { const [a, b] = cell(...p), R = Math.ceil(SEEN / G); for (let j = Math.max(0, b - R); j <= Math.min(H, b + R); j++) for (let q = Math.max(0, a - R); q <= Math.min(W, a + R); q++) { const k = id(q, j), d = dist(p, [X(k), Y(k)]); if (d < roadD[k]) { roadD[k] = d; roadI[k] = i; } } });
const backD = new Float32Array(N).fill(1e9), backI = new Int32Array(N);
track.forEach((p, i) => { const [a, b] = cell(...p), R = Math.ceil(SEEN / G); for (let j = Math.max(0, b - R); j <= Math.min(H, b + R); j++) for (let q = Math.max(0, a - R); q <= Math.min(W, a + R); q++) { const k = id(q, j), d = dist(p, [X(k), Y(k)]); if (d < backD[k]) { backD[k] = d; backI[k] = i; } } });
/** How far the open wood reaches from the track at its point i. */
const reachOf = (i) => WIDE + 5 * Math.sin(i * 0.13) + 3 * Math.sin(i * 0.31 + 1);
/** Is corner k nearer to the track than to the road, for the level it lies on? */
const inBack = (k) => backD[k] < reachOf(backI[k]) + 14 && roadD[k] > VERGE + 6;
/** Ground you can walk: the verge, wider here and there, the camp with its tracks, the town, the village. */
const wide = (i) => VERGE + 2.5 * Math.sin(i * 0.11) + 1.5 * Math.sin(i * 0.043 + 2);
const open = (k) => {
  const x = X(k), y = Y(k);
  if (inWood(roadI[k]) && roadD[k] < SEEN + 13 && !(backD[k] < reachOf(backI[k]))) return roadD[k] < 24 + 2.5 * Math.sin(roadI[k] * 0.11) + 1.5 * Math.sin(roadI[k] * 0.37) || gladeD(x, y) < 0;
  if (roadD[k] < (ramps.some((r) => Math.abs(roadI[k] - r.i) <= rampHalf + 2) ? 8 : wide(roadI[k]))) return true;
  if (spots.some((s) => dist([s.x, s.y], [x, y]) < s.r) || (door && dist([door.x, door.y + 3], [x, y]) < GATE.r)) return true;
  return backD[k] < reachOf(backI[k]) || gladeD(x, y) < 0;
};
/** Under the mountain round the gate, or behind it where nobody would be seen: all but the passage. */
const inRock = (k) => { const x = X(k) - (door?.x ?? 0), y = Y(k) - (door?.y ?? 0); return !!door && Math.abs(x) < 32 && y < 0 && y > -34 && backD[k] > 3.5 && !(Math.abs(x) < 5 && y > -8); };
const walk = new Uint8Array(N), inner = (k) => { const i = k % (W + 1), j = Math.floor(k / (W + 1)); return i > 2 && j > 2 && i < W - 2 && j < H - 2; };
for (let k = 0; k < N; k++) walk[k] = inner(k) && open(k) && !inRock(k) ? 1 : 0;
/** Is there ground you walk on up to VEIL u north of this corner? */
const veils = (k, far = VEIL) => { for (let q = 1; q <= far / G; q++) if (k - q * (W + 1) >= 0 && walk[k - q * (W + 1)]) return true; return false; };
for (let k = 0; k < N; k++) {
  const x = X(k), y = Y(k), near = spots.find((s) => dist([s.x, s.y], [x, y]) < s.r + 7) ?? (byDoor(x, y) ? door : null) ?? gladeOf(x, y) ?? (inBack(k) ? { level: slope && ((slope.alongX ? x - slope.x : y - slope.y) * slope.s > 0) ? slope.to : levelAt[joins[0]] } : null);
  const far = near ? 0 : Math.max(0, roadD[k] - (inWood(roadI[k]) ? 24 : VERGE) - 6), base = near ? near.level : levelAt[roadI[k]];
  if (roadD[k] > 1e8 && !near) { level[k] = -9; continue; }
  // beside the road the land rises and falls as it does in the land itself, a shelf or two at most
  const [px, py] = road[roadI[k]], own = ((L.height(x, y) - L.height(px, py)) / U) * RELIEF / STEP;
  level[k] = base + (far ? clamp(Math.round(own * (dressed?.swell ?? 1) * Math.min(1, far / 14)), -1, 2) : 0);
  const reach = near ? 0 : roadD[k];
  // (in the old wood tall bare trunks, but only where nobody walks up the screen from them: they would stand before the camera)
  kind[k] = walk[k] ? 'G' : byDoor(x, y) && y < door.y ? 'T' : reach > WOOD ? 'F' : veils(k) ? 'B' : !near && inWood(roadI[k]) && !veils(k, CAMERA) ? 'O' : 'T';
}
// what nobody sees is one flat floor, at the level of the ground it meets
for (let again = true; again;) { again = false; for (let k = 0; k < N; k++) if (level[k] === -9) for (const q of [k - 1, k + 1, k - W - 1, k + W + 1]) if (q >= 0 && q < N && level[q] !== -9 && kind[q] !== undefined) { level[k] = level[q]; again = true; break; } }
// lone corners join their neighbours, off the walked ground
for (let pass = 0; pass < 3; pass++) { const was = level.slice(); for (let k = 0; k < N; k++) if (!walk[k] && inner(k)) { const n = {}; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = was[k + a + b * (W + 1)]; n[v] = (n[v] || 0) + 1; } level[k] = +Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; } }
/** The land's own big village: its houses, its fields, and the ways out of its square. */
const own = L.sights.find((o) => o.f.id === 'village' && o.spot.place === 1).spot, lanes = own.ways.map((l) => evenly(l, 2));
hub.own = own;
// the road itself, trodden earth where people live, and the walls of ground beside a ramp
for (let k = 0; k < N; k++) {
  if (!walk[k]) continue;
  const p = [X(k), Y(k)];
  if (dist([camp.x, camp.y], p) < camp.r + 1 || (roadD[k] > 2.7 && backD[k] < 1.9)) kind[k] = 'C';
  if ([spot.town, hub].some((s) => s && dist([s.x, s.y], p) < 13)) kind[k] = 'C';
  if (inWood(roadI[k]) && kind[k] === 'G' && gladeD(X(k), Y(k)) > 2) { kind[k] = roadD[k] < 3.7 ? 'S' : 'W'; continue; }
  if (roadD[k] < 2.7 || (dist([hub.x, hub.y], p) < hub.r - 2 && lanes.some((l) => l.some((q) => dist(q, p) < 2.3)))) kind[k] = 'R';
}
const flights = [], sided = new Uint8Array(N);   // (and the closed ground beside a ramp: 1 where its own side shows, 2 at its low end)
[...ramps, ...(slope ? [slope] : [])].forEach((r, n) => {
  // the flight's head: the upper side is flat ground, the ramp lies on the lower
  const down = r.to < r.from ? r.s : -r.s, edge = snap((r.alongX ? r.x : r.y) - down * LEN / 2);
  for (let k = 0; k < N; k++) {
    const u = ((r.alongX ? X(k) : Y(k)) - edge) * down, across = r.alongX ? Y(k) - r.y : X(k) - r.x, v = Math.abs(across);
    // (the shelf's edge runs on from the head, or a dead-end trench is left beside the ramp; it bends as it leaves the road, so no
    // ruler-straight step crosses the view)
    const bend = clamp((v - 9) / 7, 0, 1) * (5 * Math.sin(across * 0.24 + n * 2.1) + 2 * Math.sin(across * 0.61 + n));
    // (and the ground it holds for ends in a rounded, uneven line: a square's corner reads as a cut in the lawn)
    const mid = Math.abs(u - LEN / 2) / (LEN / 2 + 10), hem = (0.13 * Math.sin(u * 0.33 + n * 1.7) + 0.1 * Math.sin(across * 0.37 + n)) * clamp((v - 9) / 6, 0, 1);
    if (v > 9 && mid ** 3 + (v / 25) ** 3 < 1 + hem && roadD[k] > 6 && backD[k] > 5 && (level[k] === r.from || level[k] === r.to)) level[k] = u <= bend ? Math.max(r.from, r.to) : Math.min(r.from, r.to);
    if (v > 9 || u < -10 || u > LEN + 10) continue;
    level[k] = u <= 0 ? Math.max(r.from, r.to) : Math.min(r.from, r.to);
    // (the ground at a head is one kind for more than the ramp's width, or the ramp has no whole edge to start from)
    if (u > 0 && u <= LEN + 1) { kind[k] = v <= 4.9 ? 'R' : 'B'; if (v > 4.9 && v <= 7) sided[k] = u < LEN * 0.6 ? 1 : 2; } else if (v <= 7) kind[k] = v <= (u <= 0 && u > -5 ? 7 : u > 0 && u < LEN + 9 ? 4.9 : 2.9) ? 'R' : 'G';
    walk[k] = 'RG'.includes(kind[k]) ? 1 : 0;
  }
  const line = (edge + down - (r.alongX ? x0 : y0)) / G, mid = ((r.alongX ? r.y : r.x) - (r.alongX ? y0 : x0)) / G;
  flights.push({ id: `ramp-${n}`, kind: 'flight', style: 'ramp', gradient: GRADE, mat: 'meadow', bare: true, name: `${r === slope ? 'the track' : 'the road'}, ${r.to > r.from ? 'up' : 'down'} a shelf`, head: r.alongX ? [[line, mid - 2], [line, mid + 2]] : [[mid - 2, line], [mid + 2, line]] });
});
// (nothing beside a ramp may cut a step across the way, off the ramps themselves)
const onRamp = (p) => [...ramps, ...(slope ? [slope] : [])].some((r) => Math.abs(r.alongX ? p[0] - r.x : p[1] - r.y) < LEN / 2 + 4 && Math.abs(r.alongX ? p[1] - r.y : p[0] - r.x) < 9);
for (const way of [road, track]) for (let i = 1; i < way.length; i++) {
  const a = id(...cell(...way[i - 1])), b = id(...cell(...way[i]));
  if (level[a] !== level[b] && !onRamp(way[i - 1]) && !onRamp(way[i])) throw new Error(`a step across the ${way === road ? 'road' : 'track'} at point ${i}`);
}

// two grounds that meet only at a corner's point can't be drawn: one of the four gives way
/** The same as it is drawn: the road and the trodden places are the open ground, worn (`worn` below), so their edges are soft and not the grid's. */
const groundOf = (k) => `${'RC'.includes(kind[k]) ? 'G' : kind[k]}${level[k]}`;
/** Do the two higher of four corners lie across from each other? (To the compiler, of two grounds on one level the one it meets later is the higher.) */
const saddle = ([a, b, c, d]) => Math.min(a, c) > Math.max(b, d) || Math.min(b, d) > Math.max(a, c);
for (let again = true, pass = 0; again && pass < 30; pass++) {
  again = false;
  const met = new Map(), rank = (k) => level[k] * 1000 + met.get(groundOf(k));
  for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const g = groundOf(id(i, j)); if (!met.has(g)) met.set(g, met.size); }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], g = q.map(groundOf);
    for (const k of q) if (!met.has(groundOf(k))) met.set(groundOf(k), met.size);
    const cross = (g[0] === g[2] && g[1] !== g[0] && g[3] !== g[0]) || (g[1] === g[3] && g[0] !== g[1] && g[2] !== g[1]) || new Set(g).size === 4 || saddle(q.map(rank));
    if (!cross) continue;
    // the one that nobody walks on takes its neighbour's ground
    const n = [0, 1, 2, 3].sort((a, b) => walk[q[a]] - walk[q[b]] || 'SRCWGBTOF'.indexOf(kind[q[b]]) - 'SRCWGBTOF'.indexOf(kind[q[a]]))[0], from = q[(n + (pass % 2 ? 3 : 1)) % 4];
    kind[q[n]] = kind[from]; level[q[n]] = level[from]; walk[q[n]] = walk[from]; again = true;
  }
}
const MAT = { O: ['deepwood', 'the old wood nobody walks in', 'meadow'], W: ['oldwood', 'the old wood', 'meadow', true], S: ['oldroad', 'the old road', 'oldroad', true], G: ['ground', 'the open ground', 'meadow', true], T: ['wood', 'the wood', 'meadow'], B: ['bank', 'the open bank', 'meadow'], F: ['far', 'the wood nobody sees into', 'woods'], R: ['road', 'the road', 'dirt', true], C: ['yard', 'the trodden earth', 'dirt', true] };
const GLYPHS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'], seen = new Map(), terraces = [], corners = [];
for (let j = 0; j <= H; j++) {
  let row = '';
  for (let i = 0; i <= W; i++) {
    const k = id(i, j), key = groundOf(k);
    if (!seen.has(key)) {
      const [slug, what, mat, on] = MAT[key[0]], lv = level[k];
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
const even = (x, y, r, same = false) => { const g = new Set(); const steps = Math.ceil((2 * r) / G); for (let p = 0; p <= steps; p++) for (let q = 0; q <= steps; q++) { const a = (2 * p / steps - 1) * r, b = (2 * q / steps - 1) * r; const k = id(...cell(x + a, y + b)); g.add(walk[k] ? (same ? groundOf(k) : level[k]) : 'no'); } return g.size === 1 && !g.has('no'); };
let n = 0;
/** u from the middle of a long thing to its sides, and to its front and back (it stands on the middle of its plan). */
const HALF = { 'barge-hall': [3.8, 1.8] };
/** The same of a house, from the building file it is (tools/kit/buildings/village-<name>), with a little of its eaves. A house stands in the look of whoever built it (tools/kit/looks). */
const halfOf = (name) => (HALF[name] ??= (() => { const b = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'kit', 'buildings', `village-${name}.building.json`), 'utf8')), half = (k) => { const v = b.volumes.flatMap((q) => q.poly.map((p) => p[k])); return +((Math.max(...v) - Math.min(...v)) / 2 * b.cell * U + 0.4).toFixed(2); }; return [half(0), half(1)]; })());
const BEARING = { N: 0, E: 90, S: 180, W: 270 };
/** Points over the ground a house takes, `turn` the bearing its front looks along (0 north, 90 east). */
function plan(building, x, y, turn) {
  const [w, d] = halfOf(building), a = ((BEARING[turn] ?? turn) * Math.PI) / 180, f = [Math.sin(a), -Math.cos(a)], out = [];
  for (const i of [-1, -0.5, 0, 0.5, 1]) for (const j of [-1, -0.33, 0.33, 1]) out.push([x + f[0] * d * j - f[1] * w * i, y + f[1] * d * j + f[0] * w * i]);
  return out;
}
/** Stands a piece if there is room for it: r u clear of everything else, on level ground, off the road by `keep`, and off the track. A house's room is its plan. */
function put(piece, x, y, r, { turn = 'S', keep = 3.6, level = clamp(r + 1, 2.4, 4), ...more } = {}) {
  const small = piece.startsWith('dress.'), house = piece.startsWith('house.'), ground = house || HALF[piece.slice(6)] ? plan(piece.slice(6), x, y, turn) : null;
  if (ground ? !ground.every((p) => clear(...p, 1.2) && even(...p, 1) && roadNear(...p) > (house ? 3.8 : 3)) : !clear(x, y, r) || !even(x, y, level, small) || roadNear(x, y) < r * 0.8 + keep || (keep > 0 && Math.min(...track.map((p) => dist(p, [x, y]))) < r * 0.8 + 1.4)) return false;
  for (const p of ground ?? [[x, y]]) taken.push([...p, ground ? 1.6 : r]);
  const what = house ? { kind: 'building', building: `village-${piece.slice(6)}` } : { kind: piece.startsWith('setpiece') ? 'setpiece' : 'vignette', piece };
  // (a building's turn is the bearing its front looks along, a long piece's the other way round)
  objects.push({ id: `${piece.split('.')[1]}-${n++}`, ...what, at: at(x, y), ...(typeof turn === 'number' ? { turn: Math.round(ground && !house ? turn + 180 : turn) % 360 } : { front: turn }), ...more });
  return true;
}
for (const r of [...ramps, ...(slope ? [slope] : [])]) for (let d = -LEN / 2 - 6; d <= LEN / 2 + 10; d += 4) for (const e of [-1, 1]) taken.push(r.alongX ? [r.x + d * e, r.y, 6] : [r.x, r.y + d * e, 6]);
const mark = (mid, x, y, r = 0) => { if (r) taken.push([x, y, r]); objects.push({ id: mid, kind: 'marker', at: at(x, y) }); };
const facing = (a) => 'ESWN'[((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4], ring = (s, a, r) => [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r];
/** A point beside the road: d u further along than stop s, o u to its up-screen side. */
const beside = (s, d, o) => { const i = clamp(s.i + Math.round(d / 2), 0, last), [ux, uy] = dir(i), k = Math.sign(ux * s.ux + uy * s.uy) || 1, m = s.nx * uy - s.ny * ux > 0 ? 1 : -1; return [road[i][0] + uy * m * o * k * k, road[i][1] - ux * m * o]; };

if (door) {
  const { x, y } = door, set = (what, dx, dy, more = {}) => objects.push({ id: `gate-${n++}`, ...what, at: at(x + dx, y + dy), front: 'S', ...more }), piece = (name) => ({ kind: 'vignette', piece: `dress.${name}` });
  set({ kind: 'building', building: 'pass-gate' }, 0, -1.83, { name: 'the mountain gate' });
  set(piece('pass-cliff-w'), -16.6, -5.8); set(piece('pass-cliff-e'), 16.6, -5.8); set(piece('pass-cliff-n'), 0, -12.6);
  for (const e of [-1, 1]) if (even(x + e * 10, y + 3.8, 2.8, true)) set(piece('stone-sitter'), e * 10, 3.8);
  for (let dx = -30; dx <= 30; dx += 6) for (const dy of [-13, -5]) taken.push([x + dx, y + dy, 5]);
  for (const dx of [-10, -4, 0, 4, 10]) taken.push([x + dx, y + 3, 5]);
}
// the party comes in at the road's start
[0, 1, 2, 3].forEach((q) => { const i = 9 + (q >> 1), [ux, uy] = dir(i), e = q % 2 ? 0.9 : -0.9; mark(`start-${q}`, road[i][0] - uy * e, road[i][1] + ux * e, 0.5); });

// where the party gets up again, and how far along they are
// (the camp has the track's two ends: `behind` is its far side. `track-<n>` lie along the track, the camp's place half way)
for (const [mid, q] of [[`before-${camp.id}`, -1], [`behind-${camp.id}`, 1]]) mark(mid, ...track[campAt + q * Math.round((camp.r + 24) / 2)]);
for (let q = 0; q <= 6; q++) mark(`track-${q}`, ...track[Math.round(q < 3 ? (campAt * q) / 3 : q === 3 ? campAt - 4 : campAt + ((track.length - 1 - campAt) * (q - 3)) / 3)]);
for (const s of spots) if (s !== camp) { const i = clamp(s.i - Math.round((s.r + 26) / 2), 6, last); mark(`before-${s.id}`, ...road[i]); }
const WAYS = 24;
for (let q = 0; q <= WAYS; q++) mark(`way-${q}`, ...road[Math.round((q / WAYS) * last)]);

const worn = [], trodden = (pts, w, name = 'trodden ground') => worn.push([pts, w, name]);
if (door) trodden([[door.x, door.y + 7], [door.x, door.y + GATE.off]], 7);
// (a merchant camps in one clearing of two roads in three; of the game's own, on those that say which)
const stall = Terrain.mulberry(Terrain.hashSeed(`${seed}/merchant`)), sells = known ? known.merchant ?? -1 : stall() < 0.67 ? Math.floor(stall() * glades.length) : -1;
// (whose way of building the village has: a road's own, or dealt from the ones that suit this land)
const builders = dressed?.builders ?? known?.look ?? ['road-village', 'old-wood'][Math.floor(Terrain.mulberry(Terrain.hashSeed(`${seed}/builders`))() * 2)];
const say = lay({ builders, halfOf, glades, sells, dice, spots, spot, hubs: [hub], roadOf: () => road, dir, roadNear, put, mark, ring, beside, facing, clear, even, at, objects, trodden, floor: (x, y) => +(level[id(...cell(x, y))] * STEP).toFixed(2) });

const spread = Terrain.mulberry(Terrain.hashSeed(`${seed}/old wood`)), { old: oldTrees, find: woodFind } = !wood ? { old: 0 } : layOldWood({ a: wood[0], b: wood[1], road, dir, rnd: spread, even, clear, gladeD, shut: (x, y, r) => taken.push([x, y, r]), path: ([on, x, y]) => trodden([0, 0.25, 0.5, 0.75, 0.9].map((q) => [on[0] + (x - on[0]) * q + Math.sin(q * 9) * 0.9, on[1] + (y - on[1]) * q]), 1.6, 'a path into the old wood'), put: (piece, x, y, r, more) => gladeD(x, y) > r && put(piece, x, y, r, more),
  behind: (piece, x, y, r, turn) => { const k = id(...cell(x, y)); if (!inner(k) || !'OF'.includes(kind[k]) || veils(k, CAMERA) || !clear(x, y, r) || roadNear(x, y) < 12 || gladeD(x, y) < r) return false; for (const q of [-2, -1, 1, 2]) if (level[k + q] !== level[k] || level[k + q * (W + 1)] !== level[k]) return false; taken.push([x, y, r]); objects.push({ id: `tree-old-${n++}`, kind: 'setpiece', piece, at: at(x, y), turn }); return true; },
  loose: (piece, x, y, bearing) => objects.push({ id: `${piece.split('.')[1]}-${n++}`, kind: 'loose', piece, at: at(x, y), h: +(level[id(...cell(x, y))] * STEP).toFixed(2), bearing }) });

// what stands by the road between the stops (the kept roads, those in git, stay as they were made)
if (known) {
  const QUIET = [[0.07, 'dress.wayside-shrine', 1.2, 6], [0.34, 'setpiece.meadow-ruin', 3.6, 9], [0.56, 'dress.standing-stone', 1.2, 7], [0.83, 'dress.wayside-shrine', 1.2, 6], [0.38, 'dress.stone-bench', 1.2, 5]];
  for (const [share, piece, r, o] of QUIET) for (let k = 0; k < 60; k++) { const i = Math.round(share * last) + (k % 2 ? 1 : -1) * k, [ux, uy] = dir(i), side = ux > 0 ? 1 : -1, p = [road[i][0] + uy * side * o, road[i][1] - ux * side * o]; if (!inWood(i) && gladeD(...p) > r + 1 && put(piece, ...p, r)) break; }
} else layRoadside({ roads: [road], villages: [hub], forks: [], watched: ramps.map((r) => road[clamp(r.i + Math.round((r.to > r.from ? LEN : -LEN) / 4), 0, last)]).map(([x, y]) => ({ x, y, far: 0 })), free: (x, y, r) => !spots.some((s) => dist([s.x, s.y], [x, y]) < s.r + r + 2) && !(wood && road.some((p, i) => inWood(i) && dist(p, [x, y]) < 14)) && gladeD(x, y) > r + 1, dir: (i) => dir(i), put, trodden });
// the land's own trees that stand on open ground, and the wood behind them
let trees = 0;
// (an open land has a few by the road, up the screen from it)
if (dressed) for (let i = 14; i < last - 10; i += 7) { const p = [road[i][0] + (rnd() - 0.5) * 8, road[i][1] - 6.5 - rnd() * 6], piece = dressed.by(rnd()); if (piece) put(piece, ...p, 1.3, { keep: 3.4, level: 1.4 }); }
for (const t of L.trees) if (t[0] > x0 + 8 && t[1] > y0 + 8 && t[0] < x0 + W * G - 8 && t[1] < y0 + H * G - 8 && kindAt(t[0], t[1]) === 'G' && !veils(id(...cell(t[0], t[1]))) && ![...spots, ...glades].some((s) => dist([s.x, s.y], t) < s.r) && put(t[5] ? 'setpiece.tree-pine' : 'setpiece.tree-oak', t[0], t[1], 2.4, { keep: 4 })) trees++;
// the step across it is a drop nobody sees from above when the high side is nearer the camera: stones and logs lie along its edge
if (slope && !slope.alongX) {
  const up = slope.to < slope.from ? -slope.s : slope.s, line = slope.y - (slope.to < slope.from ? slope.s : -slope.s) * LEN / 2;
  for (let d = -46, q = 0; d <= 46; d += 3.2) if (Math.abs(d) > 9) for (const o of [2.6, 4, 6]) if (put(q % 3 === 1 ? 'dress.dry-boulder' : 'dress.mossy-log', slope.x + d, line + up * o, 1.3, { turn: 'S' })) { q++; break; }
}
// the open wood inside the bend: clumps of trees to walk between, none by the track or a fight, or where they would stand before one
let clumps = 0;
for (let q = 0; q < 900 && clumps < 26; q++) {
  const i = Math.floor(rnd() * track.length), a = rnd() * Math.PI * 2, c = [track[i][0] + Math.cos(a) * reachOf(i) * rnd() ** 0.6, track[i][1] + Math.sin(a) * reachOf(i) * rnd() ** 0.6];
  if (roadNear(...c) < 15 || Math.min(...track.map((p) => dist(p, c))) < 7.5 || spots.some((s) => dist([s.x, s.y], c) < s.r + 7 || (c[1] > s.y && c[1] - s.y < s.r + VEIL + 6 && Math.abs(c[0] - s.x) < s.r + 3)) || !clear(...c, 7)) continue;
  let got = 0;
  for (let k = 0, m = 2 + Math.floor(rnd() * 3); k < m; k++) { const u = (k / m) * Math.PI * 2 + rnd(), d = k ? 3.6 + rnd() * 2 : 0; if (put(rnd() < 0.55 ? 'setpiece.tree-pine' : rnd() < 0.6 ? 'setpiece.tree-oak' : 'setpiece.tree-birch', c[0] + Math.cos(u) * d, c[1] + Math.sin(u) * d, 1.6, { level: 3.6 })) got++; }
  if (got) clumps++;
}
// (the kept roads, those in git, stay as they were made)
if (!known) strewFinds({ fight: (x, y) => spots.some((s) => s.id !== 'town' && s !== hub && dist([s.x, s.y], [x, y]) < Math.min(s.r * 0.7, 14)), objects, seed, G, x0, y0, W, H, near: (x, y, r) => taken.filter((t) => dist(t, [x, y]) < r + t[2]), take: (t) => taken.push(t), even, kindAt, wet: () => false, roadNear, roads: [road], halfOf, plan, land: dressed?.name,
  hides: (x, y) => [...spots, ...glades].some((s) => dist([s.x, s.y], [x, y]) < s.r + 3 || (y > s.y && y - s.y < s.r + VEIL + 4 && Math.abs(x - s.x) < s.r + 2)), trackNear: (x, y) => Math.min(1e9, ...track.map((p) => dist(p, [x, y]))) });
for (const t of terraces.filter((q) => q.id.startsWith('t-deepwood'))) objects.push({ id: `trees-${t.id}`, kind: 'scatter', name: 'the old wood', terrace: t.id, pieces: ['setpiece.tree-tall', 'setpiece.tree-tall', 'setpiece.tree-tall', 'setpiece.tree-birch'], spacing: 6.4, margin: 0.6, seed: 7 });
for (const t of terraces.filter((q) => q.id.startsWith('t-wood'))) objects.push({ id: `trees-${t.id}`, kind: 'scatter', name: 'the wood', terrace: t.id, pieces: ['setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-pine', 'setpiece.tree-birch'], spacing: 5.4, margin: 1.4, seed: 5 });
objects.push(...flights);
const wave = (x, y) => Math.sin(x * 0.043 + 1.3 * Math.sin(y * 0.031)) + Math.sin(y * 0.051 + 1.7 * Math.sin(x * 0.027 + 1));
brush({ walk, kind, level, sided, W, G, X, Y, high: (k) => +(level[k] * STEP).toFixed(2), at, roadNear, wave, seed }, objects);
{
  const line = (id, pts, w, name) => objects.push({ id, kind: 'wear', name, w, pts: pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1).map((p) => at(...p)) });
  let n = 0;
  for (const [a, b] of wood ? [[0, wood[0] + 1], [wood[1] - 1, last]] : [[0, last]]) for (let i = a; i < b; i += 60) { const part = road.slice(i, Math.min(i + 62, b + 1)); if (part.length < 6) continue; line(`road-${n}`, part, dressed?.road ?? 7, 'the road'); objects.push({ id: `rut-${n++}`, kind: 'rut', name: "the road's ruts", w: 2.5, lawn: true, pts: part.filter((_, q) => q % 2 === 0).map((p) => at(...p)) }); }
  for (let i = 0, n = 0; i < track.length - 1; i += 60) line(`track-${n++}`, track.slice(i, i + 62), 1.9, 'the track');
  worn.forEach(([pts, w, name], n) => objects.push({ id: `worn-${n}`, kind: 'wear', name, w, pts: pts.map((p) => at(...p)) }));
}

if (dressed) objects.splice(0, objects.length, ...dressLand(dressed, objects, seed, ([i, j], r) => { const p = [x0 + i * G, y0 + j * G]; return even(...p, r, true) && roadNear(...p) > r + 2.5 && track.every((q) => dist(q, p) > r + 1); }));
// (the land's top: its gate, or where the road runs highest when it starts the wrong way round for one)
const top = !dressed?.gate ? null : door ? [door.x, door.y] : road[levelAt.reduce((a, l, i) => (l > levelAt[a] ? i : a), 0)];
const scene = { schema: 1, name, G, ...(dressed ? { land: dressed.name } : {}), ...(top ? { landTop: at(...top) } : {}), notes: `Generated by tools/wilds/trip-scene.mjs from land "${seed}" (the ${about.story} road). Change the script, not this file. Sim x, y = the scene's u less (${(W * G) / 2}, ${(H * G) / 2}).`, terraces, corners, objects };
// The one layout every scene file has (tools/kit/scene.py dump()): one terrace, corner row or object to a line.
const line = (v) => (Array.isArray(v) ? `[${v.map(line).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${line(x)}`).join(', ')}}` : JSON.stringify(v));
const lists = Object.entries({ terraces, corners, objects }), settings = Object.entries(scene).filter(([k]) => !['terraces', 'corners', 'objects'].includes(k));
const out = ['{', ...settings.map(([k, v]) => `  ${JSON.stringify(k)}: ${line(v)},`), ...lists.flatMap(([k, rows], i) => [`  "${k}": [`, ...rows.map((v, q) => `    ${line(v)}${q < rows.length - 1 ? ',' : ''}`), i < lists.length - 1 ? '  ],' : '  ]']), '}', ''];
fs.writeFileSync(path.join(HERE, '..', 'kit', 'scenes', `${name}.scene.json`), out.join('\n'));

console.log(`${name}: land "${seed}", ${W * G} x ${H * G} u, ${Math.round(last * 2)} u of road, ${ramps.length} ramps, ${terraces.length} grounds, ${objects.length} objects (${trees} lone trees${wood ? `, ${Math.round((wood[1] - wood[0]) * 2)} u of old wood at ${Math.round(road[(wood[0] + wood[1]) >> 1][0] - x0)}, ${Math.round(road[(wood[0] + wood[1]) >> 1][1] - y0)} with ${oldTrees} old trees and ${woodFind || 'nothing to find'}` : ''}${say})`);
console.log(spots.map((s) => `${s.id} at ${Math.round(s.x - x0 - W * G / 2)}, ${Math.round(s.y - y0 - H * G / 2)} on shelf ${s.level}`).join('; '));
if (process.env.MAP) fs.writeFileSync(process.env.MAP, JSON.stringify({ W, H, kind: kind.join(''), level: [...level], objects: objects.filter((o) => o.at).map((o) => [o.kind, ...o.at, o.id]), flights: flights.map((f) => f.head) }));
