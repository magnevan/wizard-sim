/**
 * The test room for "The lake" (game sim lake.ts, lake-room.ts, landlord.ts; ?room=lake): the whole lake with its floor dry to look at, for the water is
 * the game's own and stands wherever none of the brass arms points. Liv's shore in the west, the goblins' yard in the east, the road
 * between them, and on it the narrow stretch, the drowned street, the square with the church, and the knoll.
 *
 *   node tools/wilds/lake-scene.mjs              # writes tools/kit/scenes/lake.scene.json
 *   python3 tools/kit/compile.py lake --room     # then: npm run content:build, in game/
 *
 * The lake's shape and what stands out of it are LAKE in game/packages/sim/src/lake.ts, in u from the marker `lake-0`; test/lake.test.ts holds the two together.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const G = 2, W = 80, H = 50, OX = W * G / 2, OY = H * G / 2;
/** How high the shores, the church and the knoll stand over the lake's floor, m. */
const SHORE = 3.36;
let seed = 20261230;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const round = (v) => Math.round(v * 100) / 100;
/** u from the lake's middle to the scene's own corners. */
const c = (x, y) => [round((x + OX) / G), round((y + OY) / G)];

/** The lake: |x / a|^4 + |y / b|^4 < 1. */
const A = 53.5, B = 40;
const inLake = (x, y) => (x / A) ** 4 + (y / B) ** 4 < 1;
const inside = (r, x, y) => x >= r[0] && y >= r[1] && x <= r[2] && y <= r[3];
/** What stands as high as the shores: the church's ground, and the knoll by the road. */
const CHURCH = [-2, -37, 30, -16], KNOLL = [34, -28, 44, -16];
const SQUARE = { x: 14, y: 6, r: 16 };
/** Where people walk on the shores: Liv's in the west, the goblins' yard in the east. */
const LIV = [-72, -14, -52, 16], YARD = [52, -16, 74, 16];

const corners = Array.from({ length: H + 1 }, (_, cy) => Array.from({ length: W + 1 }, (_, cx) => {
  const x = cx * G - OX, y = cy * G - OY;
  if (inside(CHURCH, x, y)) return 'C';
  if (inside(KNOLL, x, y)) return 'K';
  if (!inLake(x, y)) return inside(LIV, x, y) || inside(YARD, x, y) ? 'S' : 'F';
  return Math.hypot(x - SQUARE.x, y - SQUARE.y) < SQUARE.r ? 'Q' : 'B';
}).join(''));

const objects = [], marker = (id, x, y) => objects.push({ id, kind: 'marker', at: c(x, y) });
let n = 0;
const put = (piece, x, y, more = {}) => objects.push({ id: `${piece.split('.')[1]}-${n++}`, kind: piece.startsWith('setpiece') ? 'setpiece' : 'vignette', piece, at: c(x, y), front: 'S', ...more });
const loose = (piece, x, y, bearing = Math.floor(rnd() * 360), h = 0) => objects.push({ id: `${piece.split('.')[1]}-${n++}`, kind: 'loose', piece, at: c(x, y), h, bearing });
const house = (building, x, y, front, name, look = 'lake-village') => objects.push({ id: `house-${n++}`, kind: 'building', building, at: c(x, y), front, look, name });

marker('lake-0', 0, 0);
for (let k = 0; k < 4; k++) marker(`start-${k}`, -62 - (k >> 1) * 1.8, -1.2 + (k % 2) * 2.4);
marker('arm-shore', 58, 0); marker('arm-well', SQUARE.x, SQUARE.y);
marker('liv-0', -59, 6.4); marker('reidar-0', 20, -21.6);
// where tenants come out: the houses' doors
[[-27, -6.2], [-20, -6.2], [-8, -6.2]].forEach(([x, y], k) => marker(`door-${k}`, x, y));

// the road over the lake's floor, both its ramps, and the ways up to the church and the knoll
objects.push({ id: 'road-0', kind: 'wear', name: 'the road over the lake floor', w: 5.6, pts: [c(-74, 0), c(-30, 0), c(0, 1)] });
objects.push({ id: 'road-1', kind: 'wear', name: 'the road on to the goblins\' yard', w: 5.6, pts: [c(28, 1), c(52, 0), c(76, 0)] });
// (a country road's ruts: with them the game draws the shores as its country lands, their banks of painted rock under turf)
objects.push({ id: 'rut-0', kind: 'rut', lawn: true, pts: [c(-76, 0), c(-54, 0)] }, { id: 'rut-1', kind: 'rut', lawn: true, pts: [c(54, 0), c(76, 0)] });
const flight = (id, name, head, more) => objects.push({ id, kind: 'flight', name, head, ...more });
flight('ramp-w', "the road down from Liv's shore", [c(-53, -4), c(-53, 4)], { style: 'ramp', gradient: 0.45, mat: 'meadow', bare: true });
flight('ramp-e', "the road down from the goblins' yard", [c(53, -4), c(53, 4)], { style: 'ramp', gradient: 0.45, mat: 'meadow', bare: true });
flight('church-steps', 'the church steps', [c(10, -15), c(18, -15)], { top: 'C', bottom: 'Q', out: 'S' });
flight('knoll-way', 'the way up the knoll', [c(36, -15), c(40, -15)], { style: 'ramp', gradient: 0.56, mat: 'meadow', bare: true });

// the drowned street
house('village-townhouse', -27, -11, 'S', 'the first house of the drowned street');
house('village-inn', -17.5, -11, 'S', 'the inn of the drowned street');
house('village-farmhouse', -8, -11, 'S', 'the last house before the square');
house('village-hut', -24, 12, 'N', 'a small house across the street');
house('village-hut', -14, 12, 'N', 'another across the street');
house('lake-church', 14, -30, 'S', 'the church', 'lake-church');
put('dress.washing-line', -19, 5.4); put('dress.barrel', -12.8, -5.6); put('dress.crates', -23.2, -6); put('dress.bench', -4.4, -5.8);
put('dress.planter-bowl', 8.4, -20.4); put('dress.planter-bowl', 19.6, -20.4);
put('dress.fallen-bed', -8, 6.2); put('dress.trunks', -28.5, 6);

// Liv's shore and the goblins' yard
put('dress.fishing-boat', -60, 11); put('dress.mooring-post', -57, 9); put('dress.fish-rack', -64, -7.6); put('dress.signpost', -58, -8.4);
put('dress.goblin-tent', 66, -9); put('dress.goblin-tent-hides', 70, 8.4); put('dress.cooking-pot', 64.4, 7.4); put('dress.loot-cart', 60.6, -9.6); put('dress.leaning-stakes', 57.4, 9.4);
// what the lake left on its floor
for (const [x, y] of [[-40, -9], [-34, 13], [-8, 20], [44, 12], [36, 18], [-44, 10], [26, 26], [-20, -26], [48, -22]]) loose(rnd() < 0.5 ? 'dress.dry-boulder' : 'dress.lawn-stone', x, y);
// the shores, from the picture: bushes in flower close to the water, trees where they hide nothing
for (let k = 0; k < 60; k++) {
  const a = (k / 60) * Math.PI * 2, r = 1.06 + rnd() * 0.06, s = Math.sign(Math.cos(a)) * Math.sqrt(Math.abs(Math.cos(a))), t = Math.sign(Math.sin(a)) * Math.sqrt(Math.abs(Math.sin(a))), x = A * r * s, y = B * r * t + (t > 0 ? 1.5 : -1.5);
  if (Math.abs(y) < 13 || Math.abs(y) > H - 3) continue;
  const roll = rnd();
  put(y < 0 && roll < 0.34 ? 'setpiece.tree-birch' : roll < 0.55 ? 'setpiece.bush-lilac' : roll < 0.75 ? 'setpiece.bush-white' : 'dress.lawn-stone', x, y);
}

const scene = {
  schema: 1, name: 'lake', G, notes: `Generated by tools/wilds/lake-scene.mjs: the test room for The lake (?room=lake). Change the script, not this file. Sim x, y = the scene's u less (${OX}, ${OY}).`,
  terraces: [
    { id: 't-far', glyph: 'F', name: 'the shores nobody walks on', h: SHORE, mat: 'meadow', edge: 'open', walk: false },
    { id: 't-shore', glyph: 'S', name: "Liv's shore and the goblins' yard", h: SHORE, mat: 'meadow', edge: 'open' },
    { id: 't-bed', glyph: 'B', name: 'the floor of the lake', h: 0, mat: 'earth', edge: 'open' },
    { id: 't-square', glyph: 'Q', name: 'the square', h: 0, mat: 'weathered', edge: 'open' },
    { id: 't-church', glyph: 'C', name: "the church's ground, as high as the lake", h: SHORE, mat: 'weathered', edge: 'open' },
    { id: 't-knoll', glyph: 'K', name: 'the knoll by the road', h: SHORE, mat: 'meadow', edge: 'open' },
  ],
  corners,
  objects: [...objects,
    { id: 'square-round', kind: 'round', name: 'the square, a true circle', centre: c(SQUARE.x, SQUARE.y), r: SQUARE.r / G, terrace: 't-square' },
    { id: 'trees-t-far', kind: 'scatter', name: 'the woods round the lake', terrace: 't-far', pieces: ['setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-birch'], spacing: 7, margin: 7, seed: 7 }],
};
const { corners: grid, objects: o, terraces, ...head } = scene, // (a line an object, spaced as the map editor writes it)
  spaced = (v) => (Array.isArray(v) ? `[${v.map(spaced).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, q]) => `"${k}": ${spaced(q)}`).join(', ')}}` : JSON.stringify(v)), lines = (l) => l.map((v) => `    ${spaced(v)}`).join(',\n');
writeFileSync(fileURLToPath(new URL('../kit/scenes/lake.scene.json', import.meta.url)), `{\n${Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n  "terraces": [\n${lines(terraces)}\n  ],\n  "corners": [\n${lines(grid)}\n  ],\n  "objects": [\n${lines(o)}\n  ]\n}\n`);
