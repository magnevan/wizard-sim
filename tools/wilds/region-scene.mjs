/**
 * A wide piece of a generated land as a kit scene: several of its places, every road between them, open country to cross instead, a
 * river with its bridges, and fights on every way.
 *   node tools/wilds/region-scene.mjs <name> [seed] [trouble]     # writes tools/kit/scenes/<name>.scene.json and prints what lies where; [trouble]: this one (land-story.mjs) or none
 * Then: python3 tools/kit/compile.py <name> --room. region.mjs picks the piece, places.mjs lays the stops, as it does for one road
 * (trip-scene.mjs, where the words for the ground are explained: shelves STEP metres apart). Here one rolling height runs under the shelves and
 * joins them, but at cliffs. why: code/2026-12-28-slopes-between-shelves
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { behindBank, brush, grid } from './hem.mjs';
import { bedAt, downAt } from './lake-ground.mjs';
import { lay } from './places.mjs';
import { strewFinds } from './finds.mjs';
import { dressLand, landOf } from './lands.mjs';
import { layOldWood, oldWood } from './old-wood.mjs';
import { furrowCamp, furrowYard, planFurrow, tellFurrow } from './furrow-land.mjs';
import { HOLLOW, OATH_EDGE, cutUp, hollowShut, hollowUp, planOath, tellOath } from './oath-land.mjs';
import { STRONGHOLD, planBell, strongShut, strongUp, tellBell } from './bell-land.mjs';
import { ODD, ODD_FROM, REACH, SIGNS, TROUBLES, dealTroubles, farFor } from './land-story.mjs';
import { PLACES } from './roads.mjs';
import { MINE, cliffAt, mineAt } from './mine.mjs';
import { armsAlong, layRoadside } from './roadside.mjs';
import { cheapest, smooth } from './ways.mjs';
import { pieces, villagesOf } from './region.mjs';
import { Terrain, dist, evenly, land } from './route.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), [name, given, asked] = process.argv.slice(2), seed = given ?? name;
/** Metres between shelves; the ramps' rise over run; u per kit corner; u per metre; u a ramp takes; the share of the land's own rise that is kept. */
const STEP = 1.5, GRADE = 0.18, G = 2, U = 1 / 0.6, LEN = (STEP / GRADE) * U, RELIEF = 0.5;
/** u from a road that is always open; from there to FIELD it is open but for woods and water; u of trees behind ground you walk on; u of ground made at all behind them. */
const VERGE = 13, FIELD = 64, WOOD = 25, VEIL = 16;
/** The same for a trunk taller than the camera (trip-scene.mjs). */
const CAMERA = 34;
/** The troubles that are told by people of their own (sim land-tales.ts), and u along the way from the start that the first of them waits: no nearer, no further, and at best; `next`: road points from the first to the second of the gang's. */
const TOLD = new Set(['taking', 'chief', 'lamps', 'furrow', 'war', 'class', 'lake', 'cult', 'oath', 'bell']), TALE = { from: 46, to: 260, best: 90, next: [14, 45] };
/** u between the middles of two stops, at the least. */
const APART = 78;
/** m the water lies under its banks. */
const DEEP = 0.9;

const L = land(seed), piece = pieces(L)[0], dressed = landOf(name);
if (!piece) throw new Error(`land ${seed} has no piece for a room`);
const rnd = Terrain.mulberry(Terrain.hashSeed(`${seed}/region`)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), village = villagesOf(L);
const length = (pts) => pts.reduce((sum, p, i) => sum + (i ? dist(p, pts[i - 1]) : 0), 0);

// ---- the roads: one line each between two crossings, the shared stretches of two roads only once
const nodes = piece.places.map((p) => ({ x: L.places[p].x, y: L.places[p].y, place: p })), edges = [];
const at2 = (n) => [n.x, n.y];
/** The nearest point on the roads laid so far. */
const onRoads = (p) => { let best = null, d = Infinity; for (const e of edges) e.pts.forEach((q, i) => { const k = dist(p, q); if (k < d) { d = k; best = { e, i }; } }); return { d, ...best }; };
/** The crossing at a point of a road, which is cut in two there; one of its ends when that is near. */
function crossing(e, i) {
  const p = e.pts[i];
  for (const n of [e.a, e.b]) if (dist(at2(n), p) < 24) return n;
  const n = { x: p[0], y: p[1] };
  nodes.push(n);
  edges.splice(edges.indexOf(e), 1, { a: e.a, b: n, pts: e.pts.slice(0, i + 1) }, { a: n, b: e.b, pts: e.pts.slice(i) });
  return n;
}
for (const r of piece.roads.map((i) => L.roads[i]).sort((a, b) => length(b.pts) - length(a.pts))) {
  const pts = evenly(r.pts.filter((p, i) => !i || dist(p, r.pts[i - 1]) > 0.01), 2), ends = [r.a, r.b].map((p) => nodes.find((n) => n.place === p));
  let run = [], from = ends[0];
  const close = (to) => { if (from && to && from !== to && length(run) > 30) edges.push({ a: from, b: to, pts: evenly([at2(from), ...run.slice(2, -2), at2(to)], 2) }); run = []; };
  const old = [...edges], shared = pts.map((p) => old.some((e) => e.pts.some((q) => dist(p, q) < 9)));
  for (let i = 0; i < pts.length; i++) {
    if (!shared[i]) { if (!run.length && i && shared[i - 1]) { const o = onRoads(pts[i - 1]); from = crossing(o.e, o.i); } run.push(pts[i]); }
    else if (run.length) { const o = onRoads(pts[i]); close(crossing(o.e, o.i)); from = null; }
  }
  if (run.length) close(ends[1]);
}
/** u round a village's middle that stay dry, and u from there within which a stream is bent to pass outside them: people build beside water, not on it. Two villages' bends never reach into each other. */
const HUB = Math.max(...['village', 'taken', 'besieged'].map((p) => PLACES[p].r)) + 10, bends = nodes.filter((n) => village.has(n.place)).map((n, _, all) => ({ x: n.x, y: n.y, r: Math.min(HUB * 2.4, ...all.filter((o) => o !== n).map((o) => dist(at2(o), at2(n)) / 2)) })).filter((b) => b.r > HUB + 20);
const bending = (x, y) => bends.find((b) => dist(at2(b), [x, y]) < b.r);
/** Where a point of a stream lies once it is bent: the village's circle is pushed into the land there. */
const bent = ([x, y]) => { const b = bending(x, y); if (!b) return [x, y]; const r = dist(at2(b), [x, y]) || 0.01, k = (HUB + (r * (b.r - HUB)) / b.r) / r; return [b.x + (x - b.x) * k, b.y + (y - b.y) * k]; };
/** The bent streams near each village, as points 1 u apart with half their width there. */
for (const b of bends) b.water = L.streams.flatMap((s) => [...s.pts.slice(1).flatMap((p, i) => { const q = s.pts[i], n = Math.max(1, Math.ceil(dist(p, q))); return Array.from({ length: n }, (_, k) => [...bent([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]), s.wide[i] + ((s.wide[i + 1] - s.wide[i]) * k) / n]); }), ...(s.spring ? [[...bent([s.spring.x, s.spring.y]), s.spring.r]] : [])]).filter((p) => dist(at2(b), p) < b.r + 20);
/** Is there water here? Lakes and the sea stay where they are, but for the village's own ground, along which their shore winds. */
const wetAt = (x, y) => {
  const b = bends.find((q) => dist(at2(q), [x, y]) < q.r + 8), r = b ? dist(at2(b), [x, y]) : 0, still = Math.min(L.lerpAt(L.lakeD, x, y), L.lerpAt(L.seaD, x, y));
  if (!b) return Math.min(L.lerpAt(L.riverD, x, y), still) < 0.6;
  if (r < HUB) return false;
  const a = Math.atan2(y - b.y, x - b.x);
  return (still < 0.6 && r > HUB + 6 + 4 * Math.sin(3 * a + b.x) + 2 * Math.sin(8 * a + b.y)) || b.water.some((p) => Math.hypot(p[0] - x, p[1] - y) - p[2] < 0.6);
};
const ends = (n) => edges.filter((e) => e.a === n || e.b === n);
// where the party comes in: the end of a road, or else a quiet place, as far from the big village as there is
const big = nodes.find((n) => n.place === 1) ?? nodes.find((n) => village.has(n.place)), start = nodes.filter((n) => n.place !== undefined && !village.has(n.place) && ends(n).length).sort((a, b) => dist(at2(b), at2(big)) - dist(at2(a), at2(big)))[0];
/** A side road to a place that isn't laid here, a hamlet or a mine, or its last bit past the road that leaves the land, would stop in a meadow. One long enough to have something happen on it stays. */
const SPUR = 80;
function prune() {
  for (let n; (n = nodes.find((o) => o !== start && !village.has(o.place) && ends(o).length === 1 && !ends(o)[0].out && length(ends(o)[0].pts) <= SPUR));) {
    const [e] = ends(n), from = e.a === n ? e.b : e.a;
    edges.splice(edges.indexOf(e), 1); nodes.splice(nodes.indexOf(n), 1);
    // (where it left, the road goes on as one)
    const [a, b, ...others] = ends(from), far = (o) => (o.a === from ? o.b : o.a);
    if (!b || others.length || from === start || from.place !== undefined || a.out || b.out || a.track || b.track || far(a) === far(b)) continue;
    const line = [...(a.b === from ? a.pts : a.pts.slice().reverse()), ...(b.a === from ? b.pts : b.pts.slice().reverse()).slice(1)];
    edges.splice(edges.indexOf(a), 1, { a: far(a), b: far(b), pts: line }); edges.splice(edges.indexOf(b), 1); nodes.splice(nodes.indexOf(from), 1);
  }
}
prune();
/** u by road from the start to every crossing; and every road runs away from it, so a stop's low side is the one the party is likely to come from. */
function measure() {
  for (const n of nodes) n.far = n === start ? 0 : Infinity;
  for (let again = true; again;) { again = false; for (const e of edges) { const long = (e.pts.length - 1) * 2; for (const [a, b] of [[e.a, e.b], [e.b, e.a]]) if (a.far + long < b.far - 0.01) { b.far = a.far + long; b.from = e; again = true; } } }
  for (const e of edges) if (e.a.far > e.b.far) { [e.a, e.b] = [e.b, e.a]; e.pts.reverse(); }
}
measure();

// ---- the ways out: roads that leave the piece, and off them the party goes on to another land
/** u of such a road; u of it before the party is off; u of it anybody can walk, and past that it only goes on out of sight between the trees; u from where the land's roads begin that the party comes in; how many at the most, and u between two. why: design/2026-12-30-the-road-goes-on-out-of-the-land */
const OUT = { long: 148, off: 74, walked: 108, in: 66, most: 3, apart: 260 };
/** The country closes in on it from `from` u on, down to `half` u on either side at the crossing, and to `tip` where the walking ends; `wood`: u to either side that are closed for it. */
const NECK = { from: 26, half: 9, tip: 5, wood: 45 };
/** Lines a road could take from p out of the land, in 24 directions: no water, no other road near and room to the edge of what is made. */
const waysOff = function* (p, cx, cy) {
  for (let t = 0; t < 24; t++) {
    const a = (t / 24) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), sway = (u) => 5 * Math.sin((u / 116) * Math.PI * 2), on = (u) => [p[0] + c * u - d * sway(u), p[1] + d * u + c * sway(u)], end = on(OUT.long);
    if (c * (p[0] - cx) + d * (p[1] - cy) <= 0 || end.some((v) => v < 64 || v > L.SIZE - 64) || [20, 32, 44, 56, 68, 80, 92, 104, 116, 132, 148].some((u) => onRoads(on(u)).d < Math.min(u * 0.72, 52)) || Array.from({ length: OUT.long / 4 + 1 }, (_, k) => on(k * 4)).some((q) => wetAt(...q))) continue;
    yield { on, end };
  }
};
const offPts = (p, on) => evenly([p, ...Array.from({ length: (OUT.long - 12) / 4 + 1 }, (_, k) => on(12 + k * 4))], 2);
{
  const has = (p) => piece.places.includes(p), leaving = L.roads.filter((r) => has(r.a) !== has(r.b)).flatMap((r) => evenly(r.pts, 12)), found = [];
  const all = edges.flatMap((e) => e.pts), cx = all.reduce((v, p) => v + p[0], 0) / all.length, cy = all.reduce((v, p) => v + p[1], 0) / all.length;
  /** Does this road just stop at its end n? Then it is the first to go on out of the land. */
  const stops = (n) => !!n && n !== start && !village.has(n.place) && ends(n).length === 1;
  for (const e of edges) for (const i of [...Array.from({ length: Math.ceil(e.pts.length / 5) }, (_, k) => k * 5), e.pts.length - 1]) {
    const p = e.pts[i], end1 = i === e.pts.length - 1, n = i * 2 < 24 ? e.a : (e.pts.length - 1 - i) * 2 < 24 ? e.b : null, on1 = (!i || end1) && stops(n);
    if ((n && !on1 && (i || n === e.b)) || n === start || dist(p, at2(start)) < 200 || nodes.some((q) => village.has(q.place) && dist(at2(q), p) < 90)) continue;
    for (const { on, end } of waysOff(p, cx, cy)) {
      // (a road of the land's own that goes this way is best; and the further from where they came in the better)
      found.push({ p, end, on, score: (on1 ? 400 : 0) + dist(end, at2(start)) * 0.2 - Math.min(60, ...leaving.map((q) => dist(q, end))) });
    }
  }
  const outs = [];
  for (const { p, end, on } of found.sort((a, b) => b.score - a.score)) {
    if (outs.length === OUT.most || outs.some((q) => dist(q, end) < OUT.apart)) continue;
    const o = onRoads(p), a = crossing(o.e, o.i), b = { x: end[0], y: end[1] };
    if (a === start) continue;
    nodes.push(b); outs.push(end);
    edges.push({ a, b, out: true, pts: offPts(at2(a), on) });
  }
  if (!outs.length) throw new Error('no room for a road that leaves this piece');
  // the road they come by: out of the trees to where the land's own roads begin
  const by = [...waysOff(at2(start), cx, cy)].sort((a, b) => dist(b.end, [cx, cy]) - dist(a.end, [cx, cy]))[0];
  if (!by) throw new Error('no room for a road into this piece');
  const b = { x: by.end[0], y: by.end[1] };
  nodes.push(b); edges.push({ a: start, b, out: true, in: true, pts: offPts(at2(start), by.on) });
}
prune();
measure();

// ---- tracks through the country inside the circles, each with a camp half way
for (const e of edges) e.pts = evenly(smooth(e.pts, 6), 2);
/** Roads are joined at the crossings by whole points of their lines. */
function track(camp) {
  let best = null;
  const all = edges.filter((e) => !e.out && !e.track).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i % 9 === 4 && q.i * 2 > 34 && (q.e.pts.length - q.i) * 2 > 34 && !wetAt(...q.p)), villages = nodes.filter((n) => village.has(n.place));
  for (let q = 0; q < 6000; q++) {
    const a = all[Math.floor(rnd() * all.length)], b = all[Math.floor(rnd() * all.length)], long = dist(a.p, b.p);
    if (long < 110 || long > 300) continue;
    const line = Array.from({ length: 21 }, (_, k) => [a.p[0] + ((b.p[0] - a.p[0]) * k) / 20, a.p[1] + ((b.p[1] - a.p[1]) * k) / 20]), mid = line[10];
    const near = (p) => { let d = Infinity; for (const e of edges) for (let i = 0; i < e.pts.length; i += 3) d = Math.min(d, dist(e.pts[i], p)); return d; };
    if (Array.from({ length: 16 }, (_, k) => [PLACES[camp].r + 8, (PLACES[camp].r + 8) / 2].map((r) => [mid[0] + r * Math.cos(k * Math.PI / 8), mid[1] + r * Math.sin(k * Math.PI / 8)])).flat().concat([mid]).some((p) => wetAt(...p)) || line.filter((p) => wetAt(...p)).length > 1 || villages.some((n) => line.some((p) => dist(at2(n), p) < 74))) continue;
    const off = near(mid);
    if (off < 46 || [4, 7, 13, 16].some((k) => near(line[k]) < 17)) continue;
    // (the old stones lie on another side of the land than the camp that has the antlers: that is a walk by itself)
    const others = camp === 'oldstones' ? edges.filter((e) => e.track).map((e) => dist(e.pts[e.pts.length >> 1], mid)) : [];
    if (others.some((d) => d < 170)) continue;
    const score = Math.min(off, 80) - long * 0.12 + others.reduce((s, d) => s + Math.min(d, 420) * 0.2, 0);
    if (!best || score > best.score) best = { score, a, b, line };
  }
  if (!best) return false;
  const { a, b, line } = best, bow = line.map((p, k) => { const s = Math.sin((k / 20) * Math.PI * 2) * 6, l = dist(a.p, b.p); return [p[0] - ((b.p[1] - a.p[1]) / l) * s, p[1] + ((b.p[0] - a.p[0]) / l) * s]; });
  const n0 = crossing(a.e, a.i), o = onRoads(b.p), n1 = crossing(o.e, o.i);
  edges.push({ a: n0, b: n1, track: camp, pts: evenly([at2(n0), ...bow.slice(1, -1), at2(n1)], 2) });
  return true;
}
/** The fort's track (places.mjs `fort`): straight down the screen through the fort's gate, for the fight's wagon runs that way, and off to a road at either end. */
function fortTrack() {
  const R = PLACES.fort.r, all = edges.filter((e) => !e.out && !e.track).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i % 9 === 4 && q.i * 2 > 34 && (q.e.pts.length - q.i) * 2 > 34 && !wetAt(...q.p)), roads = edges.flatMap((e) => e.pts.filter((_, i) => i % 3 === 0)), villages = nodes.filter((n) => village.has(n.place));
  const off = (p, but = []) => roads.reduce((d, q) => (but.some((o) => dist(o, q) < 40) ? d : Math.min(d, dist(p, q))), Infinity);
  let best = null;
  for (let q = 0; q < 9000; q++) {
    const a = all[Math.floor(rnd() * all.length)], b = all[Math.floor(rnd() * all.length)], mid = [(a.p[0] + b.p[0]) / 2 + (rnd() - 0.5) * 70, (a.p[1] + b.p[1]) / 2 + (rnd() - 0.5) * 70], long = dist(a.p, mid) + dist(b.p, mid);
    if (b.p[1] - mid[1] < R + 16 || mid[1] - a.p[1] < R + 16 || long > 330 || off(mid) < R + 12) continue;
    if (villages.some((n) => dist(at2(n), mid) < PLACES.village.r + R + 14) || Array.from({ length: 48 }, (_, k) => (R + 8) * [1, 0.66, 0.33][k % 3]).some((r, k) => wetAt(mid[0] + r * Math.cos((k * Math.PI) / 24), mid[1] + r * Math.sin((k * Math.PI) / 24)))) continue;
    const line = evenly(smooth(evenly([a.p, [mid[0], mid[1] - R - 2], [mid[0], mid[1] + R + 2], b.p], 4), 3), 2);
    if (line.filter((p) => wetAt(...p)).length > 8 || line.some((p) => dist(p, a.p) > 20 && dist(p, b.p) > 20 && off(p, [a.p, b.p]) < 17) || villages.some((n) => line.some((p) => dist(at2(n), p) < 74))) continue;
    const score = Math.min(off(mid), 80) - long * 0.12;
    if (!best || score > best.score) best = { score, a, b, mid, line };
  }
  if (!best) return false;
  const { a, b, mid, line } = best, n0 = crossing(a.e, a.i), o = onRoads(b.p), n1 = crossing(o.e, o.i);
  edges.push({ a: n0, b: n1, track: 'fort', mid, pts: evenly([at2(n0), ...line.slice(1, -1), at2(n1)], 2) });
  return true;
}
/** The mine's track (mine.mjs): in to its floor on one side of the hamlet below it and out again on the other, for the benches and the hill are up the screen from it. */
function mineTrack() {
  const R = PLACES.mine.r, all = edges.filter((e) => !e.out && !e.track).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i % 9 === 4 && q.i * 2 > 34 && (q.e.pts.length - q.i) * 2 > 34 && !wetAt(...q.p)), roads = edges.flatMap((e) => e.pts.filter((_, i) => i % 3 === 0)), villages = nodes.filter((n) => village.has(n.place));
  const off = (p, but = []) => roads.reduce((d, q) => (but.some((o) => dist(o, q) < 40) ? d : Math.min(d, dist(p, q))), Infinity);
  let best = null;
  for (let q = 0; q < 14000; q++) {
    const a = all[Math.floor(rnd() * all.length)], b = all[Math.floor(rnd() * all.length)], mid = [(a.p[0] + b.p[0]) / 2 + (rnd() - 0.5) * 110, Math.min(a.p[1], b.p[1]) - 20 - rnd() * 90].map((v) => Math.round(v / G) * G), on = MINE.way.map(([x, y]) => [mid[0] + x, mid[1] + y]);
    if (b.p[0] - a.p[0] < 40 || Math.min(a.p[1], b.p[1]) < mid[1] + 20 || dist(a.p, on[0]) + dist(b.p, on.at(-1)) > 250 || off(mid) < R + 12) continue;
    if (villages.some((n) => dist(at2(n), mid) < PLACES.village.r + R + 14) || Array.from({ length: 64 }, (_, k) => (R + 8) * [1, 0.75, 0.5, 0.25][k % 4]).some((r, k) => wetAt(mid[0] + r * Math.cos((k * Math.PI) / 32), mid[1] + r * Math.sin((k * Math.PI) / 32)))) continue;
    const line = evenly(smooth(evenly([a.p, ...on, b.p], 4), 3), 2);
    if (line.filter((p) => wetAt(...p)).length > 8 || line.some((p) => dist(p, a.p) > 20 && dist(p, b.p) > 20 && off(p, [a.p, b.p]) < 17) || villages.some((n) => line.some((p) => dist(at2(n), p) < 74))) continue;
    const score = Math.min(off(mid), 90) - dist(a.p, b.p) * 0.12;
    if (!best || score > best.score) best = { score, a, b, mid, line };
  }
  if (!best) return false;
  const { a, b, mid, line } = best, n0 = crossing(a.e, a.i), o = onRoads(b.p), n1 = crossing(o.e, o.i);
  edges.push({ a: n0, b: n1, track: 'mine', mid, pts: evenly([at2(n0), ...line.slice(1, -1), at2(n1)], 2) });
  return true;
}
/** The lake's track (places.mjs `lake`): straight across the screen over its floor, from Liv's shore to the goblins' yard, and off to a road at either end. */
function lakeTrack() {
  /** u from the lake's middle to where the track is on dry ground for good, at either end; and u that the other roads keep from it, across and down the screen. */
  const OUT = 78, WIDE = 80, TALL = 64, R = PLACES.lake.r;
  const all = edges.filter((e) => !e.out && !e.track).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i % 9 === 4 && q.i * 2 > 34 && (q.e.pts.length - q.i) * 2 > 34 && !wetAt(...q.p)), roads = edges.flatMap((e) => e.pts.filter((_, i) => i % 3 === 0)), villages = nodes.filter((n) => village.has(n.place));
  const off = (p, but = []) => roads.reduce((d, q) => (but.some((o) => dist(o, q) < 40) ? d : Math.min(d, dist(p, q))), Infinity);
  let best = null;
  for (let q = 0; q < 16000; q++) {
    const a = all[Math.floor(rnd() * all.length)], b = all[Math.floor(rnd() * all.length)], mid = [(a.p[0] + b.p[0]) / 2 + (rnd() - 0.5) * 110, (a.p[1] + b.p[1]) / 2 + (rnd() - 0.5) * 110].map((v) => Math.round(v / G) * G), long = dist(a.p, mid) + dist(b.p, mid);
    if (a.p[0] > mid[0] - OUT - 14 || b.p[0] < mid[0] + OUT + 14 || long > 460 || roads.some((p) => Math.abs(p[0] - mid[0]) < WIDE && Math.abs(p[1] - mid[1]) < TALL)) continue;
    if (villages.some((n) => dist(at2(n), mid) < PLACES.village.r + R + 14)) continue;
    let wet = false; for (let y = -TALL; y <= TALL && !wet; y += 6) for (let x = -WIDE; x <= WIDE && !wet; x += 6) wet = wetAt(mid[0] + x, mid[1] + y);
    if (wet) continue;
    const way = (p, k) => evenly(smooth(evenly([p, [mid[0] + k * (OUT + 16), mid[1]], [mid[0] + k * OUT, mid[1]]], 4), 4), 2), line = [...way(a.p, -1), ...evenly([[mid[0] - OUT, mid[1]], [mid[0] + OUT, mid[1]]], 2), ...way(b.p, 1).reverse()];
    if (line.filter((p) => wetAt(...p)).length > 8 || line.some((p) => dist(p, a.p) > 20 && dist(p, b.p) > 20 && off(p, [a.p, b.p]) < 17) || villages.some((n) => line.some((p) => dist(at2(n), p) < 74))) continue;
    if (!best || long < best.long) best = { long, a, b, mid, line };
  }
  if (!best) return false;
  const { a, b, mid, line } = best, n0 = crossing(a.e, a.i), o = onRoads(b.p), n1 = crossing(o.e, o.i);
  edges.push({ a: n0, b: n1, track: 'lake', mid, pts: evenly([at2(n0), ...line.slice(1, -1), at2(n1)], 2) });
  return true;
}
/** u from the pit's middle to its track, which runs across the screen below it (the high priest stands between the two); u of it that nobody walks on. */
const PIT = { track: 27, rim: 7.4 };
/** The pit's track (places.mjs `pit`): past the south of the meadow the pit lies in, and off to a road at either end. */
function pitTrack() {
  const R = PLACES.pit.r, all = edges.filter((e) => !e.out && !e.track).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i % 9 === 4 && q.i * 2 > 34 && (q.e.pts.length - q.i) * 2 > 34 && !wetAt(...q.p)), roads = edges.flatMap((e) => e.pts.filter((_, i) => i % 3 === 0)), villages = nodes.filter((n) => village.has(n.place));
  const off = (p, but = []) => roads.reduce((d, q) => (but.some((o) => dist(o, q) < 40) ? d : Math.min(d, dist(p, q))), Infinity);
  let best = null;
  for (let q = 0; q < 9000; q++) {
    const a = all[Math.floor(rnd() * all.length)], b = all[Math.floor(rnd() * all.length)], mid = [(a.p[0] + b.p[0]) / 2 + (rnd() - 0.5) * 70, (a.p[1] + b.p[1]) / 2 + (rnd() - 0.5) * 70].map((v) => Math.round(v / G) * G), long = dist(a.p, mid) + dist(b.p, mid);
    if (mid[0] - a.p[0] < R + 16 || b.p[0] - mid[0] < R + 16 || long > 330 || off(mid) < R + 14) continue;
    if (villages.some((n) => dist(at2(n), mid) < PLACES.village.r + R + 14) || Array.from({ length: 48 }, (_, k) => (R + 8) * [1, 0.66, 0.33][k % 3]).some((r, k) => wetAt(mid[0] + r * Math.cos((k * Math.PI) / 24), mid[1] + r * Math.sin((k * Math.PI) / 24)))) continue;
    const y = mid[1] + PIT.track, line = evenly(smooth(evenly([a.p, [mid[0] - R + 6, y], [mid[0] + R - 6, y], b.p], 4), 3), 2);
    if (line.filter((p) => wetAt(...p)).length > 8 || line.some((p) => dist(p, a.p) > 20 && dist(p, b.p) > 20 && off(p, [a.p, b.p]) < 17) || villages.some((n) => line.some((p) => dist(at2(n), p) < 74))) continue;
    const score = Math.min(off(mid), 80) - long * 0.12;
    if (!best || score > best.score) best = { score, a, b, mid, line };
  }
  if (!best) return false;
  const { a, b, mid, line } = best, n0 = crossing(a.e, a.i), o = onRoads(b.p), n1 = crossing(o.e, o.i);
  edges.push({ a: n0, b: n1, track: 'pit', mid, pts: evenly([at2(n0), ...line.slice(1, -1), at2(n1)], 2) });
  return true;
}
/** A track across the screen `y1` u south of a place in the open, and off to a road at either end: the king's hollow (oath-land.mjs), and the Cook's gate (bell-land.mjs). `UP`, `DOWN`, `SIDE`: u from its middle that stay free of roads, up the screen, down it and to either side. */
function trackBelow(id, { UP, DOWN, SIDE, y1 }) {
  const all = edges.filter((e) => !e.out && !e.track).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i % 9 === 4 && q.i * 2 > 34 && (q.e.pts.length - q.i) * 2 > 34 && !wetAt(...q.p)), roads = edges.flatMap((e) => e.pts.filter((_, i) => i % 3 === 0)), villages = nodes.filter((n) => village.has(n.place));
  const off = (p, but = []) => roads.reduce((d, q) => (but.some((o) => dist(o, q) < 40) ? d : Math.min(d, dist(p, q))), Infinity);
  let best = null;
  for (let q = 0; q < 20000; q++) {
    const a = all[Math.floor(rnd() * all.length)], b = all[Math.floor(rnd() * all.length)], mid = [(a.p[0] + b.p[0]) / 2 + (rnd() - 0.5) * 110, (a.p[1] + b.p[1]) / 2 + (rnd() - 0.5) * 110].map((v) => Math.round(v / G) * G), long = dist(a.p, mid) + dist(b.p, mid);
    if (a.p[0] > mid[0] - 50 || b.p[0] < mid[0] + 50 || long > 460 || (best && long > best.long) || roads.some((p) => Math.abs(p[0] - mid[0]) < SIDE && p[1] > mid[1] - UP && p[1] < mid[1] + DOWN)) continue;
    if (villages.some((n) => dist(at2(n), mid) < PLACES.village.r + PLACES[id].r + 14)) continue;
    let wet = false; for (let y = -UP; y <= DOWN && !wet; y += 6) for (let x = -SIDE; x <= SIDE && !wet; x += 6) wet = wetAt(mid[0] + x, mid[1] + y);
    if (wet) continue;
    const y = mid[1] + y1, line = evenly(smooth(evenly([a.p, [mid[0] - 34, y], [mid[0] + 34, y], b.p], 4), 3), 2);
    if (line.filter((p) => wetAt(...p)).length > 8 || line.some((p) => dist(p, a.p) > 20 && dist(p, b.p) > 20 && off(p, [a.p, b.p]) < 17) || villages.some((n) => line.some((p) => dist(at2(n), p) < 74))) continue;
    best = { long, a, b, mid, line };
  }
  if (!best) return false;
  const { a, b, mid, line } = best, n0 = crossing(a.e, a.i), o = onRoads(b.p), n1 = crossing(o.e, o.i);
  edges.push({ a: n0, b: n1, track: id, mid, pts: evenly([at2(n0), ...line.slice(1, -1), at2(n1)], 2) });
  return true;
}
/** The tracks that are laid by a rule of their own. */
const OWN_TRACK = {
  fort: fortTrack, mine: mineTrack, pit: pitTrack, lake: lakeTrack,
  hollow: () => trackBelow('hollow', { UP: 58, DOWN: 62, SIDE: 58, y1: HOLLOW.track }),
  stronghold: () => trackBelow('stronghold', { UP: 62, DOWN: 52, SIDE: 54, y1: STRONGHOLD.track }),
};
/** The point of a track that its place lies at: half way, or the nearest there is to the place it was given. */
const midOf = (e) => (e.mid ? e.pts.reduce((m, p, i) => (dist(p, e.mid) < dist(e.pts[m], e.mid) ? i : m), 0) : (e.pts.length - 1) >> 1);
/** What this land is about (land-story.mjs): the first of the troubles it is dealt whose cause has room off the roads. Those the cause has working for it elsewhere come if they have room. */
const dealt = dealTroubles(Terrain.mulberry(Terrain.hashSeed(`${seed}/story`)), dressed?.name).filter((t) => !asked || t.name === asked);
let trouble = dealt.find((t) => t.cause === 'town' || (OWN_TRACK[t.cause]?.() ?? track(t.cause)));
if (!trouble) throw new Error('no room for anything to have gone wrong');
for (const t of trouble.tracks) if (t !== trouble.cause) track(t);
prune();
measure();

// ---- a road's line knows nothing of the water it meets, so where it would run along a river, or over the bend of one, it looks for its own way across: round the water, or straight over where that is narrow. why: code/2026-12-28-ways-look-for-their-own-line
{
  /** Points of road before and after the water that may move; what a u of bridge costs, and each bridge besides, in u of road; u of bank a road leaves beside water, and u it keeps from other roads. */
  const BEFORE = 20, WET = 5, BRIDGE = 24, BANK = 7, ROADS = 13, known = new Map(), wetCell = (x, y) => { const k = `${x.toFixed(1)},${y.toFixed(1)}`; if (!known.has(k)) known.set(k, wetAt(x, y)); return known.get(k); };
  for (const e of edges) for (let i = 0; i < e.pts.length; i++) {
    if (!wetAt(...e.pts[i])) continue;
    let j = i; while (j < e.pts.length - 1 && [1, 2, 3].some((k) => e.pts[j + k] && wetAt(...e.pts[j + k]))) j++;
    const last = e.pts.length - 1, a = Math.max(0, i - BEFORE), b = Math.min(last, j + BEFORE), to = e.pts[b], others = edges.filter((o) => o !== e).flatMap((o) => o.pts).filter((q) => dist(q, e.pts[i]) < 160);
    // (near its own ends it may lie as close to the other roads there as it likes)
    const crowded = (p) => { const room = Math.min(ROADS, 0.7 * Math.min(dist(p, e.pts[0]), dist(p, e.pts[last]))); return others.some((q) => dist(p, q) < room); };
    const bank = (x, y) => [[BANK, 0], [-BANK, 0], [0, BANK], [0, -BANK]].some(([c, d]) => wetCell(x + c, y + d));
    const way = cheapest({ from: e.pts[a], done: (x, y) => dist(to, [x, y]) < 1.5, cost: (x, y) => (wetCell(x, y) ? WET : bank(x, y) ? 1.5 : 1) + (crowded([x, y]) ? 9 : 0), enter: (p, q) => (!wetCell(...p) && wetCell(...q) ? BRIDGE : 0) });
    const wets = (pts) => pts.filter((p) => wetAt(...p)).length;
    if (way) {
      const from = Math.max(0, a - 5), end = Math.min(last, b + 5), part = evenly(smooth([...e.pts.slice(from, a), ...way.slice(0, -1), ...e.pts.slice(b, end + 1)], 10), 2), longer = part.length - 1 - (end - from);
      // (a track's camp stands half way along it, on ground already found for it)
      if (wets(part) <= wets(e.pts.slice(from, end + 1)) * 0.75 && (!e.track || (e.mid ? b < midOf(e) - 26 || a > midOf(e) + 26 : Math.abs(longer) < 7 && (b < last / 2 - 24 || a > last / 2 + 24)))) { e.pts = [...e.pts.slice(0, from), ...part, ...e.pts.slice(end + 1)]; j = from + part.length - 1 - 5; }
    }
    i = Math.max(i, j);
  }
}

// ---- how high everything lies: the land, smoothed and cut into shelves; each road climbs from shelf to shelf over a stretch of its own
const all = edges.flatMap((e) => (e.out ? e.pts.slice(0, 29) : e.pts)), RIM = FIELD + WOOD + 16, snap = (v) => Math.round(v / G) * G;
const x0 = snap(Math.max(20, Math.min(...all.map((p) => p[0])) - RIM)), y0 = snap(Math.max(20, Math.min(...all.map((p) => p[1])) - RIM)), W = Math.ceil((Math.min(L.SIZE * 1 - 20, Math.max(...all.map((p) => p[0])) + RIM) - x0) / G), H = Math.ceil((Math.min(L.SIZE - 20, Math.max(...all.map((p) => p[1])) + RIM) - y0) / G), N = (W + 1) * (H + 1);
const COARSE = 8, cw = Math.ceil((W * G) / COARSE) + 2, ch = Math.ceil((H * G) / COARSE) + 2;
let soft = Float32Array.from({ length: cw * ch }, (_, k) => (L.height(x0 + (k % cw) * COARSE, y0 + Math.floor(k / cw) * COARSE) / U) * RELIEF);
for (let pass = 0; pass < 9; pass++) soft = soft.map((v, k) => { const i = k % cw, j = Math.floor(k / cw); return (2 * v + soft[k - (i > 0)] + soft[k + (i < cw - 1)] + soft[k - (j > 0 ? cw : 0)] + soft[k + (j < ch - 1 ? cw : 0)]) / 6; });
const zAt = (x, y) => { const u = clamp((x - x0) / COARSE, 0, cw - 1.001), v = clamp((y - y0) / COARSE, 0, ch - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * cw + i; return ((soft[k] * (1 - a) + soft[k + 1] * a) * (1 - b) + (soft[k + cw] * (1 - a) + soft[k + cw + 1] * a) * b - ground) / STEP; };
let ground = 0;
ground = (([...all.map((p) => zAt(...p))].sort((a, b) => a - b)[Math.floor(all.length * 0.25)]) ?? 0) * STEP;
/** Shelves a road of so many points can climb between its ends, and u between two ramps. */
const GAP = LEN + 34, endOf = (n) => LEN / 2 + (village.has(n.place) ? PLACES.village.r + 12 : 26);
for (const e of edges) {
  const last = e.pts.length - 1, wet = e.pts.map((p) => wetAt(...p)), dry = (i) => { for (let k = i - 17; k <= i + 17; k++) if (wet[k]) return false; return true; };
  // (a camp's middle is level, and so is a bridge; and beside a ramp there is no room for another road)
  const others = edges.filter((o) => o !== e).flatMap((o) => o.pts), alone = (p) => !others.some((q) => Math.abs(q[0] - p[0]) < 24 && Math.abs(q[1] - p[1]) < 24);
  e.free = e.out ? [] : e.pts.flatMap((_, i) => (i * 2 > endOf(e.a) && (last - i) * 2 > endOf(e.b) && dry(i) && alone(e.pts[i]) && !e.pts.some((q, k) => Math.abs(k - i) > 12 && dist(q, e.pts[i]) < 19) && (!e.track || Math.abs(i - (e.mid ? midOf(e) : last / 2)) * 2 > (e.mid ? PLACES[e.track].r : 22) + LEN / 2 + 8) ? [i] : []));
}
/** How many ramps fit on a road from its point i on, the last one before that at `since`. */
const fit = (e, i = 0, since = -99) => { let n = 0; for (const f of e.free) if (f >= i && (f - since) * 2 >= GAP) { n++; since = f; } return n; }, climbs = (e) => fit(e);
for (const n of nodes) n.level = Math.round(zAt(n.x, n.y));
// (as near the land as the ramps that fit between them allow)
{
  const far = nodes.map((a) => nodes.map((b) => (a === b ? 0 : 99)));
  for (const e of edges) { const i = nodes.indexOf(e.a), j = nodes.indexOf(e.b); far[i][j] = far[j][i] = Math.min(far[i][j], climbs(e)); }
  nodes.forEach((_, k) => nodes.forEach((_, i) => nodes.forEach((_, j) => { far[i][j] = Math.min(far[i][j], far[i][k] + far[k][j]); })));
  const own = nodes.map((n) => n.level);
  nodes.forEach((n, i) => { n.level = Math.floor((Math.min(...own.map((v, j) => v + far[i][j])) + Math.max(...own.map((v, j) => v - far[i][j]))) / 2); });
}
const ramps = [], decks = [], rivers = L.streams.map((s) => evenly(s.pts.map(bent), 2));
/** How a bridge lies over the water at p, on a road from a to b: its middle, and the way over, square to the river, or over a lake the shortest way. why: code/2026-12-28-bridges-square-to-the-river */
function overWater(p, a, b) {
  const run = (ux, uy) => { let u = 0; while (u < 40 && wetAt(p[0] + ux * u, p[1] + uy * u)) u += 0.5; return u; };
  let best = [9, 0, 0];
  for (const l of rivers) l.forEach((q, k) => { const d = dist(p, q); if (d < best[0]) { const [m, n] = [l[Math.max(0, k - 4)], l[Math.min(l.length - 1, k + 4)]], w = dist(m, n) || 1; best = [d, (n[1] - m[1]) / w, (m[0] - n[0]) / w]; } });
  let [, ux, uy] = best;
  if (!ux && !uy) { let least = Infinity; for (let t = 0; t < 36; t++) { const c = Math.cos((t * Math.PI) / 36), n = Math.sin((t * Math.PI) / 36), w = run(c, n) + run(-c, -n); if (w < least) { least = w; [ux, uy] = [c, n]; } } }
  if (ux * (b[0] - a[0]) + uy * (b[1] - a[1]) < 0) [ux, uy] = [-ux, -uy];
  const mid = (run(ux, uy) - run(-ux, -uy)) / 2;
  return { x: p[0] + ux * mid, y: p[1] + uy * mid, ux, uy };
}
/** A place as a bridge has it: u along it from its middle, and u to its side. */
const along = (d, x, y) => [(x - d.x) * d.ux + (y - d.y) * d.uy, (y - d.y) * d.ux - (x - d.x) * d.uy], byBridge = (d, x, y, u, v) => { const [p, q] = along(d, x, y); return Math.abs(p) <= u && Math.abs(q) <= v; };
/** u from a bridge's middle to where the water under it ends, to either side. */
function farOf(d) {
  let far = 0;
  for (const q of [1, -1]) for (let u = 0, dry = 0; u <= d.half * 2 + 4 && dry < 8; u += 0.5) { const wet = [-1, -0.5, 0, 0.5, 1].some((v) => wetAt(d.x + d.ux * u * q - d.uy * v * d.wide, d.y + d.uy * u * q + d.ux * v * d.wide)); dry = wet ? 0 : dry + 1; if (wet) far = Math.max(far, u); }
  return Math.max(d.wide + 1, far + 1.5);
}
for (const e of edges) {
  const last = e.pts.length - 1, wet = e.pts.map((p) => wetAt(...p));
  let level = e.a.level, since = -99;
  e.ramps = [];
  for (const i of e.free) {
    if ((i - since) * 2 < GAP) continue;
    const need = e.b.level - level, z = zAt(...e.pts[i]), left = fit(e, i, since);
    let want = z > level + 0.62 ? 1 : z < level - 0.62 ? -1 : 0;
    if (Math.abs(need) >= left && need) want = Math.sign(need); else if (Math.abs(need - want) > left - 1) want = 0;
    if (!want) continue;
    e.ramps.push({ e, i, from: level, to: (level += want) }); since = i;
  }
  if (level !== e.b.level) throw new Error(`a road ends ${e.b.level - level} shelves off`);
  // the road runs straight over a bridge, and bends to meet it
  const mine = [], straight = () => {
    e.pts = e.pts.map((q, n) => {
      // (between two bridges a point goes by the nearer one)
      const d = mine.map((o) => [Math.abs(n - o.i) - o.half, o]).sort((a, b) => a[0] - b[0])[0]?.[1], k = d && n - d.i;
      if (!d || Math.abs(k) >= d.half + 10 || n === 0 || n === last) return q;
      const keep = clamp((Math.abs(k) - d.half) / 10, 0, 1), w = keep * keep * (3 - 2 * keep), p = [d.x + d.ux * k * 2, d.y + d.uy * k * 2];
      return [q[0] * w + p[0] * (1 - w), q[1] * w + p[1] * (1 - w)];
    });
  };
  for (const r of e.ramps) { [r.x, r.y] = e.pts[r.i]; ramps.push(r); }
  for (let i = 0; i <= last; i++) if (wet[i]) { let j = i; while (j < last && (wet[j + 1] || wet[j + 2] || wet[j + 3])) j++; const mid = (i + j) >> 1, half = Math.ceil((j - i) / 2) + 3; const d = { e, i: mid, half, ...overWater(e.pts[mid], e.pts[Math.max(0, mid - half)], e.pts[Math.min(last, mid + half)]), wide: e.track ? 3 : 4 };
    // (where another road crosses at the same place, both take one bridge)
    const twin = decks.find((o) => !o.twin && dist([o.x, o.y], [d.x, d.y]) < 9); if (twin) { const w = Math.sign(twin.ux * d.ux + twin.uy * d.uy) || 1; Object.assign(d, { twin, x: twin.x, y: twin.y, ux: twin.ux * w, uy: twin.uy * w }); twin.wide = d.wide = Math.max(twin.wide, d.wide); }
    d.far = farOf(d); mine.push(d); decks.push(d); i = j; }
  straight();
  // (and eased where it bends to one, but for what lies on a bridge)
  const held = new Set([0, last]), eased = new Set();
  for (const d of mine) for (let k = -d.half - 14; k <= d.half + 14; k++) (Math.abs(k) * 2 <= d.far + 1 ? held : eased).add(d.i + k);
  for (let pass = 0; pass < 14; pass++) { const was = [...e.pts]; for (const i of eased) if (i > 0 && i < last && !held.has(i)) e.pts[i] = [0, 1].map((q) => (was[i - 1][q] + 2 * was[i][q] + was[i + 1][q]) / 4); }
  e.level = e.pts.map((_, i) => { let v = e.a.level; for (const r of e.ramps) if (i > r.i) v = r.to; return v; });
  // (how high the road really lies, in shelves: each climb is spread over its own stretch)
  e.lie = e.level.map((_, i) => { let v = e.a.level; for (const r of e.ramps) { const t = clamp(((i - r.i) * 2) / LEN + 0.5, 0, 1); v += (r.to - r.from) * t * t * (3 - 2 * t); } return v; });
}

for (const d of decks) d.far = farOf(d);   // (a bridge two roads share may have grown wider)
// (a crossroads right beside a bridge would send its road back along the bridge's side, over the river's bed)
for (const d of decks) for (const n of [d.e.a, d.e.b]) { const [u, v] = along(d, n.x, n.y).map(Math.abs); if (u < d.far - 1 && v > 2 && v < d.wide + 3) throw new Error(`a crossroads beside a bridge at ${[d.x, d.y].map(Math.round)}`); }
/** In the green country every second bridge of the roads is of stone, the longest first; the others, and all on tracks, are planks. (The stone is drawn by the client's kit-bridge.ts, by the floor's name.) */
if (!dressed) decks.filter((d) => !d.twin && !d.e.track && !d.e.out).sort((a, b) => b.far - a.far).forEach((d, i) => { d.stone = i % 2 === 0; });

// ---- where the stops are
const dir = (i, on) => { const a = on[Math.max(0, i - 4)], b = on[Math.min(on.length - 1, i + 4)], d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
const spots = [], spotOn = (id, e, i, more = {}) => {
  const s = { off: 0, ...PLACES[id], ...more }, [ux, uy] = dir(i, e.pts), [x, y] = e.pts[i], side = ux > 0 ? 1 : -1;
  return { id, ...s, i, e, far: e.a.far + i * 2, level: e.level[i], ux, uy, nx: uy * side, ny: -ux * side, x: x + uy * side * s.off, y: y - ux * side * s.off, on: [x, y] };
};
// the villages, each at the end of the way there from the start
const hubs = nodes.filter((n) => village.has(n.place) && ends(n).some((q) => !q.track)).sort((a, b) => (b === big) - (a === big) || a.far - b.far).slice(0, 3).map((n) => {
  const e = ends(n).filter((q) => !q.track).sort((a, b) => (b.b === n) - (a.b === n) || b.pts.length - a.pts.length)[0];
  if (e.b !== n) { [e.a, e.b] = [e.b, e.a]; e.pts.reverse(); e.level.reverse(); e.lie.reverse(); for (const r of e.ramps) { r.i = e.pts.length - 1 - r.i; [r.from, r.to] = [r.to, r.from]; r.s = -r.s; } for (const d of decks) if (d.e === e) { d.i = e.pts.length - 1 - d.i; d.ux = -d.ux; d.uy = -d.uy; } }
  return { ...spotOn('village', e, e.pts.length - 1), node: n, own: village.get(n.place) };
});
spots.push(...hubs);
for (const e of edges) if (e.track) { const i = midOf(e), s = spotOn(e.track, e, i, { off: 0 }); [s.x, s.y] = e.mid ?? e.pts[i]; s.track = e.pts; s.campAt = i; s.gates = [-1, 1].map((q) => { const p = e.pts[i + q * Math.round(s.r / 2)]; return Math.atan2(p[1] - s.y, p[0] - s.x); }); spots.push(s); }
const used = new Set();
const nodeFree = (p, r) => nodes.every((n) => dist(at2(n), p) > r + 6);
/** Can stop `id` lie at point i of road e: off the ramps, the water and the crossings, and clear of every other stop (`apart` u between their middles) and every other road? */
function room(id, e, i, apart = APART) {
  const s = spotOn(id, e, i), c = [s.x, s.y], half = (s.r + 8) / 2;
  if (i - half < 3 || i + half > e.pts.length - 4 || s.far < 60 || early(id, e, i)) return null;
  if (trouble.name === 'oath' && Math.min(s.x - x0, x0 + W * G - s.x, s.y - y0, y0 + H * G - s.y) < OATH_EDGE) return null;
  if (id === 'hold' && Math.abs(s.ux) < 0.85) return null; // (its gate looks down the screen, so the road has to run across it)
  if (s.on !== undefined && PLACES[id].on === 'slope') { if (!e.ramps.some((r) => r.to > r.from && Math.abs(r.i + Math.round((s.r + LEN / 2 - 6) / 2) - i) < 3)) return null; } else if (e.ramps.some((r) => Math.abs(r.i - i) * 2 < s.r + LEN / 2 + 6)) return null;
  if (ramps.some((r) => r.e !== e && dist([r.x, r.y], c) < s.r + LEN) || decks.some((d) => dist([d.x, d.y], c) < s.r + d.half * 2 + 2) || !nodeFree(c, s.r)) return null;
  if (spots.some((o) => dist([o.x, o.y], c) < Math.max(apart, o.r + s.r + (apart < APART ? 6 : 14))) || edges.some((o) => o !== e && o.pts.some((p) => dist(p, c) < s.r + 3))) return null;
  if (wood && wood.e.pts.some((p, k) => k >= wood.a && k <= wood.b && dist(p, c) < s.r + 20)) return null;
  for (let x = -s.r - 8; x <= s.r + 8; x += 2) for (let y = -s.r - 8; y <= s.r + 8; y += 2) if (Math.hypot(x, y) <= s.r + 8 && wetAt(c[0] + x, c[1] + y)) return null; // (a stop's ground is dry: a stream through it would be cut in two)
  return s;
}
const shuffled = (list) => { const l = [...list]; for (let k = l.length - 1; k > 0; k--) { const q = Math.floor(rnd() * (k + 1)); [l[k], l[q]] = [l[q], l[k]]; } return l; };
let wood = null;
const slots = edges.filter((e) => !e.track && !e.out).flatMap((e) => e.pts.map((_, i) => ({ e, i }))).filter((q) => q.i % 3 === 0);
for (let k = slots.length - 1; k > 0; k--) { const q = Math.floor(rnd() * (k + 1)); [slots[k], slots[q]] = [slots[q], slots[k]]; }
const tryAt = (ids, on = slots) => { for (const { e, i } of on) for (const id of ids(e, i)) { const s = used.has(id) ? null : room(id, e, i); if (s) { used.add(id); spots.push(s); return true; } } return false; };
/** The lamps' town lies at most this share of the longest way from the start, since the party sees it by day first and evening comes as they cover ground; and so many u from the old stones, where the story ends. */
const TOWN_FAR = 0.36, TOWN_OFF = 150;
// (the town first, which takes most room, as near the start as there is any)
if (trouble.name === 'lamps') {
  const stones = spots.find((s) => s.id === 'oldstones'), far = (q) => q.e.a.far + q.i * 2, most = Math.max(...slots.map(far)) * TOWN_FAR;
  if (!stones) throw new Error('no place for the old stones');
  if (!tryAt(() => ['town'], slots.filter((q) => far(q) < most && dist(q.e.pts[q.i], [stones.x, stones.y]) > TOWN_OFF).sort((a, b) => far(a) - far(b)))) throw new Error('no room for the town near the start');
}
/** Where it comes from, and how far a place is from there: 0 at it, 1 at the farthest point of any road. */
const cause = spots.find((s) => s.id === trouble.cause), farthest = Math.max(...edges.filter((e) => !e.out).flatMap((e) => e.pts.map((p) => dist(p, [cause.x, cause.y])))), share = (x, y) => dist([x, y], [cause.x, cause.y]) / farthest;
/** Puts one of these stops on the free place whose share of the way from the cause is nearest to `want`, `slack` off at most, where `ok`. */
const nearestTo = (ids, want, slack, ok = () => true) => {
  for (const { e, i, d } of slots.map((q) => ({ ...q, d: Math.abs(share(...q.e.pts[q.i]) - want) })).filter((q) => q.d < slack && ok(...q.e.pts[q.i])).sort((a, b) => a.d - b.d)) for (const id of ids) { const s = used.has(id) ? null : room(id, e, i); if (s) { used.add(id); spots.push(s); return true; } }
  return false;
};
/** The roads from the start to road e, the last one first; none if that isn't known. */
const wayTo = (e) => { const all = []; for (let q = e; q; q = q.a === start ? null : q.a.from) { if (!edges.includes(q) || all.includes(q)) return []; all.push(q); } return all; };
/** The spare sun is met in its order, on the way to its pit: Arvid, then those with the spade (u from the start: at the least, at best), and the wagon this much further on at the least. The party would else fight the cult before anybody has told them of it. why: design/2026-12-30-the-spare-sun-on-a-land */
const FIRST = { spade: [110, 170], wagon: 45 }, farOn = (q) => q.e.a.far + q.i * 2, toPit = trouble.name === 'cult' ? wayTo(cause.e) : [];
function layCult() {
  const on = slots.filter((q) => toPit.includes(q.e) && farOn(q) > FIRST.spade[0]);
  for (const q of [...on].sort((a, b) => Math.abs(farOn(a) - FIRST.spade[1]) - Math.abs(farOn(b) - FIRST.spade[1]))) {
    const s = room('pickets', q.e, q.i); if (!s) continue;
    used.add('pickets'); spots.push(s);
    if (tryAt(() => ['haulers'], on.filter((o) => farOn(o) > s.far + FIRST.wagon).sort((a, b) => farOn(a) - farOn(b)))) return true;
    used.delete('pickets'); spots.pop();
  }
  return false;
}
/** Would a fight with the cult at point i of road e come too early: before the spade, or on the way there before the wagon? */
function early(id, e, i) { if (trouble.name !== 'cult' || (id !== 'procession' && id !== 'circle')) return false; const far = e.a.far + i * 2, [spade, wagon] = ['pickets', 'haulers'].map((q) => spots.find((s) => s.id === q)); return !!wagon && far < (toPit.includes(e) ? wagon : spade).far; }
// the stop that makes it this trouble, before any other. With no room for it the land has another that comes from the same place, or else goes without
let furrow = null; // (that one's places are laid all at once, round the way from the bell to the farm)
const layFurrow = () => (furrow = planFurrow({ edges, decks, slots, start, hubs, village: PLACES.village.r, camp: cause, room, take: (s) => { used.add(s.id); spots.push(s); }, drop: (s) => { used.delete(s.id); spots.splice(spots.indexOf(s), 1); } }));
trouble = [trouble, ...dealt.filter((t) => t.name !== trouble.name && t.cause === trouble.cause && `${t.tracks}` === `${trouble.tracks}`)].find((t) => (t.name === 'furrow' ? layFurrow() : t.name === 'cult' ? layCult() : t.name === 'oath' ? planOath({ slots, start, room, cause, take: (s) => { used.add(s.id); spots.push(s); } }) : t.name === 'bell' ? planBell({ slots, start, room, cause, take: (s) => { used.add(s.id); spots.push(s); }, drop: (s) => { used.delete(s.id); spots.splice(spots.indexOf(s), 1); } }) : !t.must || nearestTo([t.must], REACH / 3, (REACH * 2) / 3 + 0.06))) ?? trouble;
if (trouble.name === 'cult' && !used.has('pickets')) throw new Error('no place for those with the spade and the wagon on the way to the pit');
if (trouble.name === 'furrow' && !furrow) throw new Error('no room for the long furrow');
if (trouble.name === 'bell' && !used.has('trollpot')) throw new Error("no room for the troll's hollow and the road his pot is on");
if (trouble.name === 'oath' && !used.has('cutting')) throw new Error('no road for the white cutting');
// the village nearest to it has it worst, the others are at peace
[...hubs].sort((a, b) => share(a.x, a.y) - share(b.x, b.y)).forEach((h, k) => { h.id = [trouble.hub, 'calm', 'calm2'][k]; h.robbed = !k && trouble.name === 'taking'; });
/** The fight on a bridge (`bridge`): a road's own bridge, the longest that has level road and nobody else's stop at
 * either end. One across the screen if there is any, where both ends show; whoever comes up from below comes out from under the runes' panel. */
if (trouble.roads.includes('bridge')) for (const d of [...decks].sort((a, b) => Math.round(Math.abs(b.ux)) - Math.round(Math.abs(a.ux)) || b.far - a.far)) {
  const s = spotOn('bridge', d.e, d.i, { r: d.far + 8, over: d }), c = [d.x, d.y];
  if (used.has('bridge') || share(d.x, d.y) > REACH || d.e.track || d.e.out || d.far < 5 || d.far > 15 || s.far < 60 || d.i * 2 < s.r + 16 || (d.e.pts.length - d.i) * 2 < s.r + 16 || !nodeFree(c, s.r)) continue;
  if (ramps.some((r) => dist([r.x, r.y], c) < s.r + LEN / 2 + 8) || decks.some((o) => o !== d && dist([o.x, o.y], c) < s.r + o.far + 6) || spots.some((o) => dist([o.x, o.y], c) < Math.max(APART, o.r + s.r + 14)) || edges.some((o) => o !== d.e && o.pts.some((p) => dist(p, c) < s.r + 3))) continue;
  s.x = d.x; s.y = d.y; s.ux = d.ux; s.uy = d.uy; used.add('bridge'); spots.push(s);
  if (trouble.name === 'oath') s.id = 'doorbridge'; // (the dead hold it, with doors: oath-land.mjs)
  if (trouble.name === 'bell') s.id = 'chainbridge';
}
/** Points up to 30 u from another. */
const AROUND = [10, 20, 30].flatMap((r) => Array.from({ length: 12 }, (_, k) => [Math.cos((k / 6) * Math.PI) * r, Math.sin((k / 6) * Math.PI) * r]));
// ---- the old wood (old-wood.mjs), on the longest stretch of any road that is level and dry; the stops that can lie anywhere keep out of it
// (a land of its own kind, lands.mjs, has none)
wood = dressed ? null : edges.filter((e) => !e.track && !e.out).flatMap((e) => {
  const busy = [...e.ramps.map((r) => [r.i, LEN / 2 + 10]), ...decks.filter((d) => d.e === e).map((d) => [d.i, d.half * 2 + 10])];
  // (nor beside a stop or a stream, where trunks at your back would box you in, nor where another way runs near, which they'd stand on)
  e.pts.forEach((p, i) => { if (spots.some((s) => dist([s.x, s.y], p) < s.r + 20) || furrow?.line.some((q) => dist(q, p) < 12) || AROUND.some(([a, b]) => wetAt(p[0] + a, p[1] + b)) || edges.some((o) => o !== e && o.pts.some((q) => dist(p, q) < 34)) || ramps.some((r) => r.e !== e && dist([r.x, r.y], p) < 40)) busy.push([i, 2]); });
  const on = oldWood(e.pts.length - 1, busy);
  return on ? [{ e, a: on[0], b: on[1] }] : [];
}).sort((p, q) => q.b - q.a - (p.b - p.a))[0] ?? null;
const inWood = (e, i, more = 0) => !!wood && e === wood.e && i >= wood.a - more && i <= wood.b + more;
// those who belong to the trouble, each as far from where it comes from as its turn says, or as near to that as there is room; whoever finds none within SLACK of it isn't here
const SLACK = 0.2, us = trouble.roads.filter((q) => q !== 'bridge');
// (those who want a slope first: there are fewest places for them)
for (const id of us.filter((q) => PLACES[q].on === 'slope')) if (!used.has(id)) nearestTo([id], REACH / 2, REACH / 2);
{
  const rest = us.filter((q) => !used.has(q));
  rest.forEach((_, k) => { const left = rest.filter((q) => !used.has(q)); if (left.length) nearestTo(left, farFor(k, rest.length), SLACK, (x, y) => share(x, y) < REACH + 0.06); });
  // (a land with few places for them takes them wherever the trouble reaches)
  for (const q of rest) if (!used.has(q)) nearestTo([q], REACH / 2, REACH / 2 + 0.06);
}
// and one old thing in the quiet part that has nothing to do with it
const odd = [ODD_FROM, REACH - 0.1].flatMap((least) => shuffled((trouble.odd ?? ODD).filter((q) => !trouble.roads.includes(q))).map((q) => [q, least])).find(([q, least]) => nearestTo([q], 1, 1 - least))?.[0] ?? null;
if (TOLD.has(trouble.name)) for (const s of spots) if (s.id === 'camp') s.told = true;
if (trouble.name === 'chief') for (const s of spots) if (s.id === 'camp') s.gang = true;
for (const id of ['steinar', 'stonecamp', 'sheepfold', 'whitepath']) if (trouble.name === 'oath' && !used.has(id)) throw new Error(`no room for the oath's ${id}`);
for (const id of ['goatroad', 'lastfold', 'fleeces', 'dugin', 'watchgraves', 'bridge']) if (trouble.name === 'bell' && !used.has(id)) throw new Error(`no room for the bell's ${id}`);
const spot = Object.fromEntries(spots.map((s) => [s.id, s])), missing = trouble.roads.filter((q) => !used.has(q));

// ---- the ground: which level and what kind each corner is
const id = (i, j) => j * (W + 1) + i, X = (k) => x0 + (k % (W + 1)) * G, Y = (k) => y0 + Math.floor(k / (W + 1)) * G, cell = (x, y) => [clamp(Math.round((x - x0) / G), 0, W), clamp(Math.round((y - y0) / G), 0, H)];
const level = new Int8Array(N), kind = new Array(N).fill('F'), roadD = new Float32Array(N).fill(1e9), roadE = new Int16Array(N), roadI = new Int16Array(N), trackD = new Float32Array(N).fill(1e9), wet = new Uint8Array(N);
edges.forEach((e, n) => e.pts.forEach((p, i) => { const [a, b] = cell(...p), R = Math.ceil(46 / G); for (let j = Math.max(0, b - R); j <= Math.min(H, b + R); j++) for (let q = Math.max(0, a - R); q <= Math.min(W, a + R); q++) { const k = id(q, j), d = dist(p, [X(k), Y(k)]); if (e.track && d < trackD[k]) trackD[k] = d; if (d < roadD[k]) { roadD[k] = d; roadE[k] = n; roadI[k] = i; } } }));
/** u from every corner to the nearest of a set, by two sweeps. */
function away(set) { const d = Float32Array.from({ length: N }, (_, k) => (set(k) ? 0 : 1e6)), w = W + 1, D = G * 1.414; for (let k = 0; k < N; k++) { const i = k % w; if (i) d[k] = Math.min(d[k], d[k - 1] + G); if (k >= w) { d[k] = Math.min(d[k], d[k - w] + G); if (i) d[k] = Math.min(d[k], d[k - w - 1] + D); if (i < W) d[k] = Math.min(d[k], d[k - w + 1] + D); } } for (let k = N - 1; k >= 0; k--) { const i = k % w; if (i < W) d[k] = Math.min(d[k], d[k + 1] + G); if (k < N - w) { d[k] = Math.min(d[k], d[k + w] + G); if (i < W) d[k] = Math.min(d[k], d[k + w + 1] + D); if (i) d[k] = Math.min(d[k], d[k + w - 1] + D); } } return d; }
const wayD = away((k) => roadD[k] < 1.5), inSpot = (x, y, more = 0) => spots.find((s) => !s.over && dist([s.x, s.y], [x, y]) < s.r + more); // (a stop on a bridge leaves the water and the banks as they are)
/** What the mine makes of the ground at (x, y), if it lies there (mine.mjs). */
const mine = trouble.cause === 'mine' ? cause : null, dug = (x, y) => (mine ? mineAt(x - mine.x, y - mine.y) : null);
const wave = (x, y) => Math.sin(x * 0.043 + 1.3 * Math.sin(y * 0.031)) + Math.sin(y * 0.051 + 1.7 * Math.sin(x * 0.027 + 1));
const inner = (k) => { const i = k % (W + 1), j = Math.floor(k / (W + 1)); return i > 2 && j > 2 && i < W - 2 && j < H - 2; };
// how thick the land's own woods stand
const crowd = new Float32Array(N);
for (const t of L.trees) { const x = (t[0] - x0) / G, y = (t[1] - y0) / G; if (x < 0 || y < 0 || x > W || y > H) continue; for (let j = Math.max(0, Math.round(y) - 6); j <= Math.min(H, y + 6); j++) for (let i = Math.max(0, Math.round(x) - 6); i <= Math.min(W, x + 6); i++) crowd[id(i, j)] += Math.max(0, 1 - Math.hypot(i - x, j - y) / 6); }
/** The one pool a stop lies round: the frozen tarn where the war's goblins drill, the only flat ground they found, or what became of the old den of the lake's. Is (x, y) in it? */
const TARN = trouble.name === 'lake' ? 10.2 : 8.6, tarn = trouble.name === 'war' ? spot.drill : trouble.name === 'lake' ? spot.oldden : null, inTarn = (x, y) => { if (!tarn) return false; const a = Math.atan2(y - tarn.y, x - tarn.x); return dist([tarn.x, tarn.y], [x, y]) < TARN + 0.9 * Math.sin(2 * a + tarn.x) + 0.6 * Math.sin(5 * a); };
/** The lake that the arms hold open: its floor lies under its shore by more than a shelf (lake-ground.mjs). What lies at a point of it, or null. */
const lake = spot.lake, bed = (x, y) => {
  if (!lake) return null;
  // (the village's road is paved down either ramp, and the road over the land ends where its paving starts)
  const p = x - lake.x, q = y - lake.y, far = Math.abs(p);
  return Math.abs(q) <= 4.5 && far < 56 && far > (p < 0 ? 42 : 40) ? 'S' : bedAt(p, q);
};
/** The king's hollow in its hill, and the cutting the road goes through on the way there (oath-land.mjs). */
const hollow = spot.hollow, cut = spot.cutting, strong = spot.stronghold, inHollow = (x, y) => !!hollow && dist([hollow.x, hollow.y], [x, y]) < HOLLOW.r + 0.4, onHill = (x, y) => (!!hollow && hollowShut(x - hollow.x, y - hollow.y)) || (!!strong && strongShut(x - strong.x, y - strong.y));
/** The hole in the ground that the cult has dug. Is (x, y) in it? */
const hole = trouble.name === 'cult' ? spot.pit : null, inHole = (x, y) => !!hole && dist([hole.x, hole.y], [x, y]) < PIT.rim;
for (let k = 0; k < N; k++) {
  const x = X(k), y = Y(k), near = inSpot(x, y, 7), z = zAt(x, y);
  wet[k] = near ? +inTarn(x, y) : +wetAt(x, y);
  // beside a road the ground is the road's, further off it is the land's own
  const own = roadD[k] < 1e8 ? edges[roadE[k]].level[roadI[k]] : z, t = clamp((roadD[k] - VERGE) / 24, 0, 1);
  level[k] = near ? near.level : Math.round(own * (1 - t) + z * t);
}
for (let pass = 0; pass < 3; pass++) { const was = level.slice(); for (let k = 0; k < N; k++) if (inner(k) && roadD[k] > VERGE && !inSpot(X(k), Y(k), 7)) { const n = {}; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const v = was[k + a + b * (W + 1)]; n[v] = (n[v] || 0) + 1; } level[k] = +Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; } }
/** u from a village's middle to water its people go down to. */
const SHORE = 104;
/** Is this corner in a lake or the sea? */
const still = (k) => Math.min(L.lerpAt(L.lakeD, X(k), Y(k)), L.lerpAt(L.seaD, X(k), Y(k))) < 0.6;
// a lake, the sea or a spring's pool lies level: all of one, and the ground close round it, on one shelf (a bridge's over it, the village's that lives by it, a road's by it, or else about the lowest there), or a fall runs through its middle. Within VERGE of a road the ground stays the road's, but not the water
{
  const springs = L.streams.map((s) => s.spring).filter(Boolean), lake = (k) => wet[k] && (still(k) || springs.some((p) => dist([p.x, p.y], [X(k), Y(k)]) < p.r + G)), seen = new Uint8Array(N), w = W + 1, round = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1], on = (k, d) => k + d >= 0 && k + d < N && Math.abs(((k + d) % w) - (k % w)) < 2;
  for (let k0 = 0; k0 < N; k0++) if (inner(k0) && !seen[k0] && lake(k0)) {
    const all = [k0]; seen[k0] = 1;
    for (let q = 0; q < all.length; q++) for (const d of round) { const o = all[q] + d; if (on(all[q], d) && !seen[o] && lake(o)) { seen[o] = 1; all.push(o); } }
    const over = decks.filter((d) => all.includes(id(...cell(d.x, d.y)))), held = over.length ? over.map((d) => id(...cell(d.x, d.y))) : all.filter((k) => roadD[k] <= VERGE), sorted = (held.length ? held : all).map((k, i) => over[i]?.e.level[over[i].i] ?? level[k]).sort((a, b) => a - b), by = over.length ? null : hubs.find((h) => all.some((k) => dist([X(k), Y(k)], [h.x, h.y]) < SHORE)), flat = by?.level ?? sorted[Math.floor(sorted.length * (held.length ? 0.5 : 0.1))], ring = new Set(all);
    for (let q = 0, edge = all; q < 3; q++) { const next = []; for (const k of edge) for (const d of round) if (on(k, d) && !ring.has(k + d) && !lake(k + d)) { ring.add(k + d); next.push(k + d); } edge = next; }
    for (const k of ring) if ((roadD[k] > VERGE || wet[k]) && !inSpot(X(k), Y(k), 7)) level[k] = flat;
  }
}
// a river only ever runs downhill: its water keeps one height at every bridge and through every lake, and steps down between them in few places, well apart, where it falls. The ground beside it goes with it. why: code/2026-12-28-a-rivers-levels-from-its-mouth-up
const river = new Float32Array(N).fill(1e9), riverAt = new Int8Array(N); // u from every corner to the nearest river's water, and the shelf that lies on
{
  /** u of level water to either side of a bridge; u along a river within which two steps become one fall; the most shelves one fall drops; u from the water over which the ground goes back to its own height. */
  const CALM = 26, APART = 34, TALL = 2, EASE = 34;
  const lines = L.streams.map((s) => s.pts.map(([x, y], i) => { const [a, b] = bent([x, y]); return { x: a, y: b, w: s.wide[i], inside: a > x0 && b > y0 && a < x0 + W * G && b < y0 + H * G }; }));
  const runs = [];
  for (const line of lines) {
    // (from its mouth up, as the land lists it; `held`: the height a bridge or a lake keeps it at)
    const all = line.filter((p) => p.inside);
    if (all.length < 2) continue;
    for (const p of all) {
      const k = id(...cell(p.x, p.y)), d = decks.find((o) => byBridge(o, p.x, p.y, o.half * 2 + 8, CALM));
      p.held = d ? d.e.level[d.i] : still(k) ? level[k] : null; p.own = Math.round(zAt(p.x, p.y));
    }
    // it joins another river no lower than that one lies there
    const join = runs.flat().filter((q) => dist([q.x, q.y], [all[0].x, all[0].y]) < 8).sort((a, b) => dist([a.x, a.y], [all[0].x, all[0].y]) - dist([b.x, b.y], [all[0].x, all[0].y]))[0];
    let low = join ? join.at : -99, high = 99;
    for (const p of all) { if (p.held !== null) { if (p.held < low) throw new Error(`a river would run uphill at ${Math.round(p.x)}, ${Math.round(p.y)}`); low = p.held; } p.low = low; }
    for (let i = all.length - 1; i >= 0; i--) { if (all[i].held !== null) high = all[i].held; all[i].high = high; }
    let up = -99, down = 99;
    for (const p of all) p.up = up = Math.max(up, p.own);
    for (let i = all.length - 1; i >= 0; i--) all[i].down = down = Math.min(down, all[i].own);
    let at = -99;
    for (const p of all) p.at = at = Math.max(at, clamp(Math.round((p.up + p.down) / 2), p.low, p.high));
    // steps that lie close together are one fall, halfway between them
    let u = 0; const far = all.map((p, i) => (u += i ? dist([p.x, p.y], [all[i - 1].x, all[i - 1].y]) : 0)), steps = [];
    for (let i = 1; i < all.length; i++) if (all[i].at > all[i - 1].at) steps.push(i);
    const tall = (a, b) => all[steps[b]].at - all[steps[a] - 1].at;
    for (let a = 0; a < steps.length;) {
      let b = a; while (b + 1 < steps.length && tall(a, b + 1) <= TALL && far[steps[b + 1]] - far[steps[a]] < APART && all.slice(steps[a], steps[b + 1]).every((p) => p.held === null)) b++;
      const mid = far.findIndex((v) => v >= (far[steps[a]] + far[steps[b]]) / 2), under = all[steps[a] - 1].at;
      for (let i = steps[a]; i < steps[b]; i++) all[i].at = i < mid ? under : all[steps[b]].at;
      a = b + 1;
    }
    runs.push(all);
  }
  const near = river, to = riverAt;
  for (const p of runs.flat()) { const R = Math.ceil((p.w + EASE) / G), [a, b] = cell(p.x, p.y); for (let j = Math.max(0, b - R); j <= Math.min(H, b + R); j++) for (let i = Math.max(0, a - R); i <= Math.min(W, a + R); i++) { const k = id(i, j), d = dist([p.x, p.y], [X(k), Y(k)]) - p.w; if (d < near[k]) { near[k] = d; to[k] = p.at; } } }
  for (let k = 0; k < N; k++) if (near[k] < EASE && !still(k) && !inSpot(X(k), Y(k), 7)) {
    const beside = near[k] < 6 && (wet[k] || roadD[k] > VERGE), far = clamp((near[k] - 6) / (EASE - 6), 0, 1), road = clamp((roadD[k] - VERGE) / 24, 0, 1);
    level[k] = beside ? to[k] : Math.round(level[k] + (to[k] - level[k]) * (1 - far) * road);
  }
}
// from a village the ground is open down to the nearest water on its own level, and a little way along the shore (village.mjs wears the path)
const toShore = hubs.flatMap((h) => {
  let best = null;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 36) for (let d = h.r / 2; d < (best?.d ?? SHORE); d += G) {
    const p = [h.x + Math.cos(a) * d, h.y + Math.sin(a) * d], k = id(...cell(...p));
    if (!inner(k) || (level[k] !== h.level)) break;
    if (wet[k]) { if (roadD[k] > 14) best = { d, a, end: p, h }; break; }
  }
  return best ? [best] : [];
}), ashore = (x, y) => toShore.some(({ d, a, end, h }) => { const u = (x - h.x) * Math.cos(a) + (y - h.y) * Math.sin(a), v = Math.abs((y - h.y) * Math.cos(a) - (x - h.x) * Math.sin(a)); return dist([x, y], end) < 15 || (u > 0 && u < d && v < 5); });
/** Is there a bridge over this corner? Elsewhere a road beside water leaves the water its bed, but for the corners under its very middle. */
const bridged = (k) => decks.some((d) => byBridge(d, X(k), Y(k), d.far + 1, d.wide + 1));
const walk = new Uint8Array(N);
/** Closed so that a road out of the land runs on between trees: the country narrows down to it, and past where it is walked nobody goes. */
const necked = new Uint8Array(N);
{
  const off = grid(), rest = grid(), REACH = FIELD + 12;
  for (const e of edges) if (e.out) e.pts.forEach((p, i) => off.push([...p, i * 2])); else rest.push(...e.pts);
  const ease = (t) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
  // (bays of a few u, only ever outward, or what stands along it stands in a row)
  const bay = (x, y) => 6 * Math.max(0, Math.sin(x * 0.51 + 1.9 * Math.sin(y * 0.19)) + Math.sin(y * 0.43 + 2.3 * Math.sin(x * 0.17 + 2)) - 0.35);
  for (let k = 0; k < N; k++) {
    const p = [X(k), Y(k)]; let d = REACH, u = 0, other = REACH;
    for (const q of off.near(...p, REACH)) { const v = dist(q, p); if (v < d) { d = v; u = q[2]; } }
    if (d === REACH || u <= NECK.from) continue;
    for (const q of rest.near(...p, REACH)) other = Math.min(other, dist(q, p));
    const s = ease((u - NECK.from) / (OUT.off - 10 - NECK.from)), half = u > OUT.off + 8 ? NECK.half + (NECK.tip - NECK.half) * ease((u - OUT.off - 8) / (OUT.walked - OUT.off - 12)) : FIELD * (1 - s) + NECK.half * s;
    if (other > VERGE + 12 && (d <= other || d < NECK.wood * s) && (u > OUT.walked || d > half + (u > OUT.off ? 0 : wave(...p) * 1.2) + bay(...p) * clamp((OUT.walked - 8 - u) / 16, 0, 1))) necked[k] = 1;
  }
}
for (let k = 0; k < N; k++) {
  const x = X(k), y = Y(k), v = wave(x, y), thick = crowd[k] > 3.4;
  walk[k] = inner(k) && (!wet[k] || roadD[k] < 1.5) && (roadD[k] < VERGE + v * 1.5 || inSpot(x, y) || (ashore(x, y) && toShore.some((o) => o.h.level === level[k])) || (wayD[k] < FIELD + v * 9 && !thick)) && !inHole(x, y) && !onHill(x, y) && (!necked[k] || inSpot(x, y)) ? 1 : 0;
}
// nobody gets up on the cut face of the mine
if (mine) for (let k = 0; k < N; k++) if (dug(X(k), Y(k))?.kind === 'K') walk[k] = 0;
// the flat floor of a bridge, and the water beside it kept clear
for (const d of decks) for (let k = 0; k < N; k++) if (byBridge(d, X(k), Y(k), d.half * 2 + 8, 16)) { level[k] = d.e.level[d.i]; if (byBridge(d, X(k), Y(k), d.half * 2 + 8, 4.1) && (!wet[k] || bridged(k))) walk[k] = 1; }
const lanes = hubs.flatMap((h) => h.own.ways.map((l) => evenly(l, 2)).map((l) => ({ h, l })));
// ---- how the ground really lies: one rolling height, in shelves, that the shelves are cut from. Where it is no steeper than STEEP nothing parts
// two shelves and people walk up and down; where it is, the edge between them is a cliff. why: code/2026-12-28-slopes-between-shelves
/** Shelves between two corners (G u apart) over which the ground is a cliff; how strongly open ground is drawn to the land's own height; times it is evened out. */
const STEEP = 0.8, OWN = 0.03, EVEN = 70;
const lie = new Float32Array(N), held = new Uint8Array(N);
/** Hills of the open country, away from the roads and the water: shelves they rise and fall, and u from one to the next. */
const HILL = { high: 2.2, wide: [62, 120] }, waves = (() => { const r = Terrain.mulberry(Terrain.hashSeed(`${seed}/hills`)); return Array.from({ length: 7 }, () => { const a = r() * Math.PI, f = (2 * Math.PI) / (HILL.wide[0] + r() * (HILL.wide[1] - HILL.wide[0])); return [Math.cos(a) * f, Math.sin(a) * f, r() * 7]; }); })();
const hillAt = (x, y) => (HILL.high * waves.reduce((v, [a, b, c]) => v + Math.sin(a * x + b * y + c), 0)) / Math.sqrt(waves.length);
// a clearing for something to find in every part of the open country: level, as the stops' ground is
const GLADE = { r: 12.5, most: 14, apart: 90 }, clearings = [];
for (let q = 0; q < 20000 && clearings.length < GLADE.most + 4; q++) {
  const k = Math.floor(rnd() * N), x = X(k), y = Y(k), R = Math.ceil((GLADE.r + 3) / G), i = k % (W + 1), j = Math.floor(k / (W + 1));
  if (!walk[k] || wayD[k] < 27 || inSpot(x, y, GLADE.r + 8) || clearings.some((g) => dist([g.x, g.y], [x, y]) < GLADE.apart) || i < R || j < R || i > W - R || j > H - R) continue;
  let ok = true; const all = [];
  for (let b = -R; b <= R && ok; b++) for (let a = -R; a <= R && ok; a++) if (Math.hypot(a, b) <= R) { const o = k + a + b * (W + 1); all.push(level[o]); if (!walk[o] || wet[o] || river[o] < 4) ok = false; }
  if (ok) clearings.push({ x, y, z: zAt(x, y) * 0.5 + (all.reduce((p, q) => p + q, 0) / all.length) * 0.5 });
}
/** Crags: at most so many, u apart, half their length (u), shelves high, and u over which the ground falls away behind for each of those. */
const CRAG = { most: 14, apart: 62, half: [15, 40], high: [1.7, 3.3], back: 11 }, crags = [];
/** Shelves crag `c` lifts the ground at (x, y); null outside it and the strip before its foot. */
const cragAt = (c, x, y) => {
  const dx = x - c.x, dy = y - c.y, along = dx * Math.cos(c.turn) + dy * Math.sin(c.turn), u = along / c.half;
  if (Math.abs(u) > 1) return null;
  const back = dx * Math.sin(c.turn) - dy * Math.cos(c.turn) - c.bow * (0.4 - u * u) - 1.6 * Math.sin(along * 0.23 + c.wave), ease = (t) => { const v = clamp(t, 0, 1); return v * v * (3 - 2 * v); };
  if (back < -6 || back > c.back) return null;
  return back < 0 ? 0 : c.high * ease((1 - Math.abs(u)) / 0.7) * (1 - ease((back - 3) / (c.back - 3)));
};
/** Corners up on the cliff over a road (mine.mjs cliffAt): shots fly over its edge, up and down. */
const ledge = new Uint8Array(N);
{
  const want = new Float32Array(N), wetD = away((k) => wet[k]);
  for (let k = 0; k < N; k++) {
    const x = X(k), y = Y(k), z = zAt(x, y), e = roadD[k] < 1e8 ? edges[roadE[k]] : null, t = clamp((roadD[k] - VERGE) / 24, 0, 1), near = inSpot(x, y, 7), g = clearings.find((c) => dist([c.x, c.y], [x, y]) < GLADE.r + 16);
    let v = e ? e.lie[roadI[k]] * (1 - t) + z * t : z;
    v += hillAt(x, y) * t * clamp((river[k] - 12) / 30, 0, 1);
    if (river[k] < 34 && !still(k)) v += (riverAt[k] - v) * (1 - clamp((river[k] - 6) / 28, 0, 1)) * t;
    const over = decks.some((d) => byBridge(d, x, y, d.half * 2 + 8, 16));
    if (hollow && dist([hollow.x, hollow.y], [x, y]) < HOLLOW.out) { v = hollow.level + hollowUp(x - hollow.x, y - hollow.y); held[k] = 1; }
    else if (strong && dist([strong.x, strong.y - 8], [x, y]) < STRONGHOLD.out) { v = strong.level + strongUp(x - strong.x, y - strong.y); held[k] = 1; }
    else if (cut && near === cut) { const i = roadI[k], p = cut.e.pts[i], up = edges[roadE[k]] === cut.e ? ((x - p[0]) * cut.nx + (y - p[1]) * cut.ny < 0 ? -1 : 1) * roadD[k] : 0; v = cut.level + cutUp((i - cut.i) * 2, up); held[k] = 1; }
    else if (lake && near === lake) { v = lake.level - downAt(x - lake.x, y - lake.y) / STEP; held[k] = 1; } else if (over || wet[k]) { v = level[k]; held[k] = 1; } else if (roadD[k] < 5) { v = e.lie[roadI[k]]; held[k] = 1; } else if (tarn && dist([tarn.x, tarn.y], [x, y]) < TARN + 5) { v = tarn.level; held[k] = 1; } else if (near === mine && near) { v = near.level + (dug(x, y)?.up ?? 0); held[k] = dug(x, y) ? 1 : 0; } else if (near?.id === 'cliff') { const p = x - near.x, q = y - near.y; const up = cliffAt(p * near.ux + q * near.uy, p * near.nx + q * near.ny); v = near.level + up; held[k] = 1; if (up > 0.5) ledge[k] = 1; } else if (near) { v = near.level; held[k] = !e || roadD[k] > 24 || Math.abs(e.lie[roadI[k]] - v) < 0.05 ? 1 : 0; } else if (wetD[k] < 6 || !inner(k)) { v = level[k]; held[k] = 1; } else if (g) { const w = clamp((dist([g.x, g.y], [x, y]) - GLADE.r + 4) / 20, 0, 1), s = w * w * (3 - 2 * w); v = g.z * (1 - s) + v * s; }
    want[k] = lie[k] = v;
  }
  for (let pass = 0; pass < EVEN; pass++) for (let q = 0; q < N; q++) { const k = pass % 2 ? N - 1 - q : q; if (!held[k]) lie[k] = want[k] * OWN + ((lie[k - 1] + lie[k + 1] + lie[k - W - 1] + lie[k + W + 1]) / 4) * (1 - OWN); }
  // a few crags in the open country, to steer by and walk round: a rise whose side towards the camera has broken off. It runs out into slope at both ends
  const roll = Terrain.mulberry(Terrain.hashSeed(`${seed}/crags`));
  for (let q = 0; q < 6000 && crags.length < CRAG.most; q++) {
    // (the big ones are tried first, then smaller ones where those find no room)
    const big = Math.max(roll() * 0.4, 1 - q / 4500), high = CRAG.high[0] + big * (CRAG.high[1] - CRAG.high[0]);
    const c = { x: x0 + roll() * W * G, y: y0 + roll() * H * G, turn: (roll() - 0.5) * 1.5, half: CRAG.half[0] + big * (CRAG.half[1] - CRAG.half[0]), high, back: high * CRAG.back, bow: 3 + roll() * 7, wave: roll() * 7 };
    if (crags.some((o) => dist([o.x, o.y], [c.x, c.y]) < CRAG.apart)) continue;
    const on = []; let ok = true;
    const [i, j] = cell(c.x, c.y), R = Math.ceil((Math.hypot(c.half, c.back) + 2) / G);
    if (i < R || j < R || i > W - R || j > H - R || !walk[id(i, j)]) continue;
    for (let b = -R; b <= R && ok; b++) for (let a = -R; a <= R && ok; a++) { const k = id(i + a, j + b), up = cragAt(c, X(k), Y(k)); if (up === null) continue; if (up > 0.05) on.push([k, up]); if (!walk[k] || held[k] || roadD[k] < 9 || river[k] < 12 || clearings.some((g) => dist([g.x, g.y], [X(k), Y(k)]) < GLADE.r + 2)) ok = false; }
    if (!ok) continue;
    for (const [k, up] of on) lie[k] += up;
    crags.push(c);
  }
  for (let k = 0; k < N; k++) lie[k] = Math.round(lie[k] * STEP * 100) / (STEP * 100);   // (to the centimetre, as the scene holds it)
  for (let k = 0; k < N; k++) if (!wet[k]) level[k] = Math.round(lie[k]);
}
/** Does open ground run from this corner to the next without a cliff or water between? */
const sloped = (a, b) => !wet[a] && !wet[b] && Math.abs(lie[a] - lie[b]) <= STEEP;
const joined = (a, b) => level[a] === level[b] || sloped(a, b);
/** Closed ground (hem.mjs): 3 behind a bank. */
const sided = new Uint8Array(N);
for (let k = 0; k < N; k++) if (roadD[k] > 6 && !inSpot(X(k), Y(k), 4) && behindBank({ walk, level, W }, k) && !sloped(k, k + W + 1)) sided[k] = 3;
for (let k = 0; k < N; k++) if (sided[k] === 3) walk[k] = 0;
// what the party can't get to is not open ground: from the start, over the slopes, but no cliff
{
  const seen = new Uint8Array(N), first = edges.find((e) => e.a === start) ?? edges.find((e) => e.b === start), at0 = id(...cell(...first.pts.at(first.a === start ? 4 : -5))), stack = [at0];
  seen[at0] = 1;
  while (stack.length) { const k = stack.pop(); for (const o of [k - 1, k + 1, k - W - 1, k + W + 1]) if (!seen[o] && walk[o] && joined(o, k)) { seen[o] = 1; stack.push(o); } }
  let lost = 0; for (let k = 0; k < N; k++) if (walk[k] && !seen[k]) { walk[k] = 0; lost++; if (roadD[k] < 3) throw new Error(`a road nobody can get to, at ${X(k)}, ${Y(k)}`); }
  console.log(`${lost * G * G} sq u out of reach`);
}
const openD = away((k) => walk[k]);
const veils = (k, far = VEIL) => { for (let q = 1; q <= far / G; q++) if (k - q * (W + 1) >= 0 && walk[k - q * (W + 1)]) return true; return false; };
for (let k = 0; k < N; k++) {
  const cut = dug(X(k), Y(k)); if (cut?.kind) { kind[k] = cut.kind; continue; }
  if (inHole(X(k), Y(k))) { kind[k] = 'O'; continue; }
  if (inHollow(X(k), Y(k))) { kind[k] = 'H'; continue; }
  if (onHill(X(k), Y(k))) { kind[k] = 'B'; continue; }
  if (!walk[k]) { kind[k] = wet[k] && openD[k] < 80 ? 'W' : openD[k] > WOOD ? 'F' : veils(k) ? 'B' : 'T'; continue; }
  if (bridged(k)) { kind[k] = 'D'; continue; }
  const p = [X(k), Y(k)], own = bed(...p); if (own) { kind[k] = { B: 'E', K: 'G', S: 'S' }[own] ?? 'N'; continue; }
  if (kind[k] === 'R' || kind[k] === 'C') continue;
  kind[k] = 'G';
  if (spots.some((s) => (s.track && s !== lake && s !== hole && s !== hollow && s !== strong && dist([s.x, s.y], p) < s.r + 1) || ((s.id === 'town' || hubs.includes(s)) && dist([s.x, s.y], p) < 13))) kind[k] = 'C';
  if (roadD[k] < 2.7) kind[k] = trackD[k] < 1.9 ? 'C' : trackD[k] < 2.7 ? kind[k] : 'R';
  if (lanes.some(({ h, l }) => dist([h.x, h.y], p) < h.r - 2 && l.some((q) => dist(q, p) < 2.3))) kind[k] = 'R';
}
// (the old road's broken paving)
if (wood) for (let k = 0; k < N; k++) if (roadD[k] < 3.7 && walk[k] && 'GR'.includes(kind[k]) && inWood(edges[roadE[k]], roadI[k])) kind[k] = 'S';
for (const e of edges) for (let i = 1; i < (e.out ? OUT.walked / 2 - 1 : e.pts.length); i++) { const a = id(...cell(...e.pts[i - 1])), b = id(...cell(...e.pts[i])); if (!joined(a, b)) throw new Error(`a step across a ${e.track ? 'track' : 'road'} at ${e.pts[i].map(Math.round)}`); if (!walk[b]) throw new Error(`no way along a road at ${e.pts[i].map(Math.round)}`); }

/** What lies on the ground there: under a bridge (D) the river and its banks go on, and the bridge is laid over them (compile.py `deck`). */
const lies = (k) => (kind[k] === 'D' ? (wet[k] ? 'W' : 'G') : kind[k]), bare = (k) => ('RC'.includes(kind[k]) ? 'G' : lies(k)), onLedge = (k) => (ledge[k] && bare(k) === 'G' ? 'L' : bare(k)), glyphOf = (k) => `${lies(k)}${level[k]}`, groundOf = (k) => `${onLedge(k)}${level[k]}`, laidOf = (k) => (shut[k] && kind[k] === 'W' ? `V${level[k]}` : groundOf(k));
let crosses = 0;
/** The compiler's order of grounds, by height and then by kind (their letters below follow it): at a corner point the two higher of four may not lie across from each other. */
const rank = (k) => (level[k] + 20) * 100 - (lies(k) === 'W' ? 60 : 0) + 'FKTBGLSENQPOH'.indexOf(onLedge(k));
const only = (g) => (g[0] === g[2] && g[1] !== g[0] && g[3] !== g[0]) || (g[1] === g[3] && g[0] !== g[1] && g[2] !== g[1]), saddle = ([a, b, c, d]) => Math.min(a, c) > Math.max(b, d) || Math.min(b, d) > Math.max(a, c);
for (let again = true, pass = 0; again && pass < 40; pass++) {
  again = false; crosses = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
    if (!only(q.map(glyphOf)) && !only(q.map(groundOf)) && !saddle(q.map(rank))) continue;
    const n = [0, 1, 2, 3].sort((a, b) => walk[q[a]] - walk[q[b]] || 'DNSRCPQGEKBTFWH'.indexOf(kind[q[b]]) - 'DNSRCPQGEKBTFWH'.indexOf(kind[q[a]]))[0], from = q[(n + 1 + 2 * (pass % 2)) % 4];
    kind[q[n]] = kind[from]; if (level[q[n]] !== level[from]) lie[q[n]] = clamp(lie[q[n]], level[from] - 0.49, level[from] + 0.49); level[q[n]] = level[from]; wet[q[n]] = wet[from]; walk[q[n]] = walk[from]; again = true; crosses++;
  }
}
if (crosses) throw new Error(`${crosses} corners where two grounds only touch`);
// ---- streams: none starts or stops in open country or runs uphill, and no two run side by side
/** u from open ground within which that shows; u of a stream that may be missing (a ramp's foot, a ford); u of a stream by its spring, or beside the one it runs into, that are left alone. */
const SHOWS = 18, DRY = 8, ENDS = 40;
{
  const lines = L.streams.map((s) => evenly(evenly(s.pts, 2).map(bent), 2).map(([x, y]) => { const [i, j] = cell(x, y), k = id(i, j); return { x, y, at: inner(k) && 'WD'.includes(kind[k]) ? level[k] : null, shows: inner(k) && x > x0 && y > y0 && x < x0 + W * G && y < y0 + H * G && openD[k] < SHOWS, water: [k, k - 1, k + 1, k - W - 1, k + W + 1].some((q) => kind[q] === 'W' || kind[q] === 'D') }; }));
  for (const [n, line] of lines.entries()) {
    // (listed from its mouth up)
    for (let i = 1; i < line.length; i++) if (line[i].at !== null && line[i - 1].at !== null && line[i].at < line[i - 1].at) throw new Error(`a river runs uphill at ${Math.round(line[i].x)}, ${Math.round(line[i].y)}`);
    const born = L.streams[n].spring && line[line.length - 1].water ? ENDS / 2 : 0;
    for (let i = 0, dry = 0; i < line.length - born; i++) { dry = line[i].shows && !line[i].water ? dry + 1 : 0; if (dry * 2 > DRY) throw new Error(`a stream stops in the open at ${Math.round(line[i].x)}, ${Math.round(line[i].y)}`); }
    for (const [m, other] of lines.entries()) if (m < n) { const beside = line.filter((p) => p.shows && p.water && other.some((q) => q.water && dist([p.x, p.y], [q.x, q.y]) < 14)); if (beside.length * 2 > ENDS) throw new Error(`two streams side by side at ${Math.round(beside[0].x)}, ${Math.round(beside[0].y)}`); }
  }
}

// ---- a river one can wade ends where the open ground beside it does, or one would walk on and on in it with no way out: `shut`, its water from there on.
// How far off open ground may be is as wide as the water is there, and a little. A lake is waded all over. why: code/2027-01-02-what-stops-a-wizard-is-seen
const shut = new Uint8Array(N);
{
  const SPARE = 5, bankD = away((k) => !wet[k]), wide = Float32Array.from(bankD);
  // (half its width, from the middle out to its edges)
  for (let pass = 0; pass < 8; pass++) { const was = wide.slice(); for (let k = W + 1; k < N - W - 1; k++) if (wet[k]) wide[k] = Math.max(was[k], was[k - 1], was[k + 1], was[k - W - 1], was[k + W + 1]); }
  for (let k = 0; k < N; k++) if (kind[k] === 'W' && !still(k) && openD[k] > 2 * wide[k] + SPARE) shut[k] = 1;
  // (a few cells left over, or two kinds of water that only touch at a corner, go to the water one wades)
  for (let again = true; again;) { again = false; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], [e, f, g, h] = q.map((k) => shut[k]); if (e === g && f === h && e !== f) { for (const k of q) shut[k] = 0; again = true; } } }
}
const MAT = { E: ['lakebed', 'the floor of the lake', 'earth', true], N: ['drowned', 'old paving in the lake', 'weathered', true], Q: ['mine', 'the floor of the mine', 'quarry', true], P: ['bench', 'a bench of the mine', 'quarry-bench', true], K: ['cut', 'the top of the cut', 'quarry-bench'], S: ['oldroad', 'the old road', 'oldroad', true], G: ['ground', 'the open ground', 'meadow', true], L: ['ledge', 'the top of the cliff', 'meadow', true], T: ['wood', 'the wood', 'meadow'], B: ['bank', 'the open bank', 'meadow'], F: ['far', 'the wood nobody sees into', 'woods'], W: ['water', 'the water', 'water'], V: ['water-shut', 'the water nobody gets to', 'water'], D: ['bridge', 'a bridge', 'deck', true], M: ['stone-bridge', 'a stone bridge', 'paving', true], O: ['pit', 'the pit', 'hidden'], H: ['hollow', 'the floor of the hollow', 'meadow', true] };
const GLYPHS = [...'0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzαβγδεζηθικλμνξοπρστυφχψωбгджзийклпфцчшщъыьэюя'], seen = new Map(), terraces = [], corners = [];
for (const [key] of [...[...new Map(Array.from({ length: N }, (_, k) => [laidOf(k), rank(k) - 0.5 * shut[k]]))].sort((a, b) => a[1] - b[1]), ...new Map(decks.map((d) => [`${d.stone ? 'M' : 'D'}${d.e.level[d.i]}`]))]) {
  const [slug, what, mat, on] = MAT[key[0]], lv = +key.slice(1);
  if (!GLYPHS[seen.size]) throw new Error('more grounds than letters');
  seen.set(key, GLYPHS[seen.size]);
  terraces.push({ id: `t-${slug}-${lv < 0 ? `m${-lv}` : lv}`, glyph: seen.get(key), name: `${what}, shelf ${lv}`, h: +(lv * STEP - ('WV'.includes(key[0]) ? DEEP : 0)).toFixed(2), mat, edge: 'open', ...(on ? {} : { walk: false }), ...('WPO'.includes(key[0]) ? { shots: 'over' } : key[0] === 'L' ? { shots: 'down' } : {}), ...('QPK'.includes(key[0]) ? { worked: true } : {}) });
}
for (let j = 0; j <= H; j++) {
  let row = '';
  for (let i = 0; i <= W; i++) row += seen.get(laidOf(id(i, j)));
  corners.push(row);
}

// ---- what stands there
const objects = [], at = (x, y) => [+((x - x0) / G).toFixed(2), +((y - y0) / G).toFixed(2)], kindAt = (x, y) => kind[id(...cell(x, y))];
// (things taken and points of the roads, by squares)
const taken = grid(), ways = grid(), tracks = grid();
for (const e of edges) (e.track ? tracks : ways).push(...e.pts);
const nearest = (g, x, y) => { let d = 32; for (const p of g.near(x, y, 32)) d = Math.min(d, dist(p, [x, y])); return d; };
const roadNear = (x, y) => nearest(ways, x, y), trackNear = (x, y) => nearest(tracks, x, y);
const clear = (x, y, r) => { for (const t of taken.near(x, y, r + 9)) if (dist(t, [x, y]) <= t[2] + r) return false; return true; };
/** Shelves the ground under a thing may fall from side to side. */
const TILT = 0.45;
const even = (x, y, r, same = false, tilt = TILT) => { let low = 99, high = -99; const g = new Set(), steps = Math.ceil((2 * r) / G); for (let p = 0; p <= steps; p++) for (let q = 0; q <= steps; q++) { const k = id(...cell(x + (2 * p / steps - 1) * r, y + (2 * q / steps - 1) * r)); low = Math.min(low, lie[k]); high = Math.max(high, lie[k]); g.add(walk[k] ? (same ? groundOf(k).replace(/-?\d+$/, '') : '') : 'no'); } return g.size === 1 && !g.has('no') && high - low < tilt; };
let n = 0;
/** The building file of a house, by its name here: a village's, or the ox's own barn. */
const fileOf = (name) => (name === 'ox-barn' ? name : `village-${name}`);
/** u from the middle of a long thing to its sides, and to its front and back (it stands on the middle of its plan). */
const HALF = { 'barge-hall': [3.8, 1.8] };
/** The same of a house, from the building file it is (tools/kit/buildings, fileOf), with a little of its eaves. A house stands in the look of whoever built it (tools/kit/looks). */
const halfOf = (name) => (HALF[name] ??= (() => { const b = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'kit', 'buildings', `${fileOf(name)}.building.json`), 'utf8')), half = (k) => { const v = b.volumes.flatMap((q) => q.poly.map((p) => p[k])); return +((Math.max(...v) - Math.min(...v)) / 2 * b.cell * U + 0.4).toFixed(2); }; return [half(0), half(1)]; })());
const BEARING = { N: 0, E: 90, S: 180, W: 270 };
function plan(building, x, y, turn) { const [w, d] = halfOf(building), a = ((BEARING[turn] ?? turn) * Math.PI) / 180, f = [Math.sin(a), -Math.cos(a)], out = []; for (const i of [-1, -0.5, 0, 0.5, 1]) for (const j of [-1, -0.33, 0.33, 1]) out.push([x + f[0] * d * j - f[1] * w * i, y + f[1] * d * j + f[0] * w * i]); return out; }
/** On the spare sun's land the cult's banner stands only at its pit and by a road on the way there, clearly nearer to that than to any other: whoever sees one follows it. */
const misleads = (x, y) => { if (trouble.name !== 'cult' || dist([x, y], [cause.x, cause.y]) < cause.r + 10) return false; const [on, off] = [true, false].map((q) => Math.min(...edges.filter((e) => toPit.includes(e) === q).flatMap((e) => e.pts.map((p) => dist(p, [x, y]))))); return off < on + 3; };
function put(piece, x, y, r, { turn = 'S', keep = 3.6, level: flat = clamp(r + 1, 2.4, 4), ...more } = {}) {
  if (piece === 'dress.sun-banner' && misleads(x, y)) return false;
  const small = piece.startsWith('dress.'), house = piece.startsWith('house.'), ground = house || HALF[piece.slice(6)] ? plan(piece.slice(6), x, y, turn) : null;
  if (ground ? !ground.every((p) => clear(...p, 1.2) && even(...p, 1) && roadNear(...p) > (house ? 3.8 : 3) && trackNear(...p) > 3) : !clear(x, y, r) || !even(x, y, flat, small) || roadNear(x, y) < r * 0.8 + keep || (keep > 0 && trackNear(x, y) < r * 0.8 + 1.4)) return false;
  if ([[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([p, q]) => kindAt(x + p, y + q) === 'D')) return false; // (nothing on a bridge, nor in its walls)
  for (const p of ground ?? [[x, y]]) taken.push([...p, ground ? 1.6 : r]);
  const what = house ? { kind: 'building', building: fileOf(piece.slice(6)) } : { kind: piece.startsWith('setpiece') ? 'setpiece' : 'vignette', piece };
  // (a building's turn is the bearing its front looks along, a long piece's the other way round)
  objects.push({ id: `${piece.split('.')[1]}-${n++}`, ...what, at: at(x, y), ...(typeof turn === 'number' ? { turn: Math.round(ground && !house ? turn + 180 : turn) % 360 } : { front: turn }), ...more });
  return true;
}
const mark = (mid, x, y, r = 0) => { if (r) taken.push([x, y, r]); objects.push({ id: mid, kind: 'marker', at: at(x, y) }); };
const facing = (a) => 'ESWN'[((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4], ring = (s, a, r) => [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r];
const beside = (s, d, o) => { const on = s.e.pts, i = clamp(s.i + Math.round(d / 2), 0, on.length - 1), [ux, uy] = dir(i, on), k = Math.sign(ux * s.ux + uy * s.uy) || 1, m = s.nx * uy - s.ny * ux > 0 ? 1 : -1; return [on[i][0] + uy * m * o * k * k, on[i][1] - ux * m * o]; };

{
  // (on their way in, and what lies behind them is the wood)
  const e = edges.find((q) => q.in);
  [0, 1, 2, 3].forEach((q) => { const i = OUT.in / 2 - (q >> 1), [ux, uy] = dir(i, e.pts), o = q % 2 ? 0.9 : -0.9; mark(`start-${q}`, e.pts[i][0] - uy * o, e.pts[i][1] + ux * o, 0.5); });
}
edges.filter((e) => e.out && !e.in).forEach((e, n) => { const i = OUT.off / 2, [ux, uy] = dir(i, e.pts), [x, y] = e.pts[i]; mark(`onward-${n}`, x, y, 5); mark(`past-onward-${n}`, ...e.pts[OUT.walked / 2 - 2]); mark(`before-onward-${n}`, ...e.pts[i - 9]); for (const o of [5, -5, 6.5, -6.5]) if (put('dress.signpost', e.pts[i - 5][0] - uy * o, e.pts[i - 5][1] + ux * o, 0.8, { keep: 1, turn: armsAlong([Math.atan2(uy, ux), Math.atan2(-uy, -ux)]) })) break; });
// the log rails of each bridge, or its low walls, along the edges of its deck and a step on to the bank at both ends
decks.forEach((d, n) => {
  if (d.twin) return;
  const RAIL = d.wide - 0.3;
  objects.push({ id: `deck-${n}`, kind: 'deck', name: d.stone ? 'a stone bridge' : 'a bridge', terrace: `t-${d.stone ? 'stone-' : ''}bridge-${`${d.e.level[d.i]}`.replace('-', 'm')}`, at: at(d.x, d.y), way: [+d.ux.toFixed(4), +d.uy.toFixed(4)], half: [d.far, d.wide] });
  // (open where another road or another bridge comes in from the side)
  const on = (u, v) => [d.x + d.ux * u - d.uy * v, d.y + d.uy * u + d.ux * v], most = d.far + 1.5;
  const shut = (p) => decks.some((o) => o !== d && !o.twin && byBridge(o, ...p, o.far + 2, o.wide)) || edges.some((e) => e !== d.e && e.pts.some((q) => dist(p, q) < 4.4 && !byBridge(d, ...q, most, 1.5)));
  for (const v of [-RAIL, RAIL]) {
    let from = null, part = 0;
    for (let u = -most; u <= most + 0.51; u += 0.5) {
      const open = u > most || shut(on(u, v));
      if (!open) { from ??= u; continue; }
      if (from !== null && u - 0.5 - from >= 3) objects.push({ id: `bridge-${n}-${v < 0 ? 'a' : 'b'}${part++ || ''}`, kind: 'fence', ...(d.stone ? { name: "a bridge's wall", style: 'field', h: 0.8 } : { name: "a bridge's rail", style: 'rail' }), pts: [from, u - 0.5].map((q) => at(...on(q, v))) });
      from = null;
    }
  }
});
// where the party gets up again: on either side of every stop, whichever they fell nearer to
for (const s of spots) {
  const on = s.e.pts, off = Math.round((s.r + 26) / 2), a = clamp(s.i - off, 3, on.length - 4), b = s.i + off;
  if (s.id === 'lake') { // (on the dry road over its floor, near enough to the square)
    for (const [id, a, b] of [['lake', -38, 48], ['lakeyard', 90, 46], ['lakeknoll', 62, 16], ['lakestreet', -44, 4], ['lakepike', -64, -28], ['calm-liv', -72, -46], ['calm-liv-home', -40, 6], ['calm-reidar', -4, 34]]) { mark(`before-${id}`, s.x + a, s.y); mark(`behind-${id}`, s.x + b, s.y); }
    continue;
  }
  mark(`before-${s.id}`, ...on[a]);
  if (s.id === 'fort') { mark('behind-fort', s.x - 11, s.y + 14); continue; } // (before its gate, not behind it: that is shut while the fight is on)
  if (hubs.includes(s)) { const other = ends(s.node).find((e) => e !== s.e); if (other) mark(`behind-${s.id}`, ...other.pts[other.a === s.node ? Math.min(off, other.pts.length - 1) : Math.max(0, other.pts.length - 1 - off)]); } else mark(`behind-${s.id}`, ...on[clamp(b, 3, on.length - 4)]);
}
// `way-<n>`: points 34 u apart along every road, by how far they are from the start; the woodcutters' help and the ambush's wait at some by their numbers
{
  const pts = edges.filter((e) => !e.track && !e.in).flatMap((e) => e.pts.map((p, i) => ({ p, e, i, far: e.a.far + i * 2 })).filter((q) => q.i % 17 === 8 && (!e.out || q.i * 2 < OUT.walked) && !spots.some((s) => dist([s.x, s.y], q.p) < 5))).sort((a, b) => a.far - b.far);
  // (`d` u up the road from stop s, or down it where it soon ends that way. The point that was there takes the old place, but never one just given: two of them can be nearer each other than two points are.)
  const given = new Set(), give = (s, by) => by.forEach(([num, d]) => {
    if (!s || !pts[num]) return;
    const end = s.e.pts.length - 3, up = clamp(s.i + Math.round(d / 2), 2, end), i = (up - s.i) * 4 < d ? clamp(s.i - Math.round(d / 2), 2, end) : up;
    const to = pts.findIndex((q, n) => !given.has(n) && q.e === s.e && Math.abs(q.i - i) <= 9), p = { p: s.e.pts[i], e: s.e, i, far: pts[num].far };
    if (to >= 0 && to !== num) pts[to] = pts[num];
    pts[num] = p; given.add(num);
  });
  give(spot.cutters, [[6, 44], [7, 60]]); give(spot.ambush, [[12, 46], [13, 60], [14, 76]]);
  pts.forEach((q, k) => mark(`way-${k}`, ...q.p));
}

// (and every road and track as a line of its own, as far as it can be walked, for the map, the deer and whoever goes home: `road-<r>-<n>`, `lane-<r>-<n>`)
for (const [what, of] of [['road', edges.filter((e) => !e.track)], ['lane', edges.filter((e) => e.track)]]) of.forEach((e, r) => { const last = e.out ? OUT.walked / 2 - 2 : e.pts.length - 1, n = Math.max(1, Math.round(last / 8)); for (let q = 0; q <= n; q++) mark(`${what}-${r}-${q}`, ...e.pts[Math.round((q / n) * last)]); });

const worn = [], trodden = (pts, w, what = 'trodden ground') => worn.push([pts, w, what]);
// ---- off the roads: a clearing's worth of something to find in every part of the open country
const glades = [];
/** A footpath's: u it needs to either side, u kept free there of what is laid later, the longest one anybody treads (u), and the dearest walk by which a clearing counts as one the party can get to at all. */
const FOOT = { room: 1, verge: 1.5, most: 80, reach: 220 };
for (const { x, y } of clearings) {
  const k = id(...cell(x, y));
  if (glades.length === GLADE.most || !even(x, y, GLADE.r, false, 1.1) || !clear(x, y, GLADE.r)) continue;
  const e = edges[roadE[k]], on = roadD[k] < 1e8 ? e.pts[roadI[k]] : null, d = on ? dist(on, [x, y]) : 0;
  glades.push({ id: 'glade', r: GLADE.r, level: level[k], x, y, on: on ?? [x, y + 20], nx: on ? (x - on[0]) / d : 0, ny: on ? (y - on[1]) / d : -1 });
}
// (the way there that whoever found it first has trodden: from the nearest road one can walk from, round whatever stands between. Nothing grows or is set on it later. One too far from any road has none, and one nobody can get to isn't a clearing.)
// (it leaves the ways that go on: not where the party came in, nor the last of a road that leaves the land, which would seem to turn into it)
const trod = grid();
for (const e of edges) trod.push(...(e.out ? e.pts.slice(0, OUT.off / 2 - 6) : e.a === start ? e.pts.slice(12) : e.pts));
for (const g of [...glades]) {
  const on = (x, y) => id(...cell(x, y)), sway = Terrain.mulberry(Terrain.hashSeed(`${seed}/path/${Math.round(g.x)}/${Math.round(g.y)}`)), a = sway() * 7, b = sway() * 7;
  const open = (x, y) => { const k = on(x, y); return inner(k) && walk[k] && !'WDM'.includes(kind[k]) && !inSpot(x, y, 2) && !glades.some((o) => o !== g && dist([o.x, o.y], [x, y]) < o.r + 3) && (dist([g.x, g.y], [x, y]) < g.r || clear(x, y, FOOT.room)); };
  const way = cheapest({ from: [g.x, g.y], most: FOOT.reach, done: (x, y) => nearest(trod, x, y) < 2, enter: (p, q) => (joined(on(...p), on(...q)) ? 0 : Infinity), cost: (x, y) => (open(x, y) ? 1.3 + 0.3 * Math.sin(x * 0.23 + a) + 0.3 * Math.sin(y * 0.19 + b) + (sided[on(x, y)] ? 1 : 0) : Infinity) });
  if (!way) { glades.splice(glades.indexOf(g), 1); continue; }
  g.path = length(way) < FOOT.most ? smooth(way.reverse(), 2).filter((p) => dist(p, [g.x, g.y]) > g.r - 1) : [];
  for (const [x, y] of g.path) if (dist([g.x, g.y], [x, y]) > g.r + FOOT.verge) taken.push([x, y, FOOT.verge]);
}
glades.sort((a, b) => dist([a.x, a.y], at2(start)) - dist([b.x, b.y], at2(start)));
// (whose way of building the villages have: dealt from the ones that suit this land)
const builders = dressed?.builders ?? ['road-village', 'old-wood'][Math.floor(Terrain.mulberry(Terrain.hashSeed(`${seed}/builders`))() * 2)];
const say = lay({ builders, halfOf, glades, sells: Math.min(1, glades.length - 1), dice: Terrain.mulberry(Terrain.hashSeed(`${seed}/glades`)), spots, spot, hubs, roadOf: (s) => s.e.pts, dir, roadNear, trackNear, put, mark, ring, beside, facing, clear, even, at, objects, trodden, floor: (x, y) => +(level[id(...cell(x, y))] * STEP).toFixed(2), wide: {
  trouble: trouble.name, from: trouble.cause, dice: (what) => Terrain.mulberry(Terrain.hashSeed(`${seed}/${what}`)),
  arms: (hub) => ends(hub.node).map((e) => { const pts = e.a === hub.node ? e.pts : [...e.pts].reverse(), far = pts.findIndex((p) => dist(p, [hub.x, hub.y]) > hub.r + 6); return far < 0 ? pts : pts.slice(0, far); }),
  free: (x, y, r) => clear(x, y, r) && even(x, y, 1) && !(tarn && dist([tarn.x, tarn.y], [x, y]) < TARN + 6) && roadNear(x, y) > r + 3.4 && trackNear(x, y) > r + 1.4,
  wet: (x, y) => 'WD'.includes(kindAt(x, y)), shut: (x, y, r) => taken.push([x, y, r]),
} });

const { old: oldTrees, find: woodFind } = !wood ? { old: 0 } : layOldWood({
  a: wood.a, b: wood.b, road: wood.e.pts, dir: (i) => dir(i, wood.e.pts), rnd: Terrain.mulberry(Terrain.hashSeed(`${seed}/old wood`)), even, clear,
  gladeD: (x, y) => Math.min(1e9, ...glades.map((g) => dist([g.x, g.y], [x, y]) - g.r)), shut: (x, y, r) => taken.push([x, y, r]),
  path: ([on, x, y]) => trodden([0, 0.25, 0.5, 0.75, 0.9].map((q) => [on[0] + (x - on[0]) * q + Math.sin(q * 9) * 0.9, on[1] + (y - on[1]) * q]), 1.6, 'a path into the old wood'),
  put: (what, x, y, r, more) => !inSpot(x, y, r + 2) && !glades.some((g) => dist([g.x, g.y], [x, y]) < g.r + r) && put(what, x, y, r, more),
  behind: (what, x, y, r, turn) => { const k = id(...cell(x, y)); if (!inner(k) || !'TF'.includes(kind[k]) || veils(k, CAMERA) || !clear(x, y, r) || roadNear(x, y) < 12) return false; for (const q of [-2, -1, 1, 2]) if (level[k + q] !== level[k] || level[k + q * (W + 1)] !== level[k]) return false; taken.push([x, y, r]); objects.push({ id: `tree-old-${n++}`, kind: 'setpiece', piece: what, at: at(x, y), turn }); return true; },
  loose: (what, x, y, bearing) => objects.push({ id: `${what.split('.')[1]}-${n++}`, kind: 'loose', piece: what, at: at(x, y), h: +(level[id(...cell(x, y))] * STEP).toFixed(2), bearing }),
});
/** Is this in the old wood, where only its own things stand? */
const amongOld = (x, y) => { if (!wood) return false; for (let i = wood.a; i <= wood.b; i += 2) if (dist(wood.e.pts[i], [x, y]) < 30) return true; return false; };

// the people whose story this land tells (sim land-tales.ts): who waits by the road near the start, who is tied up where it ends, and where they are together after that; or whoever keeps a gate there, and who leaves by it
if (TOLD.has(trouble.name)) {
  mark(`tale-${trouble.name}`, cause.x, cause.y);
  if (furrow && !furrowCamp(cause, { put, ring, mark }, [cause.track[0], cause.track.at(-1)].sort((a, b) => Math.min(...furrow.line.map((q) => dist(a, q))) - Math.min(...furrow.line.map((q) => dist(b, q))))[0])) throw new Error('no place for the list of who has the bell');
  if (trouble.name === 'chief' && !used.has(trouble.must)) throw new Error('no place for Pots');
  if (trouble.name === 'class') for (const q of ['waterclass', 'overlook']) if (!used.has(q)) throw new Error(`no place for ${q}`);
  if (trouble.name === 'taking' && !put('dress.name-book', cause.x - 2.7, cause.y - 3.9, 0.8, { keep: -1, level: 1, turn: 'S', live: true, name: 'the book of names' })) throw new Error('no place for his book');
  /** Where the party gets up again on either side of such a place (as `before-` and `behind-` above). */
  const sides = (stop, pts, i) => { mark(`before-${stop}`, ...pts[clamp(i - 13, 3, pts.length - 4)]); mark(`behind-${stop}`, ...pts[clamp(i + 13, 3, pts.length - 4)]); };
  if (furrow) furrowYard(furrow).forEach((q) => taken.push(q)); // (nothing else is strewn over the ground the ox is fought for on)
  if (furrow) console.log(tellFurrow({ plan: furrow, mark, put, clear, even, dir, sides, hubs, roadsOf: (h) => ends(h.node).filter((e) => !e.track), wet: (x, y) => 'WD'.includes(kindAt(x, y)), open: (x, y) => !!walk[id(...cell(x, y))], inSpot: (x, y, more, but) => spots.some((s) => s !== but && dist([s.x, s.y], [x, y]) < s.r + more) }));
  const first = edges.find((e) => e.a === start), near = edges.filter((e) => !e.track && !e.out).flatMap((e) => e.pts.map((p, i) => ({ e, i, p, far: e.a.far + i * 2 }))).filter((q) => q.i > 4 && q.i < q.e.pts.length - 4 && q.far > TALE.from && q.far < TALE.to && !inSpot(...q.p, 14) && !amongOld(...q.p));
  const order = near.sort((a, b) => (a.e !== first) - (b.e !== first) || Math.abs(a.far - TALE.best) - Math.abs(b.far - TALE.best));
  // (the cart stands up the screen from the road, where it shows, and its owner between the two)
  /** Of the two ways along the road at `off`, the one on which what is said over somebody at p hides q least: the further apart on the screen, the better. */
  const apart = (off, p, q) => [1, -1].sort((a, b) => Math.abs(off(p[0], b * p[1])[0] - off(q[0], b * q[1])[0]) - Math.abs(off(p[0], a * p[1])[0] - off(q[0], a * q[1])[0]))[0];
  /** From point i of road e: u to the side that is up the screen, and u along the road. */
  const from = (e, i) => { const p = e.pts[i], [ux, uy] = dir(i, e.pts), up = ux > 0 ? 1 : -1; return { ux, uy, off: (o, d = 0) => [p[0] + uy * up * o + ux * d, p[1] - ux * up * o + uy * d] }; };
  if (trouble.name === 'taking' && !order.some(({ e, i, p }) => {
    const { ux, uy, off } = from(e, i);
    if (Math.abs(ux) < 0.6 || !clear(...off(5, -1.8), 1) || !put('dress.flour-cart', ...off(6.8, 3.7), 2.2, { keep: 1.6, level: 3, turn: 'N', name: "the miller's cart" })) return false; // (the sack that burst lies on this side of it)
    // (worn where it was dragged off the road and where it stands: wild plants keep 1.4 u from worn ground, so none hides the flour spilled on the grass before it)
    trodden([off(1.4, 1.6), off(3.2, 2.4), off(4, 4.6)], 1.2, 'where the cart was dragged off the road'); trodden([off(7.4, 2.6), off(7.4, 4.8)], 1.6, 'under the cart');
    // (and to one side of it, so that what is said doesn't hide it)
    mark('hanna', ...p); mark('hanna-0', ...off(5, -1.8), 0.8); sides('calm-cart', e.pts, i); return true;
  })) throw new Error('no place by the road for whoever waits there');
  if (trouble.name === 'bell') console.log(tellBell({
    spot, hubs, start, edges, objects, xy: (id) => { const o = objects.find((q) => q.id === id); return [x0 + o.at[0] * G, y0 + o.at[1] * G]; }, mark, put, clear, even, sides, near, order, trodden, dir, roadNear, taken: (q) => taken.push(q),
    walkable: (x, y) => { const k = id(...cell(x, y)); return !!walk[k] && !'WDM'.includes(kind[k]); }, joined, inSpot: (x, y, more, but) => spots.some((s) => s !== but && dist([s.x, s.y], [x, y]) < s.r + more),
  }));
  if (trouble.name === 'oath') console.log(tellOath({
    spot, hubs, start, edges, mark, put, clear, even, sides, near, order, trodden, dir, beside, roadNear, taken: (q) => taken.push(q),
    walkable: (x, y) => { const k = id(...cell(x, y)); return !!walk[k] && !'WDM'.includes(kind[k]); }, joined: (p, q) => (joined(id(...cell(...p)), id(...cell(...q))) ? 0 : Infinity),
    inSpot: (x, y, more, but) => spots.some((s) => s !== but && dist([s.x, s.y], [x, y]) < s.r + more),
  }));
  // (Signe has put her ladder down, with its barrel of oil: it stands behind her, up the screen from the road)
  if (trouble.name === 'lamps' && !order.some(({ e, i, p }) => {
    const { ux, off } = from(e, i);
    if (Math.abs(ux) < 0.6 || !clear(...off(4.6, -1.6), 1) || !put('dress.lamplighter-ladder', ...off(6.6, 1.6), 1.5, { keep: 1.4, level: 2, turn: 'S', name: "Signe's ladder" })) return false;
    mark('signe', ...p); mark('signe-0', ...off(4.6, -1.6), 0.8); trodden([off(5, -1.4), off(5.6, 1.4)], 1.4, 'where the ladder was put down'); sides('calm-signe', e.pts, i); return true;
  })) throw new Error('no place by the road for whoever waits there');
  // (those in the town by day, and once it is over: where the town's own stand at night)
  if (trouble.name === 'lamps') { for (const id of ['halvard', 'signe-home']) mark(id, cause.x, cause.y); for (const id of ['calm-town', 'calm-inn', 'calm-lit']) sides(id, cause.e.pts, cause.i); }
  // (Tormod has been robbed of the post and his boots: he waits on a bench, a coat's length off the road)
  if (trouble.name === 'war') {
    if (!order.some(({ e, i, p }) => {
      const { ux, off } = from(e, i);
      if (Math.abs(ux) < 0.6 || !clear(...off(4.4, -1.4), 1) || !put('dress.bench', ...off(6, -1.4), 1.2, { keep: 1.4, level: 1.6, turn: 'S', name: "Tormod's bench" })) return false;
      put('dress.baskets', ...off(6.4, 1.4), 0.9, { keep: 1.4, level: 1.2 });
      mark('tormod', ...p); mark('tormod-0', ...off(4.4, -1.4), 0.8); trodden([off(1.4, -1), off(4.8, -1.2)], 1.2, 'where he has walked to and fro in his socks'); sides('calm-tormod', e.pts, i); return true;
    })) throw new Error('no place by the road for whoever waits there');
    for (const id of ['calm-eskil', 'calm-tormod-there']) { mark(`before-${id}`, cause.x, cause.y + 34); mark(`behind-${id}`, cause.x, cause.y + 34); }
    // (the captain's aunt, in the quiet village if there is one)
    const home = hubs.find((h) => h.id === 'calm'), seat = home && home.e.pts.map((q, i) => ({ q, i })).filter(({ i }) => i > 2 && i < home.e.pts.length - 3).sort((a, b) => dist(a.q, [home.x, home.y]) - dist(b.q, [home.x, home.y])).slice(4, 26).flatMap(({ i }) => [4.8, -4.8, 5.8, -5.8].map((o) => ({ i, at: from(home.e, i).off(o) }))).find(({ at: q }) => clear(...q, 1.4) && even(...q, 1.4) && roadNear(...q) > 4);
    if (seat) { mark('borghild', ...seat.at); mark('borghild-0', ...seat.at, 0.8); sides('calm-borghild', home.e.pts, seat.i); }
  }
  // (Solfrid's wagon has been emptied, all but one kettle's receipt: she sits by it.)
  if (trouble.name === 'class') {
    if (!order.some(({ e, i, p }) => {
      const { ux, off } = from(e, i);
      if (Math.abs(ux) < 0.6 || !clear(...off(4.2, -2), 1) || !put('dress.cart', ...off(6.4, 2), 1.8, { keep: 1.4, level: 2, turn: 'S', name: "Solfrid's wagon, empty" })) return false;
      put('dress.baskets', ...off(6, -3.6), 0.9, { keep: 1.4, level: 1.2 });
      mark('solfrid', ...p); mark('solfrid-0', ...off(4.2, -2), 0.8); trodden([off(1.4, -1.6), off(4.6, -1.8), off(5.4, 1.4)], 1.2, 'where the wagon was emptied'); sides('calm-solfrid', e.pts, i); return true;
    })) throw new Error('no place by the road for whoever waits there');
    for (const id of ['calm-poles', 'calm-gaute', 'calm-vidar']) sides(id, cause.e.pts, cause.i + (id === 'calm-poles' ? 20 : 0));
  }
  // (Arvid has laid the table for two before his house, and has stood by the road since Sunday. He and Ragna sit at it once it is over)
  if (trouble.name === 'cult') {
    if (!used.has('haulers')) throw new Error('no place for the wagon that takes the stones away');
    // (on the way to the pit, before anybody who fights on it)
    const soon = Math.min(...spots.filter((s) => toPit.includes(s.e) && !s.id.startsWith('calm')).map((s) => s.far - s.r - 16));
    const [wide, deep] = halfOf('croft'), YARD = 10.4;
    if (!order.some(({ e, i, p }) => {
      const { ux, off } = from(e, i);
      if (!toPit.includes(e) || e.a.far + i * 2 > soon || Math.abs(ux) < 0.6 || !clear(...off(4.2, -3.6), 1) || !clear(...off(5.6, 1), 3) || !even(...off(YARD / 2 + 1), YARD / 2 + 1, false, 0.2)) return false;
      const n = off(1), face = [p[0] - n[0], p[1] - n[1]], turn = (Math.round(Math.atan2(face[0], -face[1]) * 180 / Math.PI) + 360) % 360;
      if (!put('house.croft', ...off(YARD + deep, -1), Math.max(wide, deep), { turn, look: builders, name: "Arvid and Ragna's house" })) return false;
      if (!put('dress.feast-table', ...off(6.2, 1.4), 1.9, { keep: 0.4, level: 2, turn: 'S', name: 'a table laid for two' })) throw new Error('no room for the table');
      mark('arvid', ...p); mark('arvid-table', ...off(6.2, 1.4)); mark('calm-arvid-0', ...off(4.2, -3.6), 0.8); mark('calm-supper-0', ...off(3.4, 0.2), 0.7); mark('calm-supper-1', ...off(3.4, 2.8), 0.7);
      trodden([off(1.4, -2.4), off(4.6, -3), off(YARD - 0.4, -1)], 2.2, "the way to Arvid's door");
      put('dress.baskets', ...off(YARD + 0.4, wide + 0.6), 0.9, { keep: 1.4, level: 1.2 });
      for (const s of ['calm-arvid', 'calm-supper']) sides(s, e.pts, i); return true;
    })) throw new Error("no place by the road for Arvid's house");
    // (what used to be a pond by the way to the pit, its boat on the bottom; and the rise where they wait for the sun afterwards: the highest there is near the pit, in sight of its track)
    const way = cause.e.pts.map((p, i) => ({ p, i, d: Math.hypot(p[0] - cause.x, p[1] - cause.y) })).filter((q) => q.i > 8 && q.i < cause.e.pts.length - 8 && q.d > cause.r + 12), spare = (q, r) => !inSpot(...q, r + 1) && !glades.some((g) => dist([g.x, g.y], q) < g.r + r);
    const beds = way.flatMap(({ i, d }) => [9, -9, 11].map((o) => ({ i, d, q: from(cause.e, i).off(o) }))).sort((a, b) => a.d - b.d), bed = beds.find(({ q }) => spare(q, 6) && clear(...q, 5.4) && even(...q, 6, false, 0.3) && roadNear(...q) > 8);
    if (!bed) throw new Error('no place for the pond');
    mark('pond', ...bed.q); trodden([[bed.q[0] - 2.4, bed.q[1]], [bed.q[0] + 2.4, bed.q[1]]], 9, 'the bottom of a pond that dried out');
    put('dress.old-boat', ...bed.q, 2.4, { keep: -1, level: 2.4, turn: 24, name: 'a boat on the bottom' }); taken.push([...bed.q, 6]);
    const height = (q) => lie[id(...cell(...q))], rise = way.flatMap(({ i, d }) => [12, 15, 18, -12, -15].map((o) => ({ i, d, q: from(cause.e, i).off(o) }))).filter(({ q }) => spare(q, 5) && clear(...q, 4.4) && even(...q, 4, false, 0.5) && roadNear(...q) > 12).sort((a, b) => height(b.q) - height(a.q) || a.d - b.d)[0];
    if (!rise) throw new Error('no rise to see the sun from');
    mark('hill', ...rise.q); [[0.6, -3.2], [-0.4, -0.8], [0.5, 1.5], [-0.7, 3.8]].forEach(([a, b], k) => mark(`calm-hill-${k}`, rise.q[0] + a, rise.q[1] + b, 0.8)); taken.push([...rise.q, 4.4]);
    sides('calm-hill', cause.e.pts, rise.i); sides('calm-ragna', cause.e.pts, midOf(cause.e));
    // (their banners at every crossing on the way from the start to the pit, on the road that goes there)
    for (const e of toPit) if (![6, 5, 7, 8, 9, 11, 13].some((i) => [5, -5, 6.2, -6.2].some((o) => i < e.pts.length && put('dress.sun-banner', ...from(e, i).off(o), 1, { keep: 1.4, level: 1.2, turn: 'S' })))) throw new Error("no room for the banners on the way to the pit");
  }
  // (Morten's gate stands open, its bar laid along the verge, so that nobody has to stop for it: he and his two goblins are to one side of the post that is up the screen, which would hide them from behind. Sissel comes out by it, a little further on. Nobody is so near the start that they'd be there only once the party had gone by, nor so near a fight that it comes to them, where the land has room)
  const begins = first?.pts[0] ?? near[0]?.p, late = (q) => dist(q, begins) > 40;
  /** Where Sissel stands, and her cart: u from the road, and along it. */
  const HERS = [4.6, -2.2], CART = [5.2, 2.2];
  let gateAt, herAt;
  if (trouble.name === 'chief' && ![12, 6, 0].some((wide) => order.some(({ e, i, p }) => {
    if (inSpot(...p, 14 + wide)) return false;
    const { ux, uy, off } = from(e, i), on = (k) => k > 4 && k < e.pts.length - 4 && !inSpot(...e.pts[k], 10 + wide) && !amongOld(...e.pts[k]) && late(e.pts[k]) && Math.abs(dir(k, e.pts)[0]) > 0.6;
    const posts = [off(3.7), off(-3.7)], aside = apart(off, [4.4, 2.4], [3.7, 0]);
    const his = [off(4.4, aside * 2.4), off(6.2, aside * 3.6), off(4.4, aside * 6.2)], bar = [-4.4, 0, 4.4].map((d) => off(-5.4, d + aside * 5.4));
    if (Math.abs(ux) < 0.6 || !late(p) || his.some((q) => !clear(...q, 0.8)) || [...posts, ...bar].some((q) => !clear(...q, 0.6)) || bar.some((q) => !even(...q, 1.4, false, 0.2)) || !even(...off(5.2, aside * 3.4), 4, false, 0.2) || !even(...p, 4, false, 0.2)) return false;
    const ks = Array.from({ length: TALE.next[1] - TALE.next[0] }, (_, q) => TALE.next[0] + q), way = e.a === start || e.a.far <= e.b.far ? 1 : -1;
    const k = [way, -way].flatMap((s) => ks.map((q) => i + s * q)).find((q) => { if (!on(q)) return false; const o = from(e, q).off, s = apart(o, HERS, CART); return clear(...o(HERS[0], s * HERS[1]), 0.8) && clear(...o(CART[0], s * CART[1]), 1.3) && even(...o(5, 0), 3.4, false, 0.2); });
    if (k === undefined) return false;
    const her = from(e, k), s = apart(her.off, HERS, CART), cart = her.off(CART[0], s * CART[1]), bearing = Math.round((Math.atan2(uy, ux) * 180) / Math.PI);
    gateAt = p; mark('morten', ...p); his.forEach((q, n) => mark(`morten-${n}`, ...q, 0.8));
    for (const q of posts) put('dress.gate-post', ...q, 0.6, { keep: 0, level: 1.2 });
    put('dress.toll-bar', ...bar[1], 1, { keep: 0, level: 1.2, turn: (bearing + 360) % 360 });
    put('dress.camp-stool', ...off(6.6, aside * 1.4), 0.6, { keep: 1, level: 1.2 }); put('dress.barrel', ...off(6.8, aside * -2), 0.7, { keep: 1, level: 1.2 });
    herAt = e.pts[k]; mark('sissel', ...herAt); mark('sissel-0', ...her.off(HERS[0], s * HERS[1]), 0.8); put('dress.handcart', ...cart, 1.3, { keep: 1, level: 1.2, turn: (bearing + 380) % 360 });
    // (what she has left to take)
    const bed = +(level[id(...cell(...cart))] * STEP + 0.72).toFixed(2);
    for (const [what, q, turn] of [['bedroll', her.off(CART[0] + 0.2, s * CART[1] - 0.1), 40], ['cooking-pot', her.off(CART[0] - 0.4, s * CART[1] + 0.4), 0]]) objects.push({ id: `sissels-${what}`, kind: 'loose', piece: `dress.${what}`, at: at(...q), h: bed, bearing: bearing + turn });
    put('dress.baskets', ...her.off(5.8, s * -4.4), 0.9, { keep: 1, level: 1.2 });
    for (const s of ['calm-gate', 'calm-gate-left']) sides(s, e.pts, i); sides('calm-leaving', e.pts, k); return true;
  }))) throw new Error('no place by the road for the gate');
  // (Marta's barn, up the screen from a road with its doors to it and a yard between, where the gang comes for silver that isn't there: not at Morten's gate or Sissel's cart, and room for a fight of its own)
  if (trouble.name === 'chief') {
    const [wide, deep] = halfOf('barn'), out = (q) => dist(q, gateAt);
    const by = edges.filter((e) => !e.track && !e.out).flatMap((e) => e.pts.map((p, i) => ({ e, i, p }))).filter((q) => q.i > 4 && q.i < q.e.pts.length - 4 && out(q.p) > 40 && dist(q.p, herAt) > 40 && out(q.p) < 320 && late(q.p) && !amongOld(...q.p)).sort((a, b) => Math.abs(out(a.p) - 90) - Math.abs(out(b.p) - 90));
    if (![[14, 22, 8], [6, 12, 8], [2, 4, 6.4], [0, 0, 5.6]].some(([room, apart, yard]) => by.some(({ e, i, p }) => {
      const { ux, off } = from(e, i);
      if (Math.abs(ux) < (room > 2 ? 0.7 : 0.5) || inSpot(...p, 12 + room) || hubs.some((h) => dist(p, [h.x, h.y]) < h.r + apart)) return false;
      if (!even(...off(yard / 2 + 1), yard / 2 + 1, false, 0.2) || !clear(...off(3.6, -3.4), 0.8) || !clear(...off(5, 0), 2.6)) return false;
      const n = off(1), face = [p[0] - n[0], p[1] - n[1]], turn = (Math.round(Math.atan2(face[0], -face[1]) * 180 / Math.PI) + 360) % 360;
      if (!put('house.barn', ...off(yard + deep), Math.max(wide, deep), { turn, look: builders, name: "Marta's barn" })) return false;
      mark('silver', ...p); mark('silver-0', ...off(3.6, -3.4), 0.8); mark('silver-door', ...off(yard - 0.6), 1);
      trodden([off(1), off(yard / 2, 0.3), off(yard - 0.4)], 2.8, "the way into Marta's barn");
      put('dress.hay-rick', ...off(yard + 2.4, wide + 2.6), 1.8, { keep: 1, level: 2 }); put('dress.handcart', ...off(yard + 0.6, -wide - 2), 1.3, { keep: 1, level: 1.2, turn: (turn + 70) % 360 });
      sides('calm-barn', e.pts, i); return true;
    }))) throw new Error('no place by the road for the barn');
  }
  // (the hay that Pots sets alight, beside where they fill the pots, and the barn it burns towards: seen from the road, with bare stubble between)
  if (trouble.name === 'chief') {
    const [wide, deep] = halfOf('barn'), GAP = 8, s = spots.find((q) => q.id === 'potmakers'), round = [...Array(24).keys()].map((n) => (n / 24) * 2 * Math.PI);
    if (s && ![[2, 3], [1, 2], [0.3, 1]].some(([room, back]) => [13, 15, 17, 11, 19].some((d) => round.some((a) => {
      const q = [s.x + Math.cos(a) * d, s.y + Math.sin(a) * d];
      if (!clear(...q, 2 + room) || roadNear(...q) < 3.4 || roadNear(...q) > 10 || !even(...q, 2.6, false, 0.2)) return false;
      return round.some((b) => {
        // (up the screen from the hay, or beside it: it would hide the fight otherwise)
        const [ux, uy] = [Math.cos(b), Math.sin(b)], on = (far, side = 0) => [q[0] + ux * far - uy * side, q[1] + uy * far + ux * side], house = on(GAP + deep);
        if (uy > 0.1 || dist(house, [s.x, s.y]) < d + 1 || roadNear(...house) < Math.max(wide, deep) + 2 + back || [3.4, 4.8, 6.2, 7.4].some((f) => !clear(...on(f), 1)) || !even(...on(GAP / 2 + 1), 3, false, 0.2)) return false;
        const turn = (Math.round(Math.atan2(-ux, uy) * 180 / Math.PI) + 360) % 360;
        if (!put('house.barn', ...house, Math.max(wide, deep), { turn, look: builders, name: "the barn by Pots's fire" })) return false;
        put('dress.hay-rick', ...q, 1.8, { keep: 0, level: 2, live: true, name: 'the hay (view3d/rick.ts burns it)' });
        mark('rick', ...q); mark('rick-barn', ...on(GAP - 0.5)); trodden([on(2), on(GAP - 0.6)], 2.6, 'stubble'); return true;
      });
    })))) throw new Error('no place for the hay and its barn');
  }
  // (one or two of them have got hold of a goat: beside a quiet stretch of road, away from every fight)
  if (trouble.name === 'chief') {
    const dice = Terrain.mulberry(Terrain.hashSeed(`${seed}/goats`)), met = [];
    for (let q = 0; q < 400 && met.length < 2; q++) {
      const e = edges[Math.floor(dice() * edges.length)], i = 6 + Math.floor(dice() * (e.pts.length - 12)), p = e.pts[i];
      if (e.track || e.out || !p || !late(p) || inSpot(...p, 14) || dist(p, gateAt) < 40 || met.some((o) => dist(o, p) < 120)) continue;
      if (put('dress.goat-ridden', ...from(e, i).off(dice() < 0.7 ? 5 : -5), 1, { keep: 0, level: 2, turn: Math.floor(dice() * 360) })) met.push(p);
    }
  }
  // (outside the ring, by its doorway: seen from inside it, and out of the fight)
  if (trouble.name === 'taking') [[-0.21, 17.6], [-0.3, 16.9], [-0.27, 18.9], [-0.37, 18.3]].forEach(([a, d], q) => mark(`barrow-tied-${q}`, ...ring(cause, (cause.door ?? -Math.PI / 2) - a, d), 0.7));
  if (!furrow && !['lamps', 'war', 'class', 'cult', 'lake', 'oath', 'bell'].includes(trouble.name)) {
    const home = hubs.find((h) => h.id === 'calm') ?? hubs[0], pts = home.e.pts;
    const seat = [...pts.keys()].filter((i) => i > 2 && i < pts.length - 3).sort((a, b) => dist(pts[a], [home.x, home.y]) - dist(pts[b], [home.x, home.y])).slice(0, 24).flatMap((i) => [4.6, -4.6, 5.6, -5.6].map((o) => { const [ux, uy] = dir(i, pts); return [pts[i][0] - uy * o, pts[i][1] + ux * o]; })).find((q) => clear(...q, 2) && even(...q, 2) && roadNear(...q) > 4);
    if (!seat) throw new Error('no place in the village for the two to stand');
    // (the game takes two spots within 1.6 u for one)
    const two = { taking: ['hanna-home', 'calm-home'], chief: ['sissel-home', 'calm-back'] }[trouble.name];
    mark(two[0], ...seat); mark(`${two[0]}-0`, seat[0] - 1, seat[1], 0.8); mark(`${two[0]}-1`, seat[0] + 1, seat[1], 0.8);
    sides(two[1], pts, pts.reduce((best, q, i) => (dist(q, seat) < dist(pts[best], seat) ? i : best), 0));
  }
}
layRoadside({
  roads: edges.filter((e) => !e.track && !e.out).map((e) => e.pts), out: edges.filter((e) => e.out).map((e) => e.pts), villages: hubs, watched: decks.filter((d) => !d.twin && !d.e.track && !d.e.out).sort((a, b) => b.far - a.far),
  forks: nodes.filter((o) => !village.has(o.place) && ends(o).filter((e) => !e.track).length > 2).map(at2), free: (x, y, r) => !inSpot(x, y, r + 2) && !amongOld(x, y), dir, put, trodden,
});
// what the trouble leaves lying by the roads: often close to where it comes from, less and less further off, and never where it doesn't reach
{
  const dice = Terrain.mulberry(Terrain.hashSeed(`${seed}/signs`)), signs = SIGNS[trouble.people].filter(([piece]) => trouble.name !== 'cult' || piece !== 'dress.sun-banner');
  let last = -1, laid = 0;
  for (const e of edges) if (!e.out) for (let i = 10; i < e.pts.length - 8; i += 13) {
    const [x, y] = e.pts[i], much = 1 - share(x, y) / REACH;
    if (dice() > 0.7 * much || inSpot(x, y, 5) || amongOld(x, y)) continue;
    let k = Math.floor(dice() * signs.length); if (k === last) k = (k + 1) % signs.length;
    const [ux, uy] = dir(i, e.pts), side = (ux > 0 ? 1 : -1) * (dice() < 0.75 ? 1 : -1); // (oftener up the screen from the road, where it shows)
    const there = (off) => [x + uy * side * off, y - ux * side * off];
    // (a grave's dark floor is flat, so ground that leans at all would come up through it)
    if (signs[k][0] === 'dress.open-grave' && !even(...there(signs[k][2]), 3, false, 0.06)) k = (k + 1) % signs.length;
    const [piece, r, off] = signs[k], p = there(off);
    // (it lies on earth of its own: whoever dug or dropped it stood there, and no grass or snow covers it)
    if (put(piece, ...p, r, { keep: 1.6, turn: Math.floor(dice() * 360), level: 1.6 })) { trodden([[p[0] - ux * r * 0.6, p[1] - uy * r * 0.6], [p[0] + ux * r * 0.6, p[1] + uy * r * 0.6]], r * 1.7, 'where something was left'); last = k; laid++; }
  }
  console.log(`the trouble: ${trouble.name}, ${laid} signs of it, and ${odd ?? 'nothing odd'}${missing.length ? `; no room for ${missing.join(', ')}` : ''}`);
}
// (an open land has a few things by the road, up the screen from it)
if (dressed) for (const e of edges) if (!e.track) for (let i = 16; i < e.pts.length - 12; i += 9) { const [x, y] = [e.pts[i][0] + (rnd() - 0.5) * 8, e.pts[i][1] - 7.5 - rnd() * 6], piece = dressed.by(rnd()); if (piece && !inSpot(x, y, 3)) put(piece, x, y, 2.4, { keep: 4, level: 4 }); }
// the land's own trees on the open ground: alone and in clumps, with the ground before a fight kept clear for the camera
let trees = 0;
const hides = (x, y) => spots.some((s) => dist([s.x, s.y], [x, y]) < s.r + 5 || (y > s.y && y - s.y < s.r + VEIL + 6 && Math.abs(x - s.x) < s.r + 3)) || glades.some((g) => dist([g.x, g.y], [x, y]) < g.r + 1);
for (const t of L.trees) { const [x, y] = t; if (x < x0 + 8 || y < y0 + 8 || x > x0 + W * G - 8 || y > y0 + H * G - 8 || kindAt(x, y) !== 'G' || hides(x, y) || amongOld(x, y) || roadNear(x, y) < 8) continue; if (put(t[5] ? 'setpiece.tree-pine' : rnd() < 0.7 ? 'setpiece.tree-oak' : 'setpiece.tree-birch', x, y, 1.9, { keep: 4, level: 4 })) trees++; }
const HOMES = new Set(['town', ...hubs.map((s) => s.id)]);
strewFinds({ fight: (x, y) => spots.some((s) => !HOMES.has(s.id) && !village.has(s.id) && dist([s.x, s.y], [x, y]) < Math.min(s.r * 0.7, 14)), objects, seed, G, x0, y0, W, H, near: taken.near, take: taken.push, even, hides: (x, y) => hides(x, y) || amongOld(x, y), kindAt, wet: (x, y) => kindAt(x, y) === 'W', roadNear, trackNear, roads: edges.filter((e) => !e.track).map((e) => e.pts), halfOf, plan, land: dressed?.name });
for (const t of terraces.filter((q) => q.id.startsWith('t-wood'))) objects.push({ id: `trees-${t.id}`, kind: 'scatter', name: 'the wood', terrace: t.id, off: { by: 4.5, lines: edges.filter((e) => e.out).map((e) => e.pts.slice(OUT.walked / 2 - 8).filter((_, i) => i % 3 === 0).map((p) => at(...p))) }, pieces: ['setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-pine', 'setpiece.tree-birch'], spacing: 6, margin: 1.4, seed: 5 });
console.log(`${brush({ shut, deep: DEEP, stony: dressed?.name === 'pass', turned: Math.max(0, ...(dressed?.hem ?? []).map((q) => (Array.isArray(q) ? q[1] : 0))), loose: (k) => !!necked[k], walk, kind, level, joined, sided, W, G, X, Y, high: (k) => +(level[k] * STEP).toFixed(2), at, roadNear, wave, seed, bare: (x, y) => { const d = hole ? dist([hole.x, hole.y], [x, y]) : Infinity; return (hollow && dist([hollow.x, hollow.y], [x, y]) < 39) || (strong && dist([strong.x, strong.y], [x, y]) < 44) ? 'none' : d < 11 ? 'none' : d < 44 ? 'burnt' : ''; } }, objects)} pieces of brush where the open ground ends`);
{
  const line = (lid, pts, w, what) => objects.push({ id: lid, kind: 'wear', name: what, w, pts: pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1).map((p) => at(...p)) });
  edges.forEach((e, q) => { for (let i = 0, k = 0; i < Math.max(1, e.pts.length - 8); i += 60, k++) { const part = e.pts.slice(i, i + 68 < e.pts.length ? i + 62 : e.pts.length); if (e.track === 'fort' || e.track === 'mine') { [part.filter((p) => p[1] < e.mid[1] - 26), part.filter((p) => p[1] > e.mid[1] + 25)].forEach((run, r) => { if (run.length > 2) line(`track-${q}-${k}-${r}`, run, 1.9, 'the track'); }); continue; } // (on the fort's slope there is snow, and in it what the wagon has worn)
    if (e.track) { line(`track-${q}-${k}`, part, 1.9, 'the track'); continue; } 
    // (none on the old wood's paving)
    const cut = part.map((_, o) => inWood(e, i + o, -1)), runs = []; cut.forEach((c, o) => { if (c) return; if (!o || cut[o - 1]) runs.push([]); runs[runs.length - 1].push(part[o]); });
    runs.filter((run) => run.length > 5 || (runs.length === 1 && run.length > 2)).forEach((run, r) => { const rid = `${q}-${k}${r ? `-${r}` : ''}`; line(`road-${rid}`, run, dressed?.road ?? 7, 'the road'); objects.push({ id: `rut-${rid}`, kind: 'rut', name: "the road's ruts", w: 2.5, lawn: true, pts: run.filter((_, o) => o % 2 === 0).map((p) => at(...p)) }); });
  } });
  worn.forEach(([pts, w, what], k) => objects.push({ id: `worn-${k}`, kind: 'wear', name: what, w, pts: pts.map((p) => at(...p)) }));
}

if (dressed) objects.splice(0, objects.length, ...dressLand(dressed, objects, seed, ([i, j], r) => { const p = [x0 + i * G, y0 + j * G]; return even(...p, r, true) && roadNear(...p) > r + 2.5 && trackNear(...p) > r + 1; }));
// (its snow lies deepest round the crossing that stands highest, or the war's fort)
const top = nodes.reduce((a, b) => (level[id(...cell(b.x, b.y))] > level[id(...cell(a.x, a.y))] ? b : a));
/** The lie of the land for the compiler and the game (tools/kit/slopes.py, world/slopes.ts): hundredths of a metre at every corner, 16 bits each, and a bit for every corner under water. */
function slopes() {
  const h = Buffer.alloc(N * 2), water = Buffer.alloc(Math.ceil(N / 8));
  for (let k = 0; k < N; k++) { h.writeInt16LE(Math.round((wet[k] ? level[k] : lie[k]) * STEP * 100), k * 2); if (wet[k]) water[k >> 3] |= 1 << (k & 7); }
  return { step: STEP, steep: STEEP * STEP, h: h.toString('base64'), water: water.toString('base64') };
}
const scene = { schema: 1, name, G, ...(dressed ? { land: trouble.name === 'war' ? 'pass-fort' : dressed.name, ...(trouble.name === 'war' ? { landTop: at(cause.x, cause.y) } : dressed.gate ? { landTop: at(top.x, top.y) } : {}), } : {}), ...(hole ? { landMelt: at(hole.x, hole.y) } : {}), story: { name: trouble.name, cause: trouble.cause, beset: trouble.hub, odd, from: null, to: null }, notes: `Generated by tools/wilds/region-scene.mjs from land "${seed}". Change the script, not this file. Sim x, y = the scene's u less (${(W * G) / 2}, ${(H * G) / 2}).`, terraces, corners, slopes: slopes(), objects };
const line = (v) => (Array.isArray(v) ? `[${v.map(line).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}: ${line(x)}`).join(', ')}}` : JSON.stringify(v));
const lists = Object.entries({ terraces, corners, objects }), settings = Object.entries(scene).filter(([k]) => !['terraces', 'corners', 'objects'].includes(k));
const out = ['{', ...settings.map(([k, v]) => `  ${JSON.stringify(k)}: ${line(v)},`), ...lists.flatMap(([k, rows], i) => [`  "${k}": [`, ...rows.map((v, q) => `    ${line(v)}${q < rows.length - 1 ? ',' : ''}`), i < lists.length - 1 ? '  ],' : '  ]']), '}', ''];
fs.writeFileSync(path.join(HERE, '..', 'kit', 'scenes', `${name}.scene.json`), out.join('\n'));

const open = walk.reduce((a, b) => a + b, 0), short = nodes.filter((n) => n !== start && !village.has(n.place) && ends(n).filter((e) => !e.track).length === 1 && !ends(n).some((e) => e.out || e.track)).length;
if (short) console.log(`${short} roads just stop`);
console.log(`${name}: land "${seed}", ${W * G} x ${H * G} u, ${Math.round(edges.reduce((s, e) => s + e.pts.length * 2, 0))} u of ways, ${piece.places.length} places, ${ramps.length} climbs, ${crags.length} crags, ${decks.length} bridges, ${Math.round((open / N) * 100)}% open ground, ${terraces.length} grounds, ${objects.length} objects (${trees} lone trees${wood ? `, ${(wood.b - wood.a) * 2} u of old wood at ${wood.e.pts[(wood.a + wood.b) >> 1].map((v, q) => Math.round(v - (q ? y0 + H * G / 2 : x0 + W * G / 2)))} with ${oldTrees} old trees and ${woodFind || 'nothing to find'}` : ''}${say})`);
console.log(spots.map((s) => `${s.id} at ${Math.round(s.x - x0 - W * G / 2)}, ${Math.round(s.y - y0 - H * G / 2)}`).join('; '));
if (process.env.MAP) fs.writeFileSync(process.env.MAP, JSON.stringify({ W, H, kind: kind.join(''), level: [...level], spots: spots.map((s) => [s.id, ...at(s.x, s.y), s.r]), glades: glades.map((g) => at(g.x, g.y)), crags: crags.map((c) => [c.x, c.y]) }));
