/**
 * The test room for the last fight of "The supper bell" (game sim bell.ts): a field below the goblins' log wall in the mountain pass, with an
 * arch of the old chain on either side and one against the gate, and the yard behind the wall, with the larder at its back.
 *
 *   node tools/wilds/bell-scene.mjs            # writes tools/kit/scenes/bell.scene.json
 *   python tools/kit/compile.py bell --room    # then: npm run content:build, in game/
 *
 * Not in the scene, for the game draws them (view3d/bell-place.ts): the logs of the wall, its gate, the tower, the arches and the chain.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const G = 2, W = 46, H = 46, MX = (W * G) / 2, MY = (H * G) / 2;
let seed = 20261231;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const round = (v) => Math.round(v * 100) / 100, spin = () => Math.floor(rnd() * 360);
/** Everything below in sim u: x to the east, y to the south, the gate at (0, 0). */
const FIELD = 28, YARD = -28, half = (y) => (y > 0 ? 22 - Math.max(0, y - 18) * 0.5 : 20) + 1.2 * Math.sin(y * 0.33);
/** Ways in from the sides of the field, and into the back of the yard, long enough that nobody is seen coming. */
const LANES = [[-34, 14, -20, 20], [20, 15, 34, 21], [12, -38, 18, -26], [-1, -38, 4, -26]];
const lane = (x, y) => LANES.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
const field = (x, y) => y > -1 && y <= FIELD + Math.sin(x * 0.3) && Math.abs(x) <= half(y), yard = (x, y) => y <= -1 && y >= YARD && Math.abs(x) <= half(y);
const corners = Array.from({ length: H + 1 }, (_, cy) => Array.from({ length: W + 1 }, (_, cx) => {
  const x = cx * G - MX, y = cy * G - MY;
  return yard(x, y) || (y <= -1 && lane(x, y)) ? 'Y' : field(x, y) || lane(x, y) ? 'G' : y > FIELD - 2 ? 'F' : 'T';
}).join(''));

const objects = [], at = (x, y) => [round((x + MX) / G), round((y + MY) / G)], marker = (id, x, y) => objects.push({ id, kind: 'marker', at: at(x, y) });
for (let k = 0; k < 4; k++) marker(`start-${k}`, -2.4 + (k % 2) * 2.4, 23 + (k >> 1) * 1.8);
marker('gate', 0, 0); marker('troll-home', 16.5, 5);
marker('arch-0', -12.5, 11); marker('arch-1', 13, 15.5); marker('arch-2', 6.6, 1.9); marker('arch-3', 12, -11);
for (const [k, x, y] of [[0, -7, 1.7], [1, -10, 1.7], [2, 13, 1.7], [3, 16, 1.7]]) marker(`wall-${k}`, x, y);
marker('tower', 5, -16); marker('larder', -10, -26); marker('larder-door', -10, -17.5); marker('shaman-0', -1.5, -17); marker('shaman-1', 11, -18);
marker('way-0', -32, 17); marker('way-1', 32, 18); marker('way-2', 15, -36); marker('way-3', 1.5, -36);

let n = 0;
const put = (piece, x, y, more = {}) => objects.push({ id: `${piece.split('.')[1]}-${n++}`, kind: piece.startsWith('setpiece') ? 'setpiece' : 'vignette', piece, at: at(x, y), front: 'S', turn: spin(), ...more });
// (a building is put down by the middle of all its volumes, and the arches' feet are not even about the wall's line)
const wallY = (() => { const ys = JSON.parse(readFileSync(fileURLToPath(new URL('../kit/buildings/bell-palisade.building.json', import.meta.url)), 'utf8')).volumes.flatMap((v) => v.poly.map((p) => p[1])); return (Math.min(...ys) + Math.max(...ys)) / 2 / 0.6; })();
objects.push({ id: 'palisade', kind: 'building', building: 'bell-palisade', name: 'the core of the log wall', at: at(0, wallY), front: 'S', look: 'mountain-pass' });
objects.push({ id: 'larder', kind: 'building', building: 'ox-barn', name: 'the larder', at: at(-10, -25), front: 'S', turn: 180, look: 'mountain-pass' });
// crags and spruces round it, none south of the field, where they would hide it
const placed = [], stands = (piece, x, y) => { // (wholly on the rock, clear of the wall's core and of each other)
  const r = piece === 'dress.crag' ? 4.4 : 2.6;
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r, r], [r, -r], [-r, r], [-r, -r]]) if (field(x + a, y + b) || yard(x + a, y + b) || lane(x + a, y + b) || y + b > FIELD - 2) return;
  if ((Math.abs(y) < 3.4 && Math.abs(x) < 28) || placed.some(([a, b]) => Math.hypot(a - x, b - y) < 3.2)) return;
  placed.push([x, y]); put(piece, x, y);
};
for (let y = YARD + 1; y < FIELD - 3; y += 3.2) for (const s of [-1, 1]) for (const out of [3.2, 6.4, 10]) stands(rnd() < (out > 5 ? 0.45 : 0.25) ? 'dress.crag' : 'setpiece.tree-snowpine', s * (half(y) + out + rnd() * 1.4), y + rnd() * 1.6);
for (const out of [3.4, 7.4]) for (let x = -28; x <= 28; x += 3.6) stands(rnd() < 0.4 ? 'dress.crag' : 'setpiece.tree-snowpine', x + rnd(), YARD - out - rnd() * 1.4);
for (const [x, y] of [[-17, 21.5], [17.5, 9.5], [-18, 6], [6, 21]]) put('dress.lawn-stone', x, y);
for (const [piece, x, y] of [['barrel', -17.2, -18], ['barrel', -16.4, -16.6], ['crates', -2.4, -23.5], ['cauldron', 17, -5.6], ['barrel', 17.2, -3.4], ['planks', -14.5, -7], ['straw-bales', 17, -20.5]]) put(`dress.${piece}`, x, y);

const scene = {
  schema: 1, name: 'bell', G, land: 'pass-high', notes: `Generated by tools/wilds/bell-scene.mjs: the test room for the last fight of The supper bell (?room=bell). Change the script, not this file. Sim x, y = the scene's u less (${MX}, ${MY}).`,
  terraces: [
    { id: 't-rock', glyph: 'T', name: 'the mountain round it', h: 3, mat: 'meadow', edge: 'open', walk: false },
    { id: 't-field', glyph: 'G', name: 'the field before the wall', h: 0, mat: 'meadow', edge: 'open' },
    { id: 't-yard', glyph: 'Y', name: 'the yard behind it', h: 0, mat: 'meadow', edge: 'open' },
    { id: 't-below', glyph: 'F', name: 'the slope below the field', h: 0, mat: 'meadow', edge: 'open', walk: false },
  ],
  corners, objects,
};
const { corners: c, objects: o, terraces, ...head } = scene, // (a line an object, spaced as the map editor writes it)
  spaced = (v) => (Array.isArray(v) ? `[${v.map(spaced).join(', ')}]` : v && typeof v === 'object' ? `{${Object.entries(v).map(([k, q]) => `"${k}": ${spaced(q)}`).join(', ')}}` : JSON.stringify(v)), lines = (l) => l.map((v) => `    ${spaced(v)}`).join(',\n');
writeFileSync(fileURLToPath(new URL('../kit/scenes/bell.scene.json', import.meta.url)), `{\n${Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n  "terraces": [\n${lines(terraces)}\n  ],\n  "corners": [\n${lines(c)}\n  ],\n  "objects": [\n${lines(o)}\n  ]\n}\n`);
