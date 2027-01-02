/**
 * A trip through generated land (tools/wilds/trip-scene.mjs, ?room=trip): one long road with stops along it, and quiet between.
 *
 * A STOP (trip-stops.ts) is a place where something waits. A road has those whose markers its room has. It is laid when a wizard comes near, everybody in it busy until they notice, and once
 * beaten it stays beaten. A stop is data: who stands at which marker, in which crew, and what wakes a crew. The land only has to
 * have the markers, so any road's camp or ambush runs on the same rules, and a stop can be put in, taken out or laid again as the
 * party walks (moves).
 *
 * Not everybody in a fight does the same. A stop's runner makes off to fetch the others, and nobody comes if he is stopped. Some go
 * round and come at you from the other side, where you were backing off to. An archer keeps the ground he stands on. Some keep coming
 * for as long as whoever calls or wakes them stands (Crew.again), and some stand with you (Stop.with).
 *
 * The shadow town is a stop of another kind. Its shades (shades.ts) come three times, and with the last of them gone it is over. In a
 * lit lamp's light they can't be smoke. Fire lights a lamp; those who stand in its light drink it empty, and a tall one's arm puts it out. Shades anywhere else on the roads are
 * never smoke and stay out of the light. why: design/2027-01-02-the-dark-town-is-a-fight
 *
 * With everybody down the party gets up where the stop's road begins, and the stop goes back to how it was, but for lamps lit
 * and whoever is beaten (in the town, those who had come last come again, all of them). All of it lives in w.trip and runs inside step().
 */
import { newRafts } from './rafts';
import { deedsBring, type Deeds, type Kept } from './deeds';
import { BARN_DEEDS, barnAgain, barnBeaten, barnFights, barnLine, barnLurks, barnPost, BARN_SLOTS, tickBarn } from './barn';
import { STAND_SLOTS, tickNeighbours } from './neighbours';
import { GOT_AWAY, LAST_RUNS, SPEAKS, STOP_SAYS, STOP_WORDS } from './stop-words';
import { sackLine } from './sack';
import { RICK_DEEDS, rickAgain, rickLine, rickThrows, RICK_SLOTS, tickRick, type RickRoad } from './rick';
import { CHAIR_DEEDS, chairAt, chairFights, chairForgets, chairLeft, chairLets, chairLine, chairLurks, chairPost, chairRuns, CHAIR_SLOTS, chairTakes, chiefOf, isChief, tickChair, villageWaits, type ChairRoad } from './chair';
import { ARCH, ARCHETYPES, standsBy } from './archetypes';
import { PARTY, T } from './config';
import { HOUR, isDark, newDay } from './day';
import { upOnCliff } from './lessons';
import { darkGate, GATE_SLOTS, gateCalls, gateKept, gateHad, gateOpen, newGate, tickGate } from './hold';
import { dropThorns, THORN_SLOTS, tickThorns } from './thorns';
import { freedAt, freeHeld, haulPhase, haulPost, HAUL_PHASE, HAUL_SLOTS, haulGone, held, holdHaul, layHaul, sledgeNow, tickHaul } from './carried';
import { elementOf, giveElement, type OwnCasts } from './casters';
import { withEnemyMagic } from './enemy-magic';
import { onScreen, wayIn } from './jobs';
import { canAct } from './cast';
import { EL, elementName, N_EL } from './elements';
import { angleDiff, len } from './geom';
import { carterLight } from './carter-state';
import { byStones, inLamps, LAMPS, withLamps } from './lamps';
import { armOf, isShade as shadeKind, SHADE, sunk } from './shades';
import { FEEDER_CREW, feederOf, feederSpot, shadeBit, shadePrey, shadeRound, sweptWatch, watchAnew, watchSpawn, WATCH, watchLights, watchShade } from './watch-fires';
import { walkDark } from './stag-walk';
import { taken } from './hunt';
import { workAdd } from './work';
import type { Checkpoint, Mode, Post, Rest } from './mode';
import { clearWay, ROUTE as WAY, route, wayTo } from './nav';
import { cameAt, daysShare, newNight, NIGHT_PHASE, nightHands, nightHasHour, nightLost, nightMeal, nightPhase, nightRunes, nightSpent, nightStand, nightStartled, NIGHT_VISITOR, ownDay, pressNight, tickNight } from './night-camp';
import { leftLand, onwardBring, tickOnward } from './onward';
import { nearest, taleEnded, taleOf, wayTo as wayTo8, type FolkLine } from './folk';
import { yokeHolds } from './furrow-yard';
import { bellLine, bellPost, bellTaken, bellTarget, furrowMid, furrowSpot, furrowStop, givesUp, offLoad, onLoad, podsAt, wellArm, withFurrow } from './furrow-land';
import { ORDER, joinGroup, setOrder } from './director';
import type { Packs } from './land-tales';
import { FIGHT_COINS, newPack, packGive } from './pack';
import { getUp } from './rally';
import { markerOf } from './room';
import { ROUTE } from './route';
import { allDown, forgetFalls, tickSink } from './sink';
import { spawnAlly, spawnEnemy } from './spawn';
import { surfAt } from './surfaces';
import { moment, momentNow, momentWaits, newMoment } from './moment';
import { newTired, setTired, tickTired } from './tired';
import { restart, STAG_PHASE, stagPhase } from './stag';
import { inClass, mineAgain, mineFight, minePhase, withClass } from './class-land';
import { fortFight, fortPhase, inWar, warAgain, withWar } from './war';
import { pikeLeft } from './pike';
import { oathAgain, oathFight, oathLandLine, oathPhase, withOath } from './oath-land';
import { bellAgain, bellFight, bellKeeps, bellLandLine, bellPhase, withBell } from './bell-land';
import { inLakeTale, lakeAgain, lakeFight, lakeLeaves, lakeLets, lakePhase, withLake } from './lakeside';
import { inSun, pitAgain, pitFight, pitPhase, spadeSpent, sunHour, sunLandLine, sunSlept, sunTurns, sunWelcomes, withSun } from './sun-land';
import { townHushed, TOWNSFOLK } from './townsfolk';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { crowdBody } from './bystanders';
import { withVillagers } from './villagers';
import { BESIDE, BOUND, CREWS, ROUND_YOU, STOPS, STOP_PHASE, STOP_MET, STOP_SLOTS, WORKS, castFor, dealt, isCalm, type Crew, type Place, type Stop, type WardedRound } from './trip-stops';
import { AI, alive, concMax, KIND, MAX_BODIES, MAX_SEATS, newSinks, runeMax, type Trip, SURF, type World } from './world';
import { GOT, newItems } from './worn';

export { CREWS, STOPS, STOP_PHASE, isCalm, type Stop } from './trip-stops';

export const TRIP = {
  /** u from a stop's middle that a wizard comes and it is laid: past what any screen shows; and times that, that all of them have gone and it is taken up again, if nobody there has noticed them. */
  lay: 72, leaves: 1.4,
  /** u from one road marker to the next on a wide land (tools/wilds/region-scene.mjs). */
  wayApart: 34,
  /** u from every wizard that all who are left of a fight are when they give up, with the party that far (`lay` times `leaves`) from the stop itself. They are back at it, all of them, when somebody comes again. */
  loses: 45,
  /** s with everybody down before they get up, and the share of their health the fallen get up with once a stop is beaten. */
  again: 2.5, risen: 0.5,
  /** With everybody down for this many times at one stop, and every time after, fewer come (a size less: moves.scale), and who is left has this share of the health it had, down to the second share of its own. */
  eases: 2, weaker: 0.8, weakest: 0.35,
  /** Rounds of `more` every stop has beyond its list, for one wizard too; and the share of their health that nobody of a party gets under in a fight, first try, for it to have been easy: that makes the fights still ahead a round bigger. A fight lost makes them a round smaller. */
  base: 1, easy: 0.4,
  /** Every round of `more` past the first `from` closes the way out: they don't stand with the others, but so many s into the fight they come up the road, on the side nearest the party that is on nobody's screen: most often the one it came by. Every other goblin of them throws. */
  closes: { from: 0, secs: 6 },
  /** Share of their own pace the guards walk their round at, how far round the fence it goes (turns, either way), and s for all of it. */
  round: { pace: 0.4, turns: 0.07, secs: 22 },
  /** Those who walk to and fro along a stretch: u/s. */
  walks: 1.3,
  /**
   * What those do who have no work and no round, until they notice somebody: every `beat` s (up to `more` longer, each their own) most
   * of them stroll to another spot within `roams` u of their place, and the others stay; standing, they look at whoever is by them, or
   * about. `posted` is how far those go who keep a post or have something heavy to carry, `pace` the share of their own pace, `shown` u
   * from every wizard past which nobody could see it, so nobody does it.
   */
  idles: { beat: 3, more: 3.5, roams: 2.8, posted: 1.7, pace: 0.42, shown: 45, talks: 4 },
  /** Shades round a dark lamp go slowly about it: the share of their pace, and how far ahead along their ring they make for, turns. */
  circles: { pace: 0.25, ahead: 0.07 },
  /** The runner's pace, u/s (a wizard walks a little faster), and u from where he is going that he is there. */
  runs: 4.4, there: 1.5,
  /** Those who come into a fight, fetched or not, come in at the first of their places that is this far past the edge of everybody's screen, u, and no further than the second from a wizard; or past the edge on that side. A runner whose place is further from his stop than the second runs to the next road marker. */
  arrives: { past: 3, most: 84 },
  /** u from their place that somebody left standing is put back there once the party has gone down, out of everybody's sight. */
  strays: 14,
  /** Who goes round: u from the wizard they pass, and stop beyond; s ahead of their walk it is aimed; u from them that they go for them; s at most from the last crew's noticing. */
  flank: { wide: 7, past: 6, ahead: 0.8, near: 3.2, most: 14 },
  /** u from the wizard at which an archer stays on their own ground: nearer or further, they move as archers do. */
  holds: [5, 10.5],
  town: {
    /** u from its middle that the shades come out at. */
    wakes: 27,
    /** u round a lit lamp that no shade is smoke in. */
    light: 6.5,
    /** Lamps lit when you come. */
    lit: 2,
    /** u at which the shades who stand round the dark lamps notice you, and s with nobody after you before they all come. */
    sees: 13, idle: 5,
    /**
     * They come this many times: how many of each kind, for one wizard, and how many more for each round beyond that (rounds). The first stand round the
     * dark lamps when you come; the others follow when no more than `rest` are left, `gap` s later, `apart` s one after the other.
     */
    comes: [{ shade: [3, 1] }, { follower: [2, 1], shade: [1, 0.5] }, { tallShade: [1, 0.25], follower: [0, 0.5], shade: [2, 1] }] as readonly Partial<Record<'shade' | 'follower' | 'tallShade', readonly [number, number]>>[],
    rest: 1, gap: 2.5, apart: 0.5,
    /** With them gone, s between the dark lamps that catch by themselves. */
    dawns: 0.6,
    /** s of Fire a lamp takes to catch; it cools as fast once the Fire has been off it for `cools` s. */
    catches: 2.5, cools: 1.2,
    /** s that one shade in a lamp's light takes to put it out, two of them half as long; with none there it is back to its full light `mends` times as fast. */
    drains: 9, mends: 1.5,
  },
  /**
   * Hours (day.ts HOUR) at these shares of the road. The first is every prepared road's: gold, then the sunset, and night by the time
   * the town is near. A dealt land without that town has any of them: out before sunrise, a morning, a grey spell that passes, a late start.
   */
  hours: [
    [[0, HOUR.clear], [0.35, HOUR.clear + 0.45], [0.5, HOUR.dusk], [0.6, HOUR.late], [1, HOUR.late]],
    [[0, 0.55], [0.3, HOUR.sunrise], [0.6, HOUR.gold], [1, HOUR.gold]],
    [[0, HOUR.sunrise], [0.35, HOUR.gold], [1, HOUR.gold]],
    [[0, HOUR.gold], [0.25, HOUR.gold], [0.45, HOUR.storm], [0.7, HOUR.storm], [0.9, HOUR.clear], [1, HOUR.clear]],
    [[0, HOUR.clear + 0.6], [0.3, HOUR.sunset], [0.75, HOUR.dusk], [1, HOUR.dusk]],
  ], hourTakes: 40, hourBack: 10,
} as const;

const TOWN = STOPS.findIndex((s) => s.id === 'town'), OLDSTONES = STOPS.findIndex((s) => s.id === 'oldstones'), FORT = STOPS.findIndex((s) => s.id === 'fort'), MINE = STOPS.findIndex((s) => s.id === 'mine'), PIT = STOPS.findIndex((s) => s.id === 'pit'), DROWNED = STOPS.findIndex((s) => s.id === 'lake'), CARRIED = STOPS.findIndex((s) => s.id === 'carried'), STONES = STOPS.findIndex((s) => s.id === 'stones'), GATED = STOPS.findIndex((s) => s.id === 'hold'), BRIDGE = STOPS.findIndex((s) => s.id === 'bridge');
/** w.trip.stops slots, a set per stop. `up` is the crews that have noticed, as bits; `t` ticks since the last crew to notice did, or since the last shades; `heard` ticks since a crew others follow noticed; `ran` RAN; `help` who a game master has the runner fetch besides (HELP); `met` 1 once it has been fought; `came` how often a crew that comes again has come, and `next` ticks since it last did; `fell` how often everybody has gone down there; `late` ticks since the fight began, or -1 once whoever closes the way out has come (TRIP.closes). At a warded one's stop (Stop.warded) `came` is the round he is at, `next` ticks he has been open, or has had nobody near, and `kept` sixteenths of the health he has that nothing but an opening takes. At every other stop `kept` is ticks since the fight began, and once it is won ticks since that, for what is said then (stop-words.ts) and for how long the last of them has run; at the stop of the villager carried off `next` is ticks of the fight since they got away with him. `hard` is 1 once somebody fell, or got under TRIP.easy, in this try. */
const SS = { phase: 0, up: 1, t: 2, by: 3, heard: 4, ran: 5, help: 6, met: STOP_MET, came: 8, next: 9, fell: 10, late: 11, kept: 12, hard: 13 } as const;
const SLOTS = STOP_SLOTS;
/** Where a stop's runner has got to: not off yet, on his way (his crew is up), or there. */
export const RAN = { no: 0, off: 1, there: 2 } as const;

/** At most so many of them on the road at once; and how the moves are held: sizes a stop can be changed by, u from a wizard and from another fight. */
export const MAX_ADDED = 6;
export const MOVES = { least: -2, most: 3, unseen: 40, apart: 30 } as const;
/** The stops of the road and then the added ones: added stop `STOPS.length + j` has its marker + 1 and its crew in w.trip.added. */
const ALL = STOPS.length + MAX_ADDED;
/** Whose people are whose (w.trip.stop, past every stop's own): those who stand with the party at stop k, and those it is about, during it and after. */
const WITH = 1000, OUT = 2000, GOES = 3000; // (four runs of ALL in 16 bits, with NIGHT_VISITOR past them; GOES: the last of a stop, on his way off)
const stopOf = (w: World, k: number): Stop => (k < STOPS.length ? castFor(w.def.id, (id) => !!markerOf(w.def, id))[k] : CREWS[w.trip!.added[(k - STOPS.length) * 2 + 1]]);
/** The middle of a stop, or undefined for an added one that isn't there. */
function midOf(w: World, k: number): Spot | undefined {
  if (k < STOPS.length) return (w.furrow && furrowMid(w, k)) ?? markerOf(w.def, STOPS[k].at);
  const way = w.trip!.added[(k - STOPS.length) * 2];
  return way ? run(w, 'way')[way - 1] : undefined;
}
/** The stops that this land has, and the added ones' places after them: a land has some 10 of all there are, and each is asked for every tick. (Where a stop lies never changes for a def, but for the bell's, which has its marker too.) */
let placed: { def: World['def']; ks: number[] } | undefined;
function stopsOf(w: World): number[] {
  if (placed?.def !== w.def) placed = { def: w.def, ks: Array.from({ length: ALL }, (_, k) => k).filter((k) => k >= STOPS.length || markerOf(w.def, STOPS[k].at)) };
  return placed.ks;
}
/** What a game master made of a stop's runner (moves.help): as built, nobody runs, or 1 to CREWS.length for the crew that comes besides. */
export const HELP = { usual: 0, none: 7 } as const;
/** The crew he fetches then: its place numbers start at `from`, `crew` is its bit among those that have noticed, and `here` the bit that says one of them has come to where the runner ran from, or this `near` a wizard, u: from then on all of them fight like anybody. `late` is the bit of those who close the way out (TRIP.closes). */
const HELPERS = { from: 200, called: 30, crew: 20, here: 21, late: 22, sees: 11, near: 20, away: 25 } as const;
const helpAt = (w: World, k: number): (typeof CREWS)[number] | undefined => CREWS[w.trip!.stops[slot(k, SS.help)] - 1];
/** The number of the road marker nearest the middle of stop k. (Kept for a stop that stays where it is; one that moves, as the bell's does, is looked up each time, or two peers who first asked at different times would each go by their own.) */
export function wayAt(w: World, k: number): number {
  if (k >= STOPS.length) return w.trip!.added[(k - STOPS.length) * 2] - 1;
  if (w.furrow && furrowMid(w, k)) return wayBy(w, k);
  if (nexts?.def !== w.def) nexts = { def: w.def, of: [], at: [] };
  return (nexts.at[k] ??= wayBy(w, k));
}
function wayBy(w: World, k: number): number {
  const ways = run(w, 'way'), m = midOf(w, k)!;
  let best = 0;
  for (let n = 1; n < ways.length; n++) if (len(ways[n].x - m.x, ways[n].y - m.y) < len(ways[best].x - m.x, ways[best].y - m.y)) best = n;
  return best;
}
/** Is this a wide land (tools/wilds/region-scene.mjs)? It has several roads to wander between, and its `way-<n>` lie along all of them, by how far each is from the start. */
export const isWide = (w: World): boolean => !!markerOf(w.def, 'road-0-0');
/** nextWays' and wayAt's answers for the room last asked about (as `runs`: no game state). */
let nexts: { def: World['def']; of: number[][]; at: number[] } | null = null;
/** The road markers next to `way-<n>`, where help is fetched from: further up the road, then back down it; on a wide land the nearest at least `HELPERS.away` u off. */
function nextWays(w: World, n: number): readonly number[] {
  if (nexts?.def !== w.def) nexts = { def: w.def, of: [], at: [] };
  return (nexts.of[n] ??= waysBy(w, n));
}
function waysBy(w: World, n: number): number[] {
  const ways = run(w, 'way');
  if (!isWide(w)) return [n + 1, n + 2, n - 1, n - 2].filter((u) => ways[u]);
  const off = (u: number): number => len(ways[u].x - ways[n].x, ways[u].y - ways[n].y);
  return ways.map((_, u) => u).filter((u) => off(u) > HELPERS.away).sort((a, b) => off(a) - off(b) || a - b).slice(0, 4);
}
/** Who runs for help at stop k: its own runner, or, in an added crew that help was sent to, the last of them, up the road. */
function runnerOf(w: World, k: number): { n: number; to: string; wakes: number } | undefined {
  const s = stopOf(w, k);
  if (w.trip!.stops[slot(k, SS.help)] === HELP.none) return undefined;
  return s.runner ?? (k >= STOPS.length && helpAt(w, k) ? { n: s.who.length - 1, to: `way-${nextWays(w, wayAt(w, k))[0]}`, wakes: -1 } : undefined);
}
/** Rounds of `more` a stop gets, or loses: one a friend, and what a game master made of it. */
const rounds = (w: World, k: number): number => Math.max(MOVES.least, TRIP.base + friends(w) + w.trip!.stops[slot(k, SS.by)]);
export const MAX_LAMPS = 8;

/** The kinds of enemy that can be tuned (moves.tune), and what of them: each step is this share of the archetype's own, up to TUNE_STEPS either way. A move is one byte (cheats.ts GM_ARG.tune), which these twelve fill. */
export const FOES = [ARCH.swarmer, ARCH.caster, ARCH.shieldbearer, ARCH.grabber, ARCH.brute, ARCH.shaman, ARCH.shade, ARCH.skeleton, ARCH.deadKnight, ARCH.cultist, ARCH.cultBruiser, ARCH.cultPriest] as const;
export const FOE_STATS = [{ id: 'health', step: 0.2 }, { id: 'damage', step: 0.2 }, { id: 'speed', step: 0.1 }] as const;
export const TUNE_STEPS = 3;

/** Fires people have lit on the ground of a road at most: the camp's `fire`, then `fire-0` on. */
export const MAX_FIRES = 40;
let lastFires: { def: World['def']; all: (Spot | undefined)[] } | undefined;
/** The room's fires by their numbers in w.trip.fires. */
const firesOf = (w: World): (Spot | undefined)[] => {
  if (lastFires?.def !== w.def) lastFires = { def: w.def, all: [markerOf(w.def, 'fire'), ...run(w, 'fire')].slice(0, MAX_FIRES) };
  return lastFires.all;
};
/** Has fire n (-1 the camp's, then as its marker) been put out? */
export const doused = (w: World, n: number): boolean => !!w.trip && w.trip.fires[n + 1] === 1;
/** Water or ice on the ground where a fire burns puts it out, and Fire there lights it again. */
function tickFires(w: World): void {
  firesOf(w).forEach((m, n) => {
    const on = m ? surfAt(w, m.x, m.y) : SURF.none;
    if (on !== SURF.none) w.trip!.fires[n] = on === SURF.fire ? 0 : 1;
  });
}
/** So does Water, Cold or Fire that a wizard sends over one. */
function sweptFires(w: World, el: number, reaches: (x: number, y: number) => boolean): void {
  firesOf(w).forEach((m, n) => { if (m && reaches(m.x, m.y)) w.trip!.fires[n] = +(el !== EL.fire); });
  sweptWatch(w, el, reaches);
}
export const newTrip = (): Trip => ({
  stops: new Int32Array(ALL * SLOTS), added: new Int32Array(MAX_ADDED * 2), foes: new Int8Array(FOES.length * FOE_STATS.length), made: new Int32Array(1), onward: new Int32Array(2), lamps: new Uint8Array(MAX_LAMPS), heat: new Int32Array(MAX_LAMPS * 2), fires: new Uint8Array(MAX_FIRES), haul: new Float64Array(HAUL_SLOTS), chair: new Float64Array(CHAIR_SLOTS), barn: new Int32Array(BARN_SLOTS), stand: new Float64Array(STAND_SLOTS), rick: new Int32Array(RICK_SLOTS), thorns: new Int32Array(THORN_SLOTS), hold: new Int32Array(GATE_SLOTS), down: new Int32Array(1), far: new Float64Array(1),
  stop: new Uint16Array(MAX_BODIES), place: new Uint8Array(MAX_BODIES),
  here: new Uint8Array(MAX_SEATS), sells: new Int32Array(MAX_SEATS),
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
/** Is the stop that somebody's `trip.stop` tag names fighting now? */
export function stopFights(w: World, tag: number): boolean { return tag > 0 && tag <= ALL && w.trip!.stops[slot(tag - 1, SS.phase)] === STOP_PHASE.fight; }
const named = (id: string): number => STOPS.findIndex((s) => s.id === id);
export const stopPhase = (w: World, id: string): number => (w.trip ? w.trip.stops[slot(STOPS.findIndex((s) => s.id === id), SS.phase)] : STOP_PHASE.ahead);
const friends = (w: World): number => { let n = -1; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(0, n); };
/** The most enemies that all friends together bring by the crowd knob, so a stop's fight stays well within MAX_BODIES; and the health of its own from which an enemy is a big one. */
const JOINING = { most: 30, big: 100 } as const;
/** How much further down stop s's `more` list the party goes than a round for each friend, for the crowd each brings (config.ts PARTY), a share of those who wait there: whoever the stop sends later, as the dead that rise, isn't counted, and no more than JOINING.most come. A camp has only one chief, so his place in the list brings nobody. */
function crowded(w: World, s: Stop): number {
  const round = s.more.length, comes = s.more.filter((p) => p[0] !== 'chief').length, solo = s.who.filter((p) => arrival(s.crews[p[2]] ?? {}) !== 2).length + TRIP.base * round, usual = friends(w) * comes;
  return comes && Math.ceil(Math.max(0, Math.min(JOINING.most, Math.round(PARTY.crowd * friends(w) * solo)) - usual) * (round / comes));
}
/** Number n in stop k's list. */
const placeOfNumber = (w: World, k: number, n: number): Place | undefined => { const s = stopOf(w, k); return n < s.who.length ? s.who[n] : s.more[(n - s.who.length) % s.more.length]; };
/** Who body i is in its stop's list, or undefined. */
function placeOf(w: World, i: number): Place | undefined {
  const k = w.trip!.stop[i] - 1, n = w.trip!.place[i], s = k >= 0 && k < ALL ? stopOf(w, k) : undefined;
  if (s && k !== TOWN && n >= HELPERS.from) return ['', w.bodies.arch[i], HELPERS.crew];
  const p = s && placeOfNumber(w, k, n), q = p ? feederOf(w, k, n, w.bodies.arch[i]) : -1;
  if (p && q >= 0) return [p[0], p[1], FEEDER_CREW + q, p[3], p[4]];
  return p && closes(w, k, n) ? [p[0], p[1], HELPERS.late, p[3], p[4]] : p; // (a crew of their own, so the one they were listed with isn't woken by them)
}
/** Where those who walk to and fro along the markers `<name>-<n>` are now. */
function onWalk(w: World, name: string, pace = 1, later = 0): Spot {
  const pts = run(w, name);
  let long = 0;
  for (let n = 1; n < pts.length; n++) long += len(pts[n].x - pts[n - 1].x, pts[n].y - pts[n - 1].y);
  const gone = (((w.clock[0] + later) / T(1)) * TRIP.walks * pace) % (2 * long || 1);
  let d = Math.min(gone, 2 * long - gone);
  for (let n = 1; n < pts.length; n++) {
    const p = pts[n - 1], q = pts[n], e = len(q.x - p.x, q.y - p.y);
    if (d <= e) return { x: p.x + ((q.x - p.x) * d) / (e || 1), y: p.y + ((q.y - p.y) * d) / (e || 1) };
    d -= e;
  }
  return pts[pts.length - 1];
}
/** Times that pace, with something heavy between them. */
const LOADED = 0.7;
/** The way such a walk goes from its first marker to its last, in turns, and whether they are on their way there now (1) or back (-1). */
function walkTurn(w: World, name: string): number { const pts = run(w, name), p = pts[0], q = pts[pts.length - 1]; return atan2Turns(q.y - p.y, q.x - p.x); }
function walkWay(w: World, name: string): number { const a = onWalk(w, name, LOADED), pts = run(w, name), p = pts[0], q = pts[pts.length - 1], b = onWalk(w, name, LOADED, 6); return (b.x - a.x) * (q.x - p.x) + (b.y - a.y) * (q.y - p.y) < 0 ? -1 : 1; }
/** What the crew of stop `id` that carries something has between them: where its middle is and how it lies, in turns; undefined once they have put it down. */
export function loadNow(w: World, id: string): { x: number; y: number; a: number } | undefined {
  const k = STOPS.findIndex((s) => s.id === id), s = STOPS[k], c = placeOfNumber(w, k, 0)?.[2] ?? 0, walks = s?.crews[c]?.walks;
  if (!w.trip || !walks || !markerOf(w.def, s.at) || w.trip.stops[slot(k, SS.phase)] === STOP_PHASE.won || w.trip.stops[slot(k, SS.up)] & (1 << c)) return undefined;
  return { ...onWalk(w, walks, LOADED), a: walkTurn(w, walks) };
}
/** Is crew c the one that the runner of stop k has fetched, and not only woken where it lives? From then on it belongs there: with that fight lost it waits by where he ran from, and wakes with him. */
const stayed = (w: World, k: number, c: number): boolean => k < STOPS.length && w.trip!.stops[slot(k, SS.ran)] === RAN.there && runnerOf(w, k)?.wakes === c && arrival(stopOf(w, k).crews[c]) === 1;
/** Where body i's place is: whoever comes with a friend stands a step to the side. */
function spot(w: World, i: number): [number, number] {
  const k = w.trip!.stop[i] - 1, s = stopOf(w, k), n = w.trip!.place[i];
  if (k >= STOPS.length) { const c = midOf(w, k)!, a = (n * 0.382) % 1, r = Math.min(4.5, 1.35 * Math.sqrt(n)); return [c.x + cosTurns(a) * r, c.y + sinTurns(a) * r]; }
  if (n >= HELPERS.from) { const q = n - HELPERS.from, m = markerOf(w.def, s.who[q % s.who.length][0])!; return [m.x - 1.5 * (1 + Math.floor(q / s.who.length)), m.y]; } // (where the stop's own waited)
  const own = w.furrow && furrowSpot(w, k, n);
  if (own) return own;
  if (stayed(w, k, placeOf(w, i)![2])) { const m = ranFrom(w, k)!, a = (n * 0.382) % 1, r = 1.4 + 0.5 * Math.sqrt(n); return [m.x + cosTurns(a) * r, m.y + sinTurns(a) * r]; }
  const feeds = feederOf(w, k, n, w.bodies.arch[i]);
  if (feeds >= 0) return feederSpot(w, feeds);
  const walks = s.crews[placeOf(w, i)![2]]?.walks;
  if (walks && s.crews[placeOf(w, i)![2]].carries) {
    const m = onWalk(w, walks, LOADED), t = walkTurn(w, walks), c = cosTurns(t), q = sinTurns(t), way = walkWay(w, walks);
    const [d, o] = n < 4 ? [n < 2 ? 1.5 : -1.5, n % 2 ? 1.5 : -1.5] : [-way * (4.2 + 1.6 * Math.floor((n - 4) / 2)), n % 2 ? 1.1 : -1.1];
    return [m.x + c * d - q * o, m.y + q * d + c * o];
  }
  if (walks) { const m = onWalk(w, walks), a = (n * 0.382) % 1, r = n && 1 + 0.55 * Math.sqrt(n); return [m.x + cosTurns(a) * r, m.y + sinTurns(a) * r]; }
  const m = markerOf(w.def, placeOf(w, i)![0])!;
  return [m.x + (n < s.who.length ? 0 : 1.5 * (1 + Math.floor((n - s.who.length) / s.more.length))), m.y];
}
/** Is body i of a crew that hasn't noticed anybody? (No arrow at the screen's edge gives it away.) */
export function lurks(w: World, i: number): boolean {
  if (chairLurks(w, i) || barnLurks(w, i)) return true;
  if (!w.trip || w.bodies.kind[i] !== KIND.enemy || !w.trip.stop[i]) return false;
  if (isShade(w, i)) return shadeWaiting(w, i) && shadeTarget(w, i) < 0;
  const p = placeOf(w, i);
  return !!p && !(w.trip.stops[slot(w.trip.stop[i] - 1, SS.up)] & (1 << p[2]));
}
/** The nearest standing wizard to a point, u. */
function wizardNear(w: World, x: number, y: number): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && alive(w, s)) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}

/** Is a stop's fight under way near a wizard? One left behind doesn't count, as in tickTired. */
export function fightClose(w: World): boolean {
  for (let k = 0; k < ALL; k++) if (w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.fight) { const m = midOf(w, k); if (m && wizardNear(w, m.x, m.y) < TRIP.lay) return true; }
  return false;
}

/** How many steps stat `stat` (FOE_STATS) of enemy kind `f` (FOES) stands from its own. */
export const foeSteps = (w: World, f: number, stat: number): number => w.trip?.foes[f * FOE_STATS.length + stat] ?? 0;
/** What archetype `arch` is tuned to, times its own: health, damage, speed. */
function tuned(w: World, arch: number): readonly [number, number, number] {
  const f = (FOES as readonly number[]).indexOf(arch), times = (n: number): number => 1 + (f < 0 ? 0 : foeSteps(w, f, n) * FOE_STATS[n].step);
  return [times(0), times(1), times(2)];
}
/** One of a stop's enemies comes in, tuned. Returns its slot, or -1. */
/** The share of their health that those of stop k have, once it has beaten the party for TRIP.eases times. */
const eased = (w: World, k: number): number => { const n = k === TOWN ? 0 : w.trip!.stops[slot(k, SS.fell)] - TRIP.eases + 1; let s = 1; for (let q = 0; q < n; q++) s *= TRIP.weaker; return Math.max(TRIP.weakest, s); };
function foe(w: World, arch: number, x: number, y: number, face = 0, k = TOWN): number {
  const [own, dmg, speed] = tuned(w, arch), hpMult = own * eased(w, k);
  return spawnEnemy(w, arch, x, y, { hpMult, dmg, speed, face, pods: podsAt(w, k) });
}
/** Number n of stop k, of kind `arch`, has this many times his kind's own health: more with the dead round him or with a name, and a big one or a leader more for each friend in the party (config.ts PARTY). */
function stout(w: World, k: number, n: number, arch: number): number {
  if (k === TOWN) return 1;
  const s = stopOf(w, k), own = s.warded?.by === n ? s.warded.health : s.leads?.n === n ? s.leads.health : 1;
  return own * (own !== 1 || s.leads?.n === n || ARCHETYPES[arch].hp >= JOINING.big ? 1 + PARTY.health * friends(w) : 1);
}
/** Body i is number n of stop k from now on. */
function joins(w: World, i: number, k: number, n: number): void {
  w.trip!.stop[i] = k + 1; w.trip!.place[i] = n;
  const m = stout(w, k, n, w.bodies.arch[i]);
  if (m !== 1) { w.bodies.maxHp[i] *= m; w.bodies.hp[i] = w.bodies.maxHp[i]; }
}

/** Where those who close the way out of stop k can come in: the road on either side of it, where the room says so (an added crew has none). */
function closesAt(w: World, k: number): Spot[] | undefined {
  if (k >= STOPS.length || k === TOWN || k === STONES || k === GATED || k === BRIDGE) return undefined; // (the ring of stones closes by itself, and would keep them out; at the gate they come from every side as it is, and on the bridge from both)
  const at = ['before', 'behind'].flatMap((side) => markerOf(w.def, `${side}-${STOPS[k].id}`) ?? []);
  return at.length ? at : undefined;
}
/** Is number n of stop k one of those who close the way out? */
const closes = (w: World, k: number, n: number): boolean => n < HELPERS.from && !!closesAt(w, k) && n >= stopOf(w, k).who.length + TRIP.closes.from * stopOf(w, k).more.length;
/** Those who close the way out of stop k come, `now` or when it is time. Says whether any still will. */
function tickLate(w: World, k: number, now: boolean): boolean {
  const st = w.trip!.stops, p = slot(k, SS.late), of = TRIP.closes;
  if (st[p] < 0) return false;
  const who = comers(w, k, 0, -1, true), at = closesAt(w, k);
  if (!who.length || !at) { st[p] = -1; return false; }
  if (++st[p] < T(of.secs) && !now) return true;
  st[p] = -1;
  fetch(w, k, farFrom(w, at.map((m) => ({ m, d: wizardNear(w, m.x, m.y) })).sort((a, b) => a.d - b.d).map(({ m }) => m)), who);
  st[slot(k, SS.up)] |= 1 << HELPERS.late;
  return true;
}
/** How a crew gets there: 0 it is there from the start, 1 the runner fetches it, 2 something wakes it (Crew.follows). */
const arrival = (c: Crew): number => (c.rises || (c.comes && (c.follows || c.near)) ? 2 : c.comes ? 1 : 0);
/** Who stays at home when a stop is made smaller. */
const LIGHT: readonly number[] = [ARCH.swarmer, ARCH.grabber, ARCH.skeleton, ARCH.cultist, ARCH.rootling, ARCH.boar];
/** Who is left at stop k once the land's story has ended, if anybody packs up there (land-tales.ts); a stop that has been laid stays as it is. */
const packing = (w: World, k: number): Packs | undefined => (k < STOPS.length && taleEnded(w) ? taleOf(w)!.packs[STOPS[k].id] : undefined);
/** Who of the camp s isn't there any more, once those who went for the silver have fallen (barn.ts): every other one, and the rounds that any party of this size gets. Whoever has come there because the party has it easy is there. */
const THINNED = (w: World, s: Stop, n: number): boolean => (n < s.who.length ? n % 2 === 1 : n < s.who.length + (TRIP.base + friends(w)) * s.more.length + crowded(w, s));
/** Who comes to stop k as it is laid now, or, by `how` (arrival), later: their numbers in its list, last first. Of a smaller stop the last of the LIGHT stay at home, never its leaders. */
function comers(w: World, k: number, how = 0, only = -1, late = false): { n: number; at: string; arch: number }[] {
  const s = stopOf(w, k), more = rounds(w, k), out = [], left = packing(w, k);
  if (left) return how || late ? [] : left.who.map((n) => ({ n, at: s.who[n][0], arch: s.who[n][1] })).filter(({ n }) => only < 0 || s.who[n][2] === only);
  const thinned = s.id === 'camp' && barnBeaten(w);
  let spare = Math.max(0, -more) * 2;
  for (let n = s.who.length + Math.max(0, more) * s.more.length + crowded(w, s) - 1; n >= 0; n--) {
    const [at, arch, crew] = n < s.who.length ? s.who[n] : s.more[(n - s.who.length) % s.more.length];
    if (at === 'chief' && (n >= s.who.length + s.more.length || markerOf(w.def, 'tale-chief'))) continue; // (a camp has one, and in the gang's he is in his chair: chair.ts)
    if (thinned && THINNED(w, s, n)) continue;
    if (closes(w, k, n) !== late) continue;
    if (spare && n && LIGHT.includes(arch)) { spare--; continue; }
    if (late) { out.push({ n, at, arch: arch === ARCH.swarmer && n % 2 ? ARCH.caster : arch }); continue; }
    if (arrival(s.crews[crew]) === how && (only < 0 || crew === only)) out.push({ n, at, arch });
  }
  return out;
}

/** Nobody at stop k has noticed anything. Whoever its runner fetched has come. */
function settle(w: World, k: number): void {
  const st = w.trip!.stops, p = slot(k, SS.ran);
  st[slot(k, SS.phase)] = STOP_PHASE.laid; st[slot(k, SS.up)] = st[slot(k, SS.t)] = st[slot(k, SS.heard)] = st[slot(k, SS.came)] = st[slot(k, SS.next)] = st[slot(k, SS.late)] = st[slot(k, SS.kept)] = 0;
  if (st[p] === RAN.off) st[p] = RAN.no;
}
/** Is the crew a runner wakes beaten where it lives? */
const nobodyLeft = (w: World, c?: Crew): boolean => !!c?.from && stopPhase(w, c.from) === STOP_PHASE.won;
/** Those the runner of stop k always fetches, while there are any left. */
const usual = (w: World, k: number): ReturnType<typeof comers> => (nobodyLeft(w, stopOf(w, k).crews[runnerOf(w, k)?.wakes ?? -1]) ? [] : comers(w, k, 1));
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
/** Those of stop k who may still come by themselves once it has begun: a crew that comes again counts for each time it can, while whoever brings it lives. */
function later(w: World, k: number): { n: number; at: string; arch: number }[] {
  const st = w.trip!.stops;
  if (k === TOWN || st[slot(k, SS.phase)] === STOP_PHASE.won) return [];
  if (unbound(w, k)) return [];
  return [...(st[slot(k, SS.late)] < 0 ? [] : comers(w, k, 0, -1, true)), ...stopOf(w, k).crews.flatMap((c, n) => {
    const up = st[slot(k, SS.up)] & (1 << n), times = !up ? (k === GATED ? 1 : c.again?.most ?? 1) : c.again && brought(w, k, c.again) ? (c.again.binds || k === GATED ? 1 : c.again.most - st[slot(k, SS.came)]) : 0;
    return Array.from({ length: Math.max(0, times) }, () => comers(w, k, 2, n)).flat();
  })];
}
/** Lays stop k: everybody at their place, busy. */
export function layStop(w: World, k: number): void {
  const t = w.trip!, mid = midOf(w, k)!;
  settle(w, k);
  for (const { n, at, arch } of comers(w, k)) {
    const m = at ? markerOf(w.def, at) : mid;
    const i = m ? foe(w, arch, m.x, m.y, atan2Turns(mid.y - m.y, mid.x - m.x), k) : -1;
    if (i < 0) continue;
    joins(w, i, k, n);
    const [x, y] = spot(w, i);
    w.bodies.x[i] = x; w.bodies.y[i] = y;
  }
  if (k === TOWN) layTown(w);
  if (k === CARRIED) layHaul(w, mid, WITH + k);
  stopOf(w, k).with?.forEach(([at, arch], n) => {
    const m = markerOf(w.def, at)!;
    if (w.bodies.kind.some((kind, j) => kind === KIND.ally && t.stop[j] === WITH + k && t.place[j] === n)) return;
    const i = spawnAlly(w, arch, m.x, m.y, { face: atan2Turns(mid.y - m.y, mid.x - m.x) });
    if (i >= 0) { t.stop[i] = WITH + k; t.place[i] = n; }
  });
}
/** Do more of stop k still come, whoever of it has fallen? */
const moreCome = (w: World, k: number): boolean => k === GATED ? !gateOpen(w) : !unbound(w, k) && stopOf(w, k).crews.some((c, n) => arrival(c) === 2 && (!(w.trip!.stops[slot(k, SS.up)] & (1 << n)) ? !c.follows?.heard : !!c.again && !c.again.by.length && w.trip!.stops[slot(k, SS.came)] < c.again.most));
/** Those of crew c who aren't standing come: out of the ground where they lie, or in at the first of their markers no wizard is near. */
function bring(w: World, k: number, c: number, most = Infinity): void {
  const t = w.trip!, crew = stopOf(w, k).crews[c], from = crew.comes?.map((id) => markerOf(w.def, id)!), turn = k === GATED ? t.stops[slot(k, SS.came)] % 4 : 0; // (at the gate, from another side each time)
  const at = from && farFrom(w, [...from.slice(turn), ...from.slice(0, turn)]);
  const missing = comers(w, k, 2, c).filter(({ n }) => !w.bodies.kind.some((kind, i) => kind === KIND.enemy && t.stop[i] === k + 1 && t.place[i] === n && alive(w, i))).slice(0, most);
  if (at) { fetch(w, k, at, missing); return; }
  for (const [q, { n, at: id, arch }] of missing.entries()) { const m = markerOf(w.def, id)!, i = foe(w, arch, m.x, m.y, 0, k); if (i >= 0) { joins(w, i, k, n); climbs(w, k, c, i, q); const [x, y] = spot(w, i); w.bodies.x[i] = x; w.bodies.y[i] = y; w.bodies.face[i] = workFrom(w, k, x, y) ?? 0; } }
}
/** s that one of the dead takes to climb out of the ground, in which it does nothing yet, and s between one and the next. */
const CLIMBS = { s: 1.5, apart: 0.16 } as const;
/** Body i of stop k, the q-th of crew c to come: up out of the ground, if that is how they come (Crew.rises). why: design/2026-12-29-the-dead-climb-out */
function climbs(w: World, k: number, c: number, i: number, q: number): void {
  if (i >= 0 && stopOf(w, k).crews[c].rises && !isShade(w, i)) w.bodies.down[i] = T(CLIMBS.s + CLIMBS.apart * (q % 5));
}
/** Is there still somebody at stop k to bring the crew that comes again, or do they need nobody? */
function brought(w: World, k: number, a: Pick<NonNullable<Crew['again']>, 'by'>): boolean {
  if (!a.by.length) return true;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy && alive(w, i) && a.by.includes(w.trip!.place[i])) return true;
  return false;
}
/** The crew of stop k that somebody holds up (Crew.again binds), or -1. */
const boundCrew = (w: World, k: number): number => stopOf(w, k).crews.findIndex((c) => c.again?.binds);
/** The places in stop k's list of those who hold up its dead, if any do. */
function holders(w: World, k: number): readonly number[] | undefined {
  if (k === TOWN) return undefined;
  const s = stopOf(w, k), c = boundCrew(w, k);
  return s.warded ? [s.warded.by] : c >= 0 ? s.crews[c].again!.by : undefined;
}
/** Is body i one of those they hold up? */
const heldUp = (w: World, k: number, i: number): boolean => w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy && (stopOf(w, k).warded ? w.trip!.place[i] !== stopOf(w, k).warded!.by : BOUND.includes(w.bodies.arch[i]));
/** Has he who holds up the dead of stop k fallen? */
function unbound(w: World, k: number): boolean {
  const by = holders(w, k), p = w.trip!.stops[slot(k, SS.phase)];
  return !!by && (p === STOP_PHASE.laid || p === STOP_PHASE.fight) && !brought(w, k, { by });
}
/** Does body i hold up others at its stop, for as long as it stands? */
export function holdsUp(w: World, i: number): boolean {
  const k = w.trip && w.bodies.kind[i] === KIND.enemy ? w.trip.stop[i] - 1 : -1;
  return k >= 0 && k < ALL && !!holders(w, k)?.includes(w.trip!.place[i]);
}
/** Everybody somebody holds up, each with who does, for whoever draws it: [who holds, who is held]. */
export function bonds(w: World): [number, number][] {
  const out: [number, number][] = [];
  if (w.trip) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (holdsUp(w, i) && alive(w, i) && !lurks(w, i)) for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (heldUp(w, w.trip.stop[i] - 1, j) && alive(w, j)) out.push([i, j]);
  return out;
}
/** With him gone all he held up falls, and nobody more comes. */
function tickBound(w: World, k: number): void {
  if (!unbound(w, k)) return;
  const b = w.bodies;
  w.trip!.stops[slot(k, SS.late)] = -1;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (heldUp(w, k, i)) b.hp[i] = 0;
}
/** The warded one of stop k (Stop.warded) who still stands, or -1. */
function wardedAt(w: World, k: number): number {
  const by = k < 0 || k >= ALL || k === TOWN ? undefined : stopOf(w, k).warded?.by;
  if (by !== undefined) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.trip!.place[i] === by && w.bodies.kind[i] === KIND.enemy) return i;
  return -1;
}
/** The round of stop k that is on; whether its second crew has still to come (WardedRound.then), and how many come beyond its own. */
const roundOn = (w: World, k: number): WardedRound => stopOf(w, k).warded!.rounds[w.trip!.stops[slot(k, SS.came)] - 1];
const thenDue = (w: World, k: number, of: WardedRound | undefined = roundOn(w, k)): boolean => !!of?.then && !(w.trip!.stops[slot(k, SS.up)] & (1 << of.then.crew));
const beyond = (w: World, k: number, of: WardedRound): number => of.friends * Math.max(0, friends(w) + Math.round((of.steps ?? 1) * w.trip!.stops[slot(k, SS.by)]));
/** Does body i have dead round him, or still to call, so that nothing takes the last of his health? */
const isWarded = (w: World, i: number): boolean => {
  const k = w.bodies.kind[i] === KIND.enemy ? w.trip!.stop[i] - 1 : -1;
  return wardedAt(w, k) === i && (w.trip!.stops[slot(k, SS.came)] < stopOf(w, k).warded!.rounds.length || thenDue(w, k) || w.bodies.kind.some((_, j) => heldUp(w, k, j) && alive(w, j)));
};
/** Is body i a warded one with nobody left to call? Then he leaves his place, and casts Fire and Cold in turn. */
export function lastStand(w: World, i: number): boolean {
  const k = w.trip && i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy ? w.trip.stop[i] - 1 : -1;
  return wardedAt(w, k) === i && w.trip!.stops[slot(k, SS.next)] > T(LAST_FALLS) && !isWarded(w, i);
}
/** With everybody gone from it, the round of stop k that is on is whole again: those who fell get up, as many as it began with, and those who stand mend. */
function wholeRound(w: World, k: number): void {
  const b = w.bodies, n = w.trip!.stops[slot(k, SS.came)] - 1, of = roundOn(w, k), second = !!of.then && !thenDue(w, k), crew = second ? of.then!.crew : of.crew, own = comers(w, k, 2, crew).length;
  bring(w, k, crew);
  let stand = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (heldUp(w, k, j) && alive(w, j)) { b.hp[j] = b.maxHp[j]; stand++; }
  swell(w, k, crew, own + (second ? of.then!.friends * friends(w) : n ? beyond(w, k, of) : comers(w, k).length - 1) - stand, 18);
}
/** s for the last of his dead to fall, before he looks for them. */
const LAST_FALLS = 1.2;
/** In his last stand: how fast he walks, times his own pace; the longest he rests between two spells, s; and what it takes to break one off (EnemyRules.casts): much more than a shaman's, or anybody who attacks him would never see one. Arcane makes him reel for its full time (`reels`), anything else stuns, throws down or freezes him for `stunned` s at most. */
const STANDS = { pace: 1.8, rests: 0.5, casts: { again: 9, hurt: 70 }, reels: 2.5, stunned: 0.5 } as const;
/** In a round of his that `mends`: he holds a beam of Life on whoever of them is hurt worst, so that leading them round and round wins nothing. As strong as a wizard's with one rune, with a rest between two that is long enough to bring one down, and a longer one once Arcane has undone him. */
const MENDS: OwnCasts & { heard: number } = { heard: 34, again: 9, pause: 9, hurt: Infinity, mends: 1, rule: { warns: 1, ends: 4.5, rests: 5, reach: 24, stands: 0 } };
const mending = (w: World, i: number): boolean => {
  const k = w.trip && i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy ? w.trip.stop[i] - 1 : -1;
  if (wardedAt(w, k) !== i || !w.trip!.stops[slot(k, SS.came)] || !roundOn(w, k)?.mends) return false;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (heldUp(w, k, j) && alive(w, j)) return true;
  return false;
};
/** The dead round the warded one of stop k take his wounds; with a round of them beaten he is open for a while, and calls the next. */
function tickWarded(w: World, k: number): void {
  const b = w.bodies, i = wardedAt(w, k), st = w.trip!.stops, kept = slot(k, SS.kept), came = slot(k, SS.came), next = slot(k, SS.next);
  if (i < 0) return;
  const off = wizardNear(w, b.x[i], b.y[i]);
  const { open, away, chase, every, rounds: all } = stopOf(w, k).warded!, hp = (st[kept] || Math.round(b.maxHp[i] * 16)) / 16, of = roundOn(w, k);
  let allOff = off > away && off !== Infinity, stand = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (heldUp(w, k, j) && alive(w, j)) stand++;
  if (thenDue(w, k, of) && stand <= of.then!.left + friends(w)) { const { crew, friends: each } = of.then!; st[slot(k, SS.up)] |= 1 << crew; bring(w, k, crew); swell(w, k, crew, each * friends(w), 18); }
  let by = -1, d = Infinity;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (heldUp(w, k, j) && alive(w, j)) {
    const e = len(b.x[j] - b.x[i], b.y[j] - b.y[i]); if (e < d) { d = e; by = j; }
    allOff &&= wizardNear(w, b.x[j], b.y[j]) > chase; // (whoever they are after hasn't walked off)
  }
  const stands = lastStand(w, i), m = w.magic!;
  const mends = mending(w, i);
  if (mends !== (m.el[i] === EL.life)) { m.el[i] = mends ? EL.life : placeOf(w, i)?.[4] ?? EL.cold; m.cast[i] = 0; }
  if (!mends && !stands) m.cast[i] = m.undone[i] = 0;
  b.speedMult[i] = stands ? STANDS.pace : 1;
  if (stands && m.undone[i] <= T(STANDS.casts.again - STANDS.reels)) for (const held of [b.stun, b.down, b.frozen]) held[i] = Math.min(held[i], T(STANDS.stunned));
  if (stands && !m.cast[i]) { m.el[i] = m.side[i] ? EL.fire : EL.cold; m.rest[i] = Math.min(m.rest[i], T(STANDS.rests)); }
  if (by >= 0) {
    const took = hp - b.hp[i];
    if (took > 0) { w.tally?.moved(w, i, by, took); b.hp[i] = hp; b.hp[by] -= took; b.lastEl[by] = b.lastEl[i]; b.lastMix[by] = b.lastMix[i]; b.lastHit[by] = w.clock[0]; w.events.push({ tick: w.clock[0], kind: 'hit', who: by, src: i, x: b.x[by], y: b.y[by], amount: took, look: b.lastEl[i], ...(took < 5 && { dot: 1 as const }) }); }
    if (!st[came] || !allOff) st[next] = 0;
    else if (++st[next] >= T(every)) { st[next] = 0; wholeRound(w, k); }
  } else if (st[came] && st[came] < all.length) {
    const least = Math.min(hp, b.maxHp[i] * all[st[came] - 1].to); // (it never mends him)
    if (b.hp[i] < least) { w.tally?.moved(w, i, -1, least - Math.max(0, b.hp[i])); b.hp[i] = least; }
    if (++st[next] >= T(open) || b.hp[i] <= least) {
      if (momentNow(w, all[st[came] - 1].moment, i)) { st[kept] = Math.max(1, Math.round(b.hp[i] * 16)); return; } // (he calls them as it ends)
      const called = all[st[came]++], { crew } = called;
      st[next] = 0; st[slot(k, SS.up)] |= 1 << crew;
      bring(w, k, crew); swell(w, k, crew, beyond(w, k, called), 18);
    }
  } else if (!st[came]) { if (hp > b.hp[i]) w.tally?.moved(w, i, -1, hp - Math.max(0, b.hp[i])); b.hp[i] = Math.max(b.hp[i], hp); } // (the graves haven't opened yet: nobody takes it, and he loses nothing)
  else if (st[next] < T(open)) { if (++st[next] === T(LAST_FALLS) && momentNow(w, all[st[came] - 1].moment, i)) st[next] = T(open); } // (his last words)
  else if (!allOff) st[next] = T(open);
  else if (++st[next] >= T(open + every)) { st[next] = 0; wholeRound(w, k); }
  st[kept] = Math.max(1, Math.round(b.hp[i] * 16));
}
/** Those who pack up: u at which one of them has had enough of you, and u at which they say something, and s each has the word where two talk; the groups they run off in, how fast (shares of their own run), and u from every wizard at which they are gone. */
const PACKS = { sees: 2.6, says: 11, turn: 3.4, group: 7, his: 6, camps: 5, gone: 30, pace: 1.6 } as const;
/** Does somebody still stand at stop k, laid before the story ended, who has left by now? (A camp near the end of it is laid while the party is there.) */
function staysOn(w: World, k: number): boolean {
  if (k >= STOPS.length || !taleEnded(w)) return false;
  if (taleOf(w)!.over.includes(STOPS[k].id)) return true;
  const packs = packing(w, k);
  return !!packs && w.bodies.kind.some((kind, i) => kind === KIND.enemy && w.trip!.stop[i] === k + 1 && !packs.who.includes(w.trip!.place[i]));
}
/** With half of them fallen, or fewer left than that, the rest leave everything and run. */
function runOff(w: World, k: number, packs: Packs): void {
  const b = w.bodies, all: number[] = [];
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && b.kind[i] === KIND.enemy && alive(w, i)) all.push(i);
  if (all.length * 2 <= packs.who.length) runFrom(w, all, midOf(w, k)!);
}
/** Scratch: who runs from a stop on the long furrow this tick. */
const RUNS: number[] = [];
/** They all run, together, to where the road is furthest from the party; and are gone once nobody sees them. */
function runFrom(w: World, all: readonly number[], mid: Spot, g: number = PACKS.group, end?: Spot): void {
  const b = w.bodies;
  if (!all.length) return;
  if (w.dir.order[g] !== ORDER.flee || w.clock[0] % T(1) === 0) {
    let to = end ?? mid, best = -Infinity;
    if (!end) for (const m of run(w, 'way')) { const d = len(m.x - mid.x, m.y - mid.y); if (d < 25 || d > 110) continue; const e = wizardNear(w, m.x, m.y) - d * 0.3; if (e > best) { best = e; to = m; } }
    setOrder(w, g, ORDER.flee, { at: [to.x, to.y] });
  }
  for (const i of all) { joinGroup(w, i, g); b.speedMult[i] = PACKS.pace * tuned(w, b.arch[i])[2]; if (wizardNear(w, b.x[i], b.y[i]) > PACKS.gone) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; } }
}
/** The Landlord is beaten: each of his runs along the lake's road to the shore on their own side of the nearest wizard, and keeps to it. */
function lakeRuns(w: World): void {
  const all = lakeLeaves(w), b = w.bodies, mid = midOf(w, DROWNED)!, west = markerOf(w.def, 'before-lakepike'), east = markerOf(w.def, 'before-lakeyard');
  if (!all.length || !west || !east) return;
  const goesWest = (i: number): boolean => {
    if (b.grp[i] === PACKS.his || b.grp[i] === PACKS.camps) return b.grp[i] === PACKS.his;
    let x = mid.x, d = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) { const e = w.seats.active[s] ? len(b.x[s] - b.x[i], b.y[s] - b.y[i]) : Infinity; if (e < d) { d = e; x = b.x[s]; } }
    return b.x[i] < x;
  };
  const them = all.filter(goesWest);
  runFrom(w, all.filter((i) => !them.includes(i)), mid, PACKS.camps, east);
  runFrom(w, them, mid, PACKS.his, west);
}
/** The chief has given up: those by him run from there, and those of his camp, if that is elsewhere, from the camp. */
function hisRun(w: World): void {
  const all = chairRuns(w), i = chiefOf(w), b = w.bodies, camp = midOf(w, named('camp'));
  if (!all.length || i < 0) return;
  const at = { x: b.x[i], y: b.y[i] }, by = all.filter((j) => !camp || len(b.x[j] - at.x, b.y[j] - at.y) <= len(b.x[j] - camp.x, b.y[j] - camp.y) || len(at.x - camp.x, at.y - camp.y) < PACKS.gone);
  runFrom(w, by, at, PACKS.his);
  if (camp) runFrom(w, all.filter((j) => !by.includes(j)), camp, PACKS.camps);
}
/** Would more of stop k come as long as the last one there stands: those a runner can still fetch, or a crew that has yet to hear the one it follows? */
const wouldCome = (w: World, k: number): boolean => toFetch(w, k).length > 0 || stopOf(w, k).crews.some((c, n) => arrival(c) === 2 && !!c.follows?.heard && !(w.trip!.stops[slot(k, SS.up)] & (1 << n)) && left(w, k, c.follows.crew) > 0);
/** Is the last of stop k, whose fight is won by that, one who runs? Then he is no part of it any more. (Where a story has its own end for them, or a name for him, it is left to that.) */
function lastRuns(w: World, k: number): boolean {
  const b = w.bodies;
  if (k >= STOPS.length || !STOP_WORDS[STOPS[k].id]?.ends || k === GATED || packing(w, k) || left(w, k) !== 1 || moreCome(w, k) || wouldCome(w, k) || chairAt(w, k) || bellKeeps(w, k)) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip!.stop[i] !== k + 1 || b.kind[i] !== KIND.enemy || !alive(w, i) || !LAST_RUNS.includes(b.arch[i])) continue;
    if ((w.sun && b.arch[i] === ARCH.cultist) || w.trip!.place[i] === stopOf(w, k).leads?.n || b.ai[i] === AI.grab || b.ai[i] === AI.dash) return false;
    if (running(w, i) || !canAct(w, i) || b.root[i] || wizardNear(w, b.x[i], b.y[i]) > STOP_SAYS.d) return false; // (he shouts and runs where somebody hears and sees it)
    w.trip!.stop[i] = GOES + k;
    return true;
  }
  return false;
}
/** Is body i the last of a beaten stop, on his way off? */
export const goesOff = (w: World, i: number): boolean => !!w.trip && w.trip.stop[i] >= GOES && w.trip.stop[i] < GOES + ALL && w.bodies.kind[i] === KIND.enemy;
/** The last of a stop on his way off: s after which he is gone as soon as he is on nobody's screen; the s over which he gets up to `most` times as fast, so that he doesn't have somebody at his heels for long; u that he looks for a place to run to; and how much a way straight from the nearest wizard is worth, u. */
const GOING = { gone: 12, rises: 18, most: 1.7, from: 25, to: 110, away: 45 } as const;
/** Scratch: who goes off this tick. */
const GO: number[] = [];
/** Where body i runs: a place by the road some way on from where he is, away from the nearest wizard, so he never comes to the end of it. */
function goesTo(w: World, i: number): Spot {
  const b = w.bodies, [s] = nearest(w, b.x[i], b.y[i]), dx = s < 0 ? 0 : b.x[i] - b.x[s], dy = s < 0 ? 0 : b.y[i] - b.y[s], l = len(dx, dy) || 1;
  let to: Spot = midOf(w, w.trip!.stop[i] - GOES)!, best = -Infinity;
  for (const m of run(w, 'way')) {
    const x = m.x - b.x[i], y = m.y - b.y[i], d = len(x, y);
    if (d < GOING.from || d > GOING.to) continue;
    const e = wizardNear(w, m.x, m.y) - d * 0.3 + GOING.away * ((x * dx + y * dy) / (d * l));
    if (e > best) { best = e; to = m; }
  }
  return to;
}
function tickGoing(w: World): void {
  const st = w.trip!.stops;
  const b = w.bodies;
  for (let k = 0; k < STOPS.length; k++) {
    const p = slot(k, SS.kept);
    if (st[slot(k, SS.phase)] !== STOP_PHASE.won || !st[slot(k, SS.met)] || STOPS[k].warded || !st[p]) continue;
    GO.length = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === GOES + k && b.kind[i] === KIND.enemy && alive(w, i)) GO.push(i);
    if (st[p] <= T(STOP_SAYS.after[1]) || GO.length) st[p]++;
    if (!GO.length) continue;
    const [i] = GO;
    runFrom(w, GO, midOf(w, k)!, PACKS.group, w.dir.order[PACKS.group] !== ORDER.flee || w.clock[0] % T(1) === 0 ? goesTo(w, i) : midOf(w, k)!);
    b.speedMult[i] *= 1 + (GOING.most - 1) * Math.min(1, st[p] / T(GOING.rises));
    if (st[p] > T(GOING.gone) && !onScreen(w, b.x[i], b.y[i])) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
  }
}
/** What is said as a stop begins, as the last of them runs, and after that by whoever the party stood by there (stop-words.ts). */
function stopWords(w: World, seats: readonly number[]): FolkLine | undefined {
  const t = w.trip, b = w.bodies;
  if (!t) return undefined;
  const line = (i: number, key: string, who: string, text: string): FolkLine | undefined => (seats.some((s) => len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < STOP_SAYS.d) ? { key, who, text, body: i, at: [b.x[i], b.y[i]] } : undefined);
  const first = (is: (i: number) => boolean): number => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (is(i) && alive(w, i)) return i; return -1; };
  for (let k = 0; k < STOPS.length; k++) {
    const id = STOPS[k].id, of = STOP_WORDS[id], since = t.stops[slot(k, SS.kept)], phase = t.stops[slot(k, SS.phase)];
    if (!of || !since || (phase !== STOP_PHASE.fight && phase !== STOP_PHASE.won)) continue;
    const gone = k === CARRIED && haulPhase(w) === HAUL_PHASE.gone, own = (i: number): boolean => t.stop[i] === k + 1 && b.kind[i] === KIND.enemy && !lurks(w, i);
    if (phase === STOP_PHASE.fight) {
      const late = t.stops[slot(k, SS.next)];
      if (gone && late && late < T(STOP_SAYS.starts)) { const i = first((j) => own(j) && !!SPEAKS[b.arch[j]]), said = i >= 0 ? line(i, `${id}/away`, SPEAKS[b.arch[i]], GOT_AWAY.starts) : undefined; if (said) return said; }
      if (since > T(of.until ?? STOP_SAYS.starts) || stopOf(w, k).leads || packing(w, k)) continue;
      for (const [text, arch] of of.starts ?? []) {
        const i = first((j) => (arch === ARCH.soldier ? t.stop[j] === WITH + k && b.kind[j] === KIND.ally : own(j) && (arch === undefined ? !!SPEAKS[b.arch[j]] : b.arch[j] === arch)));
        if (i < 0) continue;
        const said = line(i, `${id}/starts`, SPEAKS[b.arch[i]], text);
        if (said) return said;
        break;
      }
      continue;
    }
    if (since <= T(STOP_SAYS.ends)) { const i = first((j) => t.stop[j] === GOES + k && b.kind[j] === KIND.enemy), text = gone ? GOT_AWAY.ends : of.ends, said = i >= 0 && text ? line(i, `${id}/ends`, SPEAKS[b.arch[i]], text) : undefined; if (said) return said; }
    if (of.after && !gone && since > T(STOP_SAYS.after[0]) && since <= T(STOP_SAYS.after[1])) { const i = first((j) => t.stop[j] === WITH + k && b.kind[j] === KIND.ally), said = i >= 0 ? line(i, `${id}/after`, SPEAKS[b.arch[i]] ?? 'The villager', of.after) : undefined; if (said) return said; }
  }
  return undefined;
}
/** What those who pack up at a stop say to whoever comes by, and as they run. */
function packersLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (w.trip && taleEnded(w)) for (let k = 0; k < STOPS.length; k++) {
    const packs = packing(w, k), p = w.trip.stops[slot(k, SS.phase)];
    if (!packs || (p !== STOP_PHASE.laid && p !== STOP_PHASE.fight)) continue;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      if (w.trip.stop[i] !== k + 1 || w.bodies.kind[i] !== KIND.enemy || !alive(w, i)) continue;
      const flees = w.bodies.grp[i] === PACKS.group;
      if (p === STOP_PHASE.fight && !flees) continue;
      const n = dealt(w.def.id, STOPS[k].id), all = flees ? packs.runs : packs.says, turn = !flees && packs.answers ? Math.floor(w.clock[0] / T(PACKS.turn)) % 4 : 0;
      // (two who talk: one says it, the other says something back, and then they think about it)
      if (turn > 1 || (turn === 1 && w.trip.place[i] !== packs.who[1]) || (turn === 0 && packs.answers && !flees && w.trip.place[i] !== packs.who[0])) continue;
      const from = turn ? packs.answers! : all, text = from[n % from.length];
      if (seats.some((s) => len(w.bodies.x[s] - w.bodies.x[i], w.bodies.y[s] - w.bodies.y[i]) < (flees ? PACKS.gone : PACKS.says))) return { key: `${STOPS[k].id}/${flees ? 'runs' : turn ? 'answers' : 'packs'}`, who: 'Goblin', text, body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
      break;
    }
  }
  return undefined;
}
/** What the merchant says once to whoever comes up to him, and again only when they have been away: of the nearest place that somebody has to be fought at, or that has gone quiet, if it isn't far; not while a fight is on. u from him that it is heard, and from his wares on; u that is away, and that a place is near; s he says it. */
const SELLS = { d: 16, wares: 5, away: 30, near: 90, secs: 6 } as const;
/** Ticks since each wizard came up to him (w.trip.sells), 0 for one who hasn't, or has been away since. */
function tickSells(w: World): void {
  const m = markerOf(w.def, 'merchant'), q = w.trip!.sells;
  if (m) for (let s = 0; s < MAX_SEATS; s++) {
    const d = w.seats.active[s] ? len(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y) : Infinity;
    if (d > SELLS.away) q[s] = 0; else if (q[s] ? q[s] <= T(SELLS.secs) : d < SELLS.d && !w.enc.state[1]) q[s]++;
  }
}
/** Is anybody to be fought at stop k before long? Not by day in the town whose people only come after dark, nor where they wait for something first (the map leaves those out too: client land-map.ts). */
const hasFoes = (w: World, k: number): boolean => !(w.furrow && furrowStop(w, k)) && !(k === TOWN && inLamps(w) && townByDay(w));
function merchantLine(w: World, seats: readonly number[]): FolkLine | undefined {
  const m = w.trip && markerOf(w.def, 'merchant'), at = m && markerOf(w.def, 'merchant-at');
  if (!m || !at || w.enc.state[1] || !seats.some((s) => w.trip!.sells[s] > 0 && w.trip!.sells[s] <= T(SELLS.secs) && len(w.bodies.x[s] - m.x, w.bodies.y[s] - m.y) > SELLS.wares)) return undefined;
  let k = -1, d: number = SELLS.near;
  for (const won of [false, true]) if (k < 0) for (let q = 0; q < STOPS.length; q++) {
    const mid = STOPS[q].who.length && hasFoes(w, q) ? midOf(w, q) : undefined, e = mid ? len(mid.x - m.x, mid.y - m.y) : Infinity;
    if (e < d && (w.trip!.stops[slot(q, SS.phase)] === STOP_PHASE.won) === won && (!won || w.trip!.stops[slot(q, SS.met)])) { d = e; k = q; }
  }
  if (k < 0) return undefined;
  const way = wayTo8(w, 'merchant', STOPS[k]), who = stopOf(w, k).who.map((p) => p[1]), some = (...all: readonly number[]): boolean => who.some((a) => all.includes(a));
  const quiet = w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won;
  const text = quiet ? `Was that you, ${way} of here? It's gone so quiet. That's bad for the snares.` : some(ARCH.cultist) ? `There's singing ${way} of here. They've bought all my candles.` : some(ARCH.skeleton, ARCH.deadKnight, ARCH.necromancer) ? `There's dead people walking about ${way} of here. They never buy anything.` : some(ARCH.swarmer, ARCH.caster, ARCH.grabber) ? `There's goblins ${way} of here. They buy rope. I don't ask.` : '';
  return text ? { key: `merchant/${k}/${+quiet}`, who: 'The merchant', text, body: -1, at: [at.x - 0.9, at.y + 2.7] } : undefined;
}
/** What somebody at a stop says for these screens (villagers have folkLine). */
export const stopLine = (w: World, seats: readonly number[]): FolkLine | undefined => chairLine(w, seats) ?? barnLine(w, seats) ?? rickLine(w, seats, RICK_ROAD) ?? wardedLine(w, seats) ?? sunLandLine(w, seats) ?? oathLandLine(w, seats) ?? bellLandLine(w, seats) ?? bellLine(w, seats) ?? leadLine(w, seats) ?? stopWords(w, seats) ?? packersLine(w, seats) ?? sackLine(w, seats, stopPhase(w, 'camp') === STOP_PHASE.won) ?? merchantLine(w, seats);
/** s that somebody with a name has for a line, and u within which it is heard. */
const LEADS = { secs: 4, d: 26 } as const;
/** What somebody with a name in the story says as he, or another crew of his after him, notices the party. */
function leadLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (w.trip) for (let k = 0; k < STOPS.length; k++) {
    if (k === TOWN || w.trip.stops[slot(k, SS.phase)] !== STOP_PHASE.fight || w.trip.stops[slot(k, SS.t)] > T(LEADS.secs)) continue;
    const { leads, who, crews } = stopOf(w, k), own = leads ? who[leads.n][2] : 0, up = w.trip.stops[slot(k, SS.up)];
    if (!leads || !(up & (1 << own))) continue;
    const text = leads.says[crews.filter((_, c) => c > own && up & (1 << c)).length];
    if (text) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip.stop[i] === k + 1 && w.trip.place[i] === leads.n && w.bodies.kind[i] === KIND.enemy && alive(w, i) && seats.some((s) => len(w.bodies.x[s] - w.bodies.x[i], w.bodies.y[s] - w.bodies.y[i]) < LEADS.d)) return { key: `${STOPS[k].id}/leads/${text}`, who: leads.name, text, body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
  }
  return undefined;
}
/** What a warded one says as a round of his dead is beaten, for a screen within `d` u of him. */
export function wardedLine(w: World, seats: readonly number[], d = 24): FolkLine | undefined {
  if (w.trip) for (let k = 0; k < STOPS.length; k++) {
    if (!STOPS[k].warded || w.trip.stops[slot(k, SS.phase)] !== STOP_PHASE.fight) continue;
    const i = wardedAt(w, k), n = w.trip.stops[slot(k, SS.came)] - 1, { open, rounds: all } = STOPS[k].warded!, t = w.trip.stops[slot(k, SS.next)];
    if (i < 0 || n < 0) continue;
    if (all[n].mends && w.magic?.cast[i] && mending(w, i) && seats.some((s) => len(w.bodies.x[s] - w.bodies.x[i], w.bodies.y[s] - w.bodies.y[i]) < MENDS.heard)) return { key: `${STOPS[k].id}/${n}/mends`, who: 'The necromancer', text: all[n].mends, body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
    const said = { key: `${STOPS[k].id}/${n}`, who: 'The necromancer', text: all[n].says, body: i, at: [w.bodies.x[i], w.bodies.y[i]] } as const;
    // (he says it in the moment made for it; without that, while he is open)
    if (moment(w)?.by === i) return said;
    if (momentWaits(w, all[n].moment, i) || t < 1 || t >= T(open) || w.bodies.kind.some((_, j) => heldUp(w, k, j) && alive(w, j))) continue;
    if (seats.some((s) => len(w.bodies.x[s] - w.bodies.x[i], w.bodies.y[s] - w.bodies.y[i]) < d)) return said;
  }
  return undefined;
}
/** So many more than the crew itself come with it, where its own do, while there is room round the stop. */
function swell(w: World, k: number, c: number, n: number, crowd: number): void {
  const s = stopOf(w, k), crew = s.who.filter((p) => p[2] === c), light = crew.filter((p) => LIGHT.includes(p[1])), own = light.length ? light : crew, from = s.crews[c].comes, room = crowd + friends(w) - left(w, k), t = w.trip!;
  const at = from && farFrom(w, from.map((id) => markerOf(w.def, id)!));
  for (let q = 0; q < Math.min(n, room); q++) {
    const [id, arch] = own[(q * 2 + t.stops[slot(k, SS.came)]) % own.length], m = at ?? markerOf(w.def, id)!, a = (q * 0.382) % 1, r = at ? 2.4 + 0.3 * q : Math.max(1.3, 2.2 * ARCHETYPES[arch].radius);
    const i = foe(w, arch, ...(at ? besides(w, m, a, r) : [m.x + cosTurns(a) * r, m.y + sinTurns(a) * r] as const), 0, k);
    called(w, k, i); climbs(w, k, c, i, own.length + q);
  }
}
/** The crew of stop k that comes again does, while there is somebody to bring it. */
function tickAgain(w: World, k: number): void {
  const st = w.trip!.stops, s = stopOf(w, k), c = s.crews.findIndex((q) => q.again), a = s.crews[c]?.again, came = slot(k, SS.came), next = slot(k, SS.next);
  if (k === GATED && !gateCalls(w)) return;
  if (!a || !(st[slot(k, SS.up)] & (1 << c)) || (st[came] >= a.most && !a.binds) || ++st[next] < T(a.every)) return;
  st[next] = 0; if (!brought(w, k, a)) return;
  st[came]++; bring(w, k, c, a.binds ? Math.max(0, a.binds.crowd + friends(w) - left(w, k)) : Infinity);
  if (a.binds) swell(w, k, c, (st[came] - 1) * a.binds.grows, a.binds.crowd);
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
  const to = runsWhere(w, k, r.to), b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip!.stop[i] !== k + 1 || !running(w, i) || !alive(w, i) || len(b.x[i] - to.x, b.y[i] - to.y) > TRIP.there) continue;
    st[p] = RAN.there;
    if (r.wakes >= 0) st[slot(k, SS.up)] |= 1 << r.wakes;
    const at = s.crews[r.wakes]?.comes?.map((id) => markerOf(w.def, id)!);
    if (at) fetch(w, k, farFrom(w, at), usual(w, k));
    if (!helpAt(w, k)) return;
    // (off the road by the stop, further up it if a wizard is there, or down it where there is no more)
    const ways = run(w, 'way'), n = wayAt(w, k);
    st[slot(k, SS.up)] |= 1 << HELPERS.crew;
    fetch(w, k, farFrom(w, [n, ...nextWays(w, n)].map((u) => ways[u])), helpers(w, k));
    return;
  }
}
/** Where whoever comes to a fight comes in, by the points they come from: the first of them that is on nobody's screen and not too far; or else on the side of the first, past the edge of the screens; or, with no ground there, the point furthest from every wizard. */
function farFrom(w: World, at: readonly Spot[]): Spot {
  const { past, most } = TRIP.arrives, off = (m: Spot): number => wizardFallen(w, m), own = at.find((m) => !onScreen(w, m.x, m.y, past) && off(m) < most);
  if (own) return own;
  const in_ = wayIn(w, at[0].x, at[0].y, 0);
  return in_ && !onScreen(w, in_[0], in_[1]) ? { x: in_[0], y: in_[1] } : at.reduce((a, m) => (off(m) < most && (off(m) > off(a) || off(a) >= most) ? m : a));
}
/** Where the runner of stop k runs: `to`, or the next road marker where a land has that one far away. */
function runsWhere(w: World, k: number, to: string): Spot {
  const m = markerOf(w.def, to)!, mid = midOf(w, k)!, next = len(m.x - mid.x, m.y - mid.y) > TRIP.arrives.most ? nextWays(w, wayAt(w, k))[0] : undefined;
  return next === undefined ? m : run(w, 'way')[next];
}
/** `r` u from m, `a` turns round it; or m itself, if that would put them on somebody's screen, or in a rock or behind one. */
function besides(w: World, m: Spot, a: number, r: number): [number, number] {
  const x = m.x + cosTurns(a) * r, y = m.y + sinTurns(a) * r;
  return onScreen(w, x, y) || !clearWay(w, m.x, m.y, x, y) ? [m.x, m.y] : [x, y];
}
/** Those who weren't there come in round a point. */
function fetch(w: World, k: number, m: Spot, who: readonly { n: number; arch: number }[]): void {
  let q = 0;
  for (const { n, arch } of who) {
    const i = foe(w, arch, ...besides(w, m, (q * 0.382) % 1, Math.min(2.6, 0.9 * Math.sqrt(q++))), 0, k);
    if (i >= 0) joins(w, i, k, n);
  }
}
/** Somebody a horn or a war drum called comes in: one of its stop's, who knows where to go. */
function heard(w: World, by: number, arch: number, x: number, y: number): number {
  const k = w.trip!.stop[by] - 1, own = k >= 0 && k < ALL && k !== TOWN, i = foe(w, arch, x, y, 0, own ? k : TOWN);
  if (own) called(w, k, i);
  return i;
}
/** Body i is one more at stop k, of nobody's list there, and knows where to go. */
function called(w: World, k: number, i: number): void {
  if (i < 0) return;
  w.trip!.stop[i] = k + 1; w.trip!.place[i] = HELPERS.from + HELPERS.called + (i % (256 - HELPERS.from - HELPERS.called));
  w.trip!.stops[slot(k, SS.up)] |= (1 << HELPERS.crew) | (1 << HELPERS.here);
}
/** Takes away everybody of stop k. */
function clearStop(w: World, k: number): void {
  chairForgets(w, k);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
}
/** How many of stop k are left, of one crew or of all. */
function left(w: World, k: number, crew = -1): number {
  let n = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy && alive(w, i) && !standsBy(w.bodies.arch[i]) && !pikeLeft(w, i) && (crew < 0 || placeOf(w, i)?.[2] === crew)) n++;
  return n;
}

/** The fight at stop k is a hard one from when somebody in it falls, or gets under TRIP.easy of their health: healing up before it ends changes nothing about that. */
function feltAt(w: World, k: number): void {
  const b = w.bodies, p = slot(k, SS.hard), m = midOf(w, k)!;
  if (w.trip!.stops[p]) return;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.hp[s] < b.maxHp[s] * TRIP.easy && len(b.x[s] - m.x, b.y[s] - m.y) < TRIP.lay) w.trip!.stops[p] = 1;
}
/** The road answers how the party fights: every stop nobody has come near yet gets `by` rounds more, or fewer. */
function ahead(w: World, by: number): void {
  const st = w.trip!.stops;
  for (let k = 0; k < ALL; k++) if (st[slot(k, SS.phase)] === STOP_PHASE.ahead) st[slot(k, SS.by)] = Math.max(MOVES.least, Math.min(MOVES.most, st[slot(k, SS.by)] + by));
}

/** The stop is beaten: it leaves a few coins, the fallen get up, and the next fall is a first one again. */
function won(w: World, k: number): void {
  if (k === CARRIED) freeHeld(w);
  if (k === STONES) dropThorns(w);
  w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won;
  // (a crew somebody added is small, and one that has beaten them once is no measure either)
  if (k < STOPS.length && !w.trip!.stops[slot(k, SS.hard)] && !w.trip!.stops[slot(k, SS.fell)]) ahead(w, 1);
  if (!STOPS[k]?.warded) w.trip!.stops[slot(k, SS.kept)] = 1;
  // (nobody pays for somebody they got away with)
  if (k !== CARRIED || haulPhase(w) !== HAUL_PHASE.gone) packGive(w, 'coin', FIGHT_COINS);
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && w.bodies.downed[i]) getUp(w, i, TRIP.risen);
  forgetFalls(w);
}

/** A stop of goblins: who notices, who hears of it, and whether it is over. */
function tickStop(w: World, k: number): void {
  const st = w.trip!.stops, b = w.bodies, s = stopOf(w, k), u = slot(k, SS.up), was = st[u], packs = packing(w, k);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip!.stop[i] !== k + 1) continue;
    const own = placeOf(w, i)!, of = s.crews[own[2]];
    if (of?.rounds || of?.walks) b.speedMult[i] = (lurks(w, i) ? TRIP.round.pace : 1) * tuned(w, b.arch[i])[2];
    if (!lurks(w, i)) {
      if (own[4] && !elementOf(w, i) && alive(w, i)) giveElement(w, i, own[4]);
      const m = w.trip!.place[i] >= HELPERS.from && alive(w, i) ? ranFrom(w, k) : undefined;
      if (m && (wizardNear(w, b.x[i], b.y[i]) < HELPERS.near || len(b.x[i] - m.x, b.y[i] - m.y) < 3)) st[u] |= 1 << HELPERS.here;
      continue;
    }
    const crew = own[2];
    if (b.hp[i] + shadeBit(w, i) < b.maxHp[i] || sunTurns(w, k) || (!sunWelcomes(w, k) && wizardNear(w, ...looksFrom(w, i)) < (packs ? PACKS.sees : (s.crews[crew] ?? HELPERS).sees))) st[u] |= 1 << crew;
  }
  // (a party that fell once everybody who was here from the start was beaten: nobody is left to see them come back, so those who follow them come when somebody stands there again)
  if (!st[u] && st[slot(k, SS.fell)] && !left(w, k) && wizardNear(w, midOf(w, k)!.x, midOf(w, k)!.y) < HELPERS.near) s.crews.forEach((c, n) => { if (arrival(c) !== 2) st[u] |= 1 << n; });
  for (let c = 0; c < s.crews.length; c++) {
    const { near, follows: f } = s.crews[c], m = midOf(w, k)!;
    if (near && !(st[u] & (1 << c)) && wizardNear(w, m.x, m.y) < near) { st[u] |= 1 << c; if (arrival(s.crews[c]) === 2) bring(w, k, c); }
    // (one that woke by itself: whoever follows it waits their whole time from now)
    if (f && st[u] & ~was & (1 << c)) st[slot(k, SS.heard)] = 0;
    if (f && !(s.crews[c].again?.binds && unbound(w, k)) && st[u] & (1 << f.crew) && !(st[u] & (1 << c)) && (!f.heard || left(w, k, f.crew)) && ++st[slot(k, SS.heard)] >= T(f.secs)) { st[u] |= 1 << c; st[slot(k, SS.heard)] = 0; if (arrival(s.crews[c]) === 2) { st[slot(k, SS.came)] = 1; bring(w, k, c); } }
  }
  const r = runnerOf(w, k);
  if (r && r.wakes >= 0 && stayed(w, k, r.wakes) && st[u] & (1 << s.who[r.n][2])) st[u] |= 1 << r.wakes;
  if (packs && st[u]) runOff(w, k, packs);
  if (w.furrow) {
    const all = givesUp(w, k); let n = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && (all || offLoad(w, i)) && w.bodies.kind[i] === KIND.enemy && alive(w, i)) RUNS[n++] = i;
    RUNS.length = n;
    runFrom(w, RUNS, midOf(w, k)!);
  }
  // (the Landlord is beaten: whoever is left runs (lakeRuns), and a fight nobody had pays nothing)
  if (lakeLets(w, k)) { if (!left(w, k)) { if (st[slot(k, SS.met)]) won(w, k); else st[slot(k, SS.phase)] = STOP_PHASE.won; } return; }
  // (their chief has given up: whoever is left runs (chairRuns, in director), and nobody else comes)
  if (chairLeft(w, k)) { if (!left(w, k) || chairLets(w, k)) won(w, k); return; }
  tickRunner(w, k);
  tickAgain(w, k);
  tickWarded(w, k);
  tickBound(w, k);
  if (k === GATED && !st[u]) return;
  if (k === STONES && st[u]) tickThorns(w, midOf(w, k)!, moreCome(w, k) ? undefined : k + 1);
  if (k === CARRIED) tickHaul(w, !!st[u], (i) => w.trip!.stop[i] === k + 1 && !lurks(w, i));
  if (st[u]) { st[slot(k, SS.phase)] = STOP_PHASE.fight; st[slot(k, SS.met)] = 1; st[slot(k, SS.t)] = st[u] === was ? st[slot(k, SS.t)] + 1 : 0; if (!s.warded) st[slot(k, SS.kept)]++; if (k === CARRIED && haulPhase(w) === HAUL_PHASE.gone) st[slot(k, SS.next)]++; }
  if (st[u] && tickLate(w, k, !left(w, k))) return;
  if ((!left(w, k) && !moreCome(w, k) && !chairAt(w, k) && !bellKeeps(w, k)) || (st[u] && lastRuns(w, k))) won(w, k);
}

// ---- the shadow town

export const lampAt = (w: World, n: number): Spot | undefined => run(w, 'lamp')[n];
/** How near a lamp is to burning, 0 to 1. */
export const lampHeat = (w: World, n: number): number => (!w.trip ? 0 : w.trip.lamps[n] ? 1 : Math.min(1, w.trip.heat[n * 2] / T(TRIP.town.catches)));
export const lampLit = (w: World, n: number): boolean => !!w.trip && w.trip.lamps[n] === 1;
/** Every light that shades know: the town's lit lamps, and the one on Bo's cart (carter.ts). */
function lightsNow(w: World): { x: number; y: number; r: number }[] {
  const all: { x: number; y: number; r: number }[] = [], c = carterLight(w);
  for (let n = 0; n < MAX_LAMPS; n++) { const m = lampLit(w, n) ? lampAt(w, n) : undefined; if (m) all.push({ x: m.x, y: m.y, r: TRIP.town.light }); }
  if (c) all.push(c);
  if (w.watch) all.push(...watchLights(w));
  return all;
}
/** Is this point in a lit lamp's light, with `more` u added to it? */
export const inLight = (w: World, x: number, y: number, more = 0): boolean => lightsNow(w).some((m) => len(m.x - x, m.y - y) < m.r + more);
const isShade = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && shadeKind(w.bodies.arch[i]);
/** Is body i one of the shadow town's shades? Every other on the roads stays out of the light (Mode.staysOut). */
const townShade = (w: World, i: number): boolean => isShade(w, i) && w.trip!.stop[i] === TOWN + 1;

/** People at the markers `<name>-0`, `<name>-1` and on, each once; `tag` tells one place's from another's, and `from` is the first one's `place`. */
function standFolk(w: World, name: string, tag: number, from = 0): void {
  const t = w.trip!;
  const spots = run(w, name);
  for (let n = 0; n < spots.length; n++) {
    const m = spots[n];
    if (w.bodies.kind.some((kind, i) => kind === KIND.ally && t.stop[i] === tag && t.place[i] === from + n)) continue;
    const i = spawnAlly(w, ARCH.patient, m.x, m.y, { face: 0.25 });
    if (i >= 0) { t.stop[i] = tag; t.place[i] = from + n; }
  }
}
/** The town's own people, in the light of the lamps that burn. */
const standTown = (w: World): void => standFolk(w, 'folk', TOWN + 1, TOWNSFOLK.from);
/** u from a dark lamp that its shades stand. */
const ROUND = 1.9;
/** The dark lamp shade i still stands round, or -1: `place` is 0 for a shade that hunts, else its lamp + 1. */
const lampOf = (w: World, i: number): number => (townShade(w, i) && w.trip!.place[i] && !w.trip!.lamps[w.trip!.place[i] - 1] ? w.trip!.place[i] - 1 : -1);
/** Does it stand there, whole, with nobody noticed? */
const shadeWaiting = (w: World, i: number): boolean => lampOf(w, i) >= 0 && w.bodies.hp[i] >= w.bodies.maxHp[i];
/** Who comes the `n`th time, from 0: in the smallest town too two at first, and a tall one at the end. */
function townComes(w: World, n: number): number[] {
  const of = TRIP.town.comes[n], more = rounds(w, TOWN) - TRIP.base;
  return (['tallShade', 'follower', 'shade'] as const).flatMap((kind) => { const c = of?.[kind]; return c ? Array.from({ length: Math.max(kind === 'tallShade' ? 1 : n ? 0 : 2, Math.floor(c[0] + c[1] * more)) }, () => ARCH[kind] as number) : []; });
}
/** The first who come stand round the dark lamps, shared out between them. False: none is dark. */
function layShades(w: World): boolean {
  const t = w.trip!, dark: number[] = [], who = townComes(w, 0);
  for (let n = 0; n < MAX_LAMPS; n++) if (lampAt(w, n) && !t.lamps[n]) dark.push(n);
  for (let k = 0; dark.length && k < who.length; k++) {
    const n = dark[k % dark.length], m = lampAt(w, n)!, here = Math.ceil((who.length - (k % dark.length)) / dark.length), a = Math.floor(k / dark.length) / here;
    const i = foe(w, who[k], m.x + cosTurns(a) * ROUND, m.y + sinTurns(a) * ROUND, (a + 0.5) % 1);
    if (i >= 0) { t.stop[i] = TOWN + 1; t.place[i] = n + 1; }
  }
  return dark.length > 0;
}
/** The lamps, each a body that only Fire touches, and the townsfolk in the light of the ones that burn. */
function layTown(w: World): void {
  const t = w.trip!;
  for (let n = 0; n < MAX_LAMPS; n++) {
    const m = lampAt(w, n);
    if (!m) continue;
    if (n < TRIP.town.lit) t.lamps[n] = 1;
    const i = spawnEnemy(w, ARCH.lamp, m.x, m.y);
    if (i >= 0) { t.stop[i] = TOWN + 1; t.place[i] = n; }
  }
  layShades(w);
  standTown(w);
}
/** How many times the town's shades have come so far, from 1, and how many times they do. */
export const townCome = (w: World): number => 1 + w.trip!.stops[slot(TOWN, SS.came)];
export const TOWN_COMES = TRIP.town.comes.length;
/** Is one of this kind in the town now? */
const townHas = (w: World, arch: number): boolean => { const b = w.bodies; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.arch[i] === arch && townShade(w, i) && alive(w, i)) return true; return false; };

/** How near the town's lit lamp n is to going out, 0 to 1: shades in its light drink it. */
export const lampFails = (w: World, n: number): number => (lampLit(w, n) ? w.trip!.heat[n * 2] / T(TRIP.town.drains) : 0);

/** Fire on the dark lamps; the shades who stand in the light of the lit ones, and the arm of a tall one over them. Fire on a lit one gives it all its light again. (`heat`, while a lamp is lit, is how far it is drained.) */
function tickTownLamps(w: World): void {
  const t = w.trip!, b = w.bodies, of = TRIP.town;
  for (let n = 0; n < MAX_LAMPS; n++) {
    const m = lampLit(w, n) ? lampAt(w, n) : undefined;
    if (!m) continue;
    let by = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (townShade(w, i) && alive(w, i) && !sunk(w, i) && len(m.x - b.x[i], m.y - b.y[i]) < of.light) by++;
    t.heat[n * 2] = Math.max(0, t.heat[n * 2] + (by || -of.mends));
    if (t.heat[n * 2] >= T(of.drains)) { t.lamps[n] = 0; t.heat[n * 2] = t.heat[n * 2 + 1] = 0; }
  }
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || t.stop[i] !== TOWN + 1) continue;
    if (b.arch[i] === ARCH.tallShade) {
      const arm = armOf(w, i);
      if (!arm || arm.u < 0) continue;
      for (let n = 0; n < MAX_LAMPS; n++) {
        const m = lampLit(w, n) ? lampAt(w, n) : undefined, d = m ? len(m.x - b.x[i], m.y - b.y[i]) : 0;
        if (m && d > SHADE.arm.inner && d < SHADE.arm.long && Math.abs(angleDiff(atan2Turns(m.y - b.y[i], m.x - b.x[i]), arm.at)) < SHADE.arm.half / (2 * Math.PI * d)) { t.lamps[n] = 0; t.heat[n * 2] = t.heat[n * 2 + 1] = 0; }
      }
      continue;
    }
    if (b.arch[i] !== ARCH.lamp) continue;
    // (only Fire gets this far, so anything it felt since the last tick is Fire)
    const n = t.place[i], h = n * 2;
    if (b.lastHit[i] > 0 || b.burn[i] > 0) t.heat[h + 1] = T(of.cools);
    if (t.lamps[n]) { if (t.heat[h + 1]) t.heat[h] = t.heat[h + 1] = 0; } else {
      if (t.heat[h + 1]) { t.heat[h + 1]--; t.heat[h]++; } else if (t.heat[h]) t.heat[h]--;
      if (t.heat[h] >= T(of.catches)) { t.lamps[n] = 1; t.heat[h] = t.heat[h + 1] = 0; }
    }
    b.lastHit[i] = 0; b.burn[i] = 0; b.burnPool[i] = 0; b.hp[i] = b.maxHp[i];
  }
}
/** `came`: how many times they have come after the first; `next`: who of those now coming is next, + 1; `t`: ticks toward the next of whatever that is. */
function tickTown(w: World): void {
  const t = w.trip!, mid = markerOf(w.def, 'town')!, near = wizardNear(w, mid.x, mid.y), of = TRIP.town;
  tickTownLamps(w);
  const p = slot(TOWN, SS.phase), c = slot(TOWN, SS.t), came = slot(TOWN, SS.came), next = slot(TOWN, SS.next);
  if (t.stops[p] === STOP_PHASE.laid) { if (near > of.wakes) return; t.stops[p] = STOP_PHASE.fight; t.stops[slot(TOWN, SS.met)] = 1; t.stops[c] = 0; }
  if (near === Infinity) return;
  let hunts = 0, waits = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { if (!townShade(w, i) || !alive(w, i)) continue; if (shadeWaiting(w, i) && shadeTarget(w, i) < 0) waits++; else { hunts++; t.place[i] = 0; } }
  const last = t.stops[came] >= of.comes.length - 1;
  if (!t.stops[next]) {
    if (waits) { // (nobody has to go and look for the last of them)
      if (hunts) t.stops[c] = 0;
      else if (++t.stops[c] >= T(of.idle)) { t.stops[c] = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (townShade(w, i)) t.place[i] = 0; }
      return;
    }
    if (last) { if (!hunts) won(w, TOWN); return; }
    if (hunts > of.rest) { t.stops[c] = 0; return; }
    if (++t.stops[c] < T(of.gap)) return;
    t.stops[c] = 0; t.stops[came]++; t.stops[next] = 1;
  }
  if (t.stops[c]-- > 0) return;
  const who = townComes(w, t.stops[came]), q = t.stops[next] - 1;
  t.stops[c] = T(of.apart);
  if (q >= who.length) { t.stops[next] = 0; t.stops[c] = 0; return; }
  // out of the dark places nearest a wizard, one after the other, but never on top of one
  const from: [number, number, number][] = [];
  for (const m of run(w, 'shade')) { const d = wizardNear(w, m.x, m.y); if (d > 7 && !inLight(w, m.x, m.y)) from.push([d, m.x, m.y]); }
  if (!from.length) return;
  from.sort((u, v) => u[0] - v[0] || u[1] - v[1] || u[2] - v[2]);
  const [, x, y] = from[q % Math.min(3, from.length)], i = foe(w, who[q], x, y);
  if (i >= 0) { t.stop[i] = TOWN + 1; t.place[i] = 0; t.stops[next]++; }
}
/** With its shades gone, the town's lamps catch one after the other, and those the shades drank from burn up again. */
function lampsCatch(w: World): void {
  const h = w.trip!.heat;
  for (let n = 0; n < MAX_LAMPS; n++) if (h[n * 2] && lampLit(w, n)) h[n * 2]--;
  if (w.clock[0] % T(TRIP.town.dawns)) return;
  for (let n = 0; n < MAX_LAMPS; n++) if (lampAt(w, n) && !lampLit(w, n)) { w.trip!.lamps[n] = 1; h[n * 2] = h[n * 2 + 1] = 0; return; }
}
/** The party fell: those who had come last come again, all of them. */
function townAgain(w: World, came: number): void {
  const t = w.trip!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (townShade(w, i)) b.kind[i] = KIND.none;
  t.stops[slot(TOWN, SS.came)] = came; t.stops[slot(TOWN, SS.next)] = came || !layShades(w) ? 1 : 0;
}

/** The town's shades go for the nearest wizard, in the light or not; any other for the nearest who isn't in it. */
function shadeTarget(w: World, i: number): number {
  const b = w.bodies;
  const town = townShade(w, i);
  let best = -1, d = shadeWaiting(w, i) ? TRIP.town.sees : watchShade(w, i) ? WATCH.sees : Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || !alive(w, s) || (!town && inLight(w, b.x[s], b.y[s]))) continue;
    const e = len(b.x[s] - b.x[i], b.y[s] - b.y[i]);
    if (e < d) { d = e; best = s; }
  }
  return best;
}
/** A lit lamp whose light lies on shade i's straight way to a point: the next spot along that light's edge, on the shorter way round. */
function roundLight(w: World, i: number, x: number, y: number): Post | undefined {
  const b = w.bodies, ax = b.x[i], ay = b.y[i], dx = x - ax, dy = y - ay, l2 = dx * dx + dy * dy || 1;
  for (const m of lightsNow(w)) {
    const { r } = m;
    if (len(m.x - ax, m.y - ay) > r + 2.5) continue; // (far from it, straight on)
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
  if (watchShade(w, i)) {
    const g = shadePrey(w, i, to >= 0 ? len(b.x[to] - b.x[i], b.y[to] - b.y[i]) : Infinity);
    const at: Post | undefined = g >= 0 ? roundLight(w, i, b.x[g], b.y[g]) ?? [b.x[g], b.y[g]] : to < 0 ? shadeRound(w, i) : undefined;
    if (at) { const [x, y] = clearWay(w, b.x[i], b.y[i], at[0], at[1]) ? at : wayTo(w, i, at[0], at[1]); return at[2] === undefined ? [x, y] : [x, y, at[2]]; }
  }
  if (townShade(w, i) && (to >= 0 || lampOf(w, i) < 0)) return undefined;
  if (to >= 0) return roundLight(w, i, b.x[to], b.y[to]);
  const own = lampOf(w, i), m = own >= 0 ? lampAt(w, own) : undefined;
  if (m) { const a = (len(m.x - b.x[i], m.y - b.y[i]) > 1e-6 ? atan2Turns(b.y[i] - m.y, b.x[i] - m.x) : 0) + TRIP.circles.ahead; return [m.x + cosTurns(a) * ROUND, m.y + sinTurns(a) * ROUND, TRIP.circles.pace]; }
  let best: { x: number; y: number; r: number } | undefined, d = Infinity;
  for (const m of lightsNow(w)) { const e = len(m.x - b.x[i], m.y - b.y[i]); if (e < d) { d = e; best = m; } }
  if (!best) return undefined;
  const a = d > 1e-6 ? atan2Turns(b.y[i] - best.y, b.x[i] - best.x) : (i % 8) / 8, r = best.r + 0.8;
  return [best.x + cosTurns(a) * r, best.y + sinTurns(a) * r];
}

/** The lamps' land (lamps.ts): everything of the town's night is gone, and every lamp is dark. */
function dawn(w: World): void {
  const t = w.trip!;
  anew(w, TOWN, t.stops[slot(TOWN, SS.by)]); townHushed(w);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.ally && t.stop[i] === TOWN + 1) { w.bodies.kind[i] = KIND.none; t.stop[i] = 0; }
  if (taleEnded(w)) t.stops[slot(TOWN, SS.phase)] = STOP_PHASE.won;
}
/** Its lamps once the story is over: out until the animals have walked by (stag-walk.ts), and then alight for good. */
function burns(w: World): void { for (let n = 0; n < MAX_LAMPS; n++) { const m = lampAt(w, n); if (m) w.trip!.lamps[n] = walkDark(w, m.x, m.y) ? 0 : 1; } }
/** By day the lamps' town has only its people, and at night, until the story is over, its shades. True: nothing more of it this tick. */
function townByDay(w: World): boolean {
  const t = w.trip!, p = t.stops[slot(TOWN, SS.phase)], m = midOf(w, TOWN)!;
  if (taleEnded(w)) { if ((p !== STOP_PHASE.won || w.bodies.kind.some((q, i) => q === KIND.ally && t.stop[i] === TOWN + 1)) && wizardFallen(w, m) > MOVES.unseen) dawn(w); burns(w); return p !== STOP_PHASE.fight; }
  if (!isDark(w)) { if (p !== STOP_PHASE.ahead) dawn(w); return true; }
  if (p === STOP_PHASE.fight && wizardFallen(w, m) > TRIP.lay * TRIP.leaves) { dawn(w); return true; } // (its shades hunt nobody who has gone on without them)
  // (those who stand there by day are the same who wait by the lamp at night: they have to be gone first)
  return p === STOP_PHASE.ahead && crowdBody(w, 'calm-town') >= 0;
}
/** Would somebody at a point be in the stag's fight, the warlord's, Vidar's or the Landlord's? The first has no enemies to go by while the herd runs, and none of them has them in the road's own lists. */
export function stonesFight(w: World, x: number, y: number): boolean {
  const m = stagPhase(w) === STAG_PHASE.fight ? midOf(w, OLDSTONES) : undefined;
  return (!!m && len(x - m.x, y - m.y) < LAMPS.near) || fortFight(w, x, y) || mineFight(w, x, y) || lakeFight(w, x, y) || pitFight(w, x, y)
    || oathFight(w, x, y) || bellFight(w, x, y);
}
/** The old stones of the lamps' land: the fight is the stag's own (stag.ts), and the stop goes by it. */
function tickStones(w: World): void {
  const p = slot(OLDSTONES, SS.phase), now = stagPhase(w), st = w.trip!.stops;
  if (now === STAG_PHASE.over) { won(w, OLDSTONES); return; }
  st[p] = now === STAG_PHASE.quiet ? STOP_PHASE.ahead : now !== STAG_PHASE.fight ? STOP_PHASE.laid : byStones(w) ? STOP_PHASE.fight : STOP_PHASE.ahead;
  if (st[p] === STOP_PHASE.fight) { st[slot(OLDSTONES, SS.met)] = 1; feltAt(w, OLDSTONES); }
}

/** A stop whose fight is a story's own: the slope before the fort (war.ts), the mine (class-land.ts), the pit (sun-land.ts) or the lake (lakeside.ts). `now`: how that fight stands. */
function tickOwn(w: World, k: number, now: number): void {
  const p = slot(k, SS.phase), st = w.trip!.stops;
  if (now === STOP_PHASE.won) { won(w, k); return; }
  st[p] = now;
  if (now === STOP_PHASE.fight) { st[slot(k, SS.met)] = 1; feltAt(w, k); }
}

// ---- the road

/** The share of the road at which its marker nearest to a point lies. */
function nearestWay(w: World, m: Spot): number {
  const ways = run(w, 'way');
  let best = 0;
  for (let n = 1; n < ways.length; n++) if (len(ways[n].x - m.x, ways[n].y - m.y) < len(ways[best].x - m.x, ways[best].y - m.y)) best = n;
  return best / Math.max(1, ways.length - 1);
}
/** How far along the road the foremost wizard has ever been, 0 to 1, from the markers `way-<n>` laid evenly along it. A wide land has no one road: there it is how much of all its roads the party would have walked by now (wander). */
function along(w: World): number {
  const t = w.trip!, b = w.bodies;
  if (isWide(w)) return t.far[0];
  const ways = run(w, 'way');
  for (let n = 0; n < ways.length; n++) for (let s = 0; s < MAX_SEATS; s++) {
    if (w.seats.active[s] && len(b.x[s] - ways[n].x, b.y[s] - ways[n].y) < 24) t.far[0] = Math.max(t.far[0], n / Math.max(1, ways.length - 1));
  }
  // the track across the bend: past its middle they are as far as where it comes back to the road, so nothing waits on the part they left out
  const track = run(w, 'track'), end = track.length ? nearestWay(w, track[track.length - 1]) : 0;
  for (let n = Math.ceil(track.length / 2); n < track.length; n++) if (wizardNear(w, track[n].x, track[n].y) < 14) t.far[0] = Math.max(t.far[0], end);
  return t.far[0];
}
/** The hours of the road `w` is on; a day that didn't begin with the road is a prepared road's, so that it never goes back to a morning. */
const hoursOf = (w: World): readonly (readonly [number, number])[] => taleOf(w)?.hours ?? TRIP.hours[ownDay(w) || /^trip\d?$/.test(w.def.id) || markerOf(w.def, 'town') ? 0 : dealt(w.def.id, 'hours') % TRIP.hours.length];
function tickHour(w: World): void {
  const far = daysShare(w, along(w)), h = hoursOf(w);
  const p0 = nightPhase(w);
  if (p0 === NIGHT_PHASE.turns) sunSlept(w);
  const lid = p0 >= NIGHT_PHASE.lit && p0 <= NIGHT_PHASE.turns ? undefined : sunHour(w);
  if (lid !== undefined) { w.day!.pos[0] = lid; return; }
  if (nightHasHour(w)) return; // (evening, night and morning of a camp: night-camp.ts)
  let due: number = h[0][1];
  for (let k = 1; k < h.length; k++) if (far >= h[k - 1][0]) due = h[k - 1][1] + (h[k][1] - h[k - 1][1]) * Math.min(1, (far - h[k - 1][0]) / (h[k][0] - h[k - 1][0]));
  due = Math.max(due, cameAt(w));
  // (back to the road's hour where a camp was left with nobody having slept: its evening goes again)
  const p = w.day!.pos;
  p[0] = p[0] > due ? Math.max(due, p[0] - 1 / T(TRIP.hourBack)) : Math.min(due, p[0] + 1 / T(TRIP.hourTakes));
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
  const came = t.stops[slot(k, SS.came)];
  settle(w, k); watchAnew(w, k);
  if (k === TOWN) { townAgain(w, came); return; }
  if (w.trades) { w.trades.kind.fill(0); w.trades.of.fill(0); } // (nobody's bones lie there, if it starts over)
  if (k === STONES) dropThorns(w);
  if (k === GATED) darkGate(w);
  if (k === CARRIED) layHaul(w, midOf(w, k)!, WITH + k);
  let home = t.stops[slot(k, SS.fell)] >= TRIP.eases ? 2 : 0; // of those still standing: whoever has fallen stays down anyway
  for (let i = MAX_BODIES - 1; i >= MAX_SEATS; i--) {
    if (b.kind[i] !== KIND.enemy || t.stop[i] !== k + 1) continue;
    if (home && t.place[i] && LIGHT.includes(b.arch[i])) { b.kind[i] = KIND.none; home--; continue; }
    // (whom a horn blower or a beekeeper called goes again, and they can call as often as before)
    if (t.place[i] >= HELPERS.from + HELPERS.called) { b.kind[i] = KIND.none; continue; }
    if (ARCHETYPES[b.arch[i]].calls) b.slamX[i] = 0;
    if (closes(w, k, t.place[i]) || arrival(stopOf(w, k).crews[placeOf(w, i)![2]] ?? {}) === 2) { b.kind[i] = KIND.none; continue; }
    if (t.stops[slot(k, SS.fell)] >= TRIP.eases) b.maxHp[i] = ARCHETYPES[b.arch[i]].hp * tuned(w, b.arch[i])[0] * eased(w, k) * stout(w, k, t.place[i], b.arch[i]);
    b.hp[i] = b.maxHp[i]; b.burn[i] = 0;
    const el = placeOf(w, i)?.[4]; if (el && (elementOf(w, i) !== el || wardedAt(w, k) === i)) giveElement(w, i, el); // (one who turned to Fire, left alone, mends again)
  }
}
/** Whoever of stop k is far from their place, where nobody sees them go, is back at it: they had run for help, or were on their way to the fight. */
function sendHome(w: World, k: number): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || w.trip!.stop[i] !== k + 1 || k === TOWN || !lurks(w, i)) continue;
    const [x, y] = spot(w, i);
    if (len(b.x[i] - x, b.y[i] - y) < TRIP.strays || onScreen(w, b.x[i], b.y[i], 1) || onScreen(w, x, y, 1)) continue;
    b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0;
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
  if (nightLost(w)) return;
  nightSpent(w);
  // the fight they fell in is the nearest one still on; one they had run past stays as it is
  let k = -1, d = Infinity;
  for (let n = 0; n < ALL; n++) { const m = midOf(w, n), e = m ? Math.min(wizardFallen(w, m), n === CARRIED && held(w) ? wizardFallen(w, sledgeNow(w)!) : Infinity) : Infinity; if (t.stops[slot(n, SS.phase)] === STOP_PHASE.fight && e < TRIP.lay && e < d) { d = e; k = n; } }
  if (k >= 0 && ++t.stops[slot(k, SS.fell)] >= TRIP.eases) t.stops[slot(k, SS.by)] = Math.max(MOVES.least, t.stops[slot(k, SS.by)] - 1);
  if (k === OLDSTONES) restart(w);
  if (k === FORT) warAgain(w);
  if (k === MINE) mineAgain(w);
  if (k === DROWNED) lakeAgain(w);
  if (k === PIT) pitAgain(w);
  if (w.oath) oathAgain(w, k);
  bellAgain(w, k);
  if (k >= 0) { resetFight(w, k); ahead(w, -1); if (k === GATED && gateOpen(w)) won(w, k); } // (what the stone opened stays open, and nobody is left there)
  // (a stop with a far side has them get up on the side they fell nearer to)
  const far = k >= 0 && k < STOPS.length ? markerOf(w.def, `behind-${STOPS[k].id}`) : undefined, side = far && wizardFallen(w, far) < wizardFallen(w, markerOf(w.def, `before-${STOPS[k].id}`)!) ? 'behind' : 'before';
  wholeAgain(w);
  rickAgain(w, RICK_ROAD);
  if (barnAgain(w) && k < 0) { standAt(w, 'before-calm-barn'); forgetFalls(w); return; }
  if (k >= 0) standAt(w, k < STOPS.length ? `${side}-${STOPS[k].id}` : `way-${isWide(w) ? nextWays(w, wayAt(w, k))[0] : Math.max(0, wayAt(w, k) - 1)}`); // (on quiet road they get up where they lie)
  if (k >= 0) sendHome(w, k);
  forgetFalls(w);
}

/** Has the party left the fight at stop k, which stands at m, and everybody in it far behind? */
function shakenOff(w: World, k: number, m: Spot): boolean {
  if (wizardFallen(w, m) <= TRIP.lay * TRIP.leaves) return false;
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && b.kind[i] === KIND.enemy && alive(w, i) && wizardFallen(w, { x: b.x[i], y: b.y[i] }) < TRIP.loses) return false;
  return true;
}
/** On a wide land the day goes by the ground covered, wherever that is: `u` more, for each of the party on average. */
function wander(w: World, u: number): void {
  if (isWide(w)) w.trip!.far[0] = Math.min(1, w.trip!.far[0] + u / (run(w, 'way').length * TRIP.wayApart));
}
function director(w: World): void {
  const t = w.trip!;
  tickJoined(w);
  tickSink(w);
  tickFires(w);
  tickHour(w);
  const yoked = yokeHolds(w);
  if (allDown(w) && !yoked) { holdHaul(w); if (++t.down[0] >= T(TRIP.again)) { t.down[0] = 0; again(w); } return; }
  t.down[0] = 0;
  if (tickNight(w)) { w.enc.state[0] = w.enc.state[1] = 1; tickTired(w, nightPhase(w) === NIGHT_PHASE.fight); return; } // (the road's own fights wait for the morning)
  tickOnward(w);
  if (GATED >= 0 && midOf(w, GATED)) tickGate(w, t.stops[slot(GATED, SS.phase)] === STOP_PHASE.fight);
  let fight = 0, close = false;
  for (const k of stopsOf(w)) {
    const p = slot(k, SS.phase), m = midOf(w, k);
    if (m && k === TOWN && inLamps(w) && townByDay(w)) continue;
    if (m && k === TOWN && t.stops[p] === STOP_PHASE.won && !(inLamps(w) && taleEnded(w))) lampsCatch(w);
    if (!m || t.stops[p] === STOP_PHASE.won) continue;
    if (k === OLDSTONES) { tickStones(w); if (t.stops[p] === STOP_PHASE.fight) { fight = 1; close = true; } continue; }
    if (k === FORT || k === MINE || k === PIT || k === DROWNED) { if (k === FORT ? inWar(w) : k === MINE ? inClass(w) : k === PIT ? inSun(w) : inLakeTale(w)) { tickOwn(w, k, k === FORT ? fortPhase(w) : k === MINE ? minePhase(w) : k === PIT ? pitPhase(w) : lakePhase(w)); if (t.stops[p] === STOP_PHASE.fight) { fight = 1; close = true; } } continue; }
    const sworn = w.oath ? oathPhase(w, k) : w.bell ? bellPhase(w, k) : undefined;
    if (sworn === STOP_PHASE.won && !t.stops[slot(k, SS.met)]) { t.stops[p] = STOP_PHASE.won; continue; } // (they left when he fell, and nobody had met them)
    if (sworn !== undefined) { tickOwn(w, k, sworn); if (t.stops[p] === STOP_PHASE.fight) { fight = 1; close = true; } continue; }
    if (k < STOPS.length && isCalm(STOPS[k])) { t.stops[p] = STOP_PHASE.won; continue; }
    const own = w.furrow ? furrowStop(w, k) : undefined;
    if (own) { if (own === 'over') won(w, k); continue; }
    if (t.stops[p] === STOP_PHASE.laid && staysOn(w, k) && unseen(w, k)) {
      clearStop(w, k); t.stops[p] = STOP_PHASE.ahead;
      if (k === CARRIED) { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.ally && t.stop[i] === WITH + k) { w.bodies.kind[i] = KIND.none; t.stop[i] = 0; } t.haul.fill(0); } // (let off the sledge, and home)
    }
    if (t.stops[p] === STOP_PHASE.ahead && k < STOPS.length && taleEnded(w) && taleOf(w)!.over.includes(STOPS[k].id)) { t.stops[p] = STOP_PHASE.won; continue; } // (they left when he fell)
    if (t.stops[p] === STOP_PHASE.ahead && spadeSpent(w, k)) { t.stops[p] = STOP_PHASE.won; continue; }
    if (t.stops[p] === STOP_PHASE.ahead) { if (wizardNear(w, m.x, m.y) < TRIP.lay) layStop(w, k); continue; }
    if (t.stops[p] === STOP_PHASE.fight) feltAt(w, k);
    if (k === TOWN) tickTown(w); else tickStop(w, k);
    if (t.stops[p] === STOP_PHASE.fight && k !== TOWN && w.clock[0] % T(1) === 0 && shakenOff(w, k, m)) { if (k === GATED && gateOpen(w)) { won(w, k); continue; } const fell = t.stops[slot(k, SS.fell)], hard = t.stops[slot(k, SS.hard)]; anew(w, k, t.stops[slot(k, SS.by)], t.stops[slot(k, SS.help)], haulPhase(w) === HAUL_PHASE.gone); t.stops[slot(k, SS.fell)] = fell; t.stops[slot(k, SS.hard)] = hard; continue; }
    if (t.stops[p] === STOP_PHASE.fight) { fight = 1; close ||= wizardNear(w, m.x, m.y) < TRIP.lay; }
    // (one they went past, never fought, is laid again when they come back: a wide land has more people than there is room for at once)
    else if (k !== TOWN && t.stops[p] === STOP_PHASE.laid && !t.stops[slot(k, SS.met)] && wizardFallen(w, m) > TRIP.lay * TRIP.leaves) { clearStop(w, k); t.stops[p] = STOP_PHASE.ahead; }
  }
  w.enc.state[0] = 1; // the downed stay down until a friend heals them (sink.ts)
  tickGoing(w);
  tickSells(w);
  tickChair(w, CHAIR_ROAD);
  hisRun(w);
  if (inLakeTale(w)) lakeRuns(w);
  tickNeighbours(w, taleEnded(w) && !villageWaits(w));
  if (tickBarn(w, () => run(w, 'way'), (arch, x, y) => foe(w, arch, x, y))) { const k = named('camp'), p = slot(k, SS.phase); if (t.stops[p] === STOP_PHASE.laid && unseen(w, k)) { clearStop(w, k); t.stops[p] = STOP_PHASE.ahead; } } // (the camp has fewer in it now)
  tickRick(w, RICK_ROAD);
  if (chairFights(w) || barnFights(w) || yoked) { fight = 1; close = true; }
  w.enc.state[1] = fight;
  wander(w, tickTired(w, close)); // (a fight left behind doesn't count)
}

/** What the hay (rick.ts) needs of the road: Pots as he stands there. */
const RICK_ROAD: RickRoad = {
  pots: (w) => { const k = named('potmakers'), n = stopOf(w, k).leads?.n ?? -1; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.trip!.place[i] === n && w.bodies.kind[i] === KIND.enemy && alive(w, i)) return i; return -1; },
  won: (w) => w.trip!.stops[slot(named('potmakers'), SS.phase)] === STOP_PHASE.won,
};
/** What the chief's chair (chair.ts) needs of the road. */
const CHAIR_ROAD: ChairRoad = {
  middle: midOf, fights: (w, k) => w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.fight, laid: (w, k) => { const p = w.trip!.stops[slot(k, SS.phase)]; return p === STOP_PHASE.laid || p === STOP_PHASE.fight; },
  won: (w, k) => w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won, met: (w, k) => !!w.trip!.stops[slot(k, SS.met)],
  foe: (w, arch, x, y, k) => foe(w, arch, x, y, 0, k),
  extra: (w, i, k, quiet) => { const u = slot(k, SS.up), was = w.trip!.stops[u]; called(w, k, i); if (quiet) w.trip!.stops[u] = was; },
  rouse: (w, k) => { w.trip!.stops[slot(k, SS.up)] |= (1 << HELPERS.crew) | (1 << HELPERS.here); },
  win: (w, k) => {
    const p = slot(k, SS.phase), on = w.trip!.stops[p] === STOP_PHASE.fight;
    if (w.trip!.stops[p] === STOP_PHASE.won) return;
    if (unseen(w, k)) clearStop(w, k);
    else for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy) chairTakes(w, i);
    if (on) won(w, k); else w.trip!.stops[p] = STOP_PHASE.won;
  },
  ways: (w) => run(w, 'way'),
};
/** Can stop k still be changed: no fight is on there, and no wizard is near enough to see it happen. */
function unseen(w: World, k: number): boolean {
  const m = w.trip && k >= 0 ? midOf(w, k) : undefined;
  return !!m && w.trip!.stops[slot(k, SS.phase)] !== STOP_PHASE.fight && wizardFallen(w, m) > MOVES.unseen;
}
/** Stop k as if nobody had come yet, made bigger or smaller by `by`, its runner to fetch `help`; `keep`: whoever was carried off stays gone. */
function anew(w: World, k: number, by: number, help: number = HELP.usual, keep = false): void {
  clearStop(w, k);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.ally && (w.trip!.stop[i] === OUT + k || w.trip!.stop[i] === WITH + k)) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; } // (back behind their doors)
  if (k === TOWN) { w.trip!.lamps.fill(0); w.trip!.heat.fill(0); }
  if (k === CARRIED && !keep) w.trip!.haul.fill(0);
  if (k === STONES) dropThorns(w);
  if (k === GATED) newGate(w);
  w.trip!.stops.fill(0, slot(k, 0), slot(k + 1, 0));
  w.trip!.stops[slot(k, SS.by)] = by; w.trip!.stops[slot(k, SS.help)] = help;
}
/** Is added stop k's place free: never used, or beaten? */
const gone = (w: World, k: number): boolean => k >= STOPS.length && (!midOf(w, k) || w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won);
/** Can a crew wait at `way-<way>`: ahead of the party (on a wide land anywhere), out of its sight, and away from every other fight? */
function fits(w: World, way: number): boolean {
  const ways = run(w, 'way'), m = ways[way];
  if (!m || (!isWide(w) && way / (ways.length - 1) <= w.trip!.far[0]) || wizardFallen(w, m) <= MOVES.unseen) return false;
  for (let k = 0; k < ALL; k++) { const c = gone(w, k) ? undefined : midOf(w, k); if (c && len(c.x - m.x, c.y - m.y) < MOVES.apart) return false; }
  return true;
}
/** Spots are told apart by five bits (cheats.ts GM_ARG), so on a land with more road markers than that only every so many is one. */
const SPOTS = 32;
const spotEvery = (w: World): number => Math.max(1, Math.ceil(run(w, 'way').length / SPOTS));
/** The spots by the road a crew can wait at now: `id` is what moves.add takes, `far` how far along the road it is, 0 to 1. */
export const addSpots = (w: World): { id: number; x: number; y: number; far: number }[] => {
  const each = spotEvery(w);
  return w.trip ? run(w, 'way').flatMap((m, n, all) => (n % each === 0 && fits(w, n) ? [{ id: n / each, x: m.x, y: m.y, far: n / (all.length - 1) }] : [])) : [];
};
/** A stop as a game master sees it: `id` its own, or an added one's crew; `spot` an added one's (addSpots); `size` as in moves.scale; `foes` who are there, or who would be, with those a runner can still fetch, `coming` of them; `later` how many more may come by themselves once it has begun; `help` as in moves.help. */
export interface StopNow { k: number; id: string; spot: number; phase: number; /** Has the party fought there? */ met: boolean; size: number; foes: number; coming: number; later: number; runner: Errand; help: number; x: number; y: number }
/** Every stop of the road, and the added ones there have been, in no order of the road. */
export function stopsNow(w: World): StopNow[] {
  const out: StopNow[] = [];
  for (let k = 0; w.trip && k < ALL; k++) {
    const m = midOf(w, k);
    if (!m) continue;
    const s = stopOf(w, k), phase = w.trip.stops[slot(k, SS.phase)], waits = k === TOWN ? townComes(w, 0).length : comers(w, k).length, coming = toFetch(w, k).length;
    out.push({ k, id: s.id, spot: k < STOPS.length ? -1 : (w.trip.added[(k - STOPS.length) * 2] - 1) / spotEvery(w), phase, met: !!w.trip.stops[slot(k, SS.met)], size: w.trip.stops[slot(k, SS.by)], foes: (phase === STOP_PHASE.ahead ? waits : left(w, k)) + coming, coming, later: k === TOWN ? (phase === STOP_PHASE.won ? 0 : townLater(w).length) : later(w, k).length, runner: errand(w, k), help: w.trip.stops[slot(k, SS.help)], x: m.x, y: m.y });
  }
  return out;
}
/** The town's shades who are still to come: the rest of those coming now, and every later time's. */
const townLater = (w: World): number[] => { const { stops } = w.trip!, now = stops[slot(TOWN, SS.came)], next = stops[slot(TOWN, SS.next)]; return TRIP.town.comes.flatMap((_, k) => (k > now ? townComes(w, k) : k === now && next ? townComes(w, k).slice(next - 1) : [])); };

/** A kind of enemy at a stop: how many, `coming` of them only if a runner fetches them and `later` of them once it has begun, and what one of them has, tuned as they are. */
export interface FoesAt { arch: number; n: number; coming: number; later: number; health: number; damage: number; speed: number }
export function foesAt(w: World, k: number): FoesAt[] {
  const out: FoesAt[] = [], b = w.bodies;
  if (!w.trip || !midOf(w, k)) return out;
  const one = (arch: number, health: number, hurts: number, speed: number, coming = 0, after = 0): void => {
    let f = out.find((o) => o.arch === arch);
    if (!f) out.push(f = { arch, n: 0, coming: 0, later: 0, health: 0, damage: 0, speed: 0 });
    const a = ARCHETYPES[arch], mean = (was: number, now: number): number => (was * f.n + now) / (f.n + 1);
    f.health = mean(f.health, health); f.damage = mean(f.damage, a.damage * hurts); f.speed = mean(f.speed, a.speed * speed); f.n++; f.coming += coming; f.later += after;
  };
  if (w.trip.stops[slot(k, SS.phase)] === STOP_PHASE.ahead) {
    const kinds = k === TOWN ? townComes(w, 0) : comers(w, k).map((c) => c.arch);
    for (const arch of kinds) { const [hp, hurts, speed] = tuned(w, arch); one(arch, ARCHETYPES[arch].hp * hp, hurts, speed); }
  } else for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (w.trip.stop[i] !== k + 1 || b.kind[i] !== KIND.enemy || !alive(w, i) || standsBy(b.arch[i])) continue;
    // (a guard on his round walks slower than he fights)
    one(b.arch[i], b.maxHp[i], b.dmgMult[i], lurks(w, i) ? tuned(w, b.arch[i])[2] : b.speedMult[i]);
  }
  for (const { arch } of toFetch(w, k)) { const [hp, hurts, speed] = tuned(w, arch); one(arch, ARCHETYPES[arch].hp * hp, hurts, speed, 1); }
  for (const { arch } of later(w, k)) { const [hp, hurts, speed] = tuned(w, arch); one(arch, ARCHETYPES[arch].hp * hp, hurts, speed, 0, 1); }
  if (k === TOWN && w.trip.stops[slot(k, SS.phase)] !== STOP_PHASE.won) for (const arch of townLater(w)) { const [hp, hurts, speed] = tuned(w, arch); one(arch, ARCHETYPES[arch].hp * hp, hurts, speed, 0, 1); }
  return out.sort((p, q) => q.n - p.n || p.arch - q.arch);
}

/** The size the stops still ahead have grown to, or shrunk: the mean of theirs. */
function sizeAhead(w: World): number {
  let n = 0, all = 0;
  for (let k = 0; k < STOPS.length; k++) if (midOf(w, k) && !isCalm(STOPS[k]) && w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.ahead) { n++; all += w.trip!.stops[slot(k, SS.by)]; }
  return n ? Math.round(all / n) : 0;
}
/** The stop of that name, or the crew added at that spot (addSpots), one still there before one that is beaten; -1 for neither. */
export function placeAt(w: World, at: string | number): number {
  if (typeof at === 'string') return named(at);
  const all = stopsNow(w).filter((s) => s.spot === at);
  return (all.find((s) => s.phase !== STOP_PHASE.won) ?? all[0])?.k ?? -1;
}

/** Has the party been to stop k: is it fought, or, by the road, has anybody come as far as the road to it begins? One off the road they must have fought. */
function reached(w: World, k: number): boolean {
  if (w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.fight || w.trip!.stops[slot(k, SS.met)]) return true;
  return !STOPS[k].offRoad && !isWide(w) && w.trip!.far[0] >= nearestWay(w, markerOf(w.def, `before-${STOPS[k].id}`)!);
}

/**
 * why: code/2026-12-25-moves-on-the-trip
 * The moves a game master has, made between two steps of play. Each says whether it could be done: never in a fight, or where a wizard would see it. */
export const moves = {
  /** A stop, or the crew added at a spot, comes back as it was, whatever became of it. */
  reset: (w: World, at: string | number): boolean => { const k = placeAt(w, at); if (!unseen(w, k)) return false; anew(w, k, 0); return true; },
  /** A stop, or an added crew, is passed by: nobody waits there. */
  skip: (w: World, at: string | number): boolean => { const k = placeAt(w, at); if (!unseen(w, k)) return false; anew(w, k, 0); if (k === TOWN) w.trip!.lamps.fill(1); w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won; return true; },
  /** A stop nobody has beaten gets bigger or smaller: each step up is what a friend more would bring, each step down two goblins fewer (MOVES.least to most, 0 as it was). */
  scale: (w: World, id: string, by: number): boolean => { const k = named(id); if (!unseen(w, k) || w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won) return false; anew(w, k, Math.max(MOVES.least, Math.min(MOVES.most, Math.round(by))), w.trip!.stops[slot(k, SS.help)]); return true; },
  /** Whoever runs for help at stop k (a named one, or an added crew) fetches crew `help` - 1 besides those he always does; or nobody runs (HELP). */
  help: (w: World, k: number, help: number): boolean => {
    if ((k < STOPS.length && !STOPS[k]?.runner) || !unseen(w, k) || w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won || !(CREWS[help - 1] || help === HELP.usual || help === HELP.none)) return false;
    if (k >= STOPS.length && !nextWays(w, wayAt(w, k)).length) return false; // (nowhere to run)
    anew(w, k, w.trip!.stops[slot(k, SS.by)], help);
    return true;
  },
  /** A crew (CREWS) waits at a spot by the road (addSpots), as big as the stops ahead have grown. */
  add: (w: World, crew: number, spot: number): boolean => {
    const t = w.trip, way = spot * spotEvery(w);
    if (!t || !CREWS[crew] || !fits(w, way)) return false;
    let free = STOPS.length;
    while (free < ALL && !gone(w, free)) free++;
    if (free === ALL) return false;
    anew(w, free, sizeAhead(w));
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
    // (the town's shades come more than once while it is on, so they would change under the party's hands)
    if (arch === ARCH.shade && t.stops[slot(TOWN, SS.phase)] === STOP_PHASE.fight) return false;
    t.foes[f * FOE_STATS.length + stat] = by;
    const [hp, dmg, speed] = tuned(w, arch);
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
      const k = t.stop[i] - 1;
      if (b.kind[i] !== KIND.enemy || b.arch[i] !== arch || k < 0 || k >= ALL || t.stops[slot(k, SS.phase)] !== STOP_PHASE.laid) continue;
      b.hp[i] = b.maxHp[i] = ARCHETYPES[arch].hp * hp * eased(w, k) * stout(w, k, t.place[i], arch); b.dmgMult[i] = dmg; b.speedMult[i] = speed;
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
const does = (w: World, i: number, what: number): boolean => !!((placeOf(w, i)?.[3] ?? 0) & what);
/** The way of somebody in the fight who is so far from every wizard that no field leads there (nav.ts), with rock between: to the road at the stop, while that brings them nearer. why: code/2026-12-29-help-finds-the-fight */
function roundRock(w: World, i: number): Post | undefined {
  const b = w.bodies, k = w.trip!.stop[i] - 1, p = nearestWizard(w, i);
  if (p < 0 || b.ai[i] !== AI.approach || k === TOWN || stopOf(w, k).with || route(w, i, p) !== WAY.away || clearWay(w, b.x[i], b.y[i], b.x[p], b.y[p])) return undefined;
  const m = run(w, 'way')[wayAt(w, k)]; // (the middle of a stop may lie on rock: a mound, a pit)
  if (len(b.x[i] - m.x, b.y[i] - m.y) < Math.max(TRIP.there, len(b.x[p] - m.x, b.y[p] - m.y))) return undefined;
  const to = wayTo(w, i, m.x, m.y);
  return len(to[0] - b.x[i], to[1] - b.y[i]) > 0.5 ? to : undefined;
}
/** The way of whoever goes round: past the wizard on the side they are on, to beyond them, seen from the rest of the stop. Undefined once there, or with no clear way: then they fight like anybody. */
function goesRound(w: World, i: number): Post | undefined {
  const t = w.trip!, b = w.bodies, k = t.stop[i] - 1, f = TRIP.flank, p = nearestWizard(w, i);
  if (p < 0 || b.ai[i] !== AI.approach || t.stops[slot(k, SS.t)] > T(f.most)) return undefined;
  let gx = 0, gy = 0, n = 0;
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (t.stop[j] === k + 1 && b.kind[j] === KIND.enemy && alive(w, j) && !lurks(w, j) && !running(w, j) && !does(w, j, ROUND_YOU)) { gx += b.x[j]; gy += b.y[j]; n++; }
  if (!n) return undefined;
  const px = b.x[p] + b.vx[p] * f.ahead, py = b.y[p] + b.vy[p] * f.ahead, ax = gx / n - px, ay = gy / n - py, al = len(ax, ay), rx = b.x[i] - px, ry = b.y[i] - py;
  if (al < 1 || len(b.x[i] - b.x[p], b.y[i] - b.y[p]) < f.near) return undefined;
  const ux = ax / al, uy = ay / al, front = rx * ux + ry * uy, side = rx * uy - ry * ux < 0 ? -1 : 1;
  if (front < -f.near) return undefined;
  const x = front > 1 ? px + uy * side * f.wide : px - ux * f.past, y = front > 1 ? py - ux * side * f.wide : py - uy * f.past;
  return clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : undefined;
}
/** Where an archer stays: on their own ground, while the wizard is in their range from there and no other archer has it (hunt.ts). */
function ownGround(w: World, i: number, t: number): [number, number] | undefined {
  const k = w.trip!.stop[i] - 1;
  if (k < 0 || k >= STOPS.length || t >= MAX_SEATS || w.trip!.place[i] >= HELPERS.from || arrival(stopOf(w, k).crews[placeOf(w, i)?.[2] ?? 0] ?? {})) return undefined;
  const [x, y] = spot(w, i), d = len(w.bodies.x[t] - x, w.bodies.y[t] - y);
  return d > TRIP.holds[0] && d < TRIP.holds[1] && !taken(w, i, x, y) ? [x, y] : undefined;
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
/** Does body i of a stop pass its time (idles) until it notices somebody: it has no work, no round, no walk, and doesn't lie in wait. */
function idler(w: World, i: number): boolean {
  if (isShade(w, i) || w.trip!.place[i] >= HELPERS.from || does(w, i, WORKS)) return false;
  const c = stopOf(w, w.trip!.stop[i] - 1).crews[placeOf(w, i)![2]];
  return !c?.rounds && !c?.walks && !c?.hides;
}
/** Where body i notices from: an idler by its place from there, so that no stroll starts a fight with somebody who has come no nearer. */
function looksFrom(w: World, i: number): [number, number] {
  const x = w.bodies.x[i], y = w.bodies.y[i];
  if (!idler(w, i)) return [x, y];
  const at = spot(w, i);
  return len(at[0] - x, at[1] - y) > TRIP.idles.roams + 1.5 ? [x, y] : at;
}
/** A share, 0 to 1, that belongs to somebody of a stop and to `what`. */
const chance = (w: World, i: number, what: number): number => { let h = Math.imul(w.trip!.stop[i] * 256 + w.trip!.place[i] + 1, 0x9e3779b1) ^ Math.imul(what + 1, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); return ((h ^ (h >>> 12)) >>> 0) / 4294967296; };
/** Who stays by their place while they wait: they guard it, or what they have is heavy. And who has nothing to walk it with. */
const POSTED: readonly number[] = [ARCH.shieldbearer, ARCH.wheeler, ARCH.brute, ARCH.carrier, ARCH.shaman, ARCH.caster, ARCH.necromancer, ARCH.cultPriest, ARCH.deadKnight, ARCH.drummer, ARCH.beekeeper];
/**
 * What somebody does whose place is (x, y) and who hasn't noticed anybody (TRIP.idles). It follows from the clock and who they are,
 * so nothing is kept. Between two walks they stand where they are, not on their exact spot: in a crowd they would keep shoving
 * each other off it.
 * why: code/2026-12-27-waiting-is-not-standing-still
 */
function idles(w: World, i: number, x: number, y: number): Rest {
  const b = w.bodies, of = TRIP.idles, arch = b.arch[i], bx = b.x[i], by = b.y[i];
  if (standsBy(arch) || arch === ARCH.boltcart || wizardNear(w, bx, by) > of.shown) return [x, y];
  const beat = Math.round(T(of.beat + of.more * chance(w, i, 0))), now = w.clock[0] + Math.floor(beat * chance(w, i, 1)), n = Math.floor(now / beat), into = now - n * beat;
  const out = chance(w, i, n * 5 + 2) < 0.7, a = chance(w, i, n * 5 + 3), r = (POSTED.includes(arch) ? of.posted : of.roams) * (0.6 + 0.4 * chance(w, i, n * 5 + 4));
  const tx = x + cosTurns(a) * r, ty = y + sinTurns(a) * r;
  // (one who was driven far off goes back whatever the time)
  if (len(bx - x, by - y) > of.roams + 1.5) return [x, y, of.pace, 0];
  // (whoever has got there stays until they are shoved well off it: a brute strolling past had them step and stop every tick)
  const there = len(b.vx[i], b.vy[i]) > 0.05 ? 0.4 : 0.7;
  if (out && into < beat * 0.6 && len(bx - tx, by - ty) > there && clearWay(w, bx, by, tx, ty)) return [tx, ty, of.pace, 0];
  let near: number = of.talks, face = chance(w, i, n * 5 + (into < beat * 0.8 ? 5 : 6));
  if (a < 0.6) workAdd('idle mates', MAX_BODIES - MAX_SEATS);
  if (a < 0.6) for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    if (j === i || w.trip!.stop[j] !== w.trip!.stop[i] || b.kind[j] !== KIND.enemy || !alive(w, j)) continue;
    const d = len(b.x[j] - bx, b.y[j] - by);
    if (d < near && d > 1e-6) { near = d; face = atan2Turns(b.y[j] - by, b.x[j] - bx); }
  }
  return [bx, by, of.pace, face];
}
/** Where an enemy goes that isn't after a wizard: on its errand; or, if it hasn't noticed anybody, at its place, or somewhere on a guard's round. */
function post(w: World, i: number): Rest | undefined {
  if (isShade(w, i)) return shadeWaits(w, i);
  const carried = chairPost(w, i);
  if (carried) return carried;
  const silver = barnPost(w, i);
  if (silver) return silver;
  if (w.night && w.trip!.stop[i] === NIGHT_VISITOR) return nightStartled(w, i);
  const bell = w.furrow && bellPost(w, i, lurks(w, i));
  if (bell) return bell;
  if (running(w, i)) return runsTo(w, i, runsWhere(w, w.trip!.stop[i] - 1, runnerOf(w, w.trip!.stop[i] - 1)!.to));
  if (!lurks(w, i) && w.trip!.stop[i] && w.trip!.place[i] >= HELPERS.from) return cameFor(w, i);
  if (!lurks(w, i) && w.trip!.stop[i] === CARRIED + 1) { const to = haulPost(w, i, does(w, i, BESIDE)); if (to) return to; }
  if (!lurks(w, i)) return w.trip!.stop[i] && w.trip!.stop[i] <= ALL ? (roundRock(w, i) ?? (does(w, i, ROUND_YOU) ? goesRound(w, i) : undefined)) : undefined;
  const [, , crew] = placeOf(w, i)!, [x, y] = spot(w, i), k = w.trip!.stop[i] - 1;
  if (does(w, i, WORKS)) return undefined; // at its log (log)
  if (stopOf(w, k).crews[crew]?.carries) return [x, y, Math.min(1, len(x - w.bodies.x[i], y - w.bodies.y[i]) / 0.6)]; // (in step with what they carry)
  const look = stopOf(w, k).faces, to = look && markerOf(w.def, look);
  if (to && !stopOf(w, k).crews[crew]?.rounds) return [x, y, TRIP.idles.pace, atan2Turns(to.y - w.bodies.y[i], to.x - w.bodies.x[i])];
  if (!stopOf(w, k).crews[crew]?.rounds) return idler(w, i) ? idles(w, i, x, y) : [x, y];
  const f = midOf(w, k)!, half = T(TRIP.round.secs / 2), q = (w.clock[0] % (2 * half)) / half, u = q < 1 ? q : 2 - q, a = (w.trip!.place[i] ? 1 : -1) * u * TRIP.round.turns;
  const cos = cosTurns(a), sin = sinTurns(a), dx = x - f.x, dy = y - f.y;
  const tx = f.x + dx * cos - dy * sin, ty = f.y + dx * sin + dy * cos;
  return [tx, ty, Math.min(1, len(tx - w.bodies.x[i], ty - w.bodies.y[i]) / 2)]; // (slower the nearer to it: at one pace they were on it every other tick, and stopped)
}
/** Where one who works keeps hitting what lies there. */
const log = (w: World, i: number): [number, number] | undefined => (!isShade(w, i) && lurks(w, i) && does(w, i, WORKS) ? spot(w, i) : undefined);

/** The stop at whose work body i is, for whoever wants to hear it: `cutters`, `diggers`; undefined for anybody else. */
export const worksAt = (w: World, i: number): string | undefined => (w.trip && w.bodies.hp[i] > 0 && log(w, i) ? STOPS[w.trip.stop[i] - 1]?.id : undefined);

/** Which way what they are at lies, from (x, y): the nearest of the room's markers `<stop>-at-<n>`, or undefined where a stop has none. */
function workFrom(w: World, k: number, x: number, y: number): number | undefined {
  let best = Infinity, to: number | undefined;
  for (const m of k >= 0 && k < STOPS.length ? run(w, `${STOPS[k].id}-at`) : []) { const d = len(m.x - x, m.y - y); if (d < best) { best = d; to = atan2Turns(m.y - y, m.x - x); } }
  return to;
}

/** How tired a whole road played with its fights makes a party, for the starts part-way. */
const WORN = 0.88;
/** A start part-way: what lies behind it is over. (Whoever comes to the cart by the road has left the camp alone.) */
const from = (id: string, name: string, done: number, far: number): Checkpoint => ({
  id, name,
  apply: (w) => { for (let k = 0; k < done; k++) if (id !== 'ambush' || STOPS[k].id !== 'camp') w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won; if (done > TOWN) { w.trip!.lamps.fill(1); standTown(w); } standAt(w, `before-${id}`); w.trip!.far[0] = far; setTired(w, far * WORN); let was = -1; while (was !== w.day!.pos[0]) { was = w.day!.pos[0]; tickHour(w); } },
});

/** Which stops are beaten (2: and were fought), how much bigger or smaller those ahead have grown, how much of the day is walked, and what else of the road is for good. */
const ROAD_DEEDS: Deeds = {
  id: 'road',
  keep: (w) => {
    const t = w.trip!, out: Kept = { far: Math.round(t.far[0] * 60000), gone: +(haulPhase(w) === HAUL_PHASE.gone), gate: gateKept(w), given: w.items?.got[GOT.given] ?? 0 };
    STOPS.forEach((s, k) => {
      if (isCalm(s) || !midOf(w, k)) return;
      if (t.stops[slot(k, SS.phase)] === STOP_PHASE.won) out[`won.${s.id}`] = t.stops[slot(k, SS.met)] ? 2 : 1; else if (t.stops[slot(k, SS.by)]) out[`size.${s.id}`] = SIZES + t.stops[slot(k, SS.by)];
    });
    return out;
  },
  bring: (w, had) => {
    const t = w.trip!;
    t.far[0] = Math.min(1, had('far') / 60000);
    if (had('gone')) haulGone(w);
    if (w.items) w.items.got[GOT.given] = +(had('given') > 0);
    gateHad(w, had('gate'));
    STOPS.forEach((s, k) => {
      if (isCalm(s) || !midOf(w, k)) return;
      const won = had(`won.${s.id}`), size = had(`size.${s.id}`);
      if (size) t.stops[slot(k, SS.by)] = Math.max(MOVES.least, Math.min(MOVES.most, size - SIZES));
      if (!won) return;
      t.stops[slot(k, SS.phase)] = STOP_PHASE.won; t.stops[slot(k, SS.met)] = +(won > 1);
      if (k === TOWN) { t.lamps.fill(1); standTown(w); }
    });
  },
};
/** What a stop's size is kept as more than, since it can be less than none. */
const SIZES = 100;

const ANOTHER = { room: 'wide' } as const;
export const TRIP_MODE: Mode = withBell(withOath(withLake(withSun(withFurrow(withClass(withWar(withLamps(withEnemyMagic(withVillagers({
  id: 'trip',
  shaping: true,
  hunts: true,
  wades: true,
  navRoom: false,
  state: (w) => { w.trip = newTrip(); w.rafts = w.terrain.current ? newRafts() : null; w.pack = newPack(); w.items = newItems(MAX_SEATS); w.night = newNight(); w.wilds = newSinks(); w.tired = newTired(MAX_SEATS); w.moment = newMoment(MAX_SEATS); w.day = newDay(); w.day.pos[0] = hoursOf(w)[0][1]; w.day.pos[1] = 1; },
  setup: () => {},
  bring: (w, party) => { if (party.road) { onwardBring(w, party.road); deedsBring(w, party.road[5] ?? []); } },
  deeds: () => [ROAD_DEEDS, CHAIR_DEEDS, BARN_DEEDS, RICK_DEEDS],
  /** Off by a road that leaves the land, into any other wide one. */
  leaveTo: (w) => (leftLand(w) ? ANOTHER : undefined),
  director,
  /** What the opening leaves a wizard with. How they grow after it isn't settled. */
  runeMax: (w, i, id) => ROUTE[elementName(id) as keyof typeof ROUTE],
  runeGift: nightRunes,
  hands: nightHands,
  extraLife: nightMeal,
  press: pressNight,
  pools: (w) => [w.trip!, w.pack!, w.items!, w.night!, w.wilds!, w.day!, w.tired!, w.moment!, ...(w.rafts ? [w.rafts] : [])],
  onSpawn: (w, i) => { watchSpawn(w, i); if (w.trip) w.trip.stop[i] = w.trip.place[i] = 0; },
  swept: sweptFires,
  shades: true,
  lamplit: (w, x, y) => inLight(w, x, y),
  staysOut: (w, i) => !townShade(w, i),
  /** Blows pass a lamp by, and the townsfolk can't be killed. */
  struck: (w, _, i) => (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.lamp ? 'skip' : undefined),
  spares: (w, i) => w.bodies.kind[i] === KIND.ally || isChief(w, i) || isWarded(w, i),
  enemies: {
    /** Those who stand with the party go back to their own spot when nobody is near. */
    allyPost: (w, i) => { const freed = freedAt(w, i); if (freed) return freed; const k = w.trip!.stop[i] - WITH, at = k >= 0 && k < STOPS.length ? stopOf(w, k).with?.[w.trip!.place[i]] : undefined, m = at && markerOf(w.def, at[0]); return m && [m.x, m.y]; },
    holdAt: (w, i) => (rickThrows(w, i, RICK_ROAD) !== undefined ? spot(w, i) : log(w, i) ?? wellArm(w, i)), holdFace: (w, i) => rickThrows(w, i, RICK_ROAD) ?? workFrom(w, w.trip!.stop[i] - 1, w.bodies.x[i], w.bodies.y[i]), restAt: post, fetch: heard, casts: (w, i) => (lastStand(w, i) ? STANDS.casts : mending(w, i) ? MENDS : undefined), staysAt: (w, i) => ((holdsUp(w, i) && !lastStand(w, i)) || upOnCliff(w, i) || onLoad(w, i) ? spot(w, i) : undefined), standoff: (w, i, t) => nightStand(w, i) ?? ownGround(w, i, t), target: (w, i) => (isShade(w, i) ? shadeTarget(w, i) : bellTarget(w, i)) },
  checkpoints: [
    { id: 'start', name: 'The road into the wilds', apply: () => {} },
    from('cutters', 'The woodcutters', 0, 0.1), from('camp', 'The camp in the woods', 1, 0.08), from('ambush', 'The cart on the road', 2, 0.36), from('town', 'The shadow town', 3, 0.62), from('village', 'The last of the road', 4, 0.85),
  ],
}, {
  won: (w, k) => w.trip!.stops[slot(k, SS.phase)] === STOP_PHASE.won, met: (w, k) => w.trip!.stops[slot(k, SS.met)] === 1, laid: (w, k) => { const p = w.trip!.stops[slot(k, SS.phase)]; return p === STOP_PHASE.laid || p === STOP_PHASE.fight; },
  lurks: (w, i) => lurks(w, i) || goesOff(w, i), middle: midOf, tag: OUT, left: (w, id) => id === 'calm-turid' && bellTaken(w), // (she goes home, to wait for him there)
  town: { on: (w) => w.trip!.stops[slot(TOWN, SS.phase)] === STOP_PHASE.fight, won: (w) => w.trip!.stops[slot(TOWN, SS.phase)] === STOP_PHASE.won, come: townCome, has: townHas },
})))), lurks))))));

/** Every other road: what waits along it is for the party to find, so its starts part-way name none of it. */
const farAlong = (id: string, name: string, share: number): Checkpoint => ({
  id, name,
  apply: (w) => {
    STOPS.forEach((s, k) => { const m = midOf(w, k); if (!m || nearestWay(w, m) >= share) return; w.trip!.stops[slot(k, SS.phase)] = STOP_PHASE.won; if (k === TOWN) { w.trip!.lamps.fill(1); standTown(w); } });
    const ways = run(w, 'way'); standAt(w, `way-${Math.round(share * (ways.length - 1))}`); w.trip!.far[0] = share; setTired(w, share * WORN);
    let was = -1; while (was !== w.day!.pos[0]) { was = w.day!.pos[0]; tickHour(w); }
  },
});
export const ROAD_MODE: Mode = { ...TRIP_MODE, id: 'road', checkpoints: [TRIP_MODE.checkpoints![0], farAlong('part', 'Part of the way along', 0.33), farAlong('far', 'Most of the way along', 0.58), farAlong('end', 'The last of the road', 0.83)] };
