/**
 * The map of a road through generated land (M, map-panel.ts), drawn from the land itself: the sim's room (levels, rock, the road's
 * markers) and the scene's trees, houses and fields. A dealt land has no prepared picture and needs none made at the publish.
 * What changes as you play (the stops, the merchant, the camp, the wizards) is not in the picture: placesOn says it, and the panel lays it on top.
 * why: code/2026-12-26-a-land-draws-its-own-map
 */
import { TIER_CHARS } from './art/heights';
import { barnBeaten, barnTold, bellTaken, chairTold, crowdDone, crowdOwes, CROWDS, HAUL_PHASE, haulPhase, oxHome, oxNow, yokeOn, plainOver, plainTeller, taleEnded, taleOf, toldOf, STOPS, STOP_PHASE, THING, TRIP_CREWS, thingOf, firstCliff, isCalm, markerOf, nightFire, opensNow, stopsNow, walkDue, type StopNow, type RoomDef, type World } from '@wizard-sim/sim';
import { villageNames } from './village-names';

/** What the map reads of a compiled scene (KitData), in scene u: the sim's 0, 0 is the middle of `size`. */
export interface LandScene { size: readonly number[]; /** What kind of country it is (land-look.ts). */ land?: string; floors?: readonly { mat: string; polys: readonly (readonly (readonly (readonly number[])[])[])[] }[]; instances: readonly { p: string; x: number; y: number; rot?: number; look?: string; pts?: readonly (readonly number[])[] }[] }
type Pt = readonly [number, number];

/** Is this a road with a map to draw? */
export const hasRoad = (def: RoomDef): boolean => !!markerOf(def, 'way-0');

/** The markers `<name>-0`, `-1`... in order. */
function run(def: RoomDef, name: string): Pt[] {
  const out: Pt[] = [];
  for (let n = 0; ; n++) { const m = markerOf(def, `${name}-${n}`); if (!m) return out; out.push([m.x, m.y]); }
}

const HOUSE = /^building\.|^dress\.(farmhouse|barn|inn|townhouse|woodland-hut)$|-hall$/;
/** A house's roof on the map, by the look it wears (tools/kit/looks). */
const ROOF: Record<string, string> = { 'old-wood': '#8c6a45', 'road-village': '#cf9f4c', 'dark-town': '#646a72', 'chalk-hills': '#8f9a56' };
/** Where the houses are, sim u: names are laid beside them where there is room. */
export const housesOf = (scene: LandScene): Pt[] => scene.instances.filter((it) => HOUSE.test(it.p)).map((it): Pt => [it.x - scene.size[0] / 2, it.y - scene.size[1] / 2]);

/** The lines `<name>-0`, `-1`..., each a run of its own. */
function runs(def: RoomDef, name: string): Pt[][] {
  const out: Pt[][] = [];
  for (let n = 0; ; n++) { const p = run(def, `${name}-${n}`); if (!p.length) return out; out.push(p); }
}

/** The roads and the tracks of a land. A wide land has several roads (`road-<r>-<n>`) and tracks through its camps (`lane-<r>-<n>`), and its `way` is points on all of them, no line; elsewhere `way` is the one road, (its `track` is drawn joined to it). */
export function linesOf(def: RoomDef): { roads: Pt[][]; tracks: Pt[][] } {
  const roads = runs(def, 'road');
  return { roads: roads.length ? roads : [run(def, 'way')], tracks: runs(def, 'lane') };
}

/** The floors that are bridges, by their mat, with their colour here: planks, and stone (nothing else in a generated land is paved with `paving`). */
const BRIDGES: Record<string, string> = { deck: '#b98a55', paving: '#b3a998' };
/** Where names shouldn't lie, sim u: the bridges, and where a road or a track begins or ends, which is where they meet. */
export function crossingsOf(def: RoomDef, scene: LandScene): Pt[] {
  const { roads, tracks } = linesOf(def), decks = (scene.floors ?? []).filter((f) => f.mat in BRIDGES).flatMap((f) => f.polys.map(([ring]): Pt => {
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    return [(Math.min(...xs) + Math.max(...xs) - scene.size[0]) / 2, (Math.min(...ys) + Math.max(...ys) - scene.size[1]) / 2];
  }));
  return [...decks, ...[...roads, ...tracks].filter((l) => l.length).flatMap((l) => [l[0], l[l.length - 1]])];
}

/** px of the picture for each u. */
const PX = 3;
/** How much larger than life lines, trees and houses are drawn, so that they still read when a wide or tall land is shrunk to a 1080p screen. */
const larger = (def: RoomDef): number => Math.max(1, Math.min(1.6, 1.9 / Math.min(1766 / def.w, 907 / def.h)));
/** A cell's tier: its place in the room's `metres`. */
const tierOf = (c: string | undefined): number => (c ? TIER_CHARS.indexOf(c) : -1);
const INK = '#4a3420', WATER = '#7fa3a8', PAPER = [226, 208, 164], GRASS = [186, 190, 122], WOOD = [128, 141, 92];
/** A share of 0 to 1 that belongs to a spot: the same on every machine and each time the map is drawn. */
const dice = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The ground, a pixel a cell (a pixel for every second one on a wide land, to open sooner: shrunk to the screen it looks the same): lighter the higher, and dark where nobody can walk. */
function ground(def: RoomDef): HTMLCanvasElement {
  const rows = def.terrain, S = rows[0].length > 1600 ? 2 : 1, h = Math.ceil(rows.length / S), w = Math.ceil(rows[0].length / S), c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!, d = g.createImageData(w, h), tiers = def.height, lo = tiers ? Math.min(...tiers.metres) : 0, up = tiers ? Math.max(1, Math.max(...tiers.metres) - lo) : 1;
  for (let y = 0; y < h; y++) {
    let share = 0.5;
    for (let x = 0; x < w; x++) {
      const t = tiers?.rows[y * S][x * S];
      if (t && t !== '/') share = (tiers.metres[tierOf(t)] - lo) / up;
      const open = rows[y * S][x * S] === '.', from = open ? GRASS : WOOD, k = open ? 0.15 + share * 0.6 : share * 0.35, grain = (dice(x, y) - 0.5) * 7, o = (y * w + x) * 4;
      for (let q = 0; q < 3; q++) d.data[o + q] = from[q] + (PAPER[q] - from[q]) * k + grain;
      d.data[o + 3] = 255;
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** The land from above as a picture that covers the whole room. */
export function drawLand(def: RoomDef, scene: LandScene): HTMLCanvasElement {
  const c = document.createElement('canvas'), W = def.w * PX, H = def.h * PX, Z = larger(def);
  c.width = Math.round(W); c.height = Math.round(H);
  const g = c.getContext('2d')!, cell = def.terrain[0].length / def.w;
  g.imageSmoothingQuality = 'high';
  g.drawImage(ground(def), 0, 0, W, H);
  g.lineCap = g.lineJoin = 'round';
  const at = (x: number, y: number): Pt => [(x + def.w / 2) * PX, (y + def.h / 2) * PX], from = (x: number, y: number): Pt => [(x - scene.size[0] / 2 + def.w / 2) * PX, (y - scene.size[1] / 2 + def.h / 2) * PX];
  const cellOf = (rows: readonly string[], px: number, py: number): string | undefined => rows[Math.floor((py / PX) * cell)]?.[Math.floor((px / PX) * cell)];
  const open = (px: number, py: number): boolean => cellOf(def.terrain, px, py) === '.';
  /** A line through points (px), bent smoothly round each. */
  const line = (p: readonly Pt[]): void => {
    g.beginPath(); g.moveTo(...p[0]);
    for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    g.lineTo(...p[p.length - 1]);
  };
  const stroke = (p: readonly Pt[], wide: number, colour: string, dash: number[] = []): void => { if (p.length < 2) return; line(p); g.lineWidth = wide; g.strokeStyle = colour; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };

  const floor = (q: CanvasRenderingContext2D, mat: string): void => { q.beginPath(); for (const f of scene.floors ?? []) if (f.mat === mat) for (const rings of f.polys) for (const ring of rings) { ring.forEach(([x, y], i) => { const p = from(x, y); if (i) q.lineTo(...p); else q.moveTo(...p); }); q.closePath(); } };

  // lakes and rivers; `wet` is the same at a pixel a u, to keep the wood off them
  floor(g, 'water'); g.lineWidth = 5 * Z; g.strokeStyle = '#5d7f86'; g.stroke(); g.fillStyle = WATER; g.fill('evenodd');
  const wc = document.createElement('canvas'); wc.width = Math.ceil(def.w); wc.height = Math.ceil(def.h);
  const wg = wc.getContext('2d', { willReadFrequently: true })!; wg.scale(1 / PX, 1 / PX); floor(wg, 'water'); wg.fill('evenodd');
  const wetPx = wg.getImageData(0, 0, wc.width, wc.height).data, wet = (px: number, py: number): boolean => px >= 0 && px < W && wetPx[(Math.floor(py / PX) * wc.width + Math.floor(px / PX)) * 4 + 3] > 99;

  // the shelves' edges, with strokes down their lower side
  const cliff = firstCliff(def), tiers = def.height;
  for (let k = cliff; tiers && k < def.rock.length; k++) {
    const [x0, y0, x1, y1] = def.rock[k], a = at(x0, y0), b = at(x1, y1), dx = b[0] - a[0], dy = b[1] - a[1], long = Math.hypot(dx, dy);
    if (!long) continue;
    const nx = -dy / long, ny = dx / long, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, low = tiers.cliffs[k - cliff][1], side = tierOf(cellOf(tiers.rows, mx + nx * 3, my + ny * 3)) === low ? 1 : -1;
    stroke([a, b], 2.2 * Z, '#6b4d30');
    for (let s = 3; s < long; s += 6 * Z) { const px = a[0] + (dx * s) / long, py = a[1] + (dy * s) / long, l = side * Z * (5 + dice(px, py) * 4); stroke([[px, py], [px + nx * l, py + ny * l]], 1.1 * Z, '#6b4d30aa'); }
  }

  // ways: the paths to the clearings, the track, the road
  for (const it of scene.instances) if (it.p === 'ground.wear' && it.pts) stroke(it.pts.map((p) => from(p[0], p[1])), 3 * Z, '#d9c08ccc');
  const lines = linesOf(def), track = run(def, 'track').map((p) => at(...p)), road = run(def, 'way').map((p) => at(...p)), far = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  /** The point of the road nearest to p: the track's own markers stop short of it. */
  const onRoad = (p: Pt): Pt => { let best = road[0]; for (let i = 1; i < road.length; i++) for (let k = 0; k <= 10; k++) { const q: Pt = [road[i - 1][0] + (road[i][0] - road[i - 1][0]) * k / 10, road[i - 1][1] + (road[i][1] - road[i - 1][1]) * k / 10]; if (far(q, p) < far(best, p)) best = q; } return best; };
  if (track.length) { track.unshift(onRoad(track[0])); track.push(onRoad(track[track.length - 1])); }
  const roads = lines.roads.map((l) => l.map((p) => at(...p))), tracks = [track, ...lines.tracks.map((l) => l.map((p) => at(...p)))];
  for (const t of tracks) stroke(t, 6 * Z, '#ead4a0');
  for (const t of tracks) stroke(t, 2.6 * Z, '#7a5a36', [9 * Z, 8 * Z]);
  for (const r of roads) stroke(r, 14 * Z, '#7a5a36'); // (every road's edge before any road's middle, so that they open into each other where they meet)
  for (const r of roads) stroke(r, 10.5 * Z, '#ecd6a2');
  for (const [mat, colour] of Object.entries(BRIDGES)) {
    floor(g, mat); g.lineWidth = 2 * Z; g.strokeStyle = INK; g.stroke(); g.fillStyle = colour; g.fill('evenodd');
    g.save(); g.clip('evenodd'); for (const t of tracks) stroke(t, 2.6 * Z, '#7a5a36', [9 * Z, 8 * Z]); g.restore(); // (a track goes on over its bridge)
  }

  // fields and their walls
  for (const it of scene.instances) {
    if (it.p === 'fence.run' && it.pts) stroke(it.pts.map((p) => from(p[0], p[1])), 2.4, '#7b6a55');
    if (!/field-|cabbage/.test(it.p)) continue;
    g.save(); g.translate(...from(it.x, it.y)); g.rotate((it.rot ?? 0) - Math.PI / 2); // (its long side lies along x at a quarter turn, as the game stands it)
    if (/cabbage/.test(it.p)) g.scale(0.5, 0.5);
    g.fillStyle = /wheat/.test(it.p) ? '#dcb85a' : '#9aa650'; g.strokeStyle = '#6d5a2c'; g.lineWidth = 1;
    g.fillRect(-14, -10, 28, 20);
    for (let y = -7; y < 10; y += 5) { g.beginPath(); g.moveTo(-14, y); g.lineTo(14, y); g.stroke(); }
    g.restore();
  }

  // what stands up, from the back to the front: the scene's trees and houses, and a wood where nobody can go
  const stands: { x: number; y: number; draw: () => void }[] = [];
  const tree = (x: number, y: number, pine: boolean, far: boolean): void => {
    const s = Z * (pine ? 8.5 : 6.5) * (0.85 + dice(y, x) * 0.35);
    stands.push({ x, y, draw: () => {
      g.lineWidth = 1; g.strokeStyle = far ? '#4f5a37aa' : '#3f4a2a';
      g.fillStyle = far ? (pine ? '#74855a' : '#7f8c5c') : pine ? '#5f7a48' : '#83964b';
      g.beginPath();
      if (pine) { g.moveTo(x, y - s * 1.5); g.lineTo(x + s * 0.62, y); g.lineTo(x - s * 0.62, y); g.closePath(); } else g.arc(x, y - s * 0.7, s * 0.72, 0, Math.PI * 2);
      g.fill(); g.stroke();
    } });
  };
  const house = (x: number, y: number, size: number, roof: string): void => {
    const s = size * Z;
    stands.push({ x, y, draw: () => {
      g.lineWidth = 1.5; g.strokeStyle = INK; g.fillStyle = '#f0dfb8';
      g.fillRect(x - s * 0.75, y - s * 0.8, s * 1.5, s * 0.8); g.strokeRect(x - s * 0.75, y - s * 0.8, s * 1.5, s * 0.8);
      g.fillStyle = roof; g.beginPath(); g.moveTo(x - s, y - s * 0.75); g.lineTo(x - s * 0.55, y - s * 1.55); g.lineTo(x + s * 0.55, y - s * 1.55); g.lineTo(x + s, y - s * 0.75); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = INK; g.fillRect(x - s * 0.16, y - s * 0.45, s * 0.32, s * 0.45);
    } });
  };
  const tent = (x: number, y: number): void => {
    stands.push({ x, y, draw: () => { g.lineWidth = 1.4; g.strokeStyle = INK; g.fillStyle = '#c98f55'; g.beginPath(); g.moveTo(x, y - 12 * Z); g.lineTo(x + 9 * Z, y); g.lineTo(x - 9 * Z, y); g.closePath(); g.fill(); g.stroke(); g.fillStyle = INK; g.beginPath(); g.moveTo(x, y - 7 * Z); g.lineTo(x + 2.6 * Z, y); g.lineTo(x - 2.6 * Z, y); g.fill(); } });
  };
  for (const it of scene.instances) {
    const [x, y] = from(it.x, it.y);
    if (/^setpiece\.tree-/.test(it.p)) tree(x, y, /pine/.test(it.p), false);
    else if (/tent|lean-to/.test(it.p)) tent(x, y);
    else if (HOUSE.test(it.p)) house(x, y, /[-.](inn|barn|corner|hall)$/.test(it.p) ? 17 : /-(hut|tower|\w*shed)$/.test(it.p) ? 10 : 13, ROOF[it.look ?? ''] ?? '#8c6a45');
  }
  const EVERY = 17 * Z;
  for (let y = 0; y < H + EVERY; y += EVERY * 0.8) for (let x = 0; x < W + EVERY; x += EVERY) {
    const px = x + (dice(x, y) - 0.5) * EVERY, py = y + (dice(y, x) - 0.5) * EVERY * 0.8;
    if (dice(x + 9, y) < 0.8 && !wet(px, py) && !wet(px, py - 14 * Z) && ![[0, 4], [12, 0], [-12, 0], [0, -20], [0, 14]].some(([dx, dy]) => open(px + dx, py + dy))) tree(px, py, dice(px, y) < 0.62, true);
  }
  for (const s of stands.sort((a, b) => a.y - b.y)) s.draw();

  // the picture darkens to its edges, like old paper
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  v.addColorStop(0, '#50341000'); v.addColorStop(1, '#50341088');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  return c;
}

/** People of a land's story who are only there before its end or after it, and the captain in his fort, which is on the map itself: it says nothing of them. */
const UNTOLD: readonly string[] = [...CROWDS.filter((c) => c.when).map((c) => c.id), 'calm-eskil'];
/** Villages that somebody has taken or is at the doors of. */
const HOUSES: readonly string[] = ['village', 'besieged', 'taken'];
/** Something marked on the map, sim u. `is`: people who will fight you (ahead, at it now, beaten, or gone by themselves once the land's story was over), or a place. */
export interface PlaceOn { key: string; x: number; y: number; name: string; is: 'ahead' | 'fight' | 'won' | 'left' | 'start' | 'merchant' | 'camp' | 'find' | 'home' | 'ox' | 'bell'; told?: boolean }
const upper = (s: string): string => s[0].toUpperCase() + s.slice(1);
/** A village's own name in place of "the village" in what the map calls it; one at peace says so. */
const named = (w: World, scene: LandScene | undefined, id: string, name: string): string => { const own = scene && villageNames(w.def, scene).get(id)?.name; return own ? name.replace(/^the (\w+ )?village/, (_, kind) => own + (kind ? ' (quiet)' : '')) : name; };
/** What there is on the road now, all of it (no fog of war yet: a testing aid). */
export function placesOn(w: World, scene?: LandScene): PlaceOn[] {
  const out: PlaceOn[] = [], shop = markerOf(w.def, 'merchant'), fire = nightFire(w), [x, y] = run(w.def, 'way')[0] ?? w.def.starts[0];
  out.push({ key: 'start', x, y, name: 'Start', is: 'start' });
  // (the barn is on it from the moment Morten has told of it)
  const told = [...toldOf(w), chairTold(w)], barn = barnTold(w), opens = opensNow(w);
  // (and Sissel and Morten from the end of the gang's story until the party has seen them at home)
  // (and in the same way the wedding, once King Sverre is dead: it was all for that, and nobody had found it)
  const home = taleEnded(w) ? STOPS.findIndex((s) => (s.id === 'calm-back' || s.id === 'calm-wedding') && !!markerOf(w.def, s.at) && !crowdDone(w, s.id)) : -1;
  // (in the same way the village, on a land whose trouble has no story, once that is over: they have something for the party)
  const teller = plainOver(w) ? plainTeller(w) : undefined, thanks = teller && crowdOwes(w, teller) ? STOPS.findIndex((s) => s.id === teller) : -1;
  // (and no tick for those who left by themselves with the story's end, whom the party never met; a village they left is only a village again)
  const gone = (s: StopNow): boolean => s.phase === STOP_PHASE.won && !s.met && s.spot < 0 && taleEnded(w) && !!taleOf(w)?.over.includes(s.id);
  const freed = (s: StopNow): boolean => gone(s) && HOUSES.includes(s.id);
  // (once the stag has its antlers the town is where the night goes on)
  // (and whoever begins a land's story is on it until they have begun)
  for (const s of stopsNow(w)) if ((!UNTOLD.includes(s.id) || s.k === opens || s.k === home) && (s.id !== 'calm-barn' || barn || barnBeaten(w))) out.push({ key: `stop${s.k}`, told: s.id === 'calm-barn' ? barn : s.id === 'town' && walkDue(w) || s.phase !== STOP_PHASE.won && told.includes(s.k) || s.k === opens || s.k === home || s.k === thanks, x: s.x, y: s.y, name: upper(named(w, scene, s.id, (s.spot < 0 ? STOPS : TRIP_CREWS).find((q) => q.id === s.id)?.name ?? s.id)) + (gone(s) && !freed(s) ? ' (gone)' : ''), is: gone(s) && !freed(s) ? 'left' : freed(s) || s.spot < 0 && STOPS.some((q) => q.id === s.id && isCalm(q)) || s.id === 'town' && walkDue(w) ? 'home' : s.phase === STOP_PHASE.won ? 'won' : s.phase === STOP_PHASE.fight ? 'fight' : 'ahead' });
  // (nobody is at the log fence on the road home until the bell is in a wizard's hands: a mark there sent players to an empty fence)
  if (w.furrow && !bellTaken(w)) { const n = out.findIndex((p) => p.key === `stop${STOPS.findIndex((q) => q.id === 'roadhome')}`); if (n >= 0) out.splice(n, 1); }
  // (the farm is a home and nobody waits there; with the bell in hand it is ringed)
  const farm = w.furrow && out.find((p) => p.key === `stop${STOPS.findIndex((q) => q.id === 'farm')}`);
  if (farm && !oxHome(w)) { farm.is = yokeOn(w) ? 'fight' : 'home'; farm.told = bellTaken(w); }
  // (the bell is known of once a wizard has had it, and with it who follows it. To the nearest few u, or the names would be laid again every frame)
  const bell = thingOf(w, THING.bell), ox = oxNow(w), few = (v: number): number => Math.round(v / 4) * 4;
  if (w.furrow && bellTaken(w)) {
    if (ox) out.push({ key: 'ox', x: few(ox.middle[0]), y: few(ox.middle[1]), name: 'The ox', is: 'ox' });
    if (bell && !bell.fixed) out.push({ key: 'bell', x: few(bell.x), y: few(bell.y), name: 'His bell', is: 'bell' });
  }
  // (a villager they got away with isn't a thing done: no tick, until whoever has them is beaten)
  const lost = haulPhase(w) === HAUL_PHASE.gone ? out.find((p) => p.key === `stop${STOPS.findIndex((q) => q.id === 'carried')}`) : undefined;
  if (lost && !taleEnded(w)) { lost.name = 'They got away with the villager'; lost.is = 'find'; }
  if (shop) out.push({ key: 'merchant', x: shop.x, y: shop.y, name: 'Merchant', is: 'merchant' });
  // (whatever a story has them carry, where it lies)
  const dropped = thingOf(w, THING.antlers);
  if (dropped && dropped.by < 0 && !dropped.fixed) out.push({ key: 'antlers', told: true, x: dropped.x, y: dropped.y, name: 'The antlers', is: 'find' });
  if (fire) out.push({ key: 'camp', x: fire.x, y: fire.y, name: 'Your camp', is: 'camp' });
  run(w.def, 'glade').forEach(([gx, gy], n) => { if (!shop || Math.hypot(shop.x - gx, shop.y - gy) > 15) out.push({ key: `glade${n}`, x: gx, y: gy, name: '', is: 'find' }); });
  return out;
}

export interface Box { x: number; y: number; w: number; h: number }
const over = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Where each name goes round its mark (all in px): under it, over it, beside it or at a corner, whichever covers the least of the marks, of the names before it and of the bridges and forks (`clear`), and then of the houses, inside the picture. */
export function layNames(names: readonly Box[], marks: readonly Pt[], W: number, H: number, houses: readonly Pt[] = [], clear: readonly Pt[] = [], r = 13): Box[] {
  const homes: Box[] = houses.map(([x, y]) => ({ x: x - 10, y: y - 14, w: 20, h: 15 })), sum = (t: Box, all: readonly Box[]): number => all.reduce((a, b) => a + over(t, b), 0);
  const taken: Box[] = marks.map(([x, y]) => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 })), out: Box[] = [], open: Box[] = clear.map(([x, y]) => ({ x: x - 11, y: y - 11, w: 22, h: 22 }));
  for (const n of names) {
    const tries: Box[] = ([[-n.w / 2, r + 2], [-n.w / 2, -r - 2 - n.h], [r + 3, -n.h / 2], [-r - 3 - n.w, -n.h / 2], [r - 2, r - 5], [r - 2, 5 - r - n.h], [2 - r - n.w, r - 5], [2 - r - n.w, 5 - r - n.h]] as const).map(([dx, dy]) => ({ x: Math.max(2, Math.min(W - n.w - 2, n.x + dx)), y: Math.max(2, Math.min(H - n.h - 2, n.y + dy)), w: n.w, h: n.h }));
    let best = tries[0], least = Infinity;
    for (const t of tries) { const c = sum(t, taken) + sum(t, open) + sum(t, homes) * 0.3; if (c < least) { least = c; best = t; } }
    taken.push(best); out.push(best);
  }
  return out;
}
