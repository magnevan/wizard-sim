/**
 * The land of "The supper bell" (land-story.mjs `bell`; sim bell-land.ts): an old chain, its links as long as a cart, lies across a mountain
 * pass, and a troll comes to the knock on it. All of the story's ground is here: its trouble, what each of its places needs and has lying on
 * it, the arch by nearly every one that a link hangs free on, the Cook's stronghold, the way the chain takes from one to the next, and where its people wait.
 *
 * The stronghold is the fight's own room (kit/scenes/bell.scene.json, bell-scene.mjs): what stands in it, and which of its ground is open, is
 * read from there and set down here, so the two can't come apart, as with the oath's hollow. why: code/2026-12-30-the-oaths-hollow-is-read-from-its-room
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dist } from './route.mjs';
import { cheapest, smooth } from './ways.mjs';

/** The trouble (land-story.mjs TROUBLES). `must` is laid by planBell, with the hollow and the road the pot is carried off along. */
export const BELL_TROUBLE = {
  cause: 'stronghold', tracks: ['stronghold'], hub: 'village', people: 'goblins', land: 'pass', often: 3, must: 'quilt',
  roads: ['bridge', 'goatroad', 'lastfold', 'fleeces', 'dugin', 'watchgraves', 'quilt', 'trollhollow', 'trollpot'], odd: ['vigil', 'hold', 'apiary'],
};

/** What ground its places need (roads.mjs PLACES). */
export const BELL_PLACES = {
  stronghold: { on: 'track', r: 47 }, goatroad: { on: 'road', r: 21 }, dugin: { on: 'road', r: 20 }, trollpot: { on: 'road', r: 20 },
  quilt: { on: 'verge', r: 19, off: 13 }, lastfold: { on: 'verge', r: 19, off: 13 }, fleeces: { on: 'verge', r: 19, off: 13 }, trollhollow: { on: 'verge', r: 20, off: 14 }, watchgraves: { on: 'verge', r: 17, off: 11 },
};

const ROOM = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kit', 'scenes', 'bell.scene.json'), 'utf8'));
const GATE = ROOM.objects.find((o) => o.id === 'gate').at;
/** u from the gate: down to the track that passes the field, and out to where the mountain round it has run down into the land. */
export const STRONGHOLD = { track: 35, out: 58 };
/** The rock round it: shelves it stands at its edge and at its highest, u from the edge until it is, and where round the gate (0, `mid`) it begins to run out. South of `foot` there is none. */
const ROCK = { edge: 1.6, high: 2.4, in: 9, mid: -8, from: 38, foot: 26 };
const ease = (t) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
/** Is the room's ground open at (x, y) from the gate? */
const opens = (x, y) => 'YG'.includes(ROOM.corners[Math.round(y / ROOM.G + GATE[1])]?.[Math.round(x / ROOM.G + GATE[0])] ?? 'T');
/** u from (x, y) to the nearest open ground of the room, 12 at the most. */
const inRock = (x, y) => { for (let r = 0; r <= 12; r += 2) for (let a = 0; a < (r ? 16 : 1); a++) if (opens(x + Math.cos(a * 0.3927) * r, y + Math.sin(a * 0.3927) * r)) return r; return 12; };
/** Is this the mountain round it, where nobody walks? The ways into the field from its sides are open on to the land; the two behind the yard end in the rock. */
export const strongShut = (x, y) => y < ROCK.foot + 1 && Math.hypot(x, y - ROCK.mid) < 45 && !opens(x, y);
/** Shelves the ground stands over its yard at (x, y) from the gate. */
export function strongUp(x, y) {
  const far = Math.hypot(x, y - ROCK.mid);
  if (y >= ROCK.foot + 1 || opens(x, y)) return 0;
  const up = (ROCK.edge + (ROCK.high - ROCK.edge) * ease(inRock(x, y) / ROCK.in)) * (1 - ease((far - ROCK.from) / (STRONGHOLD.out - ROCK.from - 4)));
  return strongShut(x, y) ? Math.max(1.6, up) : Math.min(1.4, up); // (where nobody walks there is a step to see)
}

/**
 * Kaja's house early on the way in; the troll's hollow well away from the Cook, and the four who are off with the pot on a road not far from it.
 * `slots`: every point a stop could lie at, `room` as region-scene.mjs has it.
 */
export function planBell({ slots, start, room, take, drop, cause }) {
  const far = (q) => q.e.a.far + q.i * 2, first = (e) => e.a === start, cook = (q) => dist(q.e.pts[q.i], [cause.x, cause.y]);
  const quilt = slots.filter((q) => far(q) > 70 && far(q) < 380 && cook(q) > 120).sort((a, b) => (first(b.e) - first(a.e)) * 60 + Math.abs(far(a) - 130) - Math.abs(far(b) - 130)).map((q) => room('quilt', q.e, q.i)).find(Boolean);
  if (!quilt) return null;
  take(quilt);
  for (const q of slots.filter((o) => cook(o) > 130 && far(o) > 200).sort((a, b) => Math.abs(cook(a) - 220) - Math.abs(cook(b) - 220))) {
    const hollow = room('trollhollow', q.e, q.i);
    if (!hollow) continue;
    take(hollow);
    const pot = slots.map((o) => ({ ...o, d: dist(o.e.pts[o.i], [hollow.x, hollow.y]) })).filter((o) => o.d > 55 && o.d < 190).sort((a, b) => a.d - b.d).map((o) => room('trollpot', o.e, o.i, 62)).find(Boolean);
    if (pot) { take(pot); return quilt; }
    drop(hollow);
  }
  drop(quilt);
  return null;
}

/** An arch faces the camera whichever way the road runs: u to its west foot and its east, and the ground before it that whoever knocks and the troll need. */
const ARCH = { feet: 3, before: [[0.9, 1.7, 1.4], [-2.5, 2.9, 2.2]] };

/** What stands in the way of an arch: its two feet, under the ones the game draws. */
const footOf = (objects, at) => (p) => objects.push({ id: `chain-foot-${objects.length}`, kind: 'building', building: 'bell-arch', name: "the feet of the chain's arch", at: at(...p), front: 'S', look: 'mountain-pass' });

/** What lies at each of its places (places.mjs LAY; its own helpers are handed over). A place is laid by [u along the road, u up the screen from it]. */
export function bellLay({ put, mark, beside, marks, things, fence, fire, bare, trodden, objects, at, wide, clear, even, roadNear, halfOf }) {
  const feet = footOf(objects, at), toRoad = (s) => (Math.atan2(-s.nx, s.ny) * 180 / Math.PI + 360) % 360;
  /** An arch of place `id`, its `k`th, at the first of these points (from the road, or of the land where `free`) that has room before it. The ground round it is kept clear. */
  const arch = (id, k, points) => {
    for (const p of points) {
      if (![[0, 0, 1.2], [-ARCH.feet, 0, 0.8], [ARCH.feet, 0, 0.8], ...ARCH.before].every(([x, y, r]) => clear(p[0] + x, p[1] + y, r)) || !even(p[0], p[1] + 1, 3) || roadNear(...p) < 3.4 || [-ARCH.feet, ARCH.feet].some((x) => roadNear(p[0] + x, p[1]) < 3)) continue;
      mark(`${id}-arch-${k}`, ...p); for (const [x, y, r] of [[-ARCH.feet, 0, 1.1], [ARCH.feet, 0, 1.1], [0, 0, 1.3], ...ARCH.before]) wide.shut(p[0] + x, p[1] + y, r);
      feet(p); trodden([[p[0] - 2.4, p[1] + 2.4], [p[0] + 1.4, p[1] + 2]], 3, 'where whoever knocks has stood');
      return p;
    }
    throw new Error(`no room for the chain's arch at ${id}`);
  };
  const near = (s, ...spots) => spots.flatMap(([d, o]) => [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.4], [0, -1.4], [3, 1], [-3, 1]].map(([a, b]) => beside(s, d + a, o + b)));
  /** Where the troll comes from: along the road, to either side, further off than a screen reaches. */
  const comes = (s, u = 38) => [-1, 1].forEach((q, n) => { const on = s.e.pts, i = Math.max(2, Math.min(on.length - 3, s.i + q * Math.round(u / 2))); mark(`${s.id}-troll-${n}`, ...on[i]); });
  const from = (s, u = 34) => marks(s, `${s.id}-from`, [[-u, 0], [u, 0]], 0);
  const house = (s, name, spots, more) => { for (const [d, o] of spots) if (put(`house.${name}`, ...beside(s, d, o), 6, { turn: Math.round(toRoad(s)), look: 'mountain-pass', ...more })) return [d, o]; return null; };
  const goats = (s, list) => list.forEach(([d, o], k) => put('dress.goat', ...beside(s, d, o), 0.6, { keep: -9, turn: (k * 137 + 40) % 360, name: 'a goat' }));
  /** Which way along the road the ground at (x, y) lies: 1 or -1. */
  const towards = (s, x, y) => (s.ux * (x - s.on[0]) + s.uy * (y - s.on[1]) > 0 ? 1 : -1);
  return {
    stronghold(s) {
      const g = ROOM.G, there = ([i, j]) => [s.x + (i - GATE[0]) * g, s.y + (j - GATE[1]) * g];
      for (const o of ROOM.objects) {
        if (/^start-/.test(o.id)) continue;
        const p = there(o.at);
        if (o.kind === 'marker') { mark(`cook-${o.id}`, ...p); continue; } // (a land has gates and walls of its own)
        // (as it stands in the room, to the hundredth. The trees and rocks round it are the land's own to change, where they still stand on rock)
        if (/^(tree-|crag-)/.test(o.id) && Math.hypot(p[0] - s.x, p[1] - s.y - ROCK.mid) > ROCK.from) continue;
        objects.push({ ...o, id: `cook-${o.id}`, at: at(...p), swap: false });
      }
      trodden([[0, 3], [0, 14], [0, 24], [0, STRONGHOLD.track]].map(([x, y]) => [s.x + x, s.y + y]), 5, 'the way up to the gate');
      for (let y = -40; y < STRONGHOLD.track - 3; y += 6) for (let x = -34; x <= 34; x += 6) if (opens(x, y) || y < ROCK.foot) wide.shut(s.x + x, s.y + y, 4.2);
    },
    quilt(s) {
      // Kaja's house, where the chain comes out of the hill beside the door, with her quilt tied round it so that it can't ring
      mark('quilt', s.x, s.y);
      if (!house(s, 'croft', [[-5, 24], [-5, 25.5], [-7, 24], [-3, 25], [-5, 27]], { name: "Kaja's house" })) throw new Error("no room for Kaja's house");
      arch('quilt', 0, near(s, [6, 14], [7, 13], [6, 15.5], [4, 12]));
      marks(s, 'quilt', [[3.2, 10.4], [8.4, 10.6], [5.6, 9], [-2.4, 11], [-4.6, 9]], 0.6);
      things(s, [['washing-line', -13.4, 14, 1.4], ['firewood', -11.4, 21, 1], ['buckets', 0.4, 19, 0.7], ['sledge', -13, 9.4, 1.6]]);
      fence('kaja', [[-15.6, 11], [-16.4, 17], [-15, 24]].map(([d, o]) => beside(s, d, o)), "Kaja's fence", 1, 'rail');
      bare(s, 7, [-4, 13], [6, 12]); bare(s, 3, [-1, 1], [-3, 19]);
      from(s); comes(s);
    },
    goatroad(s) {
      // every goat in the pass goes uphill on one sledge
      const k = towards(s, wide.cause.x, wide.cause.y);
      mark('goatroad', ...beside(s, 0, 0)); marks(s, 'goatroad-walk', [-18, -12, -6, 0, 6, 12, 18].map((d) => [d * k, 0]), 0);
      arch('goatroad', 0, near(s, [2, 8.4], [-3, 8.4], [5, 9], [0, 10.5], [-6, 9], [8, 9]));
      things(s, [['small-sled', -13, 6, 1], ['rail-fence', 13, 7, 1]]);
      comes(s);
    },
    chainbridge(s) {
      // the bridge, held at both ends, and an arch beyond either: the one who knocks is always on the other side of it
      const end = s.over.far, on = (d, o) => beside(s, d, o);
      mark('chainbridge', s.x, s.y);
      [-1, 1].forEach((k, n) => {
        arch('chainbridge', n, [9, 11, 13, 15].flatMap((d) => [6, -6.4, 7.6, -8, 9.4, -9.6].map((o) => on(k * (end + d), o))));
        [[2.4, -1.4], [3.2, 1.4], [6.4, 0]].forEach(([d, o], q) => mark(`chainbridge-${n * 3 + q}`, ...on(k * (end + d), o)));
      });
      comes(s, end * 1 + 40);
    },
    lastfold(s) {
      // the last fold with anything in it. Three of the pass's guides stand in its gate
      mark('lastfold', s.x, s.y);
      const M = 15;
      for (const k of [-1, 1]) fence('fold', [[2.4, M - 6.6], [7.6, M - 6], [9, M], [7.4, M + 5.6], [0.4, M + 6.6]].map(([d, o]) => beside(s, d * k, o)), "the last fold's wall", 0.95, 'field');
      marks(s, 'lastfold-held', [[-1.6, M - 7.4], [0.2, M - 8], [2, M - 7.4]], 0.6);
      marks(s, 'lastfold', [[-10, 3.4], [10.5, 3.6]], 0.6);
      goats(s, [[-4, M + 1], [-1, M + 3], [2.6, M + 0.6], [4.8, M + 3], [-5.4, M - 2.6], [0.6, M - 1.6]]);
      things(s, [['hay-rick', 5.6, M - 2.6, 1.4], ['stone-trough', -2.4, M + 5, 1]]);
      arch('lastfold', 0, near(s, [14.4, 12], [-14.4, 12], [14.4, 15], [-14.4, 15]));
      for (const [d, o] of [[-13, 8], [13, 7.4], [-15, 9.4], [-11.6, 6.4], [15, 8]]) { const p = beside(s, d, o); if (clear(...p, 1.6) && even(...p, 1.6)) { mark('lastfold-drum', ...p, 1.8); break; } }
      if (!objects.some((o) => o.id === 'lastfold-drum')) throw new Error('no place for the drum at the last fold');
      bare(s, 6, [-3, M], [3, M]); bare(s, 4, [0, 2], [0, M - 6]);
      from(s); comes(s);
    },
    fleeces(s) {
      // sheep's clothing hung to dry in rows, with somebody behind it. Their own link is muffled: they had enough of him
      mark('fleeces', s.x, s.y);
      arch('fleeces', 0, near(s, [0, 9], [-2, 9.4], [2, 9.4]));
      marks(s, 'fleeces-rack', [[-9.4, 10], [-6, 12.6], [6, 12.6], [9.4, 10], [-3, 15.4], [3.2, 15.4]], 0);
      marks(s, 'fleeces', [[-9, 19], [9, 19], [-6, 14.2], [6, 14.2], [3.2, 17], [-3, 6]], 0.6);
      things(s, [['crates', -9.4, 21, 1.4], ['crates', 9.8, 21, 1.4], ['wash-tub', -12.6, 13, 1], ['buckets', -13.6, 11, 0.7], ['cauldron', 12.8, 14, 1.2], ['goblin-tent', 0, 23.6, 2.6, { turn: 'S', live: true }]]);
      bare(s, 9, [-7, 12], [7, 12]);
      comes(s);
    },
    trollpot(s) {
      const k = -towards(s, wide.spot.trollhollow.x, wide.spot.trollhollow.y);
      mark('trollpot', ...beside(s, 0, 0)); marks(s, 'trollpot-walk', [-18, -12, -6, 0, 6, 12, 18].map((d) => [d * k, 0]), 0);
    },
    trollhollow(s) {
      // his hollow under the rock, and before it everything he has been fed from, in a row: she needed something bigger every year
      mark('trollhollow', s.x, s.y);
      const M = 15;
      mark('trollhollow-bed', ...beside(s, 7, M + 4.4), 2.6); mark('trollhollow-pot', ...beside(s, -2.6, M - 1), 1.5);
      marks(s, 'trollhollow-bowl', [[-11.6, M + 1.8], [-10.2, M + 1.8]], 0.5);
      things(s, [['buckets', -8.6, M + 1.8, 0.6, { name: 'a bucket he was fed from' }], ['wash-tub', -6.4, M + 1.6, 1, { name: 'the washtub she carried up last' }], ['crag', 1.4, M + 8, 2.4, { turn: 20 }], ['crag', 8.4, M + 9.6, 2.4, { turn: 200 }], ['crag', 13.6, M + 5, 2.4, { turn: 100 }], ['crag', -6, M + 8.4, 2.4, { turn: 300 }], ['gnawed-bones', 3.2, M + 1.6, 0.8]]);
      arch('trollhollow', 0, near(s, [-12, 9], [-13, 10], [-11, 8], [12.6, 8]));
      bare(s, 9, [-7, M], [6, M + 2]); bare(s, 2.4, [-3, 1], [-3, M - 3]);
      from(s, 32); comes(s);
    },
    dugin(s) {
      // they ran from the Cook and dug in here, and all of it points uphill
      const k = towards(s, wide.cause.x, wide.cause.y);
      mark('dugin', ...beside(s, 0, 0)); mark('dugin-up', ...beside(s, 17 * k, 0));
      marks(s, 'dugin', [[1 * k, 0.4], [-5 * k, 2], [0, -3], [-2 * k, 3.6], [4.4 * k, 3], [-7 * k, -1.4]], 0.6);
      things(s, [['barricade-heap', 8 * k, 4.4, 1.6], ['spiked-barricade', 8.4 * k, -4, 1.4], ['leaning-stakes', 10 * k, 1.8, 1], ['leaning-stakes', 10 * k, -1.6, 1], ['barricade-heap', 7 * k, 8, 1.6], ['goblin-tent', -9 * k, 8.4, 2.6, { turn: 'S', live: true }], ['trunks', -5 * k, 7, 1.2], ['stolen-sacks', -11 * k, 4.6, 1]]);
      arch('dugin', 0, near(s, [2 * k, 9.6], [-1 * k, 10], [4 * k, 11], [-3 * k, 11.4], [12 * k, 9]));
      fire(s, -9 * k, 3.8); bare(s, 8, [-8 * k, 0], [8 * k, 0]);
      comes(s);
    },
    watchgraves(s) {
      // those who kept watch for people lost in the snow, and what each knock was for, cut over them: the stones are drawn by view3d/bell-land.ts
      mark('watchgraves', s.x, s.y);
      const M = 14;
      arch('watchgraves', 0, near(s, [0, M - 4], [1.4, M - 4], [-1.4, M - 4]));
      marks(s, 'watchgraves-stone', [[-8, M + 2.4], [-3.6, M + 3.4], [3.6, M + 3.4], [8, M + 2.4]], 0.8);
      for (const [d, o] of [[-8, M], [-3.6, M + 1], [3.6, M + 1], [8, M]]) bare(s, 1.7, [d, o + 0.7], [d, o - 0.8]);
      marks(s, 'watchgraves', [[-5.4, M - 5], [5.4, M - 5], [-8, M - 1.6], [8, M - 1.6]], 0.6);
      things(s, [['headstone-broken', -12, M, 0.7], ['headstone-cross', 12, M + 0.6, 0.7]]);
      bare(s, 5, [-4, M - 4], [4, M - 4]);
      comes(s);
    },
  };
}

/** The storehouse on one side of a village's green and the chain's arch on the other, before anything else is built there. */
export function bellStore(hub, { put, mark, clear, even, roadNear, halfOf, wide, trodden, objects, at: gridAt }) {
  const deep = halfOf('barn')[1];
  for (const [w, h] of [[0, 15], [7, 15], [-7, 15], [13, 13], [-13, 13], [0, 19], [9, 19], [-9, 19], [16, 17], [-16, 17], [0, 23], [12, 23], [-12, 23], [20, 14], [-20, 14], [20, 22], [-20, 22]]) {
    const x = hub.x + w, y = hub.y - h - deep, foot = [x, y + deep + 2.2];
    if (!clear(...foot, 2) || !even(...foot, 2.2) || roadNear(...foot) < 2.6) continue;
    const at = []; for (const u of [16, 18, 14, 20, 22]) for (let a = 0.12; a < Math.PI; a += 0.33) at.push([x + Math.cos(a) * u, foot[1] + Math.sin(a) * u * 0.8]);
    const arch = at.find((p) => [[0, 0, 1.2], [-ARCH.feet, 0, 0.8], [ARCH.feet, 0, 0.8], ...ARCH.before].every(([a, b, r]) => clear(p[0] + a, p[1] + b, r)) && even(p[0], p[1] + 1, 3) && roadNear(...p) > 3.6 && [-ARCH.feet, ARCH.feet].every((q) => roadNear(p[0] + q, p[1]) > 3));
    if (!arch || !put('house.barn', x, y, 5, { turn: 180, look: 'mountain-pass', name: "the village's storehouse" })) continue;
    mark('village-store', ...foot, 2.6); mark('village-store-wall', x, y + deep);
    footOf(objects, gridAt)(arch); mark('village-arch-0', ...arch); for (const [a, b, r] of [[-ARCH.feet, 0, 1.1], [ARCH.feet, 0, 1.1], [0, 0, 1.3], ...ARCH.before]) wide.shut(arch[0] + a, arch[1] + b, r);
    trodden([[x - 3, foot[1]], [x + 3, foot[1] + 0.6]], 4.4, 'where he stood all night');
    wide.arms(hub).forEach((pts, n) => { if (n < 3) mark(`village-troll-${n}`, ...pts[Math.min(pts.length - 1, 21)]); });
    return true;
  }
  throw new Error('no room for the storehouse on the green');
}

/** u between two of the chain's links, from an arch or a road that it lies buried, and the longest it runs from one arch to the next. */
const LINKS = { each: 2.3, arch: 4.6, road: 4.2, most: 620 };
/**
 * The chain from arch to arch, and the people of the story. `walkable(x, y)`, `joined(from, to)` and `inSpot` as region-scene.mjs has them.
 */
export function tellBell({ spot, hubs, start, edges, objects, xy, mark, put, clear, even, sides, near, order, trodden, taken, walkable, joined, roadNear, dir, inSpot }) {
  const say = [], cook = spot.stronghold;
  /** Somebody beside point i of road e, up the screen from it or down. */
  const stand = (name, stop, e, i, os = [4.8, 5.8, -4.8, -5.8]) => {
    const [ux, uy] = dir(i, e.pts), up = ux > 0 ? 1 : -1, p = e.pts[i];
    for (const o of os) { const q = [p[0] + uy * up * o, p[1] - ux * up * o]; if (!clear(...q, 1) || !even(...q, 1.6)) continue; mark(name, ...p); mark(`${name}-0`, ...q, 0.8); sides(stop, e.pts, i); return true; }
    return false;
  };
  /** The road's point nearest to `want` u from a place, on its own road first, that nobody's place reaches. */
  const by = (name, stop, s, want, more = 0) => {
    const at = edges.filter((e) => !e.track && !e.out).flatMap((e) => e.pts.map((p, i) => ({ e, i, d: Math.abs(dist(p, [s.x, s.y]) - want) + (e === s.e ? 0 : 14) }))).filter((q) => q.i > 6 && q.i < q.e.pts.length - 7 && q.d < 60).sort((a, b) => a.d - b.d);
    return at.some(({ e, i }) => !inSpot(...e.pts[i], 5, more ? s : null) && stand(name, stop, e, i));
  };
  // Kaja on the side of her house that the party comes from
  const home = spot.quilt;
  if (![16, 18, 14, 20, 22, 24, 26].map((k) => home.i - k).filter((i) => i > 5).some((i) => stand('kaja', 'calm-kaja', home.e, i)) && !order.some(({ e, i }) => stand('kaja', 'calm-kaja', e, i))) throw new Error('no place by the road for Kaja');
  const hurt = hubs.find((h) => h.id === 'village'), calm = hubs.find((h) => h.id !== 'village');
  if (!by('anders', 'calm-anders', hurt, hurt.r - 8, 1)) throw new Error('no place for Anders');
  if (!(calm && by('gunvor', 'calm-gunvor', calm, calm.r - 26, 1)) && !by('gunvor', 'calm-gunvor', spot.trollpot, 44)) throw new Error('no place for Gunvor');
  if (!by('sigurd', 'calm-sigurd', spot.trollpot, 60)) say.push('no Sigurd');
  if (!by('torleif', 'calm-torleif', spot.fleeces ?? spot.lastfold ?? spot.watchgraves, 46)) say.push('no Torleif');
  // Thursdays: the washtub in the village, by the arch, with room for it to lie down
  {
    const a = xy('village-arch-0'), at = [[5.4, 2.4], [-6, 3], [6.4, 0.4], [-7, 0.6], [0, 6.4], [5, 6], [-5, 6.6]].flatMap(([x, y]) => [1, 1.35, 1.7].map((k) => [a[0] + x * k, a[1] + y * k])).find((p) => clear(...p, 1.6) && even(...p, 2) && roadNear(...p) > 1);
    if (!at) throw new Error('no place for the washtub');
    const east = at[0] > a[0] ? 1 : -1;
    mark('thursday', ...at); mark('thursday-troll', at[0] + 2.3 * east, at[1] - 0.8, 1.8); mark('thursday-tub', at[0] + 0.2 * east, at[1] + 1.7, 1); mark('thursday-0', at[0] - 1.7 * east, at[1] + 0.9, 0.6); mark('thursday-1', at[0] - 3.9 * east, at[1] - 0.5, 0.6);
    const i = hurt.e.pts.reduce((m, p, n) => (dist(p, at) < dist(hurt.e.pts[m], at) ? n : m), 0); sides('calm-thursday', hurt.e.pts, i);
  }
  // ---- the chain: from the gate to the nearest arch it hasn't been to, and so on through the pass
  const arches = objects.filter((o) => /-arch-\d$/.test(o.id)).map((o) => ({ id: o.id, p: xy(o.id) })), left = new Set(arches), legs = [];
  let from = { id: 'gate', p: [cook.x - 32, cook.y + 17] };
  while (left.size) {
    const to = [...left].sort((a, b) => dist(a.p, from.p) - dist(b.p, from.p))[0];
    left.delete(to);
    const all = (x, y) => dist([x, y], from.p) < 9 || dist([x, y], to.p) < 9;
    const line = cheapest({ from: from.p, most: LINKS.most, done: (x, y) => dist(to.p, [x, y]) < 2.4, enter: () => 0,
      cost: (x, y) => (dist([x, y], [cook.x, cook.y - 8]) < 40 ? 9 : (walkable(x, y) ? 1 : 2.6) + (roadNear(x, y) < 6 ? 1.2 : 0) + (!all(x, y) && !clear(x, y, 1) ? 3 : 0) + 0.2 * Math.sin(x * 0.09) * Math.sin(y * 0.07)) });
    if (line) {
      const pts = smooth(line.at(0) && dist(line[0], from.p) > dist(line.at(-1), from.p) ? [...line].reverse() : line, 5), n = legs.length; let k = 0, run = 0;
      for (let i = 1; i < pts.length; i++) {
        run += dist(pts[i], pts[i - 1]);
        if (run < LINKS.each) continue; run = 0;
        const [x, y] = pts[i];
        // (under a road, in the water and among the things of a place it lies in the ground)
        if (!walkable(x, y) || roadNear(x, y) < LINKS.road || dist(pts[i], from.p) < LINKS.arch || dist(pts[i], to.p) < LINKS.arch || !clear(x, y, 0.9)) continue;
        mark(`chain-${n}-${k++}`, x, y); taken([x, y, 0.9]);
      }
      legs.push(`${to.id.replace(/-arch-\d$/, '')} ${k}`);
    }
    from = to;
  }
  if (legs.length < arches.length - 2) throw new Error('the chain comes to no arch after the other');
  say.push(`the chain's links: ${legs.join(', ')}`);
  return `the supper bell: ${say.join('; ')}`;
}
