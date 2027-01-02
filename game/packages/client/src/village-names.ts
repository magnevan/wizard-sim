/**
 * What the villages of a generated land are called: after something that lies there, as real places are. Worked out from the land alone
 * (its id, its markers and its scene), so it is the same for everybody in a match, after a reload and on lands dealt long ago. The sim
 * doesn't know the names: a villager's line leaves `{village:<stop>}` where one belongs (sim folk.ts), and `withNames` puts it in.
 * why: design/2027-01-02-villages-are-named-after-what-lies-there
 */
import { VILLAGES, markerOf, type RoomDef } from '@wizard-sim/sim';
import type { LandScene } from './land-map';

type Pt = readonly [number, number];
export interface VillageName { readonly at: Pt; readonly name: string; /** What it is named after. */ readonly why: string }
/** What lies round a village: u to the nearest of a thing (Infinity: none near), and how many of a thing stand about. */
interface Round { bridge: number; stones: number; water: number; lake: boolean; /** The lake runs off the land's edge, and may be the sea. */ open: boolean; land: string; trees: number; has: (what: RegExp, least?: number) => boolean }
/** Names with one ending: the beginnings that sound right with it, and what has to be there besides. */
type Ending = readonly [end: string, begins: string, needs?: (r: Round) => boolean];
interface Reason { readonly why: string; /** Is it so here; and is it the first thing anybody would name the place after? */ readonly so: (r: Round) => boolean; readonly first?: (r: Round) => boolean; readonly names: readonly Ending[] }

/** u within which a bridge, old stones, a river and a lake's shore are the village's own; those of `first` are at its door. */
const BY = { bridge: [100, 150], stones: [120, 215], river: 110, lake: 80 } as const;
/** u round a village that its things and its trees are counted in, trees that make a wood, and u of open water on every side of a point that make a lake. */
const NEAR = 50, TREES = 100, WOOD = 30, WIDE = 16;

/** Said aloud and weighed one by one: a new one has to be easy at a glance, true of the place, and nowhere anybody has heard of. Nothing with a "well" or a "spring" in it. */
const REASONS: readonly Reason[] = [
  { why: 'bridge', so: (r) => r.bridge < BY.bridge[1], first: (r) => r.bridge < BY.bridge[0], names: [['ford', 'Otter Heron Minnow Damp Pebble'], ['bridge', 'Alder Tumble Wagon Sparrow Lantern Goose']] },
  { why: 'old stones', so: (r) => r.stones < BY.stones[1], first: (r) => r.stones < BY.stones[0], names: [['hallow', 'Stone Grey'], ['stone', 'Lean Crow Elder Hare']] },
  { why: 'lake shore', so: (r) => r.lake && r.water < BY.lake, first: () => true, names: [['mere', 'Heron Pike Teal Moon', (r) => !r.open], ['shore', 'Reed Gull Pebble Damp Otter'], ['water', 'Long Swan Teal']] },
  { why: 'river', so: (r) => !r.lake && r.water < BY.river, names: [['brook', 'Minnow Tansy Mallow'], ['beck', 'Slow Wander Pebble'], ['bank', 'Heron Reed Otter']] },
  { why: 'chalk hills', so: (r) => r.land === 'chalk', names: [['down', 'Lark Thistle Hare'], ['combe', 'Chalk Dust Rook'], ['croft', 'Flint']] },
  { why: 'sheep on chalk', so: (r) => r.land === 'chalk' && r.has(/wool-hurdle|chalk-sheep/), names: [['fold', 'White Lamb Thistle Wool']] },
  { why: 'mountain pass', so: (r) => r.land.startsWith('pass'), names: [['gate', 'Shiver Snow Raven'], ['garth', 'Winter Kite'], ['garth', 'Pine', (r) => r.has(/tree-snowpine/)], ['fell', 'Crow Mist'], ['stead', 'Crag High'], ['step', 'Long'], ['step', 'Goat', (r) => r.has(/dress\.goat$/)]] },
  { why: 'woods', so: (r) => r.trees >= WOOD, names: [['holt', 'Badger Fern Fox'], ['hurst', 'Bramble Rook Moss'], ['shaw', 'Owl'], ['shaw', 'Birch', (r) => r.has(/tree-birch/, 2)]] },
  { why: 'beehives', so: (r) => r.has(/straw-hives|hive-shelter/), names: [['wick', 'Honey'], ['by', 'Humble']] },
  { why: 'apple tree', so: (r) => r.has(/apple-tree/), names: [['wick', 'Apple']] },
  { why: 'bean field', so: (r) => r.has(/field-beans/), names: [['croft', 'Bean']] },
  { why: 'wheat field', so: (r) => r.has(/field-wheat/), names: [['stead', 'Wheat']] },
  { why: 'hayrick', so: (r) => r.has(/hay-rick/), names: [['wick', 'Hay']] },
];
/** For a place with nothing to be named after. */
const PLAIN: Reason = { why: 'nothing much', so: () => true, names: [['ton', 'Amble'], ['by', 'Dawdle'], ['wick', 'Penny'], ['ham', 'Quill']] };

/** A share of 0 to 1 that belongs to these words, the same on every machine. */
const dice = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
const dist = (x: number, y: number, [a, b]: Pt): number => Math.hypot(x - a, y - b);

function round(def: RoomDef, scene: LandScene, at: Pt): Round {
  const rows = def.terrain, cell = rows[0].length / def.w, wet = (x: number, y: number): boolean => rows[Math.floor((y + def.h / 2) * cell)]?.[Math.floor((x + def.w / 2) * cell)] === '~';
  let water = Infinity, by: Pt = at, lake = false, open = false;
  for (let y = -BY.river; y <= BY.river; y += 2) for (let x = -BY.river; x <= BY.river; x += 2) { const d = Math.hypot(x, y); if (d < water && d < BY.river && wet(at[0] + x, at[1] + y)) { water = d; by = [at[0] + x, at[1] + y]; } }
  if (water < Infinity) for (let y = -48; y <= 48; y += 4) for (let x = -48; x <= 48; x += 4) {
    const px = by[0] + x, py = by[1] + y;
    if (!wet(px, py) || ![6, 11, WIDE].every((r) => Array.from({ length: 12 }, (_, a) => wet(px + r * Math.cos((a * Math.PI) / 6), py + r * Math.sin((a * Math.PI) / 6))).every((q) => q))) continue;
    lake = true; if (def.w / 2 - Math.abs(px) < 40 || def.h / 2 - Math.abs(py) < 40) open = true;
  }
  const about: string[] = [];
  let trees = 0;
  for (const it of scene.instances) { const d = dist(it.x - scene.size[0] / 2, it.y - scene.size[1] / 2, at); if (d < NEAR) about.push(it.p); if (d < TREES && /^setpiece\.tree-/.test(it.p)) trees++; }
  const to = (...ids: string[]): number => Math.min(...ids.map((id) => markerOf(def, id)).map((m) => (m ? dist(m.x, m.y, at) : Infinity)));
  return { bridge: Math.min(Infinity, ...(def.spans ?? []).map((s) => dist(s[0], s[1], at))), stones: to('barrow', 'stones', 'stag'), water, lake, open, land: scene.land ?? '', trees, has: (what, least = 1) => about.filter((p) => what.test(p)).length >= least };
}

/** The villages of a land by their stop. No two of them begin with the same letter or end alike, and none shares its reason with another unless it has no other. */
function name(def: RoomDef, scene: LandScene): Map<string, VillageName> {
  const out = new Map<string, VillageName>(), ends = new Set<string>(), letters = new Set<string>(), whys = new Set<string>();
  for (const id of VILLAGES) {
    const m = markerOf(def, id), same = m && [...out.values()].find((v) => dist(m.x, m.y, v.at) <= 30);
    if (!m) continue;
    if (same) { out.set(id, same); continue; }
    const r = round(def, scene, [m.x, m.y]);
    const left = (all: readonly Reason[]) => all.filter((q) => q.so(r)).flatMap((q) => q.names.filter(([end, , needs]) => !ends.has(end) && (!needs || needs(r))).flatMap(([end, begins]) => begins.split(' ').filter((b) => !letters.has(b[0])).map((b) => ({ q, end, called: b + end }))));
    const so = left(REASONS), open = so.length ? so : left([PLAIN]), fresh = open.filter(({ q }) => !whys.has(q.why)), from = fresh.length ? fresh : open, first = from.filter(({ q }) => q.first?.(r));
    // (each name draws for itself, so that one more in the lists renames few of the villages people know)
    const draw = (n: { called: string }): number => dice(`${def.id}/${id}/${n.called}`), { q, end, called } = (first.length ? first : from).reduce((a, b) => (draw(b) > draw(a) ? b : a));
    ends.add(end); letters.add(called[0]); whys.add(q.why);
    out.set(id, { at: [m.x, m.y], name: called, why: q.why });
  }
  return out;
}

let last: { def: RoomDef; scene: LandScene; names: Map<string, VillageName> } | undefined;
/** The villages of this land, by their stop, with their names. */
export function villageNames(def: RoomDef, scene: LandScene): ReadonlyMap<string, VillageName> {
  if (last?.def !== def || last.scene !== scene) last = { def, scene, names: name(def, scene) };
  return last.names;
}
/** A line with the villages' names in it; before the scene is there a village is "the village". */
export function withNames(text: string, def: RoomDef, scene: LandScene | undefined): string {
  if (!text.includes('{village:')) return text;
  const names = scene && villageNames(def, scene);
  return text.replace(/\{village:([\w-]+)\}/g, (_, id: string, n: number) => names?.get(id)?.name ?? (!n || /[.!?] $/.test(text.slice(0, n)) ? 'The village' : 'the village'));
}
