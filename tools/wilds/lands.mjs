/**
 * What kind of land a generated road runs through: which plants and stones stand on it, who builds there, and the name its ground is
 * drawn by (game/packages/client/src/world/land-look.ts). Where the road goes and who waits on it is the same in any land.
 *   LAND=chalk node tools/wilds/trip-scene.mjs land4c000001
 */
import { Terrain } from './route.mjs';

/**
 * `builders`: the look its houses wear (tools/kit/looks), `others`: about one in three of them. `tree(roll)`: what stands where the land has a tree, or null for nothing.
 * `wood`: what covers the ground nobody walks on beside the road, u between two (a kit scatter). `by(roll)`: what stands here and
 * there beside the road. `swap`: a piece of the plain country changed for one that fits here. `hem`: what stands where its open ground ends (hem.mjs), a piece or [piece, how large beside a bush]; nothing so low that one would walk over it. `boulder`: its boulders. `swell`: how much steeper the ground nobody walks on is than elsewhere. `road`: how wide its road is worn, u. `gate`: does its road start at the mountain's gate?
 */
export const LANDS = {
  // open turf over white chalk: a few thorn trees leaning from the wind, gorse in bloom, and the bare hill
  chalk: {
    builders: 'chalk-hills',
    tree: (r) => (r < 0.3 ? 'setpiece.tree-thorn' : r < 0.38 ? 'setpiece.bush-yellow' : r < 0.44 ? 'setpiece.bush-lilac' : r < 0.5 ? 'dress.lawn-stone' : r < 0.58 ? 'dress.chalk-boulder-low' : r < 0.64 ? 'dress.chalk-boulder' : r < 0.72 ? 'dress.down-flowers' : r < 0.8 ? 'dress.down-flowers-blue' : null),
    by: (r) => (r < 0.34 ? 'setpiece.tree-thorn' : r < 0.42 ? 'setpiece.bush-yellow' : r < 0.48 ? 'setpiece.bush-lilac' : r < 0.53 ? 'dress.lawn-stone' : r < 0.61 ? 'dress.chalk-boulder-low' : r < 0.65 ? 'dress.chalk-boulder' : r < 0.74 ? 'dress.down-flowers' : r < 0.83 ? 'dress.down-flowers-blue' : null),
    hem: ['setpiece.bush-yellow', 'setpiece.bush-lilac', 'setpiece.bush-gold', 'setpiece.bush-gold', 'setpiece.bush-white', ['dress.chalk-boulder-low', 0.9]], boulder: 'dress.chalk-boulder-low',
    swap: { 'dress.stone-bench': 'dress.bench', 'dress.standing-stone': 'dress.dry-boulder' },
    swell: 2.2, road: 5,
    wood: { pieces: ['setpiece.tree-thorn', 'setpiece.bush-yellow', 'setpiece.bush-lilac', 'dress.down-flowers', 'dress.down-flowers-blue', 'dress.chalk-boulder', 'dress.chalk-boulder-low', 'dress.lawn-stone', 'setpiece.grass-long'], spacing: 9 },
  },
  // high ground: grit and snow, slabs of grey rock all tilted one way, spruces standing in twos and threes
  pass: {
    builders: 'mountain-pass', others: 'mountain-pass-turf', gate: true,
    tree: (r) => (r < 0.24 ? 'setpiece.tree-snowpine' : r < 0.62 ? 'dress.crag' : r < 0.7 ? 'dress.outcrop' : r < 0.8 ? 'dress.lawn-stone' : null),
    by: (r) => (r < 0.2 ? 'setpiece.tree-snowpine' : r < 0.6 ? 'dress.crag' : r < 0.72 ? 'dress.outcrop' : r < 0.85 ? 'dress.lawn-stone' : null),
    hem: [['dress.outcrop', 0.6], ['dress.dry-boulder', 0.75], ['dress.dry-boulder', 0.75]],
    swap: { 'dress.stone-bench': 'dress.bench', 'setpiece.bush-gold': 'dress.lawn-stone', 'setpiece.meadow-flowers': 'dress.lawn-stone' },
    swell: 2.2, road: 5,
    wood: { pieces: ['setpiece.tree-snowpine', 'dress.crag', 'dress.crag', 'dress.outcrop', 'dress.lawn-stone'], spacing: 8 },
  },
};

/** Lands dealt to nobody's order: how many in ten go to each; the rest run through the wood. */
const DEALT = { chalk: 3, pass: 3 };
/**
 * The land a road runs through, or null for the wood: the one asked for (LAND; `none` for the wood), else, for a road or a wide land dealt
 * under its id (`id`), what the id says, the same each time.
 */
export function landOf(id, name = process.env.LAND) {
  if (!name && /^land[0-9a-f]{8}$/.test(id ?? '')) { let roll = Terrain.mulberry(Terrain.hashSeed(`${id}/land`))() * 10; name = Object.keys(DEALT).find((k) => (roll -= DEALT[k]) < 0); }
  if (!name || name === 'none') return null;
  if (!LANDS[name]) throw new Error(`no land "${name}": ${Object.keys(LANDS).join(', ')}`);
  return { name, ...LANDS[name] };
}

/** u of even ground a land's own rocks need round their middle: compile.py turns a scene away whose rock hangs over an edge. */
const ROOM = { 'dress.crag': 4.2, 'dress.outcrop': 2.6, 'dress.lawn-stone': 1.6, 'dress.chalk-boulder': 2.6, 'dress.chalk-boulder-low': 1.8, 'dress.down-flowers': 1, 'dress.down-flowers-blue': 1 };
/**
 * The objects of a road as they are in this land: its trees and woods changed for its own. `room(at, r)`: is the ground one level
 * within r u of a place on the scene's grid, and off the roads and tracks? Rocks go only where there is; a smaller one takes the place of one that doesn't fit.
 */
export function dressLand(own, objects, seed, room) {
  const fit = (o, piece) => { const p = !ROOM[piece] || room(o.at, ROOM[piece]) ? piece : room(o.at, ROOM['dress.lawn-stone']) ? 'dress.lawn-stone' : null; return p ? [{ ...o, piece: p }] : []; };
  const rnd = Terrain.mulberry(Terrain.hashSeed(`${seed}/${own.name}`));
  // (compile.py varies only what it scatters itself)
  const loose = (o) => (/^dress\.(chalk-boulder|down-flowers)/.test(o.piece) ? { ...o, front: undefined, turn: Math.floor(rnd() * 360), scale: +(0.65 + rnd() * 0.5).toFixed(2) } : o);
  // flowers of the downs grow in drifts, both kinds together
  const drift = (o) => (!/^dress\.down-flowers/.test(o.piece) ? [loose(o)] : [o, ...Array.from({ length: 3 + Math.floor(rnd() * 4) }, (_, k) => {
    const a = rnd() * 7, r = 0.7 + rnd() * 1.7, at = [+(o.at[0] + Math.cos(a) * r).toFixed(1), +(o.at[1] + Math.sin(a) * r * 0.7).toFixed(1)];
    return { ...o, id: `${o.id}-${k}`, piece: rnd() < 0.7 ? o.piece : rnd() < 0.5 ? 'dress.down-flowers' : 'dress.down-flowers-blue', at };
  }).filter((p) => room(p.at, 1))].map(loose));
  return objects.flatMap((o) => {
    if (o.kind === 'scatter') return [{ ...o, name: 'the open hill', ...own.wood }];
    if (o.kind === 'loose' && o.id?.startsWith('hem-')) { if (!/bush/.test(o.piece)) return [own.boulder && o.piece === 'dress.dry-boulder' ? { ...o, piece: own.boulder } : o]; const [piece, size = 1] = [own.hem[Math.floor(rnd() * own.hem.length)]].flat(); return [{ ...o, piece, scale: +(o.scale * size).toFixed(2) }]; }   // (drawn only, so it needs no even ground)
    if (own.others && o.look === own.builders && o.building.startsWith('village-') && o.building !== 'village-roundhouse' && rnd() < 0.34) return [{ ...o, look: own.others }];
    if (own.swap?.[o.piece] && o.swap !== false) return fit(o, own.swap[o.piece]);
    if (ROOM[o.piece]) return fit(o, o.piece).flatMap(drift);
    if (!/^setpiece\.tree-(pine|oak|birch)$/.test(o.piece ?? '')) return [o];
    const piece = own.tree(rnd());
    return piece ? fit(o, piece).flatMap(drift) : [];
  });
}
