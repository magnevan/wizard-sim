/**
 * The land of the long furrow (land-story.mjs `furrow`; sim furrow-land.ts): an ox follows a stolen bell along the roads, and ferns come up
 * where he has walked. All of the story's ground is here: its trouble, what each of its places needs and has lying on it, the line the ox
 * has walked, and where its people wait.
 *
 * That line is laid first, before any other stop: the farm at one end, the bell at the other, and nothing on the roads between that a
 * body as big as a cottage can't pass. Everything else of the story is put beside it. why: code/2026-12-29-a-land-laid-round-one-road
 */
import { dist } from './route.mjs';

/** The trouble (land-story.mjs TROUBLES). `must` is laid by planFurrow, with the farm and the road home. */
export const FURROW_TROUBLE = { cause: 'camp', tracks: ['camp'], hub: 'village', people: 'goblins', must: 'bell', roads: ['bell', 'farm', 'roadhome', 'loading', 'oatfield', 'cabbages', 'springwell', 'wallow'] };

/** What ground its places need (roads.mjs PLACES). */
export const FURROW_PLACES = {
  farm: { on: 'verge', r: 27, off: 16 }, bell: { on: 'road', r: 24 }, roadhome: { on: 'road', r: 20 },
  loading: { on: 'verge', r: 17, off: 11 }, oatfield: { on: 'verge', r: 17, off: 11 }, cabbages: { on: 'verge', r: 19, off: 13 }, springwell: { on: 'verge', r: 16, off: 11 }, wallow: { on: 'verge', r: 16, off: 11 },
};

/** u of road from the bell to the farm: the least, the most, and best; u of it the bell is carried to and fro on (the first there is room for); u before the farm that the log fence stands. */
const HOME = { least: 230, most: 760, best: 430 }, WALKS = [88, 72, 60], LOGS = { least: 80, most: 190, best: 100 };
/** u from the road to the middle of Turid's yard. (That the 22 u round it are open ground is checked on every land that is dealt: sim test/road-check.ts.) */
const YARD = 12;
/** Turid's yard as ground that is taken, once her own things stand round it: [x, y, r] all over it. */
export function furrowYard({ put: [farm] }) {
  const x = farm.on[0] + farm.nx * YARD, y = farm.on[1] + farm.ny * YARD, out = [];
  for (let a = -24; a <= 24; a += 4) for (let b = -24; b <= 24; b += 4) if (Math.hypot(a, b) < 25) out.push([x + a, y + b, 2.9]);
  return out;
}
/** u from the start along the road that Turid waits, and how near it is best. */
const TURID = { from: 46, to: 260, best: 90 };
/** u the farm lies from the start: best at least the first, and never less than the second. And u of yesterday's field from the furrow at the most, where the land has room for it. */
const FARM_OFF = [170, 115], FIELD_NEAR = 34;
/** u between two markers of the furrow, and of the stretch the bell is carried on. */
export const FURROW_STEP = 6, WALK_STEP = 4;
/** u between the middles of two stops where there is no room for them as far apart as other lands have them. */
const CLOSE = 58;
/** How many places for the farm and for the bell are weighed against each other. */
const TRIES = 70;

/** The shortest way over the roads from point `i` of road `e`, not over a bridge; `dear(p)`: what a u costs there (Infinity: shut). `to(e, i)`: u there, or Infinity; `way(e, i)`: its points. */
function from(edges, shut, dear, e0, i0) {
  const far = new Map(edges.map((e) => [e, new Float64Array(e.pts.length).fill(Infinity)])), back = new Map(edges.map((e) => [e, new Array(e.pts.length).fill(null)])), heap = [[0, e0, i0]];
  far.get(e0)[i0] = 0;
  const push = (v) => { let k = heap.push(v) - 1; while (k) { const up = (k - 1) >> 1; if (heap[up][0] <= heap[k][0]) break; [heap[k], heap[up]] = [heap[up], heap[k]]; k = up; } };
  const pop = () => { const top = heap[0], end = heap.pop(); if (heap.length) { heap[0] = end; for (let k = 0; ;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  while (heap.length) {
    const [d, e, i] = pop();
    if (d > far.get(e)[i]) continue;
    const next = [], last = e.pts.length - 1;
    if (i) next.push([e, i - 1, 2]);
    if (i < last) next.push([e, i + 1, 2]);
    const n = i === 0 ? e.a : i === last ? e.b : null;
    if (n) for (const o of edges) { if (o === e) continue; if (o.a === n) next.push([o, 0, 0]); if (o.b === n) next.push([o, o.pts.length - 1, 0]); }
    for (const [o, j, l] of next) {
      if (shut(o, j)) continue;
      const v = d + l * dear(o.pts[j]);
      if (v < far.get(o)[j]) { far.get(o)[j] = v; back.get(o)[j] = [e, i]; push([v, o, j]); }
    }
  }
  return { to: (e, i) => far.get(e)[i], way: (e, i) => { const out = []; for (let at = [e, i]; at; at = back.get(at[0])[at[1]]) { const p = at[0].pts[at[1]]; if (!out.length || dist(p, out.at(-1)) > 0.5) out.push(p); } return out.reverse(); } };
}
const long = (pts) => pts.reduce((sum, p, i) => sum + (i ? dist(p, pts[i - 1]) : 0), 0);
/** Points of a line so many u apart, its ends among them. */
export function every(pts, step) {
  const all = long(pts), n = Math.max(1, Math.round(all / step)), out = [];
  for (let k = 0, i = 1, u = 0; k <= n; k++) {
    const want = (all * k) / n;
    while (i < pts.length - 1 && u + dist(pts[i - 1], pts[i]) < want) u += dist(pts[i - 1], pts[i++]);
    const l = dist(pts[i - 1], pts[i]) || 1, t = Math.min(1, (want - u) / l);
    out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]);
  }
  return out;
}

/**
 * Finds the farm, the bell and the road between them, and puts these and the story's other places on the land. Null, with nothing put
 * anywhere, where there is no room. `room(id, e, i)`: a stop there if it can lie there; `take(stop)`: it does; `drop(stop)`: it doesn't after all.
 */
export function planFurrow({ edges, decks, slots, start, hubs, village, camp, room, take, drop }) {
  const roads = edges.filter((e) => !e.track && !e.out), all = edges.filter((e) => !e.track), over = (e, i) => decks.some((d) => d.e === e && Math.abs(i - d.i) <= d.half + 5);
  const shut = (e, i) => over(e, i) || !roads.includes(e), open = () => false;
  // (round a village if there is a way round, for there are people in its square)
  const dear = (p) => (hubs.some((h) => dist([h.x, h.y], p) < village) ? 4 : 1);
  const begin = roads.flatMap((e) => [...(e.a === start ? [e.pts[0]] : []), ...(e.b === start ? [e.pts.at(-1)] : [])])[0];
  const bells = [];
  for (const { e, i } of slots) {
    if (bells.length >= TRIES * 2) break;
    if (e.pts[i][0] === undefined || Math.abs(dirOf(e, i)[0]) < 0.35) continue;
    const s = room('bell', e, i);
    if (!s) continue;
    const walks = WALKS.find((w) => { const h = w / 4; return i - h > 4 && i + h < e.pts.length - 5 && Array.from({ length: 2 * h + 1 }, (_, q) => i - h + q).every((j) => !over(e, j) && !hubs.some((v) => dist([v.x, v.y], e.pts[j]) < v.r + 16) && !edges.some((o) => o !== e && o.pts.some((q) => dist(q, e.pts[j]) < 11))); });
    if (walks) bells.push({ s, e, i, half: walks / 4 });
  }
  const farms = [];
  for (const { e, i } of slots) { if (farms.length >= TRIES) break; if (Math.abs(dirOf(e, i)[0]) < 0.7 || dist(e.pts[i], begin) < FARM_OFF[1]) continue; const s = room('farm', e, i); if (s) farms.push({ s, e, i }); }
  const pairs = [];
  for (const f of farms) {
    const way = from(edges, shut, dear, f.e, f.i);
    for (const b of bells) { const d = way.to(b.e, b.i); if (dist([f.s.x, f.s.y], [b.s.x, b.s.y]) < 130 || d < HOME.least || d > HOME.most) continue; pairs.push({ f, b, way, score: Math.abs(d - HOME.best) + (b.half < 22 ? 30 : 0) - Math.min(60, dist(b.e.pts[b.i], begin) / 6) }); }
  }
  pairs.sort((p, q) => p.score - q.score);
  const lacks = {}, no = (what) => { lacks[what] = (lacks[what] ?? 0) + 1; };
  // the farm a good way from the start with yesterday's field by the furrow; then without the field; and then the same with it nearer
  for (const off of FARM_OFF) for (const asks of [true, false]) for (const { f, b, way } of pairs.filter(({ f }) => dist([f.s.x, f.s.y], begin) >= off).slice(0, 400)) {
    // home begins where the bell's stretch ends, whichever end is nearer to the farm
    const line = way.way(b.e, b.i), put = [];
    const placed = (s) => { if (!s) return false; take(s); put.push(s); return true; };
    placed(room('farm', f.e, f.i)); placed(room('bell', b.e, b.i));
    // the log fence, some way before the farm
    const logs = roads.flatMap((e) => e.pts.map((p, i) => ({ e, i, d: way.to(e, i), on: line.some((q) => dist(p, q) < 1) }))).filter((q) => q.on && q.d > LOGS.least && q.d < LOGS.most).sort((p, q) => Math.abs(p.d - LOGS.best) - Math.abs(q.d - LOGS.best)), fits = [undefined, CLOSE].flatMap((apart) => logs.filter(({ e, i }) => room('roadhome', e, i, apart)).slice(0, 1).map((q) => ({ ...q, apart })))[0];
    if (put.length < 2 || !fits) { no(put.length < 2 ? 'either' : 'logs'); put.reverse().forEach(drop); continue; }
    const fence = room('roadhome', fits.e, fits.i, fits.apart);
    fence.home = way.to(fits.e, Math.min(fits.e.pts.length - 1, fits.i + 3)) < fits.d ? 1 : -1;
    placed(fence);
    const bell = put[1]; bell.stretch = [b.i - b.half, b.i + b.half].map((j) => j); bell.home = way.to(b.e, b.i + 1) < way.to(b.e, b.i) ? 1 : -1;
    // where Turid waits, and the way he took past her: off the line where the line doesn't come by there
    const begins = roads.find((e) => e.a === start || e.b === start), seat = roads.flatMap((e) => e.pts.map((p, i) => ({ e, i, p, far: e.a.far + i * 2 }))).filter((q) => q.i > 5 && q.i < q.e.pts.length - 6 && q.far > TURID.from && q.far < TURID.to && !put.some((s) => dist([s.x, s.y], q.p) < s.r + 12) && !hubs.some((h) => dist([h.x, h.y], q.p) < h.r + 6) && !over(q.e, q.i));
    const sees = from(all, open, () => 1, begins, begins.a === start ? 0 : begins.pts.length - 1);
    /** Where the road runs across the screen, the house behind her turns its door to the camera, and the ferns can be seen to go in at it. */
    const aslant = (q) => (Math.abs(dirOf(q.e, q.i)[0]) > 0.8 ? 0 : 1);
    /** From a point of the line to one off it: the last bit of road between them, and where on the line it leaves. */
    const spur = (q) => { const w = from(all, open, () => 1, q.e, q.i); let best = null; for (const e of roads) e.pts.forEach((p, i) => { const k = line.findIndex((o) => dist(o, p) < 1), d = w.to(e, i); if (k >= 0 && d < Infinity && (!best || d < best.d)) best = { d, k, pts: w.way(e, i).reverse() }; }); return best; };
    const waits = seat.sort((p, q) => aslant(p) - aslant(q) || Math.abs(sees.to(p.e, p.i) - TURID.best) - Math.abs(sees.to(q.e, q.i) - TURID.best)).filter((_, k) => k % 4 === 0);
    const by = waits.length ? spur(waits[0]) : null;
    if (!by) { no('Turid'); put.reverse().forEach(drop); continue; }
    // the story's other places, by the line where there is room there, else wherever there is
    const near = (p) => line.reduce((d, q) => Math.min(d, dist(p, q)), 1e9), lay = (id, want) => {
      const at = slots.map(({ e, i }) => ({ e, i, w: want(e.pts[i], e.a.far + i * 2) })).sort((p, q) => p.w - q.w);
      for (const apart of [undefined, CLOSE]) for (const { e, i } of at) if (Math.abs(dirOf(e, i)[0]) > 0.45 && !stretched(bell, e, i) && placed(room(id, e, i, apart))) return true;
      return false;
    };
    const cost = (p) => Math.min(120, Math.max(0, near(p) - 1) * 3);
    // (the way he took past Turid is ploughed as well)
    const ploughed = (p) => by.pts.reduce((d, q) => Math.min(d, dist(p, q)), near(p)), field = lay('oatfield', (p, far) => ploughed(p) * 3 + Math.abs(far - 150) * 0.15);
    if (asks && !(field && ploughed(put.at(-1).e.pts[put.at(-1).i]) <= FIELD_NEAR)) { no('the field'); put.reverse().forEach(drop); continue; }
    lay('loading', (p) => cost(p) + (camp ? dist(p, [camp.x, camp.y]) * 0.3 : 0));
    lay('cabbages', (p) => cost(p) + Math.abs(dist(p, line[Math.floor(line.length / 2)])) * 0.2);
    if (!lay('springwell', (p) => Math.min(...hubs.map((h) => dist([h.x, h.y], p))))) { no('the power source'); put.reverse().forEach(drop); continue; }
    lay('wallow', (p) => -Math.min(200, near(p)));
    return { line, home: line.slice().reverse(), seats: waits, spur: by, put, bell, spurOf: spur };
  }
  console.log(`no long furrow here: room for ${bells.length} bells and ${farms.length} farms, ${pairs.length} pairs of them a good way apart, but not for ${JSON.stringify(lacks)}`);
  return null;
}
/** Is point i of road e on the stretch the bell is carried along, or right by it? */
const stretched = (bell, e, i) => e === bell.e && i > bell.stretch[0] - 14 && i < bell.stretch[1] + 14;
const dirOf = (e, i) => { const a = e.pts[Math.max(0, i - 4)], b = e.pts[Math.min(e.pts.length - 1, i + 4)], d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };

/** What lies at each of its places (places.mjs LAY; its own helpers are handed over). A place is laid by [u along the road, u up the screen from it]. */
export function furrowLay({ put, mark, beside, marks, things, fence, bare, trodden, say, dir }) {
  /** The bearing a building's front looks along, to the road, at stop s: 0 is up the screen. */
  const toRoad = (s) => (Math.atan2(-s.nx, s.ny) * 180 / Math.PI + 360) % 360;
  const house = (s, name, d, o, r, more) => put(`house.${name}`, ...beside(s, d, o), r, { turn: Math.round(toRoad(s)), look: 'road-village', ...more });
  /** A worked field: walked over, so whoever stands in its rows is seen. */
  const field = (s, crop, d, o) => put(`setpiece.field-${crop}`, ...beside(s, d, o), 5, { keep: -9, level: 5, turn: Math.round(Math.atan2(s.uy, s.ux) * 180 / Math.PI + 360) % 360 });
  return {
    farm(s) {
      // Turid's yard, where the yoke is fought: laid square to the road and not along its bends, its middle `YARD` u up from it, and nothing on the ground the ox is let go on. The numbers are the fight's (sim furrow-yard.ts), the same as in its own room
      const own = (d, o) => [s.on[0] + s.ux * d + s.nx * o, s.on[1] + s.uy * d + s.ny * o], M = YARD, pts = s.e.pts;
      if (!put('house.ox-barn', ...own(0, M + 20.8), 7, { turn: Math.round(toRoad(s)), look: 'road-village', name: "Turid's barn" })) throw new Error("no room for Turid's barn");
      mark('farm', ...own(0, M)); mark('farm-yard-0', ...own(0, M));
      mark('farm-door-0', ...own(0, M + 16.5)); mark('farm-held-0', ...own(0, M + 5.5)); mark('hook-0', ...own(5, M + 13.5), 1); mark('farm-turid-0', ...own(9, M + 14), 0.8);
      [-1, 1].forEach((k, n) => { mark(`farm-from-${n}`, ...pts[s.i + 17 * k]); mark(`farm-to-${n}`, ...own(12.5 * k, 3)); });
      const home = (name, d, o, r, more) => put(`house.${name}`, ...own(d, o), r, { turn: Math.round(toRoad(s)), look: 'road-village', ...more });
      const sides = [[-21, 32], [-23.5, 29], [21.5, 32], [23.5, 29]], lives = [['farmhouse', 6], ['croft', 6], ['hut', 5]].some(([name, r]) => sides.some(([d, o]) => home(name, d, o, r, { name: "Turid's house" })));
      if (!lives) say.push("no house at Turid's");
      [[23.5, 33], [25, 29], [-23.5, 33], [-25, 29]].some(([d, o]) => home('shed', d, o, 5, { name: "Turid's shed" }));
      for (const [piece, d, o, r] of [['straw-bales', -12.8, 34.5, 1.4], ['old-plough', 23.2, 24.6, 1.4], ['draw-well', -28, 18, 1.6], ['hay-rick', 11.6, 37, 1.7], ['yoke-buckets', -8.8, 35.4, 1], ['baskets', -8.6, 38.2, 0.9]]) put(`dress.${piece}`, ...own(d, o), r, { keep: -9 });
      for (const k of [-1, 1]) fence('farm-rail', [[25.6 * k, 24], [25.8 * k, 14], [23.6 * k, 5.4]].map(([d, o]) => own(d, o)), "the fence of Turid's yard", 1.1, 'rail');
      trodden([own(0, 1), own(0, M + 15)], 9, 'the way to the barn'); trodden([own(-5, M), own(5, M)], 16, "Turid's yard");
      trodden([own(9, M + 14.6), own(8.4, M + 11)], 3.6, 'where Turid stands'); // (wild plants keep 1.4 u from worn ground: none hides her hands as she gives the stone)
    },
    bell(s) {
      // the stretch of road the bell is carried to and fro on, with those who rest at its ends
      const [a, b] = s.stretch, pts = every(s.e.pts.slice(a, b + 1), WALK_STEP);
      mark('bell', ...s.e.pts[s.i]);
      pts.forEach((p, n) => mark(`bell-walk-${n}`, ...p));
      [a, b].forEach((i, n) => {
        const [ux, uy] = dir(i, s.e.pts), up = ux > 0 ? 1 : -1, off = (d, o) => [s.e.pts[i][0] + uy * up * o + ux * d, s.e.pts[i][1] - ux * up * o + uy * d];
        mark(`bell-end-${n}`, ...off(0, 3.4), 0.8);
        for (const [piece, d, o] of [['boots-and-broom', 1.6, 6], ['camp-stool', -1.6, 5.6]]) put(`dress.${piece}`, ...off(d, o), 0.8, { keep: 0, turn: 'S' });
      });
    },
    roadhome(s) {
      // a log fence across the road, and behind it, on the farm's side, those who want him back
      const k = s.home;
      mark('roadhome', ...beside(s, 0, 0));
      mark('log-0-a', ...beside(s, 0, 6.4)); mark('log-0-b', ...beside(s, 0, -3.8));
      marks(s, 'roadhome', [[9 * k, 3], [7 * k, -4.6], [8 * k, 7.6], [4 * k, 2.4], [4 * k, -2.4], [12 * k, -1], [6 * k, 5]]);
      things(s, [['barricade-heap', 1 * k, 10.4, 1.9], ['leaning-stakes', -2.6 * k, 8.2, 0.7], ['leaning-stakes', -2.6 * k, -6, 0.7], ['stolen-sacks', 12 * k, 8.6, 1.2], ['crates', 11 * k, -7, 1.1]]);
    },
    loading(s) {
      // a field being carried off by the cartload, every sack with the same mark; two of them stand up on the load
      mark('loading', s.x, s.y);
      if (!laid(put, 'dress.cart', beside(s, 0, 11), 2.6, { keep: -9, turn: Math.round(Math.atan2(s.uy, s.ux) * 180 / Math.PI + 360) % 360, live: true, low: true, name: 'the load (view3d/furrow-things.ts piles it up, and burns it)' })) throw new Error('no room for the load');
      mark('loading-load', ...beside(s, 0, 11));
      field(s, 'beans', 0, 20.6);
      marks(s, 'loading', [[-1.6, 8.4], [1.8, 8.4], [-6, 9], [6.4, 10], [-7.6, 14], [8, 14.6], [0, 5.4]]);
      marks(s, 'loading-at', [[0, 11]], 0);
      things(s, [['stolen-sacks', -4.4, 11.6, 1.2], ['stolen-sacks', 5, 12.6, 1.2], ['stolen-sacks', -9.4, 11, 1.2], ['baskets', 9.4, 9, 0.9], ['weapon-rack', -11, 14, 1]]);
      bare(s, 9, [-5, 10], [5, 10]);
    },
    oatfield(s) {
      // yesterday's field: it stands in rows, and so does what got up out of it, all with their faces along the furrow
      mark('oatfield', s.x, s.y);
      field(s, 'wheat', 0, 13);
      marks(s, 'oatfield', [[-5.6, 10.4], [-1.8, 15], [2, 10.8], [5.8, 15.2]]);
      things(s, [['scarecrow', 10, 16, 1], ['hay-rick', -11, 15, 1.7], ['molehills', 10, 8.6, 1.1]]);
    },
    cabbages(s) {
      mark('cabbages', s.x, s.y);
      if (!house(s, 'barn', 0, 25, 7, { name: 'the barn of a cabbage farm' })) house(s, 'hut', 0, 23, 6, { look: 'old-wood', name: 'the hut of a cabbage farm' });
      things(s, [['cabbage-bed', -7, 13, 2.3], ['cabbage-bed', 0, 11.6, 2.3], ['cabbage-bed', 7, 13, 2.3], ['baskets', 11, 15.6, 0.9], ['tipped-barrow', -11.6, 10, 1.9]]);
      marks(s, 'cabbages', [[-4, 9], [3.4, 8.6], [10, 11]]); marks(s, 'loft', [[-3.4, 16.4], [-1.4, 16.4]], 0.7);
      bare(s, 7, [-4, 15], [4, 15]);
    },
    springwell(s) {
      // the village's power source, which overloads: green light pours from its ring and the ground round it is a thicket (view3d/furrow-things.ts). Whoever keeps it folds its arms, and what has got up in the fields runs to pull them open
      mark('springwell', s.x, s.y);
      const at = beside(s, 0, 12);
      if (!laid(put, 'dress.vein-well', at, 2.6, { keep: -9, turn: 'S', scale: 1.45, name: 'the overflowing power source' })) throw new Error('no room for the power source');
      // (one before the end of each arm, and he out of the way at the side, down the screen)
      [[-5.2, 0], [5.2, 0], [0, 5.2], [0, -5.2]].forEach(([x, y], n) => mark(`springwell-${n}`, at[0] + x, at[1] + y, 0.8)); mark('eivind-0', at[0] + 6.2, at[1] + 3.8, 0.8); marks(s, 'springwell-at', [[0, 12]], 0); marks(s, 'springwell-from', [[-32, 2], [32, 2]], 0);
      for (const [d, o] of [[-9.4, 13], [9.6, 12]]) put('dress.standing-stone', ...beside(s, d, o), 0.9, { keep: -9 });
      bare(s, 9, [-2, 11], [2, 11]);
    },
    wallow(s) {
      mark('wallow', s.x, s.y);
      things(s, [['dust-hollow', -6, 13, 1.4, { scale: 1.6 }], ['dust-hollow', 1, 11, 1], ['dust-hollow', 6.4, 14.4, 1.4, { scale: 1.6 }], ['dust-hollow', -2, 16.4, 1], ['stream-boulders', 11, 10, 1.6, { level: 3.6 }], ['mossy-log', -11, 16, 1.4, { turn: 'E', scale: 0.8 }]]);
      marks(s, 'wallow', [[0, 13.4], [-4, 9], [4.4, 9.6], [-8, 12]]);
      trodden([beside(s, -6, 12.6), beside(s, 6, 12.6)], 10, 'the wallow');
    },
  };
}
const laid = (put, piece, at, r, more) => put(piece, ...at, r, more);

/** What the camp has besides (places.mjs `camp`): the list of who has the bell when, and the boots they wore out on it. */
export function furrowCamp(camp, { put, ring, mark }, view) {
  mark('camp-view', ...view);
  const to = Math.atan2(view[1] - camp.y, view[0] - camp.x);
  const board = [2.4, -2.4, 1.9, -1.9, 2.8, -2.8, 1.5, -1.5].some((a) => put('dress.hook-rack', ...ring(camp, to + a, camp.r * 0.6), 2, { turn: 'S', keep: 0, level: 3.2, live: true, name: 'who has the bell, and when (view3d/furrow-things.ts nails it together)' }) && (mark('shifts-0', ...ring(camp, to + a, camp.r * 0.6)), true));
  let boots = 0;
  for (const a of [0.7, -0.7, 1.1, -1.1, 1.5, -1.5]) if (boots < 3 && put('dress.boots-and-broom', ...ring(camp, to + a, camp.r * 0.55), 0.9, { turn: 'S', keep: 0, level: 1.2, name: 'boots worn out on the furrow' })) boots++;
  return board && boots > 0;
}

/**
 * The line he has walked as markers `furrow-<n>`, from the farm to the end of the bell's stretch, with `furrow-spur-<n>` from it to where
 * Turid waits; and the story's people. `stand(name, stop, ok)`: marks a spot by a road for somebody and gives it, or null.
 */
export function tellFurrow({ plan, mark, put, clear, even, dir, sides, hubs, roadsOf, wet, open, inSpot }) {
  const { line, spur, bell } = plan;
  every(line, FURROW_STEP).forEach((p, n) => mark(`furrow-${n}`, ...p));
  // (those in yesterday's field look the way he went)
  const field = plan.put.find((s) => s.id === 'oatfield');
  if (field) { const k = line.reduce((b, p, i) => (dist(p, [field.x, field.y]) < dist(line[b], [field.x, field.y]) ? i : b), 0); mark('oatfield-view', ...line[Math.min(line.length - 1, k + 24)]); }
  /** Somebody beside point i of road e, up the screen from it or down, `o` u off; everything up to `more` u along it clear. */
  const stand = (name, stop, e, i, os = [4.8, -4.8, 5.8, -5.8]) => {
    const [ux, uy] = dir(i, e.pts), up = ux > 0 ? 1 : -1, p = e.pts[i];
    for (const o of os) { const q = [p[0] + uy * up * o, p[1] - ux * up * o]; if (!clear(...q, 1) || !even(...q, 1.6)) continue; mark(name, ...p); mark(`${name}-0`, ...q, 0.8); sides(stop, e.pts, i); return { p, q, ux, uy, up, off: (d, a) => [p[0] + uy * up * a + ux * d, p[1] - ux * up * a + uy * d] }; }
    return null;
  };
  let turid = null, by = spur;
  for (const s of plan.seats) { if (inSpot(...s.p, 10)) continue; turid = stand('turid', 'calm-turid', s.e, s.i, [4.8, 5.8, 6.8]); if (turid) { by = plan.spurOf(s); break; } }
  if (!turid || !by) throw new Error('no place by the road for Turid');
  if (by.d > 3) every(by.pts, FURROW_STEP).forEach((p, n) => mark(`furrow-spur-${n}`, ...p));
  put('dress.camp-stool', ...turid.off(-1.7, 5.4), 0.6, { keep: 1, level: 1.2, turn: 'S' }); put('dress.buckets', ...turid.off(1.6, 4.6), 0.6, { keep: 1, level: 1.2, turn: 'S' });
  // (the kitchen the ferns run through)
  for (const [d, a] of [[-7.6, 13.5], [7.6, 13.5], [-10, 14], [10, 14], [-4, 13.5], [4, 13.5], [0, 16], [16, 14], [-16, 14]]) if (put('house.croft', ...turid.off(d, a), 5.6, { turn: Math.round((Math.atan2(-turid.uy * turid.up, turid.ux * turid.up * -1) * 180 / Math.PI + 360) % 360), look: 'road-village', name: 'a house with ferns through its kitchen' })) {
    // (from the road to its door, clear of where she sits, and on from its back wall)
    const from = Math.abs(d) < 3 ? 5 : d;
    every([turid.off(from, 1.5), turid.off(d, a - 4.6)], 3).forEach((p, n) => mark(`furrow-door-${n}`, ...p));
    every([turid.off(d, a + 5), turid.off(d, a + 15)], 3).forEach((p, n) => mark(`furrow-back-${n}`, ...p));
    break;
  }
  const farm = plan.put[0];
  /** The villagers of the story, each by one of the roads into a village, as near its edge as there is room. */
  const edge = (name, stop, h, least) => {
    const at = roadsOf(h).flatMap((e) => e.pts.map((p, i) => ({ e, i, d: dist(p, [h.x, h.y]) })).filter((q) => q.i > 6 && q.i < e.pts.length - 7 && q.d > least && q.d < h.r + 50)).sort((p, q) => Math.abs(p.d - h.r + 6) - Math.abs(q.d - h.r + 6));
    return at.some(({ e, i }) => !inSpot(...e.pts[i], 6, h) && stand(name, stop, e, i, [4.8, -4.8, 5.8, -5.8, 7, -7]));
  };
  const beset = hubs.find((h) => h.id === 'village'), calm = hubs.find((h) => h.id !== 'village') ?? beset;
  if (!edge('jostein', 'calm-jostein', beset, 18)) throw new Error('no place for Jostein');
  if (!edge('asta', 'calm-asta', calm, 18)) throw new Error('no place for Asta');
  /** Open ground all the way from one spot to another. */
  const reached = (p, q) => Array.from({ length: Math.ceil(dist(p, q)) + 1 }, (_, k, n = Math.ceil(dist(p, q)) || 1) => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]).every((o) => open(...o));
  // where the green stone came up, at the edge of Turid's land: for whoever looks about (view3d/furrow-things.ts splits the ground there)
  const near = (q) => farm.e.pts.reduce((b, p) => (dist(p, q) < dist(b, q) ? p : b));
  for (let k = 0; k < 96; k++) { const a = k * 2.4, r = 30 + Math.floor(k / 16) * 4, q = [farm.x + Math.cos(a) * r, farm.y + Math.sin(a) * r], p = near(q); if (dist(p, q) < 9 || inSpot(...q, 4) || !clear(...q, 3) || !even(...q, 3.4) || !reached(p, q)) continue; mark('stone-came', ...q, 3); break; }
  // the runner afterwards, as near the bell as there is water: feet in the stream, or else by the road
  const e = bell.e, spots = [];
  for (let i = 6; i < e.pts.length - 6; i += 2) for (let o = -14; o <= 14; o += 2) { if (Math.abs(o) < 4) continue; const [ux, uy] = dir(i, e.pts), q = [e.pts[i][0] + uy * o, e.pts[i][1] - ux * o]; if (reached(e.pts[i], q) && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, y]) => wet(q[0] + x, q[1] + y)) && [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([x, y]) => wet(q[0] + x, q[1] + y)) && clear(...q, 0.8)) spots.push({ q, i }); }
  const bank = spots.sort((a, b) => Math.abs(a.i - bell.i) - Math.abs(b.i - bell.i))[0];
  if (bank) { mark('sleeper', ...e.pts[bank.i]); mark('sleeper-0', ...bank.q, 0.8); sides('calm-runner', e.pts, bank.i); }
  else if (![0, 4, -4, 8, -8, 12, -12].some((k) => stand('sleeper', 'calm-runner', e, bell.i + k, [6.4, 7.4, -6.4, 5.4]))) throw new Error('no place for the bell runner to sleep');
  return `the furrow: ${Math.round(long(line))} u, Turid ${Math.round(by.d)} u off it, the runner sleeps by ${bank ? 'water' : 'the road'}`;
}
