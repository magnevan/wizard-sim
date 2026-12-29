/**
 * The small things people, goblins and the woods left lying (tools/kit/fit_finds.py), set where each belongs: a chopping block at a door, washing by
 * a house, bones and tent pegs in a camp, a milestone by the road, roots of a fallen tree at the wood's edge. Runs last, on ground nothing else took,
 * from its own dice, so that everything else on a land stands where it stood without it. A land's scene is made by region-scene.mjs or trip-scene.mjs.
 * why: code/2026-12-27-finds-on-one-sheet
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Terrain, dist } from './route.mjs';

const KIT = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'kit', 'kit.json'), 'utf8')).pieces;
const BEARING = { N: 0, E: 90, S: 180, W: 270 };
/** u between two of the same find: seen twice in one picture it is a copy. */
const APART = 60;

const DOOR = ['chopping-block', 'boots-and-broom', 'wash-tub', 'herb-pots', 'baskets', 'cracked-pot', 'grindstone', 'firewood', 'toy-cart'];
const YARD = ['washing-line', 'straw-hives', 'turf-stack', 'handcart', 'sawhorse', 'stone-trough', 'hay-rick'];
/** In a town whose people left between one evening and the next. */
const HURRY = ['toppled-chair', 'spilled-apples', 'rocking-horse', 'spilled-barrow', 'baskets', 'cracked-pot'];
/** By the lamps of such a town. */
const STREET = ['street-brazier', 'candle-crate', 'alarm-bell', 'door-barrier', 'hand-lanterns'];
const TENTS = ['goblin-tent-hides', 'goblin-tent-branch', 'goblin-awning', 'goblin-tent-boot', 'goblin-tent-boat'];
const CAMP = ['tent-pegs', 'gnawed-bones', 'stolen-sacks', 'drying-hide', 'cold-fire-ring'];
/** By a road; the pairs lie together. */
const ROAD = [['milestone'], ['broken-wheel'], ['campfire-ring', 'bedroll', 'cooking-pot'], ['mender-stones'], ['ribbon-pole'], ['stone-heap'], ['milestone'], ['old-gatepost']];
const FIELD = ['molehills', 'field-stones', 'molehills', 'field-stones', 'stone-heap'], BARE = ['field-stones', 'field-stones', 'stone-heap'];
/** Beside sown ground, where somebody works. */
const FARM = ['scarecrow', 'hay-rick', 'handcart', 'stone-heap'];
const EDGE = ['charm-line', 'mushroom-basket', 'charcoal-mound', 'split-log', 'dead-branch', 'mossy-stump', 'root-plate', 'shelf-log', 'dead-branch', 'dead-snag', 'sawhorse', 'mossy-stump', 'firewood'];
/** What a land adds of its own: at its doors, by its roads, on its open ground. */
const OWN = {
  chalk: { door: ['wool-hurdle', 'fleece', 'yoke-buckets'], road: [['chalk-sheep']], field: [['wool-hurdle'], ['shepherds-stool', 'fleece'], ['yoke-buckets'], ['chalk-sheep'], ['sarsen'], ['sarsen']] },
  pass: { door: ['snow-shovel', 'small-sled', 'ice-barrel', 'snowman'], road: [['flag-cairn'], ['flag-cairn'], ['small-sled']], field: [['flag-cairn']] },
};
/** The pass's bedrock: ribs of slate a few together, all lying the way the rock is folded, at a slant to the wind (land-look.ts). Low enough to walk over. */
const SLATE = ['slate-rib', 'slate-hump', 'slate-split', 'slate-rib', 'slate-fan', 'slate-turf', 'slate-hump'], FOLD = [0.93, -0.37];
const WATER = ['stream-boulders', 'fish-trap', 'stream-boulders'];

/**
 * `near(x, y, r)`: things already taken ([x, y, r]) round a place; `hides(x, y)`: would it stand in a fight's picture; `fight(x, y)`: is
 * that where people fight, off which everything solid stays; `kindAt`: the ground's letter
 * (G open ground, T wood); `wet(x, y)`: is that water; `roads`: the roads' points, u; `land`: chalk or pass, the lands without woods.
 */
export function strewFinds({ objects, seed, G, x0, y0, W, H, near, take, even, hides, fight, kindAt, wet, roadNear, trackNear, roads, halfOf, plan, land = null }) {
  const rnd = Terrain.mulberry(Terrain.hashSeed(`${seed}/finds`)), laid = [];
  const size = (what) => { const k = KIT[`dress.${what}`]; return (k.shape === 'round' ? Math.max : Math.hypot)(...k.footprint) / 2; }, here = (o) => [x0 + o.at[0] * G, y0 + o.at[1] * G];
  const deck = (of) => { let left = []; return () => { if (!left.length) left = of.map((v) => [rnd(), v]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); return left.pop(); }; };
  /** Stands one there if there is room: `own` are points of the house or tent it belongs to, which it may stand close to. */
  const lay = (what, x, y, turn, { own = [], road = 1.6, apart = APART, open = false, room = 0.5 } = {}) => {
    const r = size(what), low = KIT[`dress.${what}`].walked;
    if (x < x0 + 10 || y < y0 + 10 || x > x0 + W * G - 10 || y > y0 + H * G - 10 || (open ? hides(x, y) : !low && fight(x, y))) return false;
    if (roadNear(x, y) < r + road || trackNear(x, y) < r + 1.2 || !even(x, y, Math.max(1.2, r + 0.3), true)) return false;
    for (const t of near(x, y, r + 9)) if (!own.some((p) => dist(p, t) < 0.1) && dist(t, [x, y]) <= t[2] + r + (low ? 0.1 : room)) return false;
    if (walls.some((h) => Math.hypot(...[[h.s, h.w], [h.f, h.d]].map(([n, e]) => Math.max(0, Math.abs((x - h.p[0]) * n[0] + (y - h.p[1]) * n[1]) - e))) < r + 0.2)) return false;
    if (laid.some((q) => q.what === what && dist(q.p, [x, y]) < apart)) return false;
    objects.push({ id: `find-${what}-${laid.length}`, kind: 'vignette', piece: `dress.${what}`, at: [+((x - x0) / G).toFixed(2), +((y - y0) / G).toFixed(2)], turn: Math.round((turn % 360) + 360) % 360 });
    laid.push({ what, p: [x, y] }); take([x, y, r]);
    return true;
  };
  /** The rest of a group, close round its first, which stands at x, y. */
  const round = (group, x, y) => group.slice(1).forEach((what, q) => { for (let b = 0.4 + q * 2.4, n = 0; n < 6; n++, b += 1) { const g = size(group[0]) + size(what) + 0.5; if (lay(what, x + Math.cos(b) * g, y + Math.sin(b) * g, spin(), { open: true })) break; } });
  const spin = () => rnd() * 360, facing = () => 180 + (rnd() - 0.5) * 80;
  const all = [...objects], houses = all.filter((o) => o.kind === 'building' && o.building.startsWith('village-')), dark = all.filter((o) => /iron-street-lamp|dead-lanterns/.test(o.piece ?? '')).map(here);

  /** Every house as it stands: its middle, half its width and depth, and which way its front and its side look. */
  const walls = houses.map((o) => { const [w, d] = halfOf(o.building.replace(/^village-/, '')), a = ((BEARING[o.turn] ?? o.turn ?? BEARING[o.front] ?? 180) * Math.PI) / 180, f = [Math.sin(a), -Math.cos(a)]; return { p: here(o), w, d, a, f, s: [-f[1], f[0]] }; });

  // ---- goblins: tents that differ, and what lies about between them
  const tents = all.filter((o) => o.piece === 'dress.goblin-tent').map((o) => ({ o, p: here(o) })), tent = deck(TENTS), litter = deck(CAMP);
  for (const [k, { o, p }] of tents.entries()) {
    const other = k % 4 === 3 ? null : tent();
    const fits = other && trackNear(...p) > size(other) + 1.2 && [...near(...p, 12)].every((t) => dist(t, p) < 0.1 || dist(t, p) > t[2] + size(other) + 0.2) && roadNear(...p) > size(other) + 1.6 && even(...p, size(other) + 0.3, true);
    if (fits) { o.piece = `dress.${other}`; take([...p, size(other)]); }
    const r = Math.max(2.4, size(o.piece.slice(6)));
    for (let q = 0, a = rnd() * 7, got = 0; q < 8 && got < 2; q++, a += 0.8) { const what = litter(), d = r + size(what) + (/fire|hide/.test(what) ? 2.2 : 1); if (lay(what, p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d, /hide/.test(what) ? facing() : spin(), { own: [p], apart: 11, room: 1.4 })) got++; }
  }

  // ---- houses: one or two things at the door, something bigger in the yard
  const door = deck([...DOOR, ...(OWN[land]?.door ?? [])]), yard = deck(YARD), hurry = deck(HURRY);
  houses.forEach((o, k) => {
    const name = o.building.replace(/^village-/, ''), { p, w, d, a, f, s } = walls[k];
    const own = plan(name, ...p, (a * 180) / Math.PI), left = dark.some((q) => dist(q, p) < 45), pick = left ? hurry : door, first = rnd() < 0.5 ? 1 : -1;
    let got = 0;
    // (a front that looks up the picture isn't seen: they stand at its sides then)
    const at = f[1] > -0.5 ? [[first * 0.62, 1], [-first * 0.7, 1], [first * 0.9, 1]] : [[1, 0.3], [-1, 0.3], [1, -0.4], [-1, -0.4]];
    for (const [i, j] of at) for (let tries = 0; tries < 3 && got < (k % 3 ? 2 : 1); tries++) {
      const what = pick(), r = size(what), u = f[1] > -0.5 ? w * i : (w + r + 0.6) * i, v = f[1] > -0.5 ? d + r + (what === 'snowman' ? 1 : 0.3) : d * j;
      if (lay(what, p[0] + s[0] * u + f[0] * v, p[1] + s[1] * u + f[1] * v, (a * 180) / Math.PI + (rnd() - 0.5) * 50, { own, road: 0.6, apart: 34 })) { got++; break; }
    }
    if (!left && k % 2 === 0) for (let q = 0, b = rnd() * 7, what = yard(); q < 14; q++, b += 0.9) { const o2 = Math.max(w, d) + size(what) + 1 + (q % 3) * 1.6; if (lay(what, p[0] + Math.cos(b) * o2, p[1] + Math.sin(b) * o2, facing(), { own, apart: 70 })) break; }
  });

  const street = deck(STREET);
  for (const p of dark) for (let q = 0, b = rnd() * 7, what = street(); q < 8; q++, b += 0.8) { const o = 2.6 + size(what) + (q % 2) * 1.5; if (lay(what, p[0] + Math.cos(b) * o, p[1] + Math.sin(b) * o, facing(), { own: [p], apart: 26, room: 1.2 })) break; }

  // ---- by the fields
  const farm = deck(FARM);
  for (const o of all.filter((q) => /^setpiece\.field-|cabbage-bed/.test(q.piece ?? ''))) {
    const p = here(o), own = [p], wide = Math.max(...KIT[o.piece].footprint) / 2;
    for (let q = 0, b = rnd() * 7, got = 0, what = farm(); q < 12 && got < 2; q++, b += 1.1) { const d = wide + size(what) + 0.6 + (q % 2) * 1.5; if (lay(what, p[0] + Math.cos(b) * d, p[1] + Math.sin(b) * d, facing(), { own, open: true, apart: 45 })) { got++; what = farm(); } }
  }

  // ---- by the roads
  const way = deck([...ROAD, ...(OWN[land]?.road ?? [])]);
  for (const pts of roads) for (let i = 9 + Math.floor(rnd() * 8); i < pts.length - 8; i += 14 + Math.floor(rnd() * 8)) {
    const [ux, uy] = [pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]], l = Math.hypot(ux, uy) || 1, side = rnd() < 0.5 ? 1 : -1, group = way();
    for (const e of [side, -side]) {
      const o = 3.6 + size(group[0]) + rnd() * 1.2, x = pts[i][0] - (uy / l) * o * e, y = pts[i][1] + (ux / l) * o * e;
      if (!lay(group[0], x, y, facing(), { open: true, apart: 110 })) continue;
      round(group, x, y);
      break;
    }
  }

  // ---- open ground, the wood's edge, the water's
  const field = deck([...(land ? BARE : FIELD).map((v) => [v]), ...(OWN[land]?.field ?? [])]), edge = deck(EDGE.map((v) => [v])), shore = deck(WATER.map((v) => [v])), most = Math.round((W * H * G * G) / 2600);
  const ring = (x, y, r) => [0, 1, 2, 3, 4, 5, 6, 7].map((q) => [x + Math.cos(q * 0.785) * r, y + Math.sin(q * 0.785) * r]);
  for (let q = 0, n = 0; q < most * 14 && n < most; q++) {
    const x = x0 + rnd() * W * G, y = y0 + rnd() * H * G;
    if (kindAt(x, y) !== 'G') continue;
    const by = ring(x, y, 5.5), of = by.some((p) => wet(...p)) ? shore : by.some((p) => kindAt(...p) === 'T') ? (land ? null : edge) : rnd() < 0.35 ? field : null;
    const group = of?.();
    if (group && lay(group[0], x, y, group[1] ? facing() : spin(), { open: true, road: 3, apart: of === shore ? 40 : /stones|mole|heap/.test(group[0]) ? APART : of === field ? 170 : 90 })) { n++; round(group, x, y); }
  }

  // ---- rock that breaks through
  const slate = deck(SLATE), folds = land === 'pass' ? Math.round((W * H * G * G) / 7000) : 0, along = (Math.atan2(FOLD[0], -FOLD[1]) * 180) / Math.PI;
  for (let q = 0, n = 0; q < folds * 14 && n < folds; q++) {
    const x = x0 + rnd() * W * G, y = y0 + rnd() * H * G, some = 2 + Math.floor(rnd() * 3), side = rnd() < 0.5 ? 1 : -1;
    if (kindAt(x, y) !== 'G' || laid.some((v) => /^slate/.test(v.what) && dist(v.p, [x, y]) < 34)) continue;
    let got = 0;
    for (let k = 0; k < some; k++) {
      const a = k * (7 + rnd() * 1.5), c = k * side * (1.6 + rnd() * 1.6), u = x + FOLD[0] * a - FOLD[1] * c, v = y + FOLD[1] * a + FOLD[0] * c;
      if (kindAt(u, v) === 'G' && !fight(u, v) && lay(slate(), u, v, along + (rnd() < 0.5 ? 180 : 0) + (rnd() - 0.5) * 24, { road: 1.2, apart: 9 })) got++;
    }
    if (got) n++;
  }
  return laid;
}
