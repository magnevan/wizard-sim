/**
 * What moves by its own rules on the land of "The supper bell" (bell-tale.ts has its people and stops as data). The old chain goes by nearly
 * every place there, and hangs free on an arch at each: whoever stands by the hammer there calls the troll, goblins too (bell-chain.ts). It comes
 * along the road from out of sight, hits what is beside the ringing link, looks round for its supper, and goes off again the way it came; beaten, it sulks first.
 *
 * One place at a time has its links in w.bell.state, the one the party is at; w.bell.land remembers the rest:
 * - Kaja's house: two goblins pull the quilt off by hand, and then one of them knocks. - The bridge: he who knocks is beyond it. - The village: the troll is at
 *   the storehouse until it is called away. - The fleece yard: the goblins' own link is wrapped, and fleeces that burn drive out whoever is behind them. -
 *   Those dug in: they run from the troll. - The graves: a watchman who has fallen gets up when the other knocks four times, so both have to be down at once. -
 *   The hollow: with the pot back by the bowls the slow knock brings the troll to its supper, and it has to be let finish. From then on it is fed.
 * - The stronghold is the Cook's own fight (bell.ts), laid out only while somebody is near it; he keeps his wounds, and it begins with the troll as it is.
 *
 * It sits on the trip (trip.ts), which asks bellPhase for the two stops that are fights of their own.
 * why: design/2026-12-30-the-supper-bell-on-its-land, code/2026-12-30-the-troll-comes-to-any-place
 */
import { ARCH } from './archetypes';
import { A, ARCHES, BELL, BELL_PHASE, KNOCKERS, LINK, S, SPOT, bellForgets, bellPost, bellRest, cookLine, isCook, isPlace, isTroll, nearest, note, setBell, tickBell, wipe, newBell, type BellSite } from './bell';
import { knockerNext, tickArches, wraps } from './bell-chain';
import { bellTakes, blowsAtBell, cookShut } from './bell-cook';
import { BELL_ROOM } from './bell-room';
import { TROLL, does, goes, tickTroll, trollAt, trollShut, turns } from './bell-troll';
import { WALL } from './compile';
import { T } from './config';
import type { Deeds } from './deeds';
import { marker, taleEnded, type FolkLine } from './folk';
import { len } from './geom';
import type { Mode, Rest } from './mode';
import { allDown } from './sink';
import { spawnEnemy } from './spawn';
import { surfAt } from './surfaces';
import { atan2Turns } from './trig';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { onScreen } from './wayside';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, SURF, TEAM, TERRAIN, alive, type World } from './world';

export const BELL_LAND = {
  /** u from an arch that its place is the one with the links in hand, and that it stays so while the troll is about. */
  here: 58, holds: 95,
  /** s after the knock that the troll comes into sight at the earliest, s that it won't come again once it has been beaten, and s that it takes to be off at most. */
  sets: 0.8, hush: 40, goes: 45,
  /** s till the first of them knocks, and until another goes to the hammer once he has fallen. */
  knocks: 3, after: 6,
  /** The quilt: goblins at it at once, u from it, and s for the two of them to have it off. */
  quilt: { hands: 2, near: 1.5, off: 7 },
  /** Fleeces: s one burns, u of it that lights them. */
  fleece: { burns: 9, near: 1.2 },
  /** u those dug in keep from the troll, and how fast (their own run). */
  flees: 13, runs: 1.45,
  /** The watchmen: the share of his health he gets up with. */
  wakes: 0.6,
  /** Its supper: s it takes, ticks the pot takes to slide back, s of each lot of goblins from when it began to eat, how many in one, one more for each friend, how many are about at the most, u and s at the pot that they need to have it off again, and u from which it smells what is in it. */
  supper: { eats: 26, lots: [1, 9, 17] as readonly number[], many: 4, most: 8, near: 2, takes: 3, smells: 24 },
  /** u from the gate that the Cook's people stand there from, that the fight is theirs, and that he is heard. */
  near: 76, fights: 44, hears: 46,
  /** u from the washtub that the troll lies there from. */
  tub: 55,
} as const;

/** The places with a link of their own, by their stop; the troll's hollow has the pot's too. Their order is their number in w.bell.state, from 1 on. */
export const LINKED = ['quilt', 'goatroad', 'chainbridge', 'village', 'lastfold', 'fleeces', 'trollhollow', 'dugin', 'watchgraves'] as const;
const P = { quilt: 1, goatroad: 2, chainbridge: 3, village: 4, lastfold: 5, fleeces: 6, trollhollow: 7, dugin: 8, watchgraves: 9 } as const;
/**
 * w.bell.land's slots. The stronghold: `laid`: its people stand there; `began`: it has been fought; its `round`, and the Cook's `share` of his health, thousandths; `over`;
 * `inside`: the party gets up in the yard. `fed`: the troll has had its supper. `quilt`: hundredths of it that are off; `stripped`: a bit for each place whose wrapping is gone; `side`: the arch
 * beyond the bridge; `store`: STORE; `fallen`: ticks each of the watchmen has lain there; `pot`: POT, `potT` ticks of that; `eaten` ticks, `ate` ticks that still count if it is broken off, `lots` come, `stolen` ticks at the pot; per fleece the tick it caught fire;
 * `gone` ticks the troll has been on its way off; `tub`: who lies by the washtub; `sets` ticks since the knock; `goat` where the sledge stands, sixteenths of u.
 */
const L = { laid: 0, began: 1, round: 2, share: 3, over: 4, inside: 5, fed: 6, quilt: 7, stripped: 8, side: 9, store: 10, fallen: 11, pot: 13, potT: 14, eaten: 15, lots: 16, stolen: 17, fleece: 18, gone: 26, tub: 27, sets: 28, wakes: 29, ate: 30 } as const;
const FLEECES = 8;
const STORE = { quiet: 0, hit: 1, left: 2 } as const;
export const POT = { theirs: 0, back: 1, eaten: 2, empty: 3 } as const;
/** Numbers in a stop's list for whoever comes besides those on it (trip.ts HELPERS), and the bits of its crews that says they know where to go. */
const CALLED = 230, UP = (1 << 20) | (1 << 21);

interface Spot { readonly x: number; readonly y: number }
const q = (w: World): Int32Array => w.bell!.land;
/** Is this a land where the supper bell is told? (The Cook's test room has him and none of this.) */
export const inBell = (w: World): boolean => !!w.bell && !!w.trip;
const no = (id: string): number => STOPS.findIndex((s) => s.id === id);
const STOP = LINKED.map(no), POTTERS = no('trollpot'), COOKS = no('stronghold');
const phaseOf = (w: World, k: number): number => w.trip!.stops[k * STOP_SLOTS];
const fights = (w: World, p: number): boolean => phaseOf(w, STOP[p - 1]) === STOP_PHASE.fight;
function run(w: World, id: string): Spot[] { const out: Spot[] = []; for (let m = marker(w, `${id}-0`); m; m = marker(w, `${id}-${out.length}`)) out.push(m); return out; }
/** u from a point to the nearest wizard, up or down. */
function off(w: World, x: number, y: number): number { let d = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y)); return d; }
const friends = (w: World): number => { let n = -1; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(0, Math.min(3, n)); };

// ---- the places, by the room's markers

interface Pass { readonly def: World['def']; readonly places: readonly (BellSite | undefined)[]; readonly from: readonly (readonly Spot[])[]; readonly cook: BellSite; readonly store?: Spot; readonly pot?: Spot; readonly bed?: Spot; readonly fleeces: readonly Spot[]; readonly potFrom: readonly Spot[]; readonly tub?: Spot }
let laid: Pass | undefined;
const FAR = { x: 0, y: -1e6 }; // (a place by the road has no gate: everything that asks where it is finds it far up the screen)
function pass(w: World): Pass {
  if (laid?.def === w.def) return laid;
  const m = (id: string): Spot => marker(w, id)!, all = (id: string, n: number): Spot[] => Array.from({ length: n }, (_, k) => m(`${id}-${k}`));
  const cook: BellSite = { gate: m('cook-gate'), gateHalf: BELL_ROOM.gateHalf, wide: BELL_ROOM.wide, arches: all('cook-arch', 4), home: m('cook-troll-home'), walls: all('cook-wall', 4), tower: m('cook-tower'), larder: m('cook-larder'), door: m('cook-larder-door'), shamans: all('cook-shaman', 2), ways: all('cook-way', 4), south: BELL_ROOM.south, north: BELL_ROOM.north };
  const none = { ...cook, gate: FAR, home: FAR, walls: [], tower: FAR, larder: FAR, door: FAR, shamans: [], ways: [] };
  const places = LINKED.map((id): BellSite | undefined => { const arches = run(w, `${id}-arch`); return arches.length ? { ...none, arches, wraps: id === 'fleeces' ? 0 : -1, four: id === 'watchgraves' } : undefined; });
  return (laid = { def: w.def, places, from: LINKED.map((id) => run(w, `${id}-troll`)), cook, store: marker(w, 'village-store'), pot: marker(w, 'trollhollow-pot'), bed: marker(w, 'trollhollow-bed'), fleeces: run(w, 'fleeces-rack').slice(0, FLEECES), potFrom: run(w, 'trollhollow-from'), tub: marker(w, 'thursday-troll') });
}
/** The Cook's own site on a land, for whoever draws his place. */
export const cookSite = (w: World): BellSite => pass(w).cook;
/** Is it over at the stronghold, with nobody of it left there? Then its gate lies broken and its tower is down. */
export const cookOver = (w: World): boolean => inBell(w) && !!q(w)[L.over];
/** Do the Cook's people stand at the stronghold? */
export const cookThere = (w: World): boolean => !w.trip || !!q(w)[L.laid];
/** The place whose links the party has before it, from 1 on; 0: the stronghold, or none. */
const placeNow = (w: World): number => (w.bell!.state[S.phase] === BELL_PHASE.land ? w.bell!.state[S.place] : 0);
/** Whose links are in hand: the Cook's, or the place's the party is at. */
export const landSite = (w: World): BellSite => pass(w).places[placeNow(w) - 1] ?? pass(w).cook;
/** Every arch on the land: where, and whether its link is wrapped. For whoever draws them. */
export function archesAll(w: World): { id: string; k: number; x: number; y: number; wrapped: boolean; now: boolean }[] {
  const out: { id: string; k: number; x: number; y: number; wrapped: boolean; now: boolean }[] = [];
  if (!inBell(w)) return out;
  const at = placeNow(w);
  pass(w).places.forEach((site, p) => site?.arches.forEach((a, k) => out.push({ id: LINKED[p], k, x: a.x, y: a.y, wrapped: k === 0 && isWrapped(w, p + 1), now: at === p + 1 })));
  return out;
}
/** Is the link of place p wrapped up: in Kaja's quilt, or the goblins' own in a fleece? */
const isWrapped = (w: World, p: number): boolean => (p === P.quilt || p === P.fleeces) && !(q(w)[L.stripped] & (1 << p));

function handOver(w: World, p: number): void {
  const { state: st, at } = w.bell!, i = trollAt(w), l = st[S.link] - 1;
  if (i >= 0) w.bodies.kind[i] = KIND.none;
  if (l >= 0) w.bodies.kind[l] = KIND.none;
  const wins = st[S.wins], hush = st[S.hush], n = q(w);
  st.fill(0); at.fill(0); st.fill(-1, S.by, S.by + ARCHES);
  st[S.phase] = BELL_PHASE.land; st[S.place] = p; st[S.fed] = q(w)[L.fed]; st[S.wins] = wins; st[S.hush] = hush; st[S.party] = friends(w) + 1;
  if (p) st[S.wrapped] = +isWrapped(w, p);
  n[L.gone] = n[L.sets] = 0; n[L.fallen] = n[L.fallen + 1] = n[L.wakes] = 0;
  if (n[L.store] === STORE.hit) n[L.store] = STORE.quiet; // (nobody called it off: it is at the wall again when they are back)
  if (q(w)[L.pot] === POT.eaten) q(w)[L.pot] = POT.back; // (it was left alone with its supper, and they came back for it)
}
/** The place the party is at: the nearest, unless the troll is still about at the last. */
function picks(w: World): void {
  const { places } = pass(w), was = placeNow(w), near = (p: number): number => places[p - 1]!.arches.reduce((d, a) => Math.min(d, off(w, a.x, a.y)), Infinity);
  if (was && trollAt(w) >= 0 && near(was) < BELL_LAND.holds) return;
  let to = 0, d: number = BELL_LAND.here;
  for (let p = 1; p <= places.length; p++) if (places[p - 1]) { const e = near(p) - (p === was ? 6 : 0); if (e < d) { d = e; to = p; } }
  if (to !== was) handOver(w, to);
}

// ---- the troll on the road

function setsOut(w: World, x: number, y: number, what: number, arch = -1): void {
  const { state: st, at } = w.bell!, i = spawnEnemy(w, ARCH.bellTroll, x, y, { face: 0.75 });
  if (i < 0) return;
  st[S.troll] = i + 1; st[S.arch] = arch; st[S.blows] = st[S.hunt] = st[S.after] = st[S.rises] = 0; st[S.calm] = st[S.fed];
  at[A.troll] = BELL.troll.hp; at[A.hx] = x; at[A.hy] = y; q(w)[L.gone] = 0;
  does(w, what);
}
/** Somebody has knocked and it isn't here: it comes from the side that nobody looks at. */
function answers(w: World, p: number): void {
  const { state: st } = w.bell!, n = q(w), k = [0, 1, 2, 3].find((a) => st[S.calls + a]) ?? -1;
  if (k < 0 || trollAt(w) >= 0) { n[L.sets] = 0; return; }
  if (++n[L.sets] < T(BELL_LAND.sets)) return;
  const a = pass(w).places[p - 1]!.arches[k], from = [...pass(w).from[p - 1]].sort((f, g) => len(f.x - a.x, f.y - a.y) - len(g.x - a.x, g.y - a.y)), to = from.find((f) => !onScreen(w, f.x, f.y)) ?? (n[L.sets] > T(5) ? from[from.length - 1] : undefined);
  if (to) setsOut(w, to.x, to.y, TROLL.comes, k);
}
/** It is off: gone once nobody sees it. Beaten, it doesn't come again for a while. */
function leaves(w: World): void {
  const { state: st } = w.bell!, n = q(w), i = trollAt(w), b = w.bodies;
  if (st[S.hush]) st[S.hush]--;
  if (i < 0) return;
  if (st[S.does] === TROLL.staggers && !st[S.hush]) st[S.hush] = T(BELL_LAND.hush);
  if (st[S.does] !== TROLL.home) { n[L.gone] = 0; return; }
  if (st[S.dt] === 1) { st.fill(0, S.calls, S.calls + ARCHES); if (n[L.store] === STORE.hit) n[L.store] = STORE.left; }
  if ((!onScreen(w, b.x[i], b.y[i]) && ++n[L.gone] > T(0.5)) || st[S.dt] > T(BELL_LAND.goes)) { b.kind[i] = KIND.none; st[S.troll] = 0; }
}

// ---- the places' own

/** Those of stop k who stand, and know somebody is here. */
function standing(w: World, k: number, arch = -1): number[] {
  const out: number[] = [], b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && w.trip!.stop[i] === k + 1 && alive(w, i) && (arch < 0 || b.arch[i] === arch)) out.push(i);
  return out;
}
const able = (w: World, i: number): boolean => !w.bodies.frozen[i] && !w.bodies.stun[i] && !w.bodies.down[i];
/** One of the stop's own at hammer k, the nearest to it; another, once he has fallen. */
function ownKnocker(w: World, p: number, k: number): void {
  const st = w.bell!.state, a = pass(w).places[p - 1]!.arches[k], b = w.bodies, i = st[S.knocker + k] - 1;
  if (!fights(w, p)) { st[S.knocker + k] = 0; return; }
  if (i >= 0 && b.kind[i] === KIND.enemy && b.hp[i] > 0 && w.trip!.stop[i] === STOP[p - 1] + 1) { knockerNext(w, a, k, i); return; }
  if (i >= 0) { st[S.knocker + k] = 0; st[S.kT + k] = T(BELL_LAND.after); }
  if (st[S.kT + k] > 0) { st[S.kT + k]--; return; }
  const next = standing(w, STOP[p - 1], ARCH.swarmer).sort((g, h) => len(b.x[g] - a.x, b.y[g] - a.y) - len(b.x[h] - a.x, b.y[h] - a.y) || g - h)[0];
  if (next === undefined) return;
  st[S.knocker + k] = next + 1; st[S.kDoes + k] = 0; st[S.kT + k] = T(BELL_LAND.knocks);
}
/** The goblins at Kaja's quilt: the two nearest to it. */
const atQuilt = (w: World): number[] => { const a = pass(w).places[P.quilt - 1]!.arches[0], b = w.bodies; return standing(w, STOP[P.quilt - 1], ARCH.swarmer).sort((g, h) => len(b.x[g] - a.x, b.y[g] - a.y) - len(b.x[h] - a.x, b.y[h] - a.y) || g - h).slice(0, BELL_LAND.quilt.hands); };
function tickQuilt(w: World): void {
  const st = w.bell!.state, n = q(w), of = BELL_LAND.quilt, a = pass(w).places[P.quilt - 1]!.arches[0], b = w.bodies;
  if (st[S.wrapped]) {
    if (!fights(w, P.quilt)) return;
    const hands = atQuilt(w).filter((i) => able(w, i) && len(b.x[i] - a.x - LINK.x, b.y[i] - a.y - LINK.y - 1) < of.near).length;
    n[L.quilt] = Math.max(0, n[L.quilt] + (hands || -1));
    if (n[L.quilt] < T(of.off) * of.hands) return;
    st[S.wrapped] = 0; n[L.stripped] |= 1 << P.quilt; note(w, EV.bellStrip, a.x + LINK.x, a.y + LINK.y, 0);
  }
  // (with all of them gone she ties it on again)
  if (phaseOf(w, STOP[P.quilt - 1]) === STOP_PHASE.won) { if (trollAt(w) < 0 && !st[S.calls]) { n[L.stripped] &= ~(1 << P.quilt); n[L.quilt] = 0; st[S.wrapped] = 1; } return; }
  ownKnocker(w, P.quilt, 0);
}
function tickBridge(w: World): void {
  const n = q(w), { arches } = pass(w).places[P.chainbridge - 1]!;
  if (!fights(w, P.chainbridge)) { n[L.side] = arches.length > 1 && off(w, arches[0].x, arches[0].y) < off(w, arches[1].x, arches[1].y) ? 1 : 0; return; }
  ownKnocker(w, P.chainbridge, n[L.side]);
}
function tickVillage(w: World): void {
  const n = q(w), { store } = pass(w), st = w.bell!.state, i = trollAt(w), k = STOP[P.village - 1];
  if (!store) return;
  if (n[L.store] === STORE.quiet && !n[L.fed] && phaseOf(w, k) !== STOP_PHASE.won && i < 0 && !st[S.calls]) { n[L.store] = STORE.hit; setsOut(w, store.x, store.y, TROLL.store); const f = pass(w).from[P.village - 1][0]; if (f) { w.bell!.at[A.hx] = f.x; w.bell!.at[A.hy] = f.y; } return; }
  if (i < 0 || st[S.does] !== TROLL.store) return;
  const b = w.bodies, m = marker(w, 'village-store-wall') ?? store;
  turns(w, i, m.x, m.y, 0.8);
  if (st[S.dt] % T(BELL.troll.batter.s) === T(BELL.troll.batter.lands)) note(w, EV.trollHits, m.x, m.y, 0, i);
  // (whoever comes under its feet meanwhile)
  const [s, d] = nearest(w, b.x[i], b.y[i]);
  if (s >= 0 && d < BELL.troll.minds) { st[S.blows] = T(BELL.troll.hunts); st[S.hunt] = s + 1; st[S.after] = TROLL.hunts; does(w, TROLL.swats); }
}
function tickFleeces(w: World): void {
  const n = q(w), of = BELL_LAND.fleece, p = STOP[P.fleeces - 1] * STOP_SLOTS;
  if (!w.bell!.state[S.wrapped]) n[L.stripped] |= 1 << P.fleeces;
  pass(w).fleeces.forEach((m, k) => {
    if (n[L.fleece + k]) return;
    if (![[0, 0], [of.near, 0], [-of.near, 0], [0, of.near], [0, -of.near]].some(([x, y]) => surfAt(w, m.x + x, m.y + y) === SURF.fire)) return;
    n[L.fleece + k] = w.clock[0]; w.trip!.stops[p + 1] |= 1 << 1; // (nobody stays behind one that burns)
  });
}
/** How far fleece k has burnt, 0 to 1. */
export const fleeceBurnt = (w: World, k: number): number => { const t = inBell(w) ? q(w)[L.fleece + k] : 0; return t ? Math.min(1, (w.clock[0] - t + 1) / T(BELL_LAND.fleece.burns)) : 0; };

/** Which of the two watchmen body i is, or -1. */
const watchman = (w: World, i: number): number => (inBell(w) && w.bodies.arch[i] === ARCH.deadKnight && w.trip!.stop[i] === STOP[P.watchgraves - 1] + 1 && w.trip!.place[i] < 2 ? w.trip!.place[i] : -1);
const lies = (w: World, i: number): boolean => { const k = watchman(w, i); return k >= 0 && q(w)[L.fallen + k] > 0; };
function tickGraves(w: World): void {
  const n = q(w), st = w.bell!.state, b = w.bodies, both = standing(w, STOP[P.watchgraves - 1], ARCH.deadKnight).filter((i) => watchman(w, i) >= 0);
  if (!fights(w, P.watchgraves)) { n[L.fallen] = n[L.fallen + 1] = n[L.wakes] = 0; st[S.knocker] = 0; return; }
  for (const i of both) {
    const k = watchman(w, i);
    if (!n[L.fallen + k] && b.hp[i] <= 1) { n[L.fallen + k] = 1; b.burn[i] = 0; note(w, EV.watchmanFalls, b.x[i], b.y[i], k, i); }
    if (n[L.fallen + k]) { n[L.fallen + k]++; b.hp[i] = 1; b.down[i] = Math.max(b.down[i], T(0.4)); }
  }
  const down = both.filter((i) => lies(w, i)), up = both.filter((i) => !lies(w, i));
  // (nobody is left to knock: that is the end of their watch)
  if (down.length && !up.length) { n[L.wakes] = -1; for (const i of both) { n[L.fallen + watchman(w, i)] = 0; b.hp[i] = 0; b.down[i] = 0; } st[S.knocker] = 0; return; }
  if (!down.length) { st[S.knocker] = 0; return; }
  if (st[S.knocker] !== up[0] + 1) { st[S.knocker] = up[0] + 1; st[S.kDoes] = st[S.kT] = 0; }
  const a = pass(w).places[P.watchgraves - 1]!.arches[0], over = down.some((i) => len(b.x[i] - a.x - SPOT.x, b.y[i] - a.y - SPOT.y) < 1.8);
  if (able(w, up[0])) knockerNext(w, a, 0, up[0], over ? BELL.knock.near - 0.1 : undefined); // (he knocks over the one who lies there)
}
/** He has knocked four times: the other gets up. */
function getsUp(w: World): void {
  const n = q(w), b = w.bodies, st = w.bell!.state;
  for (const i of standing(w, STOP[P.watchgraves - 1], ARCH.deadKnight)) if (lies(w, i)) { n[L.fallen + watchman(w, i)] = 0; b.down[i] = T(0.5); b.hp[i] = b.maxHp[i] * BELL_LAND.wakes; note(w, EV.watchmanWakes, b.x[i], b.y[i], watchman(w, i), i); }
  st[S.knocker] = 0; st[S.kDoes] = 0;
}

// ---- let him finish

/** Where it stands at its pot, from it: behind it as it is seen, so that the pot is before its mouth. */
const EATS = { x: 2.7, y: -3 } as const;
const supperOn = (w: World): boolean => q(w)[L.pot] === POT.eaten;
/** Those who come for the pot while it eats. */
function theirs(w: World): number[] { return standing(w, STOP[P.trollhollow - 1]); }
function sweep(w: World): void { for (const i of theirs(w)) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; } }
function tickSupper(w: World): void {
  const n = q(w), { state: st } = w.bell!, { pot, bed, potFrom } = pass(w), of = BELL_LAND.supper, b = w.bodies, i = trollAt(w);
  if (!pot || !bed) return;
  if (n[L.fed]) {
    // (it sleeps there from now on, until the Cook has seen to it that it has to come up to the gate)
    if (i < 0 && !st[S.calls] && !taleEnded(w)) { setsOut(w, bed.x, bed.y, TROLL.dozes); if (trollAt(w) >= 0) b.face[trollAt(w)] = 0.2; }
    else if (i >= 0 && st[S.does] === TROLL.home) { if (goes(w, i, bed.x, bed.y, BELL.troll.calm) < 0.8) does(w, TROLL.dozes); }
    // (whoever is left has nothing to stay for)
    for (const g of theirs(w)) if (!onScreen(w, b.x[g], b.y[g])) { b.kind[g] = KIND.none; w.trip!.stop[g] = 0; }
    return;
  }
  if (n[L.pot] === POT.theirs) { if (phaseOf(w, POTTERS) !== STOP_PHASE.won) return; n[L.pot] = POT.back; n[L.potT] = 0; note(w, EV.potBack, pot.x, pot.y); }
  n[L.potT]++;
  // (they have what they came for, and those nobody sees are off with it)
  if (n[L.pot] === POT.back) for (const g of theirs(w)) if (!onScreen(w, b.x[g], b.y[g])) { b.kind[g] = KIND.none; w.trip!.stop[g] = 0; }
  if (i < 0) return;
  if (n[L.pot] === POT.back) {
    // (it comes to the knock, and then it smells what is in the pot)
    if (st[S.does] !== TROLL.comes || len(b.x[i] - pot.x, b.y[i] - pot.y) > BELL_LAND.supper.smells) return;
    n[L.pot] = POT.eaten; n[L.potT] = n[L.eaten] = n[L.stolen] = 0; n[L.lots] = of.lots.filter((s) => T(s) < n[L.ate]).length; st.fill(0, S.calls, S.calls + ARCHES); does(w, TROLL.eats);
    return;
  }
  if (n[L.pot] !== POT.eaten || st[S.does] !== TROLL.eats) return;
  if (!n[L.eaten]) { if (goes(w, i, pot.x + EATS.x, pot.y + EATS.y, BELL.troll.hurries) > 0.5 && st[S.dt] < T(9)) return; n[L.eaten] = Math.max(1, n[L.ate]); note(w, EV.supperOn, pot.x, pot.y, 0, i); }
  turns(w, i, pot.x, pot.y, 1);
  const t = ++n[L.eaten], k = n[L.lots];
  if (k < of.lots.length && t >= T(of.lots[k])) {
    n[L.lots]++;
    const from = potFrom[k % potFrom.length], many = Math.min(of.many + friends(w), of.most + friends(w) - theirs(w).length);
    for (let c = 0; c < many; c++) {
      const g = spawnEnemy(w, k === 0 && c === 0 ? ARCH.wheeler : k === 2 && c === 0 ? ARCH.shieldbearer : ARCH.swarmer, from.x + ((c % 3) - 1) * 1.3, from.y + (c / 3 | 0) * 1.3, { face: atan2Turns(pot.y - from.y, pot.x - from.x) });
      if (g < 0) break;
      w.trip!.stop[g] = STOP[P.trollhollow - 1] + 1; w.trip!.place[g] = CALLED + ((k * 8 + c) % 25); w.trip!.stops[STOP[P.trollhollow - 1] * STOP_SLOTS + 1] |= UP;
    }
  }
  const at = theirs(w).filter((g) => able(w, g) && len(b.x[g] - pot.x, b.y[g] - pot.y) < of.near).length;
  n[L.stolen] = Math.max(0, n[L.stolen] + (at ? 1 : -1));
  if (n[L.stolen] >= T(of.takes)) {
    // half a supper again, and somebody is to blame for it. (That half he has had)
    n[L.ate] = n[L.eaten] >> 1; n[L.pot] = POT.back; n[L.potT] = n[L.eaten] = n[L.stolen] = 0; st[S.blows] = T(BELL.troll.hunts); does(w, TROLL.hunts); note(w, EV.supperOff, pot.x, pot.y, 0, i);
  } else if (t >= T(of.eats)) {
    n[L.pot] = POT.empty; n[L.potT] = 0; n[L.fed] = st[S.fed] = 1; does(w, TROLL.home); note(w, EV.supperOver, pot.x, pot.y, 0, i);
  }
}

// ---- the stronghold

function tickCookThere(w: World): void {
  const n = q(w), { cook } = pass(w), st = w.bell!.state, at = w.bell!.at, b = w.bodies, d = off(w, cook.gate.x, cook.gate.y);
  // (what else there is by whoever is nearest to him)
  const [s] = nearest(w, cook.gate.x, cook.gate.y), other = s < 0 ? Infinity : pass(w).places.reduce((e, p) => (p ? p.arches.reduce((f, a) => Math.min(f, len(b.x[s] - a.x, b.y[s] - a.y)), e) : e), Infinity);
  if (!n[L.laid]) {
    // (not from another place's hammer, nor while the troll is about there)
    if (d > BELL_LAND.near || n[L.over] || other < d || (trollAt(w) >= 0 && d > BELL_LAND.fights)) return;
    handOver(w, 0);
    n[L.laid] = 1;
    setBell(w, cook, n[L.began] ? Math.max(BELL_PHASE.gate, n[L.round]) : BELL_PHASE.waits, { fed: !!n[L.fed] });
    if (n[L.began]) at[A.hp] = Math.min(at[A.hp], (at[A.max] * n[L.share]) / 1000);
    return;
  }
  if (d > BELL_LAND.near + 8 || (other + 4 < d && d > (st[S.phase] === BELL_PHASE.waits ? 0 : BELL_LAND.fights + 8))) { sleeps(w); return; }
  if (n[L.inside]) { n[L.inside] = 0; if (st[S.phase] === BELL_PHASE.larder && st[S.fed]) for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard) { w.bodies.x[s] = cook.gate.x + (s - 1.5) * 1.5; w.bodies.y[s] = cook.gate.y - 3.5; w.bodies.kx[s] = w.bodies.ky[s] = 0; } }
  tickBell(w, cook); const p = st[S.phase];
  if (p !== BELL_PHASE.waits) { n[L.began] = 1; n[L.round] = p; n[L.share] = at[A.max] ? Math.max(1, Math.round((at[A.hp] / at[A.max]) * 1000)) : 1000; }
  // (they run, and the troll walks down to the village: nobody is taken away while somebody looks)
  if (p === BELL_PHASE.won) n[L.over] = 1;
}
/** Everybody has gone from the stronghold: nobody of it stands there, and the gate's own wall with them. */
function sleeps(w: World): void {
  const { cook } = pass(w), wl = w.walls;
  wipe(w, cook);
  for (let k = 0; k < MAX_WALLS; k++) if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && wl.y1[k] === cook.gate.y && wl.x1[k] === cook.gate.x - cook.gateHalf) wl.type[k] = WALL.none;
  q(w)[L.laid] = 0; w.bell!.state[S.troll] = 0;
  handOver(w, 0);
}
const cookOn = (w: World): boolean => { const p = w.bell!.state[S.phase]; return !!q(w)[L.laid] && !q(w)[L.over] && (p === BELL_PHASE.gate || p === BELL_PHASE.yard || p === BELL_PHASE.larder); };

/** Thursday: it lies by the washtub in the village, with goats against it. */
function tickTub(w: World): void {
  const n = q(w), { tub } = pass(w), i = n[L.tub] - 1;
  if (!tub || !taleEnded(w)) return;
  const d = off(w, tub.x, tub.y);
  // (KIND.ally, as whoever is no part of any fight: the two beside it would keep down otherwise)
  if (i < 0 && d < BELL_LAND.tub) { const k = spawnEnemy(w, ARCH.bellTroll, tub.x, tub.y, { face: 0.2 }); if (k >= 0) { w.bodies.kind[k] = KIND.ally; w.bodies.team[k] = TEAM.players; } n[L.tub] = k + 1; }
  else if (i >= 0 && d > BELL_LAND.tub + 10) { w.bodies.kind[i] = KIND.none; n[L.tub] = 0; }
}
/** The body of the one that sleeps by the washtub, or -1. */
export const trollRests = (w: World): number => (inBell(w) ? q(w)[L.tub] - 1 : -1);

const atTub = (w: World, i: number): boolean => q(w)[L.tub] === i + 1;

function tickLand(w: World): void {
  const n = q(w), st = w.bell!.state;
  tickTub(w); tickCookThere(w);
  if (n[L.laid]) return;
  if (st[S.phase] !== BELL_PHASE.land) handOver(w, 0);
  picks(w);
  const p = placeNow(w), site = pass(w).places[p - 1];
  if (!p || !site) return;
  st[S.t]++; if (taleEnded(w)) st[S.hush] = 2; // (it has its supper on Thursdays now)
  const i = trollAt(w);
  if (i >= 0 && allDown(w) && st[S.does] !== TROLL.home && st[S.does] !== TROLL.dozes && st[S.does] !== TROLL.eats) does(w, TROLL.home);
  if (p === P.quilt) tickQuilt(w); else if (p === P.chainbridge) tickBridge(w); else if (p === P.village) tickVillage(w); else if (p === P.watchgraves) tickGraves(w); else if (p === P.trollhollow) tickSupper(w);
  tickArches(w, site, site.four ? (_, by) => { if (watchman(w, by) >= 0) getsUp(w); return true; } : undefined);
  if (p === P.fleeces) { wraps(w, site); tickFleeces(w); }
  answers(w, p); tickTroll(w, site); leaves(w);
}

// ---- for the road (trip.ts)

/** How the two stops stand that are fights of their own, or undefined for any other. */
export function bellPhase(w: World, k: number): number | undefined {
  if (!inBell(w)) return undefined;
  const n = q(w), H = STOP_PHASE;
  if (k === STOP[P.trollhollow - 1]) return n[L.fed] ? H.won : supperOn(w) ? H.fight : n[L.pot] === POT.back ? H.laid : H.ahead;
  if (k !== COOKS) return undefined;
  const { gate } = pass(w).cook;
  return n[L.over] || w.bell!.state[S.phase] === BELL_PHASE.won ? H.won : !n[L.laid] ? H.ahead : cookOn(w) && off(w, gate.x, gate.y) < BELL_LAND.fights ? H.fight : H.laid;
}
/** Is stop k not over yet, though nobody of it is left: the troll is still at the storehouse? */
export const bellKeeps = (w: World, k: number): boolean => inBell(w) && k === STOP[P.village - 1] && q(w)[L.store] === STORE.hit && w.bell!.state[S.does] === TROLL.store;
/** Does the troll go for people at this moment? */
const roused = (w: World): boolean => { const d = w.bell!.state[S.does]; return trollAt(w) >= 0 && (d === TROLL.comes || d === TROLL.batters || d === TROLL.sniffs || d === TROLL.hunts || d === TROLL.swats || d === TROLL.staggers); };
/** Would somebody at a point be in the Cook's fight, or the troll's, or by its supper? */
export function bellFight(w: World, x: number, y: number): boolean {
  if (!inBell(w)) return false;
  const { cook, pot } = pass(w), i = trollAt(w), b = w.bodies;
  if (cookOn(w)) return len(x - cook.gate.x, y - cook.gate.y) < BELL_LAND.fights;
  if (supperOn(w) && pot && len(x - pot.x, y - pot.y) < 40) return true;
  return placeNow(w) > 0 && roused(w) && len(b.x[i] - x, b.y[i] - y) < 34;
}
/** Everybody was down at stop k (-1: at none): it is as it was before the fight, and the Cook has the wounds he had. */
export function bellAgain(w: World, k: number): void {
  if (!inBell(w)) return;
  const n = q(w), st = w.bell!.state;
  if (k === COOKS) { setBell(w, pass(w).cook, Math.max(BELL_PHASE.gate, st[S.phase])); n[L.inside] = 1; return; }
  if (n[L.laid]) return;
  const p = placeNow(w);
  if (p === P.trollhollow && !n[L.fed]) { sweep(w); n[L.eaten] = n[L.stolen] = n[L.lots] = 0; }
  if (p === P.village && phaseOf(w, STOP[p - 1]) !== STOP_PHASE.won) n[L.store] = STORE.quiet;
  if (p === P.quilt) { n[L.quilt] = 0; n[L.stripped] &= ~(1 << P.quilt); }
  handOver(w, p);
}

/** Those who go where they are wanted: at the quilt, at a hammer, away from the troll, for the pot. */
function rests(w: World, i: number): Rest | undefined {
  const st = w.bell!.state, p = placeNow(w), b = w.bodies, k = w.trip!.stop[i] - 1;
  if (!p || k !== STOP[p - 1]) return undefined;
  const site = pass(w).places[p - 1]!;
  if (p === P.watchgraves && lies(w, i)) return [b.x[i], b.y[i]];
  if (p === P.trollhollow) {
    const { pot, potFrom } = pass(w);
    if (!pot) return undefined;
    if (!supperOn(w)) { const f = potFrom[i % potFrom.length]; return [f.x, f.y, 1.2]; }
    return nearest(w, b.x[i], b.y[i])[1] < 3.6 ? undefined : [pot.x + ((i % 3) - 1) * 0.8, pot.y + 1.3, 1.05];
  }
  if (!fights(w, p)) return undefined;
  if (p === P.quilt && st[S.wrapped]) {
    const at = atQuilt(w).indexOf(i), a = site.arches[0];
    if (at >= 0) return [a.x + LINK.x + (at ? 0.75 : -0.75), a.y + LINK.y + 1, 1.1, 0.75];
  }
  if (p === P.dugin && b.arch[i] !== ARCH.boltcart && roused(w)) { const t = trollAt(w), dx = b.x[i] - b.x[t], dy = b.y[i] - b.y[t], d = len(dx, dy); if (d < BELL_LAND.flees && d > 1e-6) return [b.x[i] + (dx / d) * 6, b.y[i] + (dy / d) * 6, BELL_LAND.runs]; }
  for (let h = 0; h < KNOCKERS; h++) if (st[S.knocker + h] === i + 1) {
    const a = site.arches[h], away = st[S.kDoes + h] === 2;
    // (he knows what comes, and gets clear of it)
    return away ? [a.x + 6, a.y + 5, 1.25] : [a.x + SPOT.x, a.y + SPOT.y, p === P.watchgraves ? 1 : 1.2];
  }
  return undefined;
}

// ---- for whoever draws and tells it

/** The pot: where it is, how it stands (POT), s of that, and how much of it has been eaten. With the four who carry it off, it is where they are (trip.ts loadNow). */
export function potNow(w: World): { x: number; y: number; is: number; t: number; eaten: number; taken: number } | null {
  if (!inBell(w)) return null;
  const { pot } = pass(w), n = q(w);
  return pot ? { x: pot.x, y: pot.y, is: n[L.pot], t: n[L.potT] / 60, eaten: n[L.pot] === POT.empty ? 1 : n[L.eaten] / T(BELL_LAND.supper.eats), taken: n[L.stolen] / T(BELL_LAND.supper.takes) } : null;
}
/** Has the troll had its supper to the end? */
export const trollFed = (w: World): boolean => (inBell(w) ? !!q(w)[L.fed] : !!w.bell?.state[S.fed]);
/** How much of Kaja's quilt is off, 0 to 1. */
export const quiltOff = (w: World): number => (!inBell(w) ? 0 : isWrapped(w, P.quilt) ? q(w)[L.quilt] / (T(BELL_LAND.quilt.off) * BELL_LAND.quilt.hands) : 1);
/** Does body i lie at the graves until the other has knocked? */
export const watchmanLies = (w: World, i: number): boolean => inBell(w) && lies(w, i);
/** The place whose links are in hand, by its stop. */
export const bellPlace = (w: World): string | undefined => (inBell(w) ? LINKED[placeNow(w) - 1] : undefined);
/** Are the Cook's words and hints anything to one of these seats? In his test room they are to all. */
export function nearBell(w: World, seats: readonly number[]): boolean {
  if (!w.bell || !w.trip) return !!w.bell;
  if (!q(w)[L.laid]) return false;
  const { gate } = pass(w).cook;
  return seats.some((s) => len(w.bodies.x[s] - gate.x, w.bodies.y[s] - gate.y) < BELL_LAND.hears);
}
/** What a goblin calls out by the road. */
const CALLS: Readonly<Record<string, readonly [who: string, text: string]>> = {
  quilt: ['A goblin', "It's only a blanket! Pull!"], goatroad: ['A goblin', 'Goats first! Then us! Then the cheese!'], chainbridge: ['A goblin', 'Knock! Somebody knock!'], village: ['A goblin', "Take the cheese! He's nearly through!"],
  fleeces: ['A goblin', "Don't unwrap it! We LIVE here!"], dugin: ['A runaway', "You can't leave! He knows what we smell like!"], trollpot: ['A goblin', "He's had half! Half is plenty!"],
};
export function bellLandLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (!inBell(w)) return undefined;
  if (nearBell(w, seats)) return cookLine(w);
  const b = w.bodies, t = w.trip!;
  // (one that is fed doesn't come to them)
  if (placeNow(w)) { const why = cookLine(w); if (why && seats.some((s) => len(b.x[s] - why.at[0], b.y[s] - why.at[1]) < 26)) return why; }
  for (const [id, [who, text]] of Object.entries(CALLS)) {
    const k = no(id), p = k * STOP_SLOTS;
    if (t.stops[p] !== STOP_PHASE.fight || t.stops[p + 2] < T(0.4) || t.stops[p + 2] > T(3.8) || (id === 'village' && !bellKeeps(w, k))) continue;
    const i = standing(w, k, ARCH.swarmer)[0];
    if (i === undefined || !seats.some((s) => len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < 26)) continue;
    return { key: `bell-${id}-${t.stops[p + 10]}`, who, text: id === 'dugin' && taleEnded(w) ? "That's what the Cook would want us to think!" : text, body: i, at: [b.x[i], b.y[i]] };
  }
  return undefined;
}
/** For pictures and tests: the troll has been fed, and the Cook is beaten unless told otherwise. */
export function devBell(w: World, fed: boolean, over = true): void { const n = q(w); n[L.fed] = +fed; if (fed) n[L.pot] = POT.empty; if (over) { n[L.over] = 1; w.trip!.stops[COOKS * STOP_SLOTS] = STOP_PHASE.won; } }

/** How far the Cook had got, whether the troll has been fed, what has been burnt or pulled off, and that the storehouse is rid of it. A supper that was begun is put out again. */
const BELL_DEEDS: Deeds = {
  id: 'bell',
  keep: (w) => {
    const n = q(w); let burnt = 0;
    for (let k = 0; k < FLEECES; k++) if (n[L.fleece + k]) burnt |= 1 << k;
    return { began: n[L.began], round: n[L.round], share: n[L.share], over: n[L.over], fed: n[L.fed], pot: n[L.pot] === POT.eaten ? POT.back : n[L.pot], ate: n[L.ate], stripped: n[L.stripped], store: n[L.store] === STORE.left ? 1 : 0, burnt };
  },
  bring: (w, had) => {
    const n = q(w), burnt = had('burnt');
    n[L.began] = Math.min(1, had('began')); n[L.round] = Math.min(BELL_PHASE.larder, had('round')); n[L.share] = Math.min(1000, had('share')); n[L.over] = Math.min(1, had('over'));
    n[L.fed] = Math.min(1, had('fed')); n[L.pot] = Math.min(POT.empty, had('pot')); n[L.ate] = had('ate'); n[L.stripped] = had('stripped') & 1023; n[L.store] = had('store') ? STORE.left : STORE.quiet;
    for (let k = 0; k < FLEECES; k++) n[L.fleece + k] = (burnt >> k) & 1;
  },
};

/** A road that may have the supper bell on it. */
export function withBell(m: Mode): Mode {
  const here = (w: World): boolean => !!marker(w, 'tale-bell') && !!marker(w, 'cook-gate');
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (here(w)) { w.bell = newBell(); w.bell.state[S.phase] = BELL_PHASE.land; w.bell.state.fill(-1, S.by, S.by + ARCHES); } },
    director: (w) => { m.director(w); if (inBell(w)) tickLand(w); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.bell ? [w.bell] : [])],
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(inBell(w) ? [BELL_DEEDS] : [])],
    share: (w, i, src, els, at, scale, spell) => (w.bell ? bellTakes(w, i) : 1) * (m.share?.(w, i, src, els, at, scale, spell) ?? 1),
    unhurt: (w, i) => (!!w.bell && i >= MAX_SEATS && (cookShut(w, i) || trollShut(w, i) || lies(w, i) || atTub(w, i))) || (m.unhurt?.(w, i) ?? false),
    struck: (w, src, i, o) => (w.bell ? blowsAtBell(w, src, i, o) : undefined) ?? m.struck?.(w, src, i, o),
    noFreeze: (w, i) => (!!w.bell && (isTroll(w, i) || isPlace(w, i) || atTub(w, i))) || (m.noFreeze?.(w, i) ?? false),
    spares: (w, i) => (!!w.bell && (isTroll(w, i) || isCook(w, i) || (placeNow(w) === P.watchgraves && watchman(w, i) >= 0 && q(w)[L.wakes] >= 0))) || (m.spares?.(w, i) ?? false),
    planted: (w, i) => (!!w.bell && (isTroll(w, i) || atTub(w, i))) || (m.planted?.(w, i) ?? false),
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.bell) { bellForgets(w, i); if (q(w)[L.tub] === i + 1) q(w)[L.tub] = 0; } },
    enemies: {
      ...m.enemies,
      restAt: (w, i) => (w.bell ? (q(w)[L.laid] ? bellRest(w, pass(w).cook, i) : rests(w, i)) : undefined) ?? m.enemies?.restAt?.(w, i),
      standoff: (w, i, t) => (w.bell && q(w)[L.laid] && !w.trip!.stop[i] ? bellPost(w, pass(w).cook, i) : undefined) ?? m.enemies?.standoff?.(w, i, t),
      shotRange: (w, i) => (w.bell && q(w)[L.laid] && !w.trip!.stop[i] && bellPost(w, pass(w).cook, i) ? 24 : undefined) ?? m.enemies?.shotRange?.(w, i),
    },
  };
}
