/**
 * The land of "The oath" (land-story.mjs `oath`; sim oath-land.ts): seven knights stood where their stones lay for three hundred years, until
 * a man who counts miles used the stones for a road. All of the story's ground is here: its trouble, what each of its places needs and has
 * lying on it, the king's hollow in its hill, the crown cut in the chalk, the white paths his army treads to it, and where its people wait.
 *
 * The hollow is the fight's own room (kit/scenes/oath.scene.json): what stands in it and round its way out is read from there and set down
 * here, so the two can't come apart. why: code/2026-12-30-the-oaths-hollow-is-read-from-its-room
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dist } from './route.mjs';
import { cheapest, smooth } from './ways.mjs';

/** The trouble (land-story.mjs TROUBLES). `must` is laid by planOath, with the houses its knights stand at. */
export const OATH_TROUBLE = {
  cause: 'hollow', tracks: ['hollow'], hub: 'besieged', people: 'dead', land: 'chalk', often: 3, must: 'cutting',
  roads: ['smallbarrows', 'bridge', 'whitepath', 'steinar', 'stonecamp', 'sheepfold', 'crossfire', 'cutting'], odd: ['hold', 'apiary'],
};

/** What ground its places need (roads.mjs PLACES). */
export const OATH_PLACES = {
  hollow: { on: 'track', r: 44 }, cutting: { on: 'road', r: 20 }, whitepath: { on: 'road', r: 21 },
  sheepfold: { on: 'verge', r: 18, off: 12 }, stonecamp: { on: 'verge', r: 18, off: 12 }, steinar: { on: 'verge', r: 19, off: 13 }, smallbarrows: { on: 'verge', r: 16, off: 11 },
};

/** u: the hollow's own radius; from its middle down to the track that passes its way out; out to where its hill has run down into the land. */
export const HOLLOW = { r: 25, track: 45, out: 51 };
/** The hill round the north of it: shelves high, u from the middle at which it is highest until, and u south of the middle where it is still as high and where it has run out. */
const HILL = { high: 2, crest: 33, from: 2, to: 13 };
/** The crown cut in the chalk on the slope west of the way in, with the road up passing just below it: its middle from the hollow's, u from there to its side and to its top, u to either side that its swords stand at, and shelves the slope rises over it, away from the camera. view3d/oath-land.ts draws it from its marker. */
const FIGURE = { x: -24, y: 35.4, w: 10.5, h: 5.4, swords: 15.2, rise: 1 };
/** Does (x, y), from the hollow's middle, lie on the figure or within `more` u of it? */
const onFigure = (x, y, more = 0) => Math.abs(x - FIGURE.x) < FIGURE.swords + more && Math.abs(y - FIGURE.y) < FIGURE.h + more;
/** u from the land's edge that the middle of a place of the story is at the least: nobody there looks out over the end of the world. */
export const OATH_EDGE = 36;
/** The white cutting the road goes through: u of it along the road to either side of its middle, u from the road to its walls, and shelves high up the screen from it and down. */
const CUT = { half: 11, runs: 7, off: 7, up: 2, down: 1 };
const ease = (t) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };

/** Shelves the ground stands over the hollow's floor at (x, y) from its middle. */
export function hollowUp(x, y) {
  const d = Math.hypot(x, y);
  if (d < HOLLOW.r + 0.6) return 0;
  const hill = HILL.high * (1 - ease((d - HILL.crest) / (HOLLOW.out - HILL.crest))) * (1 - ease((y - HILL.from) / (HILL.to - HILL.from)));
  const u = (y - FIGURE.y) / FIGURE.h, v = (x - FIGURE.x) / FIGURE.w, slope = y > HILL.to && Math.abs(v) < 1.65 ? FIGURE.rise * (1 - ease((u + 1) / 2)) * (1 - ease((Math.abs(v) - 1.1) / 0.55)) * ease((u + 2.4) / 1.3) : 0;
  return Math.max(hill, slope);
}
/** Is this the hill's own face and top, where nobody walks: whoever stood up there would shoot down on him? */
export const hollowShut = (x, y) => { const d = Math.hypot(x, y); return d >= HOLLOW.r + 0.6 && d < 41 && y < HILL.to - 1; };
/** Shelves the ground stands over the road in the cutting, `along` it from its middle and `off` it (up the screen is more than 0). */
export const cutUp = (along, off) => (Math.abs(off) < CUT.off ? 0 : (off > 0 ? CUT.up : CUT.down) * (1 - ease((Math.abs(along) - CUT.half) / CUT.runs)) * (1 - ease((Math.abs(off) - CUT.off - 6) / 12)));

/** Whether each of its places is there, and near enough to where it should be: the cutting near where the party comes in, the knights between it and the hill. */
export function planOath({ slots, start, room, take, cause }) {
  const dir = (e, i) => { const a = e.pts[Math.max(0, i - 4)], b = e.pts[Math.min(e.pts.length - 1, i + 4)], d = dist(a, b) || 1; return (b[0] - a[0]) / d; };
  const far = (q) => q.e.a.far + q.i * 2, first = (e) => e.a === start;
  // (a road into the picture's side: both walls of the cutting show, and so does he between them)
  const want = slots.filter((q) => far(q) > 64 && far(q) < 400 && Math.abs(dir(q.e, q.i)) > 0.72).sort((a, b) => (first(b.e) - first(a.e)) * 60 + Math.abs(far(a) - 130) - Math.abs(far(b) - 130));
  for (const { e, i } of want) { const s = room('cutting', e, i); if (s && dist([s.x, s.y], [cause.x, cause.y]) > 110) { take(s); return s; } }
  return null;
}

const ROOM = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kit', 'scenes', 'oath.scene.json'), 'utf8'));
/** The room's own things that belong to its bridge and river, or only fill it: a land has its own. */
const ITS_OWN = /^(start|row|behind|river|path-1$|green-(0|1|2|3|4)$|green-(7|10|11|12)$|flowers-(0|1|2|3|4|5|8|9)$|stone-(0|1)$)/;

/** What lies at each of its places (places.mjs LAY; its own helpers are handed over). A place is laid by [u along the road, u up the screen from it]. */
export function oathLay({ put, mark, beside, marks, things, fence, fire, bare, trodden, objects, at, say, wide }) {
  const toRoad = (s) => (Math.atan2(-s.nx, s.ny) * 180 / Math.PI + 360) % 360;
  /** A house up the screen from the road, its door to it: the first of these that has room. Gives [d, o] of its middle, or null. */
  const house = (s, names, spots, more) => { for (const name of names) for (const [d, o] of spots) if (put(`house.${name}`, ...beside(s, d, o), 6, { turn: Math.round(toRoad(s)), look: 'chalk-hills', ...more })) return [d, o]; return null; };
  /** Where a stone of the seven lay: a flat place in the grass, bare chalk, as long as a man. */
  const bed = (s, d, o) => bare(s, 2.6, [d - 0.8, o], [d + 0.8, o]);
  /** The flat stone a knight sets up beside him (view3d/oath-land.ts draws it, and takes it from there when he goes up). */
  const stone = (s, name, d, o) => mark(`${name}-stone-0`, ...beside(s, d, o), 0.9);
  return {
    hollow(s) {
      const g = ROOM.G, mid = ROOM.objects.find((o) => o.id === 'hollow-0').at, there = ([i, j]) => [s.x + (i - mid[0]) * g, s.y + (j - mid[1]) * g];
      mark('hollow', s.x, s.y);
      for (const o of ROOM.objects) {
        if (ITS_OWN.test(o.id)) continue;
        if (o.kind === 'wear') trodden(o.pts.map(there), o.w, o.name);
        else if (o.kind === 'marker') mark(o.id, ...there(o.at));
        else if (o.kind !== 'fence' && onFigure(...there(o.centre ?? o.at).map((v, q) => v - (q ? s.y : s.x)), 2)) continue; // (nothing grows on the crown)
        // (as it stands in the room, to the hundredth: nothing here asks whether there is room for it)
        else if (o.kind === 'round') objects.push({ ...o, centre: at(...there(o.centre)), terrace: `t-hollow-${`${s.level}`.replace('-', 'm')}` });
        else if (o.kind === 'fence') objects.push({ ...o, pts: o.pts.map((p) => at(...there(p))) });
        else objects.push({ ...o, at: at(...there(o.at)), swap: false });
      }
      // (from the bank down to the track)
      trodden([[0, 30], [0, 38], [0, HOLLOW.track]].map(([x, y]) => [s.x + x, s.y + y]), 5, 'the white path down to the road');
      // the crown in the chalk: nothing grows or lies on it. (The game draws it; the bare ground under it keeps the turf's own stones and tufts off)
      const cut = (pts, w) => trodden(pts.map(([x, y]) => [s.x + FIGURE.x + x, s.y + FIGURE.y + y]), w, 'under the crown in the chalk');
      for (const [y, w] of [[1.2, 1.5], [3.9, 1.4]]) cut([[-8.5, y], [8.5, y]], w);
      for (const k of [-2, -1, 0, 1, 2]) cut([[k * 4.7, 1.2], [k * 5, -3]], 0.9);
      for (const x of [-13.6, 13.6]) cut([[x, -3.4], [x, 4]], 0.5);
      for (let x = -FIGURE.swords; x <= FIGURE.swords; x += 4.3) for (const y of [-2.8, 2.8]) wide.shut(s.x + FIGURE.x + x, s.y + FIGURE.y + y, 4.8);
      mark('figure', s.x + FIGURE.x, s.y + FIGURE.y);
      wide.shut(s.x, s.y, HOLLOW.r + 1); for (const y of [30, 36, 42]) wide.shut(s.x, s.y + y, 7);
      // where the knights he has kept shut in with stand when it is over, and Yrsa's own stone
      for (let k = 0; k < 7; k++) mark(`rest-${k}`, s.x + 15 + (k % 4) * 3.1 + (k > 3 ? 1.5 : 0), s.y + 24.5 + (k > 3 ? 4 : 0), 0.9);
    },
    cutting(s) {
      // the road goes through the chalk here, two carts wide, and he stands in the middle of it with his stone on the grass he had to leave
      mark('cutting', ...beside(s, 0, 0)); marks(s, 'cutting', [[2, 0]]);
      stone(s, 'cutting', 3.6, 3.4);
      things(s, [['chalk-boulder', -15, 9.6, 2], ['chalk-boulder-low', 15.4, 9, 1.8], ['chalk-boulder-low', -14.8, -8.6, 1.8]]);
      bare(s, 5, [-13, 0], [13, 0]);
    },
    doorbridge(s) {
      // the dead stand on it in a row, a door each. The party may come from either end, so both have what they need
      const end = s.over.far;
      mark('doorbridge', s.x, s.y); mark('doorbridge-0', s.x, s.y);
      [-1, 1].forEach((k, n) => { mark(`doorbridge-end-${n}`, s.x + s.ux * k * end, s.y + s.uy * k * end); mark(`doorbridge-from-${n}`, ...s.e.pts[s.i + k * Math.ceil((end + 24) / 2)]); });
    },
    sheepfold(s) {
      // two brothers were laid on either side of a gate, and still keep it. The stones are Steinar's gateposts now
      mark('sheepfold', s.x, s.y);
      const M = 14, ring = (d, o) => beside(s, d, o);
      for (const k of [-1, 1]) fence('fold', [[3.2, M - 7], [8.6, M - 6.4], [10.4, M], [8.4, M + 6.4], [2.4, M + 8]].map(([d, o]) => ring(d * k, o)), "the sheepfold's dry stone wall", 0.95, 'field');
      fence('fold-in', [[-3.4, M - 1.4], [3.4, M - 1.4]].map(([d, o]) => ring(d, o)), 'a wall inside the fold, for sorting sheep', 0.95, 'field');
      marks(s, 'sheepfold', [[-1.3, M - 5.4], [1.7, M - 5]]);
      stone(s, 'sheepfold', -3.6, M - 8.6); mark('sheepfold-stone-1', ...ring(3.6, M - 8.6), 0.9);
      things(s, [['hay-rick', 6, M + 3, 1.7], ['washing-line', -13, 9, 1.4], ['buckets', -6.4, M + 2, 0.8]]);
      bare(s, 7, [-5, M], [5, M]); bare(s, 4, [0, 2], [0, M - 5]);
    },
    stonecamp(s) {
      // goblins dug one of the seven up for a table, and had just sat down to eat at it
      mark('stonecamp', s.x, s.y);
      const M = 13;
      marks(s, 'stonecamp', [[0, M], [-6.4, M - 5], [6.6, M - 5.4], [-9, M + 1], [9.4, M + 0.4], [-5, M + 6.4], [5.4, M + 6.2], [0, M - 7.4]]);
      stone(s, 'stonecamp', 0, M + 2.4);
      fire(s, -4.6, M + 2);
      things(s, [['goblin-tent', -11, M + 6, 2.6, { turn: 'S', live: true }], ['goblin-tent', 0, M + 10.6, 2.6, { turn: 'S', live: true }], ['goblin-tent', 11, M + 6, 2.6, { turn: 'S', live: true }], ['camp-stool', -2.4, M + 4, 0.6], ['camp-stool', 2.6, M + 4, 0.6], ['stolen-sacks', 7.6, M + 3, 1.2], ['skull-pole', -7.6, M - 8, 0.6]]);
      bare(s, 11, [-3, M], [3, M]);
    },
    steinar(s) {
      // the house of the man who measured the road, with his doorstep, his yard and a door that will soon be somebody's shield
      mark('steinar', s.x, s.y);
      const got = house(s, ['croft', 'farmhouse', 'hut'], [[0, 25], [2, 26], [-2, 26], [0, 27.5]], { name: "Steinar's house" });
      if (!got) throw new Error("no room for Steinar's house");
      marks(s, 'steinar', [[7.4, 12.6], [-1.6, 16.4], [1.6, 16.6], [0, 14.6], [-4.4, 14.4], [4.6, 15], [-6, 11]]);
      stone(s, 'steinar', 9.4, 14.2);
      mark('steinar-home', ...beside(s, 0, 8)); mark('calm-steinar-0', ...beside(s, -4.2, 17.2), 0.8);
      const post = (n) => ({ turn: 'S', name: `a milestone of Steinar's: ${n}` });
      things(s, [['headstone-round', -9.6, 11, 0.7, post(1)], ['headstone-round', -11, 12.4, 0.7, post(2)], ['planks', 11.6, 18, 1.8], ['draw-well', -11.6, 17.4, 1.6]]);
      for (const k of [-1, 1]) fence('steinar', [[5, 5.4], [13.6, 6.4], [14.6, 14]].map(([d, o]) => beside(s, d * k, o)), "Steinar's garden wall", 0.95, 'field');
      bare(s, 9, [-4, 12], [5, 12]); bare(s, 3, [0, 1], [0, 18]);
    },
    whitepath(s) {
      // the levy on their way up with a cart of forks and doors, along the road and then off it over the grass
      mark('whitepath', ...beside(s, 0, 0)); marks(s, 'whitepath-from', [[-34, 0], [34, 0]], 0); marks(s, 'whitepath-walk', [-18, -12, -6, 0, 6, 12, 18].map((d) => [d, 0]), 0);
      const cart = (d, o) => put('dress.cart', ...beside(s, d, o), 2, { keep: -9, name: 'a cart with forks and doors (view3d/oath-land.ts loads it)', turn: Math.round(Math.atan2(s.uy, s.ux) * 180 / Math.PI + 360) % 360 });
      if (![[9, 3.4], [9, 4.4], [6, 4.4], [12, 4.4]].some(([d, o]) => cart(d, o) && (mark('whitepath-cart', ...beside(s, d, o)), true))) throw new Error('no room for the cart of doors');
    },
    smallbarrows(s) {
      // three small barrows. The one in the middle is their drummer's: he sits by it, and as long as he drums the others keep getting up
      mark('smallbarrows', s.x, s.y);
      const M = 13;
      [[-5.4, M + 2.4], [0, M + 5], [5.6, M + 2]].forEach(([d, o], k) => put('dress.stone-tomb', ...beside(s, d, o), 1.8, { keep: -9, turn: [20, 90, 170][k], name: ['a small barrow', "the drummer's barrow", 'a small barrow'][k] }));
      marks(s, 'smallbarrows', [[0, M + 1.6], [-5, M - 2], [5, M - 2.4], [0.4, M - 5]]);
      marks(s, 'smallbarrows-grave', [[-6.6, M - 0.6], [-3.6, M - 1.4], [3.4, M - 1.2], [6.8, M - 1], [-1.6, M - 3.6], [1.8, M - 3.8]], 0);
      for (const [d, o] of [[-6.6, M - 0.6], [-3.6, M - 1.4], [3.4, M - 1.2], [6.8, M - 1]]) bare(s, 1.6, [d - 0.5, o], [d + 0.5, o]);
      things(s, [['headstone-cross', -9.4, M + 4, 0.7], ['headstone-broken', 9.4, M + 4.4, 0.7]]);
      bare(s, 6, [-4, M - 2], [4, M - 2]); bed(s, 0, M + 1.6);
    },
  };
}

/** u between two of the things his army leaves lying along a white path, and the longest path it treads. */
const DROPS = 9, FAR = 420;
/**
 * The white paths from everywhere the dead got up to the king's hill, and the people of the story. `stand` as the furrow has it.
 * `way(from, to)`: open ground from a point to another as a line, or null.
 */
export function tellOath({ spot, hubs, start, edges, mark, put, clear, even, sides, near, order, trodden, taken, walkable, joined, roadNear, dir, beside, inSpot }) {
  const say = [], hill = spot.hollow, foot = [hill.x, hill.y + HOLLOW.track - 3];
  /** Somebody beside point i of road e, up the screen from it or down, `o` u off. */
  const stand = (name, stop, e, i, os = [4.8, 5.8, -4.8, -5.8]) => {
    const [ux, uy] = dir(i, e.pts), up = ux > 0 ? 1 : -1, p = e.pts[i];
    for (const o of os) { const q = [p[0] + uy * up * o, p[1] - ux * up * o]; if (!clear(...q, 1) || !even(...q, 1.6)) continue; mark(name, ...p); mark(`${name}-0`, ...q, 0.8); sides(stop, e.pts, i); return { p, q, ux, uy, up, off: (d, a) => [p[0] + uy * up * a + ux * d, p[1] - ux * up * a + uy * d] }; }
    return null;
  };
  // Ingrid, her cart and the cake, on the side of the cutting that the party comes from
  const cut = spot.cutting, low = [14, 16, 18, 12, 20, 22].map((k) => cut.i - k).filter((i) => i > 4);
  let ingrid = null;
  for (const i of low) { ingrid = stand('ingrid', 'calm-ingrid', cut.e, i, [4.6, 5.4, 6.4, -4.8, -5.8]); if (ingrid) break; }
  if (!ingrid) throw new Error('no place by the road for Ingrid');
  if (![[3.4, 5.6], [-3.4, 5.6], [3.6, 6.6], [-3.6, 6.6], [4, -5.6], [-4, -5.6]].some(([d, a]) => { const q = ingrid.off(d, a); return put('dress.cart', ...q, 2, { keep: 0.6, level: 2, name: "Ingrid's cart, with the cake (view3d/oath-land.ts)", turn: 90 }) && (mark('ingrid-cart', ...q), true); })) throw new Error("no room for Ingrid's cart");
  sides('calm-steinar', spot.steinar.e.pts, spot.steinar.i);
  // in the besieged village: Aksel, who lost his door, and afterwards the wedding in its street, between the knights
  const beset = hubs.find((h) => h.id === 'besieged'), calm = hubs.find((h) => h.id !== 'besieged');
  const edge = (name, stop, h, least) => {
    const at = edges.filter((e) => !e.track && !e.out && (e.a === h.node || e.b === h.node)).flatMap((e) => e.pts.map((p, i) => ({ e, i, d: dist(p, [h.x, h.y]) })).filter((q) => q.i > 6 && q.i < e.pts.length - 7 && q.d > least && q.d < h.r + 50)).sort((p, q) => Math.abs(p.d - h.r + 10) - Math.abs(q.d - h.r + 10));
    return at.some(({ e, i }) => !inSpot(...e.pts[i], 6, h) && stand(name, stop, e, i, [4.8, -4.8, 5.8, -5.8, 7, -7]));
  };
  if (!edge('aksel', 'calm-aksel', beset, 20)) throw new Error('no place for Aksel');
  if (calm && !edge('berta', 'calm-berta', calm, 16)) say.push('no Berta');
  {
    // (the street: a straight bit of the village's own road, with the four who are glad in the middle of it and three knights to either side)
    const at = beset.e.pts.map((p, i) => ({ p, i, d: dist(p, [beset.x, beset.y]) })).filter((q) => q.i > 10 && q.i < beset.e.pts.length - 2 && q.d > 6 && q.d < 40).sort((a, b) => a.d - b.d), flat = at.find(({ i }) => { const [ux] = dir(i, beset.e.pts); return Math.abs(ux) > 0.6; }) ?? at[0], i = flat.i;
    const [ux, uy] = dir(i, beset.e.pts), on = (d, o) => [flat.p[0] + ux * d - uy * o, flat.p[1] + uy * d + ux * o];
    mark('wedding', ...flat.p); [[-0.4, -0.6], [0.6, 0.9]].forEach((q, n) => mark(`wedding-${n}`, ...on(...q), 0.7)); sides('calm-wedding', beset.e.pts, i);
    // (they walk between the rows and back, and the cake waits at the end)
    [-5, 4.4].forEach((d, n) => mark(`wedding-aisle-${n}`, ...on(d, 0))); mark('wedding-cake', ...on(7.4, -0.4));
    for (let k = 0; k < 7; k++) mark(`honour-${k}`, ...on(((k >> 1) - 1) * 2.6 + (k === 6 ? 2.6 : 0), (k % 2 ? 1 : -1) * 2.9));
  }
  // ---- the white paths
  const paths = [], open = (x, y) => walkable(x, y) && !inSpot(x, y, 1, null);
  for (const id of ['smallbarrows', 'whitepath', 'steinar', 'cutting', 'besieged', 'crossfire']) {
    const s = spot[id];
    if (!s) continue;
    const home = (x, y) => dist([s.x, s.y], [x, y]) < s.r + 3, there = (x, y) => dist([hill.x, hill.y], [x, y]) < hill.r + 4;
    const line = cheapest({ from: foot, most: FAR, done: (x, y) => dist([s.x, s.y], [x, y]) < s.r + 2, enter: joined,
      // (over the grass and not by the road: they go straight, and see no reason for a road; and where one path lies the next army takes it too)
      cost: (x, y) => (!walkable(x, y) || !(open(x, y) || home(x, y) || there(x, y)) || (there(x, y) && y < hill.y + 34) || onFigure(x - hill.x, y - hill.y, 2.2) || (!there(x, y) && !clear(x, y, 1.2)) ? Infinity : (roadNear(x, y) < 9 ? 1.7 : 1) * (paths.some((p) => p.pts.some((q) => dist(q, [x, y]) < 2.4)) ? 0.55 : 1) + 0.12 * Math.sin(x * 0.17) * Math.sin(y * 0.13)) });
    if (!line) continue;
    paths.push({ id, pts: smooth(line, 4) });
  }
  if (paths.length < 2) throw new Error("no way over the grass to the king's hill");
  // (by the hill they run into the track that was there before them)
  const laid = edges.filter((e) => e.track).flatMap((e) => e.pts).filter((p) => dist(p, [hill.x, hill.y]) < 75);
  for (const { id, pts } of paths) {
    // (what an earlier one has worn already isn't worn again)
    let run = [], joins = false;
    const wear = () => { if (run.length > 2) trodden(run.filter((_, k) => k % 3 === 0 || k === run.length - 1), 2.2, 'a white path the levy trod'); run = []; };
    for (const p of pts) {
      // (two of them side by side are one path, and the later one runs into it)
      const old = laid.reduce((a, q) => (dist(p, q) < (a ? dist(p, a) : 3.4) ? q : a), null);
      run.push(old ?? p); if (old) { if (!joins || run.length > 8) wear(); run = [old]; joins = true; } // (nor does it leave the other for a few steps)
    }
    wear(); laid.push(...pts); for (const [x, y] of pts) if (dist([x, y], foot) > 6) taken([x, y, 1.7]);
    // where they put their forks and doors down when they are sent home, in rows along it
    for (let k = 6, n = 0; k < pts.length - 4; k += Math.round(DROPS / 2)) { const a = pts[k - 2], b = pts[k + 2], d = dist(a, b) || 1, q = [pts[k][0] - ((b[1] - a[1]) / d) * 2.1, pts[k][1] + ((b[0] - a[0]) / d) * 2.1]; if (walkable(...q) && roadNear(...q) > 4 && !inSpot(...q, 0, null)) mark(`left-${id}-${n++}`, ...q); }
  }
  say.push(`white paths from ${paths.map((p) => `${p.id} ${Math.round(p.pts.length * 2.2)} u`).join(', ')}`);
  return `the oath: ${say.join('; ')}`;
}
