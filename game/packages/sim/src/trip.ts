/**
 * A trip through generated land (tools/wilds/trip-scene.mjs, ?room=trip): one long road with stops along it, and quiet between.
 *
 * A STOP is a place where something waits. It is laid when a wizard comes near, everybody in it busy until they notice, and once
 * beaten it stays beaten. A stop is data: who stands at which marker, in which crew, and what wakes a crew. The land only has to
 * have the markers, so any road's camp or ambush runs on the same rules, and a stop can be put in, taken out or laid again as the
 * party walks (moves).
 *
 * Not everybody in a fight does the same. A stop's runner makes off to fetch the others, and nobody comes if he is stopped. Some go
 * round and come at you from the other side, where you were backing off to. An archer keeps the ground he stands on.
 *
 * The shadow town is a stop of another kind. Shades keep coming while any of its lamps is dark, and none crosses into a lit lamp's
 * light. Fire lights a lamp for good. With all of them lit the shades are gone.
 *
 * With everybody down the party gets up where the stop's road begins, and the stop goes back to how it was, but for lamps lit
 * and goblins beaten. All of it lives in w.trip and runs inside step().
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { T } from './config';
import { HOUR, newDay } from './day';
import { withEnemyMagic } from './enemy-magic';
import { elementName, N_EL } from './elements';
import { len } from './geom';
import type { Checkpoint, Mode, Post } from './mode';
import { clearWay, wayTo } from './nav';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnAlly, spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, alive, concMax, KIND, MAX_BODIES, MAX_SEATS, newSinks, runeMax, type Trip, type World } from './world';

export const TRIP = {
  /** u from a stop's middle that a wizard comes and it is laid: past what any screen shows. */
  lay: 72,
  /** s with everybody down before they get up, and the share of their health the fallen get up with once a stop is beaten. */
  again: 2.5, risen: 0.5,
  /** Share of their own pace the guards walk their round at, how far round the fence it goes (turns, either way), and s for all of it. */
  round: { pace: 0.4, turns: 0.07, secs: 22 },
  /** The runner's pace, u/s (a wizard walks a little faster), and u from where he is going that he is there. */
  runs: 4.4, there: 1.5,
  /** Those he fetches come in at the first of their places that no wizard is this near, u. */
  arrives: 24,
  /** Who goes round: u from the wizard they pass, and stop beyond; s ahead of their walk it is aimed; u from them that they go for them; s at most from the last crew's noticing. */
  flank: { wide: 7, past: 6, ahead: 0.8, near: 3.2, most: 14 },
  /** u from the wizard at which an archer stays on their own ground: nearer or further, they move as archers do. */
  holds: [5, 10.5],
  town: {
    /** u from its middle that the shades come out at. */
    wakes: 27,
    /** u round a lit lamp that no shade enters. */
    light: 6.5,
    /** Lamps lit when you come. */
    lit: 2,
    /** Shades that stand round each dark lamp, and one more for each friend; u at which they notice you. They hunt like the rest once it burns. */
    round: 3, sees: 13,
    /** At most so many hunting shades at once, and more for each friend; how many come together; s between, sooner by a share for each friend. */
    most: 4, perFriend: 2, pack: 2, every: 4, sooner: 0.15,
    /** s of Fire a lamp takes to catch; it cools as fast once the Fire has been off it for `cools` s. */
    catches: 2.5, cools: 1.2,
  },
  /** Hours (day.ts HOUR) at these shares of the road: gold, then the sunset, and dusk by the time the town is near. */
  hours: [[0, HOUR.clear], [0.4, HOUR.clear + 0.45], [0.62, HOUR.dusk], [1, HOUR.dusk]], hourTakes: 40,
} as const;

/** What wakes a crew: a wizard this near one of them, or one of them hurt. */
interface Crew {
  readonly sees: number;
  /** Or a wizard this near the stop's middle. */
  readonly near?: number;
  /** Or another crew that has been up for so many s; `heard`: only if one of that crew still stands. */
  readonly follows?: { readonly crew: number; readonly secs: number; readonly heard?: boolean };
  /** They aren't there until the runner has fetched them: the markers they come in at (TRIP.arrives). */
  readonly comes?: readonly string[];
  /** The stop they come from: with that one beaten there is nobody to fetch. */
  readonly from?: string;
}
/** What somebody does in a fight besides coming at you: goes round to your other side. */
const ROUND_YOU = 1;
/** At a marker, of an archetype, in a crew; and what they do in the fight. */
type Place = readonly [at: string, arch: number, crew: number, does?: number];
export interface Stop {
  readonly id: string;
  /** Its middle. The marker `before-<id>` is where the party gets up again, and `<id>-way` how far along the road it lies. */
  readonly at: string;
  readonly crews: readonly Crew[];
  readonly who: readonly Place[];
  /** For each friend past the first wizard, beside the marker. */
  readonly more: readonly Place[];
  /** The runner: his number in `who`, where he runs, and the crew he wakes there. (Never one a smaller stop leaves at home: comers.) */
  readonly runner?: { readonly n: number; readonly to: string; readonly wakes: number };
}
const GUARD = 0, CAMP = 1;
export const STOPS: readonly Stop[] = [
  {
    // by the road, felling trees for the camp's fires. Their lookout runs for those who haul the logs
    id: 'cutters', at: 'cutters', crews: [{ sees: 8 }, { sees: 8, comes: ['way-6', 'way-7'] }],
    runner: { n: 3, to: 'way-6', wakes: 1 },
    who: [
      ['cut-0', ARCH.swarmer, 0], ['cut-1', ARCH.swarmer, 0, ROUND_YOU], ['cut-2', ARCH.swarmer, 0], ['watch', ARCH.caster, 0],
      ['cut-0', ARCH.shieldbearer, 1], ['cut-1', ARCH.swarmer, 1], ['cut-2', ARCH.grabber, 1, ROUND_YOU],
    ],
    more: [['cut-3', ARCH.swarmer, 0], ['cut-1', ARCH.swarmer, 1]],
  },
  {
    // in the woods inside the road's bend, on the track that cuts across it: who follows the road never has to come here
    id: 'camp', at: 'fire', crews: [{ sees: 11 }, { sees: 8, follows: { crew: GUARD, secs: 3, heard: true } }],
    who: [
      ['guard-0', ARCH.swarmer, GUARD], ['guard-1', ARCH.shieldbearer, GUARD],
      ['camp-0', ARCH.swarmer, CAMP], ['camp-1', ARCH.swarmer, CAMP, ROUND_YOU], ['shaman', ARCH.shaman, CAMP], ['camp-3', ARCH.grabber, CAMP, ROUND_YOU], ['camp-4', ARCH.caster, CAMP], ['camp-5', ARCH.swarmer, CAMP],
    ],
    more: [['camp-6', ARCH.swarmer, CAMP], ['chief', ARCH.brute, CAMP]],
  },
  {
    // out of sight until you are at the cart: some come down the road at you, then the others from the side. One of those runs up the road for the rest
    id: 'ambush', at: 'trap', crews: [{ sees: 5, near: 6 }, { sees: 5, follows: { crew: 0, secs: 1 } }, { sees: 8, comes: ['way-13', 'way-14'], from: 'camp' }],
    runner: { n: 0, to: 'way-12', wakes: 2 },
    who: [
      ['trap-3', ARCH.swarmer, 1], ['trap-4', ARCH.swarmer, 1, ROUND_YOU], ['trap-5', ARCH.grabber, 1, ROUND_YOU], ['trap-0', ARCH.shieldbearer, 0], ['trap-1', ARCH.caster, 0], ['trap-2', ARCH.swarmer, 0],
      ['trap-0', ARCH.shieldbearer, 2], ['trap-1', ARCH.swarmer, 2], ['trap-2', ARCH.swarmer, 2, ROUND_YOU], ['trap-4', ARCH.swarmer, 2, ROUND_YOU],
    ],
    more: [['trap-2', ARCH.swarmer, 0], ['trap-3', ARCH.swarmer, 1, ROUND_YOU], ['trap-1', ARCH.caster, 2]],
  },
  { id: 'town', at: 'town', crews: [], who: [], more: [] },
  {
    // those who weren't in the camp: they have come down on the village while it got dark, and its people have shut their doors
    id: 'village', at: 'village', crews: [{ sees: 10 }, { sees: 13 }],
    runner: { n: 0, to: 'raid-5', wakes: 1 },
    who: [
      ['raid-0', ARCH.swarmer, 0], ['raid-1', ARCH.swarmer, 0], ['raid-2', ARCH.caster, 0],
      ['raid-3', ARCH.swarmer, 1, ROUND_YOU], ['raid-4', ARCH.swarmer, 1], ['raid-5', ARCH.shieldbearer, 1], ['raid-6', ARCH.caster, 1],
    ],
    more: [['raid-1', ARCH.swarmer, 0], ['raid-7', ARCH.grabber, 1, ROUND_YOU]],
  },
];
const TOWN = STOPS.findIndex((s) => s.id === 'town');
export const STOP_PHASE = { ahead: 0, laid: 1, fight: 2, won: 3 } as const;
/** w.trip.stops slots, a set per stop. `up` is the crews that have noticed, as bits; `t` ticks since the last crew to notice did, or since the last shades; `heard` ticks since a crew others follow noticed; `ran` RAN; `help` who a game master has the runner fetch besides (HELP); `met` 1 once it has been fought. */
const SS = { phase: 0, up: 1, t: 2, by: 3, heard: 4, ran: 5, help: 6, met: 7 } as const;
const SLOTS = 8;
/** Where a stop's runner has got to: not off yet, on his way (his crew is up), or there. */
export const RAN = { no: 0, off: 1, there: 2 } as const;

/** Crews a game master can have wait by the road: laid in a ring round one of the road's own `way-<n>` markers. Their order is their number in a move. */
export const CREWS: readonly (Stop & { readonly name: string })[] = [
  { id: 'scouts', name: 'Two goblins and a thrower', at: '', crews: [{ sees: 11 }], who: [['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.caster, 0]], more: [['', ARCH.swarmer, 0]] },
  { id: 'pack', name: 'A pack of goblins', at: '', crews: [{ sees: 10 }], who: [['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]] },
  { id: 'shields', name: 'A shield wall with throwers behind', at: '', crews: [{ sees: 11 }], who: [['', ARCH.shieldbearer, 0], ['', ARCH.shieldbearer, 0], ['', ARCH.caster, 0], ['', ARCH.caster, 0]], more: [['', ARCH.shieldbearer, 0]] },
  { id: 'brute', name: 'A brute and two goblins', at: '', crews: [{ sees: 11 }], who: [['', ARCH.brute, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.swarmer, 0], ['', ARCH.caster, 0]] },
  { id: 'grabbers', name: 'Two grabbers and two goblins', at: '', crews: [{ sees: 9 }], who: [['', ARCH.grabber, 0], ['', ARCH.grabber, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.grabber, 0]] },
  { id: 'shaman', name: 'A shaman with a guard', at: '', crews: [{ sees: 11 }], who: [['', ARCH.shaman, 0], ['', ARCH.shieldbearer, 0], ['', ARCH.swarmer, 0], ['', ARCH.swarmer, 0]], more: [['', ARCH.swarmer, 0]] },
];
/** At most so many of them on the road at once; and how the moves are held: sizes a stop can be changed by, u from a wizard and from another fight. */
export const MAX_ADDED = 6;
export const MOVES = { least: -2, most: 3, unseen: 40, apart: 30 } as const;
/** The stops of the road and then the added ones: added stop `STOPS.length + j` has its marker + 1 and its crew in w.trip.added. */
const ALL = STOPS.length + MAX_ADDED;
/** Whose people the villagers are (w.trip.stop): no stop's. */
const VILLAGERS = 99;
const stopOf = (w: World, k: number): Stop => (k < STOPS.length ? STOPS[k] : CREWS[w.trip!.added[(k - STOPS.length) * 2 + 1]]);
/** The middle of a stop, or undefined for an added one that isn't there. */
function midOf(w: World, k: number): Spot | undefined {
  if (k < STOPS.length) return markerOf(w.def, STOPS[k].at);
  const way = w.trip!.added[(k - STOPS.length) * 2];
  return way ? run(w, 'way')[way - 1] : undefined;
}
/** What a game master made of a stop's runner (moves.help): as built, nobody runs, or 1 to CREWS.length for the crew that comes besides. */
export const HELP = { usual: 0, none: 7 } as const;
/** The crew he fetches then: its place numbers start at `from`, `crew` is its bit among those that have noticed, and `here` the bit that says one of them has come to where the runner ran from, or this `near` a wizard, u: from then on all of them fight like anybody. */
const HELPERS = { from: 200, crew: 20, here: 21, sees: 11, near: 20 } as const;
const helpAt = (w: World, k: number): (typeof CREWS)[number] | undefined => CREWS[w.trip!.stops[slot(k, SS.help)] - 1];
/** The number of the road marker nearest the middle of stop k. */
function wayAt(w: World, k: number): number {
  if (k >= STOPS.length) return w.trip!.added[(k - STOPS.length) * 2] - 1;
  const ways = run(w, 'way'), m = midOf(w, k)!;
  let best = 0;
  for (let n = 1; n < ways.length; n++) if (len(ways[n].x - m.x, ways[n].y - m.y) < len(ways[best].x - m.x, ways[best].y - m.y)) best = n;
  return best;
}
/** Who runs for help at stop k: its own runner, or, in an added crew that help was sent to, the last of them, up the road. */
function runnerOf(w: World, k: number): { n: number; to: string; wakes: number } | undefined {
  const s = stopOf(w, k);
  if (w.trip!.stops[slot(k, SS.help)] === HELP.none) return undefined;
  return s.runner ?? (k >= STOPS.length && helpAt(w, k) ? { n: s.who.length - 1, to: `way-${wayAt(w, k) + 1}`, wakes: -1 } : undefined);
}
/** Rounds of `more` a stop gets, or loses: one a friend, and what a game master made of it. */
const rounds = (w: World, k: number): number => Math.max(MOVES.least, friends(w) + w.trip!.stops[slot(k, SS.by)]);
export const MAX_LAMPS = 8;

/** The kinds of enemy that can be tuned (moves.tune), and what of them: each step is this share of the archetype's own, up to TUNE_STEPS either way. */
export const FOES = [ARCH.swarmer, ARCH.caster, ARCH.shieldbearer, ARCH.grabber, ARCH.brute, ARCH.shaman, ARCH.shade] as const;
export const FOE_STATS = [{ id: 'health', step: 0.2 }, { id: 'damage', step: 0.2 }, { id: 'speed', step: 0.1 }] as const;
export const TUNE_STEPS = 3;

export const newTrip = (): Trip => ({
  stops: new Int32Array(ALL * SLOTS), added: new Int32Array(MAX_ADDED * 2), foes: new Int8Array(FOES.length * FOE_STATS.length), made: new Int32Array(1), lamps: new Uint8Array(MAX_LAMPS), heat: new Int32Array(MAX_LAMPS * 2), down: new Int32Array(1), far: new Float64Array(1),
  stop: new Uint8Array(MAX_BODIES), place: new Uint8Array(MAX_BODIES),
  here: new Uint8Array(MAX_SEATS),
});

interface Spot { readonly x: number; readonly y: number }
/** The room's markers `<name>-0`, `<name>-1` and on, found once for the room last asked about: they are asked for every tick. Only what
 * the room's own data says, so it is no game state. */
let runs: { def: World['def']; of: Record<string, readonly Spot[]> } | null = null;
function run(w: World, name: string): readonly Spot[] {
  if (runs?.def !== w.def) runs = { def: w.def, of: {} };
  const of = runs.of;
  let all = of[name];
  if (!all) { const got: Spot[] = []; for (let m = markerOf(w.def, `${name}-0`); m; m = markerOf(w.def, `${name}-${got.length}`)) got.push(m); of[name] = all = got; }
  return all;
}

const slot = (k: number, s: number): number => k * SLOTS + s;
export const stopPhase = (w: World, id: string): number => (w.trip ? w.trip.stops[slot(STOPS.findIndex((s) => s.id === id), SS.phase)] : STOP_PHASE.ahead);
const friends = (w: World): number => { let n = -1; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(0, n); };
/** Who body i is in its stop's list, or undefined. */
function placeOf(w: World, i: number): Place | undefined {
  const k = w.trip!.stop[i] - 1, n = w.trip!.place[i], s = k >= 0 && k < ALL ? stopOf(w, k) : undefined;
  if (s && k !== TOWN && n >= HELPERS.from) return ['', w.bodies.arch[i], HELPERS.crew];
  return s && (n < s.who.length ? s.who[n] : s.more[(n - s.who.length) % s.more.length]);
}
/** Where body i's place is: whoever comes with a friend stands a step to the side. */
function spot(w: World, i: number): [number, number] {
  const k = w.trip!.stop[i] - 1, s = stopOf(w, k), n = w.trip!.place[i];
  if (k >= STOPS.length) { const c = midOf(w, k)!, a = (n * 0.382) % 1, r = Math.min(2.6, 0.9 * Math.sqrt(n)); return [c.x + cosTurns(a) * r, c.y + sinTurns(a) * r]; }
  if (n >= HELPERS.from) { const q = n - HELPERS.from, m = markerOf(w.def, s.who[q % s.who.length][0])!; return [m.x - 1.5 * (1 + Math.floor(q / s.who.length)), m.y]; } // (where the stop's own waited)
  const m = markerOf(w.def, placeOf(w, i)![0])!;
  return [m.x + (n < s.who.length ? 0 : 1.5 * (1 + Math.floor((n - s.who.length) / s.more.length))), m.y];
}
/** Is body i of a crew that hasn't noticed anybody? (No arrow at the screen's edge gives it away.) */
export function lurks(w: World, i: number): boolean {
  if (!w.trip || w.bodies.kind[i] !== KIND.enemy || !w.trip.stop[i]) return false;
  if (isShade(w, i)) return lampOf(w, i) >= 0 && shadeTarget(w, i) < 0;
  const p = placeOf(w, i);
  return !!p && !(w.trip.stops[slot(w.trip.stop[i] - 1, SS.up)] & (1 << p[2]));
}
/** The nearest standing wizard to a point, u. */
function wizardNear(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s)) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}

/** How many steps stat `stat` (FOE_STATS) of enemy kind `f` (FOES) stands from its own. */
export const foeSteps = (w: World, f: number, stat: number): number => w.trip?.foes[f * FOE_STATS.length + stat] ?? 0;
/** What archetype `arch` is tuned to, times its own: health, damage, speed. */
function tuned(w: World, arch: number): readonly [number, number, number] {
  const f = (FOES as readonly number[]).indexOf(arch), times = (n: number): number => 1 + (f < 0 ? 0 : foeSteps(w, f, n) * FOE_STATS[n].step);
  return [times(0), times(1), times(2)];
}
/** One of a stop's enemies comes in, tuned. Returns its slot, or -1. */
function foe(w: World, arch: number, x: number, y: number, face = 0): number {
  const [hpMult, dmg, speed] = tuned(w, arch);
  return spawnEnemy(w, arch, x, y, { hpMult, dmg, speed, face });
}

/** Who comes to stop k as it is laid now, or, `fetched`, with its runner: their numbers in its list, last first. Of a smaller stop the last goblins stay at home, never its leaders. */
function comers(w: World, k: number, fetched = false): { n: number; at: string; arch: number }[] {
  const s = stopOf(w, k), more = rounds(w, k), out = [];
  let spare = Math.max(0, -more) * 2;
  for (let n = s.who.length + Math.max(0, more) * s.more.length - 1; n >= 0; n--) {
    const [at, arch, crew] = n < s.who.length ? s.who[n] : s.more[(n - s.who.length) % s.more.length];
    if (at === 'chief' && n >= s.who.length + s.more.length) continue; // (a camp has one)
    if (spare && n && arch === ARCH.swarmer) { spare--; continue; }
    if (!!s.crews[crew].comes === fetched) out.push({ n, at, arch });
  }
  return out;
}

/** Nobody at stop k has noticed anything. Whoever its runner fetched has come. */
function settle(w: World, k: number): void {
  const st = w.trip!.stops, p = slot(k, SS.ran);
  st[slot(k, SS.phase)] = STOP_PHASE.laid; st[slot(k, SS.up)] = st[slot(k, SS.t)] = st[slot(k, SS.heard)] = 0;
  if (st[p] === RAN.off) st[p] = RAN.no;
}
/** Is the crew a runner wakes beaten where it lives? */
const nobodyLeft = (w: World, c?: Crew): boolean => !!c?.from && stopPhase(w, c.from) === STOP_PHASE.won;
/** Those the runner of stop k always fetches, while there are any left. */
const usual = (w: World, k: number): ReturnType<typeof comers> => (nobodyLeft(w, stopOf(w, k).crews[runnerOf(w, k)?.wakes ?? -1]) ? [] : comers(w, k, true));
/** The crew a game master has the runner of stop k fetch, and what friends add to it. */
function helpers(w: World, k: number): { n: number; at: string; arch: number }[] {
  const c = helpAt(w, k), out = [];
  for (let n = 0; c && n < c.who.length + friends(w) * c.more.length; n++) out.push({ n: HELPERS.from + n, at: '', arch: (n < c.who.length ? c.who[n] : c.more[(n - c.who.length) % c.more.length])[1] });
  return out;
}
/** Where the runner of stop k set out from. */
const ranFrom = (w: World, k: number): Spot | undefined => { const r = runnerOf(w, k); return r && (k >= STOPS.length ? midOf(w, k) : markerOf(w.def, stopOf(w, k).who[r.n][0])); };
/** Where the runner of a stop stands with his errand: `none` never had one, `here` hasn't set out. */
export type Errand = 'none' | 'here' | 'off' | 'there' | 'stopped';
function errand(w: World, k: number): Errand {
  const t = w.trip!, r = runnerOf(w, k), ran = t.stops[slot(k, SS.ran)];
  if (!r) return 'none';
  if (ran === RAN.there) return 'there';
  let here = t.stops[slot(k, SS.phase)] === STOP_PHASE.ahead;
  for (let i = MAX_SEATS; i < MAX_BODIES && !here; i++) here = t.stop[i] === k + 1 && t.place[i] === r.n && w.bodies.kind[i] === KIND.enemy && alive(w, i);
  return !here ? 'stopped' : ran === RAN.off ? 'off' : 'here';
}
/** Those of stop k its runner can still fetch. */
function toFetch(w: World, k: number): { n: number; at: string; arch: number }[] {
  const e = errand(w, k);
  return e === 'here' || e === 'off' ? [...usual(w, k), ...helpers(w, k)] : [];
}
/** Lays stop k: everybody at their place, busy. */
export function layStop(w: World, k: number): void {
  const t = w.trip!, mid = midOf(w, k)!;
  settle(w, k);
  for (const { n, at, arch } of comers(w, k)) {
    const m = at ? markerOf(w.def, at) : mid;
    const i = m ? foe(w, arch, m.x, m.y, atan2Turns(mid.y - m.y, mid.x - m.x)) : -1;
    if (i < 0) continue;
    t.stop[i] = k + 1; t.place[i] = n;
    const [x, y] = spot(w, i);
    w.bodies.x[i] = x; w.bodies.y[i] = y;
  }
  if (k === TOWN) layTown(w);
}
/** Is body i its stop's runner, on his way? */
export function running(w: World, i: number): boolean {
  const k = w.trip ? w.trip.stop[i] - 1 : -1;
  if (k < 0 || k >= ALL || w.bodies.kind[i] !== KIND.enemy) return false;
  return w.trip!.stops[slot(k, SS.ran)] === RAN.off && w.trip!.place[i] === runnerOf(w, k)?.n;
}
/** The runner of stop k is off once his crew is up, and there when he is there: the crew he runs for is up, and comes in if it wasn't here. */
function tickRunner(w: World, k: number): void {
  const st = w.trip!.stops, s = stopOf(w, k), r = runnerOf(w, k), p = slot(k, SS.ran);
  if (!r) return;
  if (st[p] === RAN.no && st[slot(k, SS.up)] & (1 << s.who[r.n][2])) st[p] = RAN.off;
  if (st[p] !== RAN.off) return;
  const to = markerOf(w.def, r.to)!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip!.stop[i] !== k + 1 || !running(w, i) || !alive(w, i) || len(b.x[i] - to.x, b.y[i] - to.y) > TRIP.there) continue;
    st[p] = RAN.there;
    if (r.wakes >= 0) st[slot(k, SS.up)] |= 1 << r.wakes;
    const far = (at: readonly Spot[]): Spot => at.find((m) => wizardNear(w, m.x, m.y) > TRIP.arrives) ?? at[at.length - 1], at = s.crews[r.wakes]?.comes?.map((id) => markerOf(w.def, id)!);
    if (at) fetch(w, k, far(at), usual(w, k));
    if (!helpAt(w, k)) return;
    // (off the road by the stop, further up it if a wizard is there, or down it where there is no more)
    const ways = run(w, 'way'), n = wayAt(w, k);
    st[slot(k, SS.up)] |= 1 << HELPERS.crew;
    fetch(w, k, far([n, n + 1, n + 2, n - 1, n - 2].flatMap((u) => ways[u] ?? [])), helpers(w, k));
    return;
  }
}
/** Those the runner fetched come in round a point of the road. */
function fetch(w: World, k: number, m: Spot, who: readonly { n: number; arch: number }[]): void {
  let q = 0;
  for (const { n, arch } of who) {
    const a = (q * 0.382) % 1, r = Math.min(2.6, 0.9 * Math.sqrt(q++)), i = foe(w, arch, m.x + cosTurns(a) * r, m.y + sinTurns(a) * r);
    if (i >= 0) { w.trip!.stop[i] = k + 1; w.trip!.place[i] = n; }
  }
}
/** Takes away everybody of stop k. */
function clearStop(w: World, k: number): void {
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
}
/** How many of stop k are left, of one crew or of all. */
function left(w: World, k: number, crew = -1): number {
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy && alive(w, i) && w.bodies.arch[i] !== ARCH.lamp && (crew < 0 || placeOf(w, i)?.[2] === crew)) n++;
  return n;
}

/** The stop is beaten: the fallen get up, and the next fall is a first one again. */
function won(w: World, k: number): void {
  w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.bodies.downed[i]) getUp(w, i, TRIP.risen);
  forgetFalls(w);
}

/** A stop of goblins: who notices, who hears of it, and whether it is over. */
function tickStop(w: World, k: number): void {
  const st = w.trip!.stops, b = w.bodies, s = stopOf(w, k), u = slot(k, SS.up), was = st[u];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip!.stop[i] !== k + 1) continue;
    if (s.id === 'camp' && placeOf(w, i)![2] === GUARD) b.speedMult[i] = (lurks(w, i) ? TRIP.round.pace : 1) * tuned(w, b.arch[i])[2];
    if (!lurks(w, i)) {
      const m = w.trip!.place[i] >= HELPERS.from && alive(w, i) ? ranFrom(w, k) : undefined;
      if (m && (wizardNear(w, b.x[i], b.y[i]) < HELPERS.near || len(b.x[i] - m.x, b.y[i] - m.y) < 3)) st[u] |= 1 << HELPERS.here;
      continue;
    }
    const crew = placeOf(w, i)![2];
    if (b.hp[i] < b.maxHp[i] || wizardNear(w, b.x[i], b.y[i]) < (s.crews[crew] ?? HELPERS).sees) st[u] |= 1 << crew;
  }
  for (let c = 0; c < s.crews.length; c++) {
    const { near, follows: f } = s.crews[c], m = midOf(w, k)!;
    if (near && wizardNear(w, m.x, m.y) < near) st[u] |= 1 << c;
    if (f && st[u] & (1 << f.crew) && !(st[u] & (1 << c)) && ++st[slot(k, SS.heard)] >= T(f.secs) && (!f.heard || left(w, k, f.crew))) st[u] |= 1 << c;
  }
  tickRunner(w, k);
  if (st[u]) { st[slot(k, SS.phase)] = STOP_PHASE.fight; st[slot(k, SS.met)] = 1; st[slot(k, SS.t)] = st[u] === was ? st[slot(k, SS.t)] + 1 : 0; }
  if (!left(w, k)) won(w, k);
}

// ---- the shadow town

export const lampAt = (w: World, n: number): Spot | undefined => run(w, 'lamp')[n];
/** How near a lamp is to burning, 0 to 1. */
export const lampHeat = (w: World, n: number): number => (!w.trip ? 0 : w.trip.lamps[n] ? 1 : Math.min(1, w.trip.heat[n * 2] / T(TRIP.town.catches)));
export const lampLit = (w: World, n: number): boolean => !!w.trip && w.trip.lamps[n] === 1;
/** Is this point in a lit lamp's light, with `more` u added to it? */
export function inLight(w: World, x: number, y: number, more = 0): boolean {
  for (let n = 0; n < MAX_LAMPS; n++) { const m = lampLit(w, n) ? lampAt(w, n) : undefined; if (m && len(m.x - x, m.y - y) < TRIP.town.light + more) return true; }
  return false;
}
const isShade = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.shade;

/** People at the markers `<name>-0`, `<name>-1` and on, each once; `tag` tells one place's from another's. */
function standFolk(w: World, name: string, tag: number): void {
  const t = w.trip!;
  const spots = run(w, name);
  for (let n = 0; n < spots.length; n++) {
    const m = spots[n];
    if (w.bodies.kind.some((kind, i) => kind === KIND.ally && t.stop[i] === tag && t.place[i] === n)) continue;
    const i = spawnAlly(w, ARCH.patient, m.x, m.y, { face: 0.25 });
    if (i >= 0) { t.stop[i] = tag; t.place[i] = n; }
  }
}
/** u from a dark lamp that its shades stand. */
const ROUND = 1.9;
/** The dark lamp shade i still stands round, or -1: `place` is 0 for a shade that hunts, else its lamp + 1. */
const lampOf = (w: World, i: number): number => (w.trip!.place[i] && !w.trip!.lamps[w.trip!.place[i] - 1] ? w.trip!.place[i] - 1 : -1);
/** The lamps, each a body that only Fire touches, and the townsfolk in the light of the ones that burn. */
function layTown(w: World): void {
  const t = w.trip!, guards = TRIP.town.round + rounds(w, TOWN);
  for (let n = 0; n < MAX_LAMPS; n++) {
    const m = lampAt(w, n);
    if (!m) continue;
    if (n < TRIP.town.lit) t.lamps[n] = 1;
    const i = spawnEnemy(w, ARCH.lamp, m.x, m.y);
    if (i >= 0) { t.stop[i] = TOWN + 1; t.place[i] = n; }
  }
  for (let n = 0; n < MAX_LAMPS; n++) {
    const m = lampAt(w, n);
    for (let k = guards - 1; m && !t.lamps[n] && k >= 0; k--) {
      const a = k / (guards), i = foe(w, ARCH.shade, m.x + cosTurns(a) * ROUND, m.y + sinTurns(a) * ROUND, (a + 0.5) % 1);
      if (i >= 0) { t.stop[i] = TOWN + 1; t.place[i] = n + 1; }
    }
  }
  standFolk(w, 'folk', TOWN + 1);
}

function tickTown(w: World): void {
  const t = w.trip!, b = w.bodies, mid = markerOf(w.def, 'town')!, near = wizardNear(w, mid.x, mid.y), of = TRIP.town;
  let dark = 0, shades = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy) continue;
    if (b.arch[i] === ARCH.shade && lampOf(w, i) < 0) shades++;
    if (b.arch[i] !== ARCH.lamp) continue;
    // (only Fire gets this far, so anything it felt since the last tick is Fire)
    const n = t.place[i], h = n * 2;
    if (b.lastHit[i] > 0 || b.burn[i] > 0) t.heat[h + 1] = T(of.cools);
    if (t.heat[h + 1]) { t.heat[h + 1]--; t.heat[h]++; } else if (t.heat[h]) t.heat[h]--;
    if (t.heat[h] >= T(of.catches)) t.lamps[n] = 1;
    b.lastHit[i] = 0; b.burn[i] = 0; b.burnPool[i] = 0; b.hp[i] = b.maxHp[i];
    if (!t.lamps[n]) dark++;
  }
  const p = slot(TOWN, SS.phase), c = slot(TOWN, SS.t);
  if (t.stops[p] === STOP_PHASE.laid) { if (near > of.wakes) return; t.stops[p] = STOP_PHASE.fight; t.stops[c] = T(of.every); }
  if (!dark) {
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isShade(w, i)) b.hp[i] = 0;
    won(w, TOWN);
    return;
  }
  const more = rounds(w, TOWN), most = Math.max(1, of.most + of.perFriend * more);
  if (++t.stops[c] < T(of.every / (1 + of.sooner * more)) || shades >= most || near === Infinity) return;
  t.stops[c] = 0;
  // from the dark places nearest a wizard, but never on top of one
  const from: [number, number, number][] = [];
  for (const m of run(w, 'shade')) { const d = wizardNear(w, m.x, m.y); if (d > 7 && !inLight(w, m.x, m.y)) from.push([d, m.x, m.y]); }
  from.sort((q, r) => q[0] - r[0] || q[1] - r[1] || q[2] - r[2]);
  for (let n = 0; n < Math.min(Math.max(1, of.pack + more), most - shades, from.length); n++) { const i = foe(w, ARCH.shade, from[n][1], from[n][2]); if (i >= 0) { t.stop[i] = TOWN + 1; t.place[i] = 0; } }
}

/** A shade goes for the nearest wizard who isn't in the light. */
function shadeTarget(w: World, i: number): number {
  const b = w.bodies;
  let best = -1, d = lampOf(w, i) >= 0 && b.hp[i] >= b.maxHp[i] ? TRIP.town.sees : Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || !alive(w, s) || inLight(w, b.x[s], b.y[s])) continue;
    const e = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (e < d) { d = e; best = s; }
  }
  return best;
}
/** A lit lamp whose light lies on shade i's straight way to a point: the next spot along that light's edge, on the shorter way round. */
function roundLight(w: World, i: number, x: number, y: number): Post | undefined {
  const b = w.bodies, ax = b.x[i], ay = b.y[i], dx = x - ax, dy = y - ay, l2 = dx * dx + dy * dy || 1, r = TRIP.town.light;
  for (let n = 0; n < MAX_LAMPS; n++) {
    const m = lampLit(w, n) ? lampAt(w, n) : undefined;
    if (!m || len(m.x - ax, m.y - ay) > r + 2.5) continue; // (far from it, straight on)
    const k = Math.min(1, Math.max(0, ((m.x - ax) * dx + (m.y - ay) * dy) / l2));
    if (len(ax + dx * k - m.x, ay + dy * k - m.y) >= r + 0.1) continue;
    const from = atan2Turns(ay - m.y, ax - m.x), way = atan2Turns(y - m.y, x - m.x) - from, side = way - Math.round(way), a = from + Math.sign(side || 1) * Math.min(0.07, Math.abs(side));
    return [m.x + cosTurns(a) * (r + 0.9), m.y + sinTurns(a) * (r + 0.9)];
  }
  return undefined;
}
/** With nobody to go for, or in the light, a shade stands at the light's edge, on its own side of the nearest lit lamp. */
function shadeWaits(w: World, i: number): Post | undefined {
  const b = w.bodies;
  const to = shadeTarget(w, i);
  if (to >= 0) return roundLight(w, i, b.x[to], b.y[to]);
  const own = lampOf(w, i), m = own >= 0 ? lampAt(w, own) : undefined;
  if (m) { const a = len(m.x - b.x[i], m.y - b.y[i]) > 1e-6 ? atan2Turns(b.y[i] - m.y, b.x[i] - m.x) : 0; return [m.x + cosTurns(a) * ROUND, m.y + sinTurns(a) * ROUND]; }
  let best: { x: number; y: number } | undefined, d = Infinity;
  for (let n = 0; n < MAX_LAMPS; n++) { const m = lampLit(w, n) ? lampAt(w, n) : undefined, e = m ? len(m.x - b.x[i], m.y - b.y[i]) : Infinity; if (e < d) { d = e; best = m; } }
  if (!best) return undefined;
  const a = d > 1e-6 ? atan2Turns(b.y[i] - best.y, b.x[i] - best.x) : (i % 8) / 8, r = TRIP.town.light + 0.8;
  return [best.x + cosTurns(a) * r, best.y + sinTurns(a) * r];
}

// ---- the road

/** The share of the road at which its marker nearest to a point lies. */
function nearestWay(w: World, m: Spot): number {
  const ways = run(w, 'way');
  let best = 0;
  for (let n = 1; n < ways.length; n++) if (len(ways[n].x - m.x, ways[n].y - m.y) < len(ways[best].x - m.x, ways[best].y - m.y)) best = n;
  return best / Math.max(1, ways.length - 1);
}
/** How far along the road the foremost wizard has ever been, 0 to 1, from the markers `way-<n>` laid evenly along it. */
function along(w: World): number {
  const t = w.trip!, b = w.bodies;
  const ways = run(w, 'way');
  for (let n = 0; n < ways.length; n++) for (let s = 0; s < MAX_SEATS; s++) {
    if (w.seats.active[s] && len(b.x[s] - ways[n].x, b.y[s] - ways[n].y) < 24) t.far[0] = Math.max(t.far[0], n / Math.max(1, ways.length - 1));
  }
  // the track across the bend: past its middle they are as far as where it comes back to the road, so nothing waits on the part they left out
  const track = run(w, 'track'), end = track.length ? nearestWay(w, track[track.length - 1]) : 0;
  for (let n = Math.ceil(track.length / 2); n < track.length; n++) if (wizardNear(w, track[n].x, track[n].y) < 14) t.far[0] = Math.max(t.far[0], end);
  return t.far[0];
}
function tickHour(w: World): void {
  const far = along(w), h = TRIP.hours;
  let due: number = h[0][1];
  for (let k = 1; k < h.length; k++) if (far >= h[k - 1][0]) due = h[k - 1][1] + (h[k][1] - h[k - 1][1]) * Math.min(1, (far - h[k - 1][0]) / (h[k][0] - h[k - 1][0]));
  w.day!.pos[0] = Math.min(Math.max(due, w.day!.pos[0]), w.day!.pos[0] + 1 / T(TRIP.hourTakes));
}

/** Puts the party at a marker, side by side. */
function standAt(w: World, id: string): void {
  const m = markerOf(w.def, id), b = w.bodies;
  for (let i = 0; m && i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard) { b.x[i] = m.x + (i >> 1) * 1.6; b.y[i] = m.y + (i & 1 ? 0.9 : -0.9); b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; }
}
/** The nearest wizard to a point, up or down, u. */
function wizardFallen(w: World, m: Spot): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) d = Math.min(d, len(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y));
  return d;
}
/** Whoever is left at stop k goes back to what they did, whole. */
function resetFight(w: World, k: number): void {
  const t = w.trip!, b = w.bodies;
  settle(w, k);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || t.stop[i] !== k + 1) continue;
    if (isShade(w, i) && lampOf(w, i) < 0) { b.kind[i] = KIND.none; continue; }
    b.hp[i] = b.maxHp[i]; b.burn[i] = 0;
  }
}
/** Who joins after the others have set out comes in beside the foremost of them, not back at the road's start. */
function tickJoined(w: World): void {
  const here = w.trip!.here, b = w.bodies;
  let by = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (here[s] && w.seats.active[s] && alive(w, s) && (by < 0 || b.x[s] < b.x[by])) by = s;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!here[s] && w.seats.active[s] && by >= 0 && len(b.x[s] - b.x[by], b.y[s] - b.y[by]) > 20) { b.x[s] = b.x[by] + 1.2; b.y[s] = b.y[by]; }
    here[s] = w.seats.active[s];
  }
}
/** Every wizard on their feet, with all their health and runes. */
function wholeAgain(w: World): void {
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || w.bodies.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1);
    for (let e = 1; e <= N_EL; e++) w.seats.runes[i * N_EL + e - 1] = runeMax(w, i, e);
    w.seats.conc[i] = concMax(w, i);
  }
}
/** Everybody is down: up again, whole, where the road to the stop begins; whoever is left there goes back to what they did. */
function again(w: World): void {
  const t = w.trip!;
  // the fight they fell in is the nearest one still on; one they had run past stays as it is
  let k = -1, d = Infinity;
  for (let n = 0; n < ALL; n++) { const m = midOf(w, n), e = m ? wizardFallen(w, m) : Infinity; if (t.stops[slot(n, SS.phase)] === STOP_PHASE.fight && e < TRIP.lay && e < d) { d = e; k = n; } }
  if (k >= 0) resetFight(w, k);
  // (a stop with a far side has them get up on the side they fell nearer to)
  const far = k >= 0 && k < STOPS.length ? markerOf(w.def, `behind-${STOPS[k].id}`) : undefined, side = far && wizardFallen(w, far) < wizardFallen(w, markerOf(w.def, `before-${STOPS[k].id}`)!) ? 'behind' : 'before';
  wholeAgain(w);
  if (k >= 0) standAt(w, k < STOPS.length ? `${side}-${STOPS[k].id}` : `way-${Math.max(0, t.added[(k - STOPS.length) * 2] - 2)}`); // (on quiet road they get up where they lie)
  forgetFalls(w);
}

function director(w: World): void {
  const t = w.trip!;
  tickJoined(w);
  tickSink(w);
  tickHour(w);
  if (allDown(w)) { if (++t.down[0] >= T(TRIP.again)) { t.down[0] = 0; again(w); } return; }
  t.down[0] = 0;
  let fight = 0;
  // the villagers come out of their houses once the goblins are beaten
  if (w.clock[0] % T(1) === 0 && stopPhase(w, 'village') === STOP_PHASE.won) standFolk(w, 'villager', VILLAGERS);
  for (let k = 0; k < ALL; k++) {
    const p = slot(k, SS.phase), m = midOf(w, k);
    if (!m || t.stops[p] === STOP_PHASE.won) continue;
    if (t.stops[p] === STOP_PHASE.ahead) { if (wizardNear(w, m.x, m.y) < TRIP.lay) layStop(w, k); continue; }
    if (k === TOWN) tickTown(w); else tickStop(w, k);
    if (t.stops[p] === STOP_PHASE.fight) fight = 1;
  }
  w.enc.state[0] = 1; // the downed stay down until a friend heals them (sink.ts)
  w.enc.state[1] = fight;
}

/** Can stop k still be changed: no fight is on there, and no wizard is near enough to see it happen. */
function unseen(w: World, k: number): boolean {
  const m = w.trip && k >= 0 ? midOf(w, k) : undefined;
  return !!m && w.trip!.stops[slot(k, SS.phase)] !== STOP_PHASE.fight && wizardFallen(w, m) > MOVES.unseen;
}
/** Stop k as if nobody had come yet, made bigger or smaller by `by`, its runner to fetch `help`. */
function anew(w: World, k: number, by: number, help: number = HELP.usual): void {
  clearStop(w, k);
  if (STOPS[k]?.id === 'village') for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.ally && w.trip!.stop[i] === VILLAGERS) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; } // (back behind their doors)
  if (k === TOWN) { w.trip!.lamps.fill(0); w.trip!.heat.fill(0); }
  w.trip!.stops.fill(0, slot(k, 0), slot(k + 1, 0));
  w.trip!.stops[slot(k, SS.by)] = by; w.trip!.stops[slot(k, SS.help)] = help;
}
/** Is added stop k's place free: never used, or beaten? */
const gone = (w: World, k: number): boolean => k >= STOPS.length && (!midOf(w, k) || w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won);
/** Can a crew wait at `way-<way>`: ahead of the party, out of its sight, and away from every other fight? */
function fits(w: World, way: number): boolean {
  const ways = run(w, 'way'), m = ways[way];
  if (!m || way / (ways.length - 1) <= w.trip!.far[0] || wizardFallen(w, m) <= MOVES.unseen) return false;
  for (let k = 0; k < ALL; k++) { const c = gone(w, k) ? undefined : midOf(w, k); if (c && len(c.x - m.x, c.y - m.y) < MOVES.apart) return false; }
  return true;
}
/** The spots by the road a crew can wait at now: `id` is what moves.add takes, `far` how far along the road it is, 0 to 1. */
export const addSpots = (w: World): { id: number; x: number; y: number; far: number }[] =>
  (w.trip ? run(w, 'way').map((m, id, all) => ({ id, x: m.x, y: m.y, far: id / (all.length - 1) })).filter((p) => fits(w, p.id)) : []);
/** A stop as a game master sees it: `id` its own, or an added one's crew; `spot` an added one's `way-<n>`; `size` as in moves.scale; `foes` who are there, or who would be, with those a runner can still fetch, `coming` of them; `help` as in moves.help. */
export interface StopNow { k: number; id: string; spot: number; phase: number; size: number; foes: number; coming: number; runner: Errand; help: number; x: number; y: number }
/** Every stop of the road, and the added ones there have been, in no order of the road. */
export function stopsNow(w: World): StopNow[] {
  const out: StopNow[] = [];
  for (let k = 0; w.trip && k < ALL; k++) {
    const m = midOf(w, k);
    if (!m) continue;
    const s = stopOf(w, k), phase = w.trip.stops[slot(k, SS.phase)], waits = k === TOWN ? townShades(w) : comers(w, k).length, coming = toFetch(w, k).length;
    out.push({ k, id: s.id, spot: k < STOPS.length ? -1 : w.trip.added[(k - STOPS.length) * 2] - 1, phase, size: w.trip.stops[slot(k, SS.by)], foes: (phase === STOP_PHASE.ahead ? waits : left(w, k)) + coming, coming, runner: errand(w, k), help: w.trip.stops[slot(k, SS.help)], x: m.x, y: m.y });
  }
  return out;
}
/** Shades that stand round the dark lamps when the party comes to the town. */
const townShades = (w: World): number => (TRIP.town.round + rounds(w, TOWN)) * (run(w, 'lamp').length - TRIP.town.lit);

/** A kind of enemy at a stop: how many, `coming` of them only if a runner fetches them, and what one of them has, tuned as they are. */
export interface FoesAt { arch: number; n: number; coming: number; health: number; damage: number; speed: number }
export function foesAt(w: World, k: number): FoesAt[] {
  const out: FoesAt[] = [], b = w.bodies;
  if (!w.trip || !midOf(w, k)) return out;
  const one = (arch: number, health: number, hurts: number, speed: number, coming = 0): void => {
    let f = out.find((o) => o.arch === arch);
    if (!f) out.push(f = { arch, n: 0, coming: 0, health: 0, damage: 0, speed: 0 });
    const a = ARCHETYPES[arch], mean = (was: number, now: number): number => (was * f.n + now) / (f.n + 1);
    f.health = mean(f.health, health); f.damage = mean(f.damage, a.damage * hurts); f.speed = mean(f.speed, a.speed * speed); f.n++; f.coming += coming;
  };
  if (w.trip.stops[slot(k, SS.phase)] === STOP_PHASE.ahead) {
    const kinds = k === TOWN ? Array.from({ length: townShades(w) }, () => ARCH.shade as number) : comers(w, k).map((c) => c.arch);
    for (const arch of kinds) { const [hp, hurts, speed] = tuned(w, arch); one(arch, ARCHETYPES[arch].hp * hp, hurts, speed); }
  } else for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip.stop[i] !== k + 1 || b.kind[i] !== KIND.enemy || !alive(w, i) || b.arch[i] === ARCH.lamp) continue;
    // (a guard on his round walks slower than he fights)
    one(b.arch[i], b.maxHp[i], b.dmgMult[i], lurks(w, i) ? tuned(w, b.arch[i])[2] : b.speedMult[i]);
  }
  for (const { arch } of toFetch(w, k)) { const [hp, hurts, speed] = tuned(w, arch); one(arch, ARCHETYPES[arch].hp * hp, hurts, speed, 1); }
  return out.sort((p, q) => q.n - p.n || p.arch - q.arch);
}

/** Has the party been to stop k: is it fought, or, by the road, has anybody come as far as the road to it begins? One off the road they must have fought. */
function reached(w: World, k: number): boolean {
  if (w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.fight || w.trip!.stops[slot(k, SS.met)]) return true;
  return STOPS[k].id !== 'camp' && w.trip!.far[0] >= nearestWay(w, markerOf(w.def, `before-${STOPS[k].id}`)!);
}
const named = (id: string): number => STOPS.findIndex((s) => s.id === id);
/**
 * why: code/2026-12-25-moves-on-the-trip
 * The moves a game master has, made between two steps of play. Each says whether it could be done: never in a fight, or where a wizard would see it. */
export const moves = {
  /** A stop comes back as it was, whatever became of it. */
  reset: (w: World, id: string): boolean => { const k = named(id); if (!unseen(w, k)) return false; anew(w, k, 0); return true; },
  /** A stop is passed by: nobody waits there. */
  skip: (w: World, id: string): boolean => { const k = named(id); if (!unseen(w, k)) return false; anew(w, k, 0); if (k === TOWN) w.trip!.lamps.fill(1); w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won; return true; },
  /** A stop nobody has beaten gets bigger or smaller: each step up is what a friend more would bring, each step down two goblins fewer (MOVES.least to most, 0 as it was). */
  scale: (w: World, id: string, by: number): boolean => { const k = named(id); if (!unseen(w, k) || w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won) return false; anew(w, k, Math.max(MOVES.least, Math.min(MOVES.most, Math.round(by))), w.trip!.stops[slot(k, SS.help)]); return true; },
  /** Whoever runs for help at stop k (a named one, or an added crew) fetches crew `help` - 1 besides those he always does; or nobody runs (HELP). */
  help: (w: World, k: number, help: number): boolean => {
    if ((k < STOPS.length && !STOPS[k]?.runner) || !unseen(w, k) || w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won || !(CREWS[help - 1] || help === HELP.usual || help === HELP.none)) return false;
    if (k >= STOPS.length && !run(w, 'way')[wayAt(w, k) + 1]) return false; // (the road ends there: nowhere to run)
    anew(w, k, w.trip!.stops[slot(k, SS.by)], help);
    return true;
  },
  /** A crew (CREWS) waits at a spot by the road (addSpots). */
  add: (w: World, crew: number, way: number): boolean => {
    const t = w.trip;
    if (!t || !CREWS[crew] || !fits(w, way)) return false;
    let free = STOPS.length;
    while (free < ALL && !gone(w, free)) free++;
    if (free === ALL) return false;
    anew(w, free, 0);
    t.added[(free - STOPS.length) * 2] = way + 1; t.added[(free - STOPS.length) * 2 + 1] = crew;
    return true;
  },
  /** A stop the party has come to is laid afresh, `by` as in scale, and they stand, whole, where the road to it begins. The one move that shows: for when a player asks. */
  replay: (w: World, id: string, by: number): boolean => {
    const k = named(id);
    if (!w.trip || k < 0 || !reached(w, k)) return false;
    anew(w, k, Math.max(MOVES.least, Math.min(MOVES.most, Math.round(by))));
    wholeAgain(w); standAt(w, `before-${id}`); forgetFalls(w);
    w.trip.down[0] = 0;
    return true;
  },
  /** One stat of a kind of enemy stands `by` steps from its own: in all who come from now on, and in those laid who haven't noticed anybody. Who is being fought stays as they are. */
  tune: (w: World, f: number, stat: number, by: number): boolean => {
    const t = w.trip, b = w.bodies, arch = FOES[f];
    if (!t || arch === undefined || !FOE_STATS[stat] || !Number.isInteger(by) || Math.abs(by) > TUNE_STEPS) return false;
    // (the town's shades keep coming while it is on, so they would change under the party's hands)
    if (arch === ARCH.shade && t.stops[slot(TOWN, SS.phase)] === STOP_PHASE.fight) return false;
    t.foes[f * FOE_STATS.length + stat] = by;
    const [hp, dmg, speed] = tuned(w, arch);
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const k = t.stop[i] - 1;
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== arch || k < 0 || k >= ALL || t.stops[slot(k, SS.phase)] !== STOP_PHASE.laid) continue;
      b.hp[i] = b.maxHp[i] = ARCHETYPES[arch].hp * hp; b.dmgMult[i] = dmg; b.speedMult[i] = speed;
    }
    return true;
  },
};

/** The nearest standing wizard to body i, or -1. */
function nearestWizard(w: World, i: number): number {
  const b = w.bodies;
  let by = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) { const e = w.seats.active[s] && alive(w, s) ? len(b.x[s] - b.x[i], b.y[s] - b.y[i]) : Infinity; if (e < d) { d = e; by = s; } }
  return by;
}
/** The way of whoever goes round: past the wizard on the side they are on, to beyond them, seen from the rest of the stop. Undefined once there, or with no clear way: then they fight like anybody. */
function goesRound(w: World, i: number): Post | undefined {
  const t = w.trip!, b = w.bodies, k = t.stop[i] - 1, f = TRIP.flank, p = nearestWizard(w, i);
  if (p < 0 || b.ai[i] !== AI.approach || t.stops[slot(k, SS.t)] > T(f.most)) return undefined;
  let gx = 0, gy = 0, n = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (t.stop[j] === k + 1 && b.kind[j] === KIND.enemy && alive(w, j) && !lurks(w, j) && !running(w, j) && placeOf(w, j)?.[3] !== ROUND_YOU) { gx += b.x[j]; gy += b.y[j]; n++; }
  if (!n) return undefined;
  const px = b.x[p] + b.vx[p] * f.ahead, py = b.y[p] + b.vy[p] * f.ahead, ax = gx / n - px, ay = gy / n - py, al = len(ax, ay), rx = b.x[i] - px, ry = b.y[i] - py;
  if (al < 1 || len(b.x[i] - b.x[p], b.y[i] - b.y[p]) < f.near) return undefined;
  const ux = ax / al, uy = ay / al, front = rx * ux + ry * uy, side = rx * uy - ry * ux < 0 ? -1 : 1;
  if (front < -f.near) return undefined;
  const x = front > 1 ? px + uy * side * f.wide : px - ux * f.past, y = front > 1 ? py - ux * side * f.wide : py - uy * f.past;
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : undefined;
}
/** Where an archer stays: on their own ground, while the wizard is in their range from there. */
function ownGround(w: World, i: number, t: number): [number, number] | undefined {
  const k = w.trip!.stop[i] - 1;
  if (k < 0 || k >= STOPS.length || t >= MAX_SEATS || w.trip!.place[i] >= HELPERS.from || stopOf(w, k).crews[placeOf(w, i)?.[2] ?? 0]?.comes) return undefined;
  const [x, y] = spot(w, i), d = len(w.bodies.x[t] - x, w.bodies.y[t] - y);
  return d > TRIP.holds[0] && d < TRIP.holds[1] ? [x, y] : undefined;
}
/** The way of body i to a point, at a run. */
function runsTo(w: World, i: number, m: Spot): Post {
  const [x, y] = wayTo(w, i, m.x, m.y);
  return [x, y, TRIP.runs / (ARCHETYPES[w.bodies.arch[i]].speed * w.bodies.speedMult[i])];
}
/** Those a game master had fetched come from far: to where the runner ran from, until one is there or near a wizard (HELPERS). */
function cameFor(w: World, i: number): Post | undefined {
  const k = w.trip!.stop[i] - 1, m = k < ALL && !(w.trip!.stops[slot(k, SS.up)] & (1 << HELPERS.here)) ? ranFrom(w, k) : undefined;
  return m && runsTo(w, i, m);
}
/** Where an enemy goes that isn't after a wizard: on its errand; or, if it hasn't noticed anybody, at its place, or somewhere on a guard's round. */
function post(w: World, i: number): Post | undefined {
  if (isShade(w, i)) return shadeWaits(w, i);
  if (running(w, i)) return runsTo(w, i, markerOf(w.def, runnerOf(w, w.trip!.stop[i] - 1)!.to)!);
  if (!lurks(w, i) && w.trip!.stop[i] && w.trip!.place[i] >= HELPERS.from) return cameFor(w, i);
  if (!lurks(w, i)) return w.trip!.stop[i] && w.trip!.stop[i] <= ALL && placeOf(w, i)?.[3] === ROUND_YOU ? goesRound(w, i) : undefined;
  const [at, , crew] = placeOf(w, i)!, [x, y] = spot(w, i);
  if (at.startsWith('cut-')) return undefined; // at its log (log)
  if (!at.startsWith('guard-') || crew !== GUARD) return [x, y];
  const f = markerOf(w.def, 'fire')!, half = T(TRIP.round.secs / 2), q = (w.clock[0] % (2 * half)) / half, u = q < 1 ? q : 2 - q, a = (at === 'guard-0' ? -1 : 1) * u * TRIP.round.turns;
  const c = cosTurns(a), s = sinTurns(a), dx = x - f.x, dy = y - f.y;
  return [f.x + dx * c - dy * s, f.y + dx * s + dy * c];
}
/** Where a woodcutter keeps hitting its log. */
const log = (w: World, i: number): [number, number] | undefined => (!isShade(w, i) && lurks(w, i) && placeOf(w, i)![0].startsWith('cut-') ? spot(w, i) : undefined);

/** A start part-way: what lies behind it is over. (Whoever comes to the cart by the road has left the camp alone.) */
const from = (id: string, name: string, done: number, far: number): Checkpoint => ({
  id, name,
  apply: (w) => { for (let k = 0; k < done; k++) if (id !== 'ambush' || STOPS[k].id !== 'camp') w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won; if (done > TOWN) { w.trip!.lamps.fill(1); standFolk(w, 'folk', TOWN + 1); } standAt(w, `before-${id}`); w.trip!.far[0] = far; let was = -1; while (was !== w.day!.pos[0]) { was = w.day!.pos[0]; tickHour(w); } },
});

export const TRIP_MODE: Mode = withEnemyMagic({
  id: 'trip',
  shaping: true,
  navRoom: false,
  state: (w) => { w.trip = newTrip(); w.wilds = newSinks(); w.day = newDay(); w.day.pos[0] = TRIP.hours[0][1]; w.day.pos[1] = 1; },
  setup: () => {},
  director,
  /** What the opening leaves a wizard with. How they grow after it isn't settled. */
  runeMax: (_, __, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  pools: (w) => [w.trip!, w.wilds!, w.day!],
  onSpawn: (w, i) => { if (w.trip) w.trip.stop[i] = w.trip.place[i] = 0; },
  /** Blows pass a lamp by, and the townsfolk can't be killed. */
  struck: (w, _, i) => (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.lamp ? 'skip' : undefined),
  spares: (w, i) => w.bodies.kind[i] === KIND.ally,
  enemies: { holdAt: log, restAt: post, standoff: ownGround, target: (w, i) => (isShade(w, i) ? shadeTarget(w, i) : -1) },
  checkpoints: [
    { id: 'start', name: 'The road into the wilds', apply: () => {} },
    from('cutters', 'The woodcutters', 0, 0.1), from('camp', 'The camp in the woods', 1, 0.08), from('ambush', 'The cart on the road', 2, 0.36), from('town', 'The shadow town', 3, 0.62), from('village', 'The last of the road', 4, 0.85),
  ],
});
