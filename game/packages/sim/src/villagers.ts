/**
 * The people of a house by the road, once what beset it is beaten (trip.ts): they call from behind the door while it is battered,
 * come out of it, look round, walk up to you and say what this was and where it comes from, one of them pointing the way there,
 * and give you something for it. Then they go about their yard. With danger near they run in and shut the door, and come out when
 * it is quiet. Come back with the place they spoke of beaten, and they thank you for that too.
 *
 * A HOME is data: whose door, who lives there, what they do about the yard and what they say. Which couple and which words is
 * dealt by the land's name. What is said is kept here and not in w.talk, which is the opening's own list of lines.
 * All of it lives in w.folk and runs inside step(). why: design/2026-12-27-villagers-who-live-there, code/2026-12-27-homes-keep-their-own-lines
 */
import { ARCH, standsBy } from './archetypes';
import { T } from './config';
import { turnToward } from './enemies';
import { angleDiff, len } from './geom';
import type { Mode, Post } from './mode';
import { clearWay } from './nav';
import { packGive, type ItemId } from './pack';
import type { MarkerDef, RoomDef } from './room';
import { spawnAlly } from './spawn';
import { atan2Turns } from './trig';
import { CUE_SLOTS, TOWNSFOLK, inTown, tickTownsfolk, townLine, townFights, townSpeaks, type Town } from './townsfolk';
import { STOPS, dealt } from './trip-stops';
import { workAdd } from './work';
import { alive, KIND, MAX_BODIES, MAX_SEATS, type Folk, type World } from './world';

/** What one of them is doing. `out` and `in`: in the doorway, on the way through it. */
export const FOLK_DOES = { goes: 0, out: 1, in: 2, looks: 3, stands: 4, speaks: 5, points: 6, gives: 7, tends: 8, fetches: 9, runs: 10, cowers: 11 } as const;
const D = FOLK_DOES;
/** How far a home has got. `calls`: beset, they are inside. `talks`: out, and with you. `lives`: about the yard. `hides`: inside again. */
export const HOME_PHASE = { shut: 0, calls: 1, talks: 2, lives: 3, hides: 4 } as const;
const P = HOME_PHASE;

export const VILLAGERS = {
  /** u from the door that a wizard hears them call, s between two calls. */
  heard: 24, calls: 9,
  /** s after the last blow before the first comes out, s between the two, s through the door, and the share of that with something after them. */
  waits: 1.6, apart: 1.8, door: 1.5, hurries: 0.6,
  /** s the first looks round before a word. */
  looks: 1.9,
  /** u from a wizard they stop to talk, u further that they follow, u to the side the second stands, and u from the door that they go for it at most. */
  near: 2.7, follows: 1.6, beside: 1.7, leash: 9,
  /** u from the one who speaks that a line begins, and that it is read at. */
  begins: 11, reads: 22,
  /** s of quiet between two lines; s into the words that go with it that a gift is in your hands; s with nobody to hear the next one before they go about their day, and u at which they take it up again. */
  gap: 0.35, hands: 1.7, tires: 7, again: 6.5,
  /** Shares of their run: about the yard, and up to you. */
  pace: 0.4, comes: 0.55,
  /** u at which one looks up from work at a wizard, and stops and turns to them, and s at most that they stay so; s before the same one has a word for you again. */
  notices: 7, stops: 2.6, stays: 6, word: 25,
  /** u of an enemy from the door, or from one of them, that has them run; s of quiet before they come out. */
  danger: 15, close: 8, quiet: 5,
  /** s that one who can't get where they are going tries, before they are indoors again if no wizard is this near, u; and s after which they are in any case. */
  lost: 12, unseen: 14, gone: 30,
  /** u from a home with a wizard in it that it goes on at all. */
  awake: 72,
} as const;

type Pt = readonly [number, number];
/** One thing they do about the yard: where they stand, what they face (both from the home's own marker), what it is and s of it. `in`: they go inside for that long. */
interface Chore { readonly at: Pt; readonly face: Pt; readonly does: number; readonly secs: number }
/** Something said. `by`: which of them; `does`: what goes with it; `gives`: what the party gets as it is said. `{way}` is where the place they speak of lies. */
export interface Saying { readonly by: number; readonly text: string; readonly secs: number; readonly does?: number; readonly gives?: readonly (readonly [ItemId, number])[] }
interface Home {
  /** The marker everything is measured from; and the ground before the door's step. */
  readonly from: string; readonly door: Pt;
  /** The middle of the yard, which every chore can be seen from: they go by it where the house or a wall is between two. */
  readonly yard: Pt;
  /** Where each stops first, clear of the door for the next. */
  readonly steps: readonly Pt[];
  readonly names: readonly (readonly [string, string])[];
  readonly chores: readonly (readonly Chore[])[];
  /** From behind the door; dealt by the land, each list whole. */
  readonly calls: readonly Saying[];
  readonly first: readonly (readonly Saying[])[];
  /** Where it comes from: the first of these that the land has and nobody has beaten; `else` any other place, by its name. */
  readonly tells: readonly { readonly stop: string; readonly say: Saying; readonly word: Saying }[];
  readonly else: { readonly say: Saying; readonly word: Saying };
  /** For the first of `tells` beaten before they could speak of it. */
  readonly before: readonly Saying[];
  readonly gift: readonly Saying[];
  readonly thanks: readonly (readonly Saying[])[];
  /** Once there is no more to say. */
  readonly after: Saying;
}

const HE = 0, SHE = 1;
export const HOMES: Readonly<Record<string, Home>> = {
  hut: {
    from: 'hut-at-0', door: [-1.45, 2.7], yard: [0.6, 5], steps: [[-3, 4.7], [-1.3, 4.4]],
    names: [['Tam', 'Marit'], ['Odd', 'Berta'], ['Joren', 'Hild'], ['Wim', 'Sanna']],
    chores: [
      // his: the graves they climbed out of, the door they battered, the road
      [{ at: [-7.7, 4.1], face: [-9, 3.6], does: D.tends, secs: 14 }, { at: [-2.7, 3.1], face: [-1.45, 1], does: D.looks, secs: 6 }, { at: [3.4, 6], face: [2, 14], does: D.looks, secs: 8 }, { at: [7.8, 4.3], face: [9, 3.6], does: D.tends, secs: 14 }],
      // hers: the water barrel, in and out of the house, the bales
      [{ at: [-4.6, 1.2], face: [-5.4, -0.4], does: D.fetches, secs: 9 }, { at: [-1.45, 2.7], face: [-1.45, -2], does: D.in, secs: 7 }, { at: [5.6, 1.1], face: [6.8, -1.2], does: D.fetches, secs: 9 }, { at: [2, 2.6], face: [4, 9], does: D.looks, secs: 7 }],
    ],
    calls: [{ by: SHE, text: "Help! They're at the door!", secs: 3 }, { by: HE, text: "It won't hold much longer!", secs: 3 }],
    first: [
      [{ by: HE, text: 'Is it over?', secs: 1.8 }, { by: SHE, text: "We buried those ourselves. One was my father.", secs: 3.6 }],
      [{ by: HE, text: 'I thought that door was done for.', secs: 2.6 }, { by: SHE, text: "Three nights they've come. Never this many.", secs: 3.4 }],
      [{ by: HE, text: "They're lying still. Thank you.", secs: 2.6 }, { by: HE, text: "I dug those graves. I'll have to dig them again.", secs: 3.6 }],
    ],
    tells: [
      { stop: 'barrow', say: { by: HE, text: "Somebody's at the old stones, {way} of here, calling them out of the ground.", secs: 5, does: D.points }, word: { by: HE, text: 'The old stones are {way} of here.', secs: 3, does: D.points } },
      { stop: 'besieged', say: { by: HE, text: 'The rest went {way}, to the village. There was somebody leading them.', secs: 5, does: D.points }, word: { by: HE, text: 'The village is {way} of here.', secs: 3, does: D.points } },
      { stop: 'diggers', say: { by: HE, text: "Goblins are digging up the graves, {way} of here. Nothing stays down since.", secs: 5, does: D.points }, word: { by: HE, text: 'The graves are {way} of here.', secs: 3, does: D.points } },
    ],
    else: { say: { by: HE, text: "If you go {way} from here, look out for {place}.", secs: 4.4, does: D.points }, word: { by: HE, text: 'Look out if you go {way}.', secs: 2.8, does: D.points } },
    before: [{ by: HE, text: 'The light at the old stones went out. Was that you?', secs: 3.8 }],
    gift: [{ by: SHE, text: "Take some food with you. It's what we have.", secs: 3.2, does: D.gives, gives: [['provisions', 1], ['coin', 2]] }],
    thanks: [
      [{ by: HE, text: "It's been quiet. They're staying down.", secs: 3 }, { by: SHE, text: 'This was put by for a bad winter. You have it.', secs: 3.6, does: D.gives, gives: [['coin', 12], ['provisions', 1]] }],
      [{ by: SHE, text: 'We slept last night. Both of us.', secs: 3 }, { by: SHE, text: "Here. Don't argue.", secs: 2.4, does: D.gives, gives: [['coin', 12], ['provisions', 1]] }],
    ],
    after: { by: SHE, text: 'Safe road.', secs: 1.8 },
  },
};
const HOME_LIST = Object.keys(HOMES).map((id) => ({ id, k: STOPS.findIndex((s) => s.id === id), home: HOMES[id] }));
const MOST = 2;

/** w.folk.state slots, a set per home. `told` is the stop they spoke of, + 1, or -1 if the party had beaten it before; `said` how many lines of what they have to say; `line` 1 with one being said; `script` which list (SCRIPT); `idle` ticks with nobody to hear the next. */
const S = { phase: 0, t: 1, script: 2, said: 3, line: 4, lineT: 5, idle: 6, told: 7, quiet: 8, seat: 9 } as const;
const SLOTS = 10;
const SCRIPT = { none: 0, first: 1, thanks: 2, word: 3, done: 4 } as const;
/** w.folk.one slots, a set per person: their body + 1, what they do, ticks of it, the chore they are at, ticks until they have a word again, ticks spent there, and ticks that they are still frightened of a blow. */
const O = { body: 0, does: 1, t: 2, chore: 3, word: 4, there: 5, hit: 6 } as const;
const ONE = 7;
const at = (h: number, s: number): number => h * SLOTS + s, of = (h: number, p: number, s: number): number => (h * MOST + p) * ONE + s;

export const newFolk = (): Folk => ({ state: new Int32Array(HOME_LIST.length * SLOTS), one: new Int32Array(HOME_LIST.length * MOST * ONE), cues: new Int32Array(CUE_SLOTS) });

/** What the road (trip.ts) tells of itself: how a stop stands, who hasn't noticed anybody, where a stop is, and the tag its people carry. */
export interface Road {
  /** Beaten; fought at all (a game master can pass one by); somebody there now, busy or fighting. */
  readonly won: (w: World, k: number) => boolean; readonly met: (w: World, k: number) => boolean; readonly laid: (w: World, k: number) => boolean;
  readonly lurks: (w: World, i: number) => boolean; readonly middle: (w: World, k: number) => { readonly x: number; readonly y: number } | undefined;
  readonly tag: number;
  readonly town: Town;
}
/** Has the stop a home of its own, which sees to who comes out? */
export const isHome = (id: string): boolean => id in HOMES;

/** A land's markers by name: the map's list is long, and these are asked for many times a tick. */
let last: { def: RoomDef; all: Record<string, MarkerDef> } | undefined;
function marker(w: World, id: string): MarkerDef | undefined {
  if (last?.def !== w.def) last = { def: w.def, all: Object.fromEntries([...w.def.markers].reverse().map((m) => [m.id, m])) };
  return last.all[id];
}
/** The body of person p, or -1: indoors, or taken out of the world by a game master who laid the place again. */
const bodyOf = (w: World, h: number, p: number): number => { const i = w.folk!.one[of(h, p, O.body)] - 1; return i >= 0 && w.bodies.kind[i] === KIND.ally ? i : -1; };
/** Which home and which of its people body i is, or undefined. */
function whoIs(w: World, i: number): [number, number] | undefined {
  if (!w.folk || i < MAX_SEATS || w.bodies.kind[i] !== KIND.ally) return undefined;
  for (let h = 0; h < HOME_LIST.length; h++) for (let p = 0; p < MOST; p++) if (bodyOf(w, h, p) === i) return [h, p];
  return undefined;
}
const spotOf = (w: World, h: number, [dx, dy]: Pt): Pt => { const m = marker(w, HOME_LIST[h].home.from)!; return [m.x + dx, m.y + dy]; };
/** Which of its home's people body i is, what they do, for how many ticks, and whether they are getting away from something; undefined for anybody else. */
export function folkDoes(w: World, i: number): { who: number; does: number; t: number; hurries: boolean } | undefined {
  const who = whoIs(w, i);
  if (!who && w.folk && w.trip && inTown(w, i)) { const t = townSpeaks(w, i); return { who: w.trip.place[i], does: t >= 0 ? D.speaks : !townFights(w) ? D.stands : w.trip.place[i] === TOWNSFOLK.cowers ? D.cowers : D.looks, t: t >= 0 ? t : w.clock[0] + w.trip.place[i] * 97, hurries: false }; }
  if (!who) return undefined;
  const [h, p] = who, f = w.folk!;
  return { who: p, does: f.one[of(h, p, O.does)], t: f.one[of(h, p, O.t)], hurries: f.state[at(h, S.phase)] === P.hides };
}
/** The doors of the homes in this land: just outside each, and whether it stands open: while any of them is out. */
export function folkDoors(w: World): { x: number; y: number; open: boolean }[] {
  return !w.folk ? [] : HOME_LIST.flatMap(({ home }, h) => {
    if (!marker(w, home.from)) return [];
    const [x, y] = spotOf(w, h, home.door);
    return [{ x, y, open: [0, 1].some((p) => bodyOf(w, h, p) >= 0) }];
  });
}

const nearest = (w: World, x: number, y: number): [number, number] => {
  let by = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s)) { const e = len(w.bodies.x[s] - x, w.bodies.y[s] - y); if (e < d) { d = e; by = s; } }
  return [by, d];
};
/** The stop the people of home h would speak of now (S.told). */
function trouble(w: World, h: number, road: Road): number {
  const { home, k: own } = HOME_LIST[h], left = (k: number): boolean => k >= 0 && k !== own && !!road.middle(w, k) && !road.won(w, k);
  for (const t of home.tells) { const k = STOPS.findIndex((s) => s.id === t.stop); if (left(k)) return k + 1; }
  const first = STOPS.findIndex((s) => s.id === home.tells[0].stop);
  if (road.middle(w, first)) return -1; // (it is there, and beaten)
  const m = marker(w, home.from)!;
  let best = 0, d = Infinity;
  for (let k = 0; k < STOPS.length; k++) if (left(k)) { const q = road.middle(w, k)!, e = len(q.x - m.x, q.y - m.y); if (e < d) { d = e; best = k + 1; } }
  return best;
}

/** What they have to say now, in order. */
function script(w: World, h: number): readonly Saying[] {
  const { id, home } = HOME_LIST[h], st = w.folk!.state, told = st[at(h, S.told)] - 1, pick = <X>(all: readonly X[], what: string): X => all[dealt(w.def.id, `${id}-${what}`) % all.length];
  const of = told >= 0 ? home.tells.find((t) => t.stop === STOPS[told].id) ?? home.else : undefined;
  switch (st[at(h, S.script)]) {
    case SCRIPT.first: return [...pick(home.first, 'first'), ...(of ? [of.say] : told === -2 ? home.before : []), ...home.gift];
    case SCRIPT.thanks: return pick(home.thanks, 'thanks');
    case SCRIPT.word: return of ? [of.word] : [];
    case SCRIPT.done: return [home.after];
    default: return [];
  }
}
function sayingNow(w: World, h: number): Saying | undefined {
  const st = w.folk!.state;
  return st[at(h, S.phase)] === P.calls ? HOME_LIST[h].home.calls[st[at(h, S.said)] % HOME_LIST[h].home.calls.length] : script(w, h)[st[at(h, S.said)]];
}
const WAYS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'] as const;
/** Something a villager says now, for a screen: who, the words, and their body, or where a voice from behind the door comes from. */
export interface FolkLine { key: string; who: string; text: string; body: number; at: Pt }
/** Of what villagers are saying, the nearest to these seats that they can hear. */
export function folkLine(w: World, seats: readonly number[]): FolkLine | undefined {
  let best: FolkLine | undefined, d = Infinity;
  for (let h = 0; w.folk && h < HOME_LIST.length; h++) {
    const st = w.folk.state;
    if (!st[at(h, S.line)]) continue;
    const { id, home } = HOME_LIST[h], s = sayingNow(w, h), m = marker(w, home.from);
    if (!s || !m) continue;
    const i = bodyOf(w, h, s.by), [x, y] = i >= 0 ? [w.bodies.x[i], w.bodies.y[i]] : spotOf(w, h, home.door);
    for (const q of seats) {
      const e = len(w.bodies.x[q] - x, w.bodies.y[q] - y);
      if (e >= Math.min(d, i >= 0 ? VILLAGERS.reads : VILLAGERS.heard * 1.2)) continue;
      d = e;
      const names = home.names[dealt(w.def.id, `${id}-names`) % home.names.length], told = STOPS[st[at(h, S.told)] - 1], to = told && marker(w, told.at);
      const way = to ? WAYS[Math.round(((atan2Turns(to.y - m.y, to.x - m.x) + 1) % 1) * 8) % 8] : '';
      best = { key: `${id}/${st[at(h, S.phase)]}/${st[at(h, S.script)]}/${st[at(h, S.said)]}`, who: names[s.by], text: s.text.replace('{way}', way).replace('{place}', told?.name ?? ''), body: i, at: [x, y] };
    }
  }
  const town = w.folk && w.trip ? townLine(w) : undefined;
  if (town) {
    const x = w.bodies.x[town.body], y = w.bodies.y[town.body];
    if (seats.some((q) => len(w.bodies.x[q] - x, w.bodies.y[q] - y) < Math.min(d, TOWNSFOLK.hears * 1.2))) best = { ...town, at: [x, y] };
  }
  return best;
}
/** The stops people have told the party of and that still wait: their numbers in STOPS. */
export const toldOf = (w: World): number[] => (w.folk ? HOME_LIST.flatMap((_, h) => { const k = w.folk!.state[at(h, S.told)] - 1, st = w.folk!.state, sc = st[at(h, S.script)]; return k >= 0 && (sc === SCRIPT.word || (sc === SCRIPT.first && st[at(h, S.said)] >= script(w, h).findIndex((q) => q.does === D.points))) ? [k] : []; }) : []);

function does(w: World, h: number, p: number, what: number): void {
  const f = w.folk!.one;
  if (f[of(h, p, O.does)] === what) return;
  f[of(h, p, O.does)] = what; f[of(h, p, O.t)] = 0;
}
function phase(w: World, h: number, to: number): void { const st = w.folk!.state; st[at(h, S.phase)] = to; st[at(h, S.t)] = 0; st[at(h, S.idle)] = 0; }
/** Person p comes out of the door. */
function comesOut(w: World, h: number, p: number, road: Road): void {
  const f = w.folk!.one, i = spawnAlly(w, ARCH.patient, ...spotOf(w, h, HOME_LIST[h].home.door), { face: 0.25 });
  if (i < 0) return; // (no room in the world now: asked again next tick)
  f[of(h, p, O.body)] = i + 1; does(w, h, p, D.out); f[of(h, p, O.t)] = 0; f[of(h, p, O.chore)] = f[of(h, p, O.there)] = 0;
  w.trip!.stop[i] = road.tag + HOME_LIST[h].k; w.trip!.place[i] = p;
}
function goesIn(w: World, h: number, p: number): void {
  const i = bodyOf(w, h, p);
  if (i >= 0) { w.bodies.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
  w.folk!.one[of(h, p, O.body)] = 0;
}
function shut(w: World, h: number): void {
  for (let p = 0; p < MOST; p++) goesIn(w, h, p);
  w.folk!.state.fill(0, at(h, 0), at(h + 1, 0)); w.folk!.one.fill(0, of(h, 0, 0), of(h + 1, 0, 0));
}

/** Is somebody about who would hurt them? Those who haven't noticed anybody don't count. */
function danger(w: World, h: number, road: Road): boolean {
  const b = w.bodies, [x, y] = spotOf(w, h, HOME_LIST[h].home.door), one = [0, 1].map((p) => bodyOf(w, h, p)).filter((i) => i >= 0);
  let hit = false;
  for (let p = 0; p < MOST; p++) if (w.folk!.one[of(h, p, O.hit)] > 0) { w.folk!.one[of(h, p, O.hit)]--; hit = true; }
  if (hit || one.some((i) => b.burn[i] > 0)) return true;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || !alive(w, i) || standsBy(b.arch[i]) || b.arch[i] === ARCH.lamp || road.lurks(w, i)) continue;
    if (len(b.x[i] - x, b.y[i] - y) < VILLAGERS.danger || one.some((q) => len(b.x[i] - b.x[q], b.y[i] - b.y[q]) < VILLAGERS.close)) return true;
  }
  return false;
}
/** Turned so that the arm they point with, out to their right, is towards (x, y). An arm straight at the camera (due south) can't be seen: it goes this much to a side of it, turns. */
const ASIDE = 0.09;
const pointTo = (w: World, i: number, x: number, y: number): void => { const b = w.bodies, dx = x - b.x[i], dy = y - b.y[i]; if (dx * dx + dy * dy < 1e-6) return; const off = angleDiff(atan2Turns(dy, dx), 0.25); turnToward(w, i, Math.abs(off) < ASIDE ? (off > -ASIDE / 2 ? ASIDE : -ASIDE) : off, 0.75); };
const faceTo = (w: World, i: number, x: number, y: number): void => { const b = w.bodies, dx = x - b.x[i], dy = y - b.y[i]; if (dx * dx + dy * dy > 1e-6) turnToward(w, i, atan2Turns(dy, dx), 0.75); };

/** They break off. What was handed over by then has been given: those words aren't said again. */
function breaksOff(w: World, h: number): void {
  const st = w.folk!.state;
  if (st[at(h, S.line)] && st[at(h, S.lineT)] >= T(VILLAGERS.hands) && sayingNow(w, h)?.gives) st[at(h, S.said)]++;
  st[at(h, S.line)] = 0; st[at(h, S.lineT)] = 0;
}
/** Is one who has got nowhere for t ticks to be indoors now? Out of sight if it can be. */
const givesUp = (w: World, i: number, t: number): boolean => t > T(VILLAGERS.gone) || (t > T(VILLAGERS.lost) && nearest(w, w.bodies.x[i], w.bodies.y[i])[1] > VILLAGERS.unseen);

/** The line being said goes on or ends; the next begins once somebody is there to hear it. Says whether they still have something to say. */
function speak(w: World, h: number, ready: boolean): boolean {
  const st = w.folk!.state, line = at(h, S.line), t = at(h, S.lineT), all = script(w, h), s = all[st[at(h, S.said)]];
  if (!s) return false;
  st[t]++;
  if (st[line]) {
    if (st[t] === T(VILLAGERS.hands)) for (const [item, n] of s.gives ?? []) packGive(w, item, n);
    if (st[t] >= T(s.secs)) { st[line] = 0; st[t] = 0; st[at(h, S.said)]++; return st[at(h, S.said)] < all.length; }
    return true;
  }
  if (st[t] < T(VILLAGERS.gap)) return true;
  const i = bodyOf(w, h, s.by), [, d] = i >= 0 ? nearest(w, w.bodies.x[i], w.bodies.y[i]) : [-1, Infinity];
  if (!ready || d > VILLAGERS.begins) { st[at(h, S.idle)]++; return true; }
  st[line] = 1; st[t] = 0; st[at(h, S.idle)] = 0;
  return true;
}
/** Beaten before they got to speak of it: they have something else to say. */
function hearsOf(w: World, h: number, road: Road): void {
  const st = w.folk!.state, told = st[at(h, S.told)] - 1;
  if (told < 0 || st[at(h, S.script)] !== SCRIPT.first || st[at(h, S.line)] || !road.won(w, told)) return;
  if (st[at(h, S.said)] <= script(w, h).findIndex((q) => q.does === D.points)) st[at(h, S.told)] = trouble(w, h, road);
}
/** Out, and with whoever helped them: he walks up, she beside him, and they say what there is to say. */
function talks(w: World, h: number, road: Road): void {
  hearsOf(w, h, road);
  const f = w.folk!, st = f.state, b = w.bodies, V = VILLAGERS, t = st[at(h, S.t)];
  for (let p = 0; p < MOST; p++) if (bodyOf(w, h, p) < 0 && t >= T(V.waits + p * V.apart)) comesOut(w, h, p, road);
  const he = bodyOf(w, h, HE), she = bodyOf(w, h, SHE);
  if (he < 0) return;
  const [x, y] = spotOf(w, h, HOME_LIST[h].home.door), [seat, d] = nearest(w, b.x[he], b.y[he]);
  st[at(h, S.seat)] = seat + 1;
  const line = st[at(h, S.line)] ? sayingNow(w, h) : undefined, told = STOPS[st[at(h, S.told)] - 1], to = told && marker(w, told.at);
  let ready = she >= 0;
  for (const [p, i] of [[HE, he], [SHE, she]]) {
    if (i < 0) continue;
    const now = f.one[of(h, p, O.does)], since = f.one[of(h, p, O.t)];
    if (now === D.out) { ready = false; if (since >= T(V.door)) does(w, h, p, D.goes); continue; }
    if (!f.one[of(h, p, O.there)]) {
      // clear of the door first
      const step = spotOf(w, h, HOME_LIST[h].home.steps[p]);
      ready = false; b.speedMult[i] = V.comes;
      if (len(step[0] - b.x[i], step[1] - b.y[i]) > 0.5 && since < T(3)) { does(w, h, p, D.goes); continue; }
      f.one[of(h, p, O.there)] = 1; does(w, h, p, p === HE && !st[at(h, S.said)] ? D.looks : D.stands);
      continue;
    }
    if (now === D.looks && p === HE && !st[at(h, S.said)] && since < T(V.looks)) { ready = false; continue; }
    if (line?.by === p) {
      does(w, h, p, line.does ?? D.speaks);
      if (line.does === D.points && to) pointTo(w, i, to.x, to.y); else if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]);
      continue;
    }
    // up to them, no further from the door than the leash lets
    const far = seat >= 0 && d < V.reads && len(b.x[seat] - x, b.y[seat] - y) < V.leash + V.near;
    const goal = far ? besideOf(w, h, p, seat, i) : undefined, off = goal ? len(goal[0] - b.x[i], goal[1] - b.y[i]) : 0;
    if (goal && off > (now === D.goes ? 0.5 : V.follows) && clearWay(w, b.x[i], b.y[i], ...goal)) { does(w, h, p, D.goes); b.speedMult[i] = V.comes; if (off > V.follows) ready = ready && d < V.near + 3; continue; }
    does(w, h, p, D.stands);
    if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]);
  }
  if (!speak(w, h, ready)) { st[at(h, S.script)] = st[at(h, S.script)] === SCRIPT.thanks || st[at(h, S.told)] <= 0 ? SCRIPT.done : SCRIPT.word; st[at(h, S.said)] = 0; lives(w, h); return; }
  if (!line && t > T(V.waits + 6) && st[at(h, S.idle)] > T(V.tires)) lives(w, h);
}
/** Where person p stands to talk with a wizard: on their own side of them, the second a step to the side. */
function besideOf(w: World, h: number, p: number, seat: number, i: number): Pt {
  const b = w.bodies, first = bodyOf(w, h, HE), from = p === HE || first < 0 ? i : first, dx = b.x[from] - b.x[seat], dy = b.y[from] - b.y[seat], d = len(dx, dy) || 1, ux = dx / d, uy = dy / d, V = VILLAGERS;
  if (p === HE) return [b.x[seat] + ux * V.near, b.y[seat] + uy * V.near];
  const side = (b.x[i] - b.x[from]) * -uy + (b.y[i] - b.y[from]) * ux < 0 ? -1 : 1;
  return [b.x[seat] + ux * (V.near + 0.3) - uy * side * V.beside, b.y[seat] + uy * (V.near + 0.3) + ux * side * V.beside];
}
const inDoor = (what: number): boolean => what === D.in || what === D.out;
function lives(w: World, h: number): void {
  phase(w, h, P.lives); w.folk!.state[at(h, S.line)] = 0;
  for (let p = 0; p < MOST; p++) { w.folk!.one[of(h, p, O.there)] = 0; w.folk!.one[of(h, p, O.word)] = T(VILLAGERS.word); if (bodyOf(w, h, p) >= 0) does(w, h, p, D.goes); }
}
/** Where person p goes for their chore now: straight there, or by the yard's middle; undefined with no way to either. (Only where they can see to go: a search for the way round would run over the whole land.) */
function choreWay(w: World, h: number, p: number, i: number): Pt | undefined {
  const { home } = HOME_LIST[h], b = w.bodies, list = home.chores[p];
  return [list[w.folk!.one[of(h, p, O.chore)] % list.length].at, home.yard].map((q) => spotOf(w, h, q)).find((q) => clearWay(w, b.x[i], b.y[i], ...q));
}
/** About the yard, each from one chore to the next. */
function works(w: World, h: number, road: Road): void {
  const f = w.folk!, st = f.state, b = w.bodies, V = VILLAGERS, { home } = HOME_LIST[h];
  if (st[at(h, S.script)] === SCRIPT.word && !st[at(h, S.line)] && road.won(w, st[at(h, S.told)] - 1)) { st[at(h, S.script)] = SCRIPT.thanks; st[at(h, S.said)] = 0; }
  const sc = st[at(h, S.script)];
  if (sc === SCRIPT.first || sc === SCRIPT.thanks) {
    const [x, y] = spotOf(w, h, home.door);
    if (nearest(w, x, y)[1] < V.again + 3 && ![0, 1].some((p) => bodyOf(w, h, p) >= 0 && inDoor(f.one[of(h, p, O.does)]))) { phase(w, h, P.talks); st[at(h, S.t)] = T(V.waits + V.apart); for (let p = 0; p < MOST; p++) f.one[of(h, p, O.there)] = 1; return; }
  }
  // a word in passing goes on while they stand
  if (st[at(h, S.line)] && ++st[at(h, S.lineT)] >= T(sayingNow(w, h)?.secs ?? 0)) { st[at(h, S.line)] = 0; st[at(h, S.lineT)] = 0; }
  const said = st[at(h, S.line)] ? sayingNow(w, h) : undefined, told = STOPS[st[at(h, S.told)] - 1], to = told && marker(w, told.at);
  for (let p = 0; p < MOST; p++) {
    const i = bodyOf(w, h, p), g = of(h, p, 0), chore = home.chores[p][f.one[g + O.chore] % home.chores[p].length];
    if (f.one[g + O.word] > 0) f.one[g + O.word]--;
    if (i < 0) { if (++f.one[g + O.t] >= T(chore.does === D.in ? chore.secs : V.apart)) { const n = f.one[g + O.chore]; comesOut(w, h, p, road); f.one[g + O.chore] = n + 1; } continue; }
    const now = f.one[g + O.does];
    if (now === D.out) { if (f.one[g + O.t] >= T(V.door)) does(w, h, p, D.goes); continue; }
    if (now === D.in) { b.face[i] = 0.75; if (f.one[g + O.t] >= T(V.door)) { goesIn(w, h, p); f.one[g + O.t] = 0; } continue; }
    const [seat, d] = nearest(w, b.x[i], b.y[i]);
    if (said?.by === p) { does(w, h, p, said.does ?? D.speaks); if (said.does === D.points && to) pointTo(w, i, to.x, to.y); else if (seat >= 0) faceTo(w, i, b.x[seat], b.y[seat]); continue; }
    const by = seat >= 0 && d < V.stops;
    if (by && now === D.stands && f.one[g + O.t] >= T(V.stays) && !f.one[g + O.word]) f.one[g + O.word] = T(V.word); // (long enough: back to work)
    if (by && (now === D.stands ? f.one[g + O.t] < T(V.stays) : !f.one[g + O.word])) {
      st[at(h, S.seat)] = seat + 1; does(w, h, p, D.stands); faceTo(w, i, b.x[seat], b.y[seat]);
      const last = sc === SCRIPT.word || sc === SCRIPT.done;
      if (last && !st[at(h, S.line)] && !f.one[g + O.word] && f.one[g + O.t] > T(0.5)) { st[at(h, S.said)] = 0; if (sayingNow(w, h)?.by === p) { st[at(h, S.line)] = 1; st[at(h, S.lineT)] = 0; } f.one[g + O.word] = T(V.word); }
      continue;
    }
    const goal = spotOf(w, h, chore.at);
    if (len(goal[0] - b.x[i], goal[1] - b.y[i]) <= 0.45) {
      if (chore.does === D.in) { does(w, h, p, D.in); continue; }
      does(w, h, p, chore.does); faceTo(w, i, ...spotOf(w, h, chore.face));
      if (++f.one[g + O.there] >= T(chore.secs)) { f.one[g + O.there] = 0; f.one[g + O.chore]++; }
      continue;
    }
    if (!choreWay(w, h, p, i)) { f.one[g + O.chore]++; does(w, h, p, D.stands); if (givesUp(w, i, f.one[g + O.t])) { goesIn(w, h, p); f.one[g + O.t] = 0; } continue; }
    does(w, h, p, D.goes); b.speedMult[i] = V.pace;
  }
}
/** In, as fast as they can, and out again once it is quiet. */
function hides(w: World, h: number, road: Road, danger: boolean): void {
  const f = w.folk!, st = f.state, b = w.bodies, [x, y] = spotOf(w, h, HOME_LIST[h].home.door);
  let out = false;
  for (let p = 0; p < MOST; p++) {
    const i = bodyOf(w, h, p);
    if (i < 0) continue;
    out = true;
    if (f.one[of(h, p, O.does)] === D.in) { b.face[i] = 0.75; if (f.one[of(h, p, O.t)] >= T(VILLAGERS.door * VILLAGERS.hurries)) goesIn(w, h, p); continue; }
    // (caught on the way out: back through the door from where they are in it)
    if (f.one[of(h, p, O.does)] === D.out) { const left = 1 - Math.min(1, f.one[of(h, p, O.t)] / T(VILLAGERS.door)); does(w, h, p, D.in); f.one[of(h, p, O.t)] = Math.round(left * T(VILLAGERS.door * VILLAGERS.hurries)); continue; }
    if (givesUp(w, i, f.one[of(h, p, O.t)])) { goesIn(w, h, p); continue; }
    b.speedMult[i] = 1;
    if (len(b.x[i] - x, b.y[i] - y) <= 0.5) does(w, h, p, D.in); else does(w, h, p, D.runs);
  }
  st[at(h, S.quiet)] = danger ? 0 : st[at(h, S.quiet)] + 1;
  if (out || st[at(h, S.quiet)] < T(VILLAGERS.quiet)) return;
  const unsaid = st[at(h, S.script)] === SCRIPT.first || st[at(h, S.script)] === SCRIPT.thanks;
  phase(w, h, unsaid ? P.talks : P.lives);
}
/** From behind the door while it is battered. */
function calls(w: World, h: number): void {
  const st = w.folk!.state, { home } = HOME_LIST[h], line = at(h, S.line), t = at(h, S.lineT);
  st[t]++;
  if (st[line]) { if (st[t] >= T(home.calls[st[at(h, S.said)] % home.calls.length].secs)) { st[line] = 0; st[t] = 0; st[at(h, S.said)]++; } return; }
  if (st[at(h, S.said)] >= home.calls.length || (st[at(h, S.said)] && st[t] < T(VILLAGERS.calls))) return;
  if (nearest(w, ...spotOf(w, h, home.door))[1] < VILLAGERS.heard) { st[line] = 1; st[t] = 0; }
}

function tickVillagers(w: World, road: Road): void {
  const st = w.folk!.state;
  for (let h = 0; h < HOME_LIST.length; h++) {
    const { home, k } = HOME_LIST[h], ph = st[at(h, S.phase)];
    if (!marker(w, home.from)) continue;
    if (!road.won(w, k)) {
      if (ph > P.calls) shut(w, h); // (laid again)
      if (!road.laid(w, k)) { if (ph) shut(w, h); continue; }
      if (!ph) phase(w, h, P.calls);
      calls(w, h);
      continue;
    }
    if (nearest(w, ...spotOf(w, h, home.door))[1] > VILLAGERS.awake) continue;
    workAdd('villagers', MAX_BODIES);
    if (ph <= P.calls) { phase(w, h, P.talks); st[at(h, S.said)] = st[at(h, S.line)] = st[at(h, S.lineT)] = 0; st[at(h, S.script)] = SCRIPT.first; st[at(h, S.told)] = trouble(w, h, road); if (!road.met(w, k)) { st[at(h, S.script)] = SCRIPT.done; lives(w, h); } }
    st[at(h, S.t)]++;
    for (let p = 0; p < MOST; p++) if (bodyOf(w, h, p) >= 0) w.folk!.one[of(h, p, O.t)]++;
    const bad = danger(w, h, road);
    if (bad && st[at(h, S.phase)] !== P.hides) { breaksOff(w, h); phase(w, h, P.hides); st[at(h, S.quiet)] = 0; }
    if (st[at(h, S.phase)] === P.hides) hides(w, h, road, bad);
    else if (st[at(h, S.phase)] === P.talks) talks(w, h, road);
    else works(w, h, road);
  }
}
/** Where body i of a home walks to: undefined, they are none of these. */
function post(w: World, i: number): Post | undefined {
  const who = whoIs(w, i);
  if (!who) return undefined;
  const [h, p] = who, f = w.folk!, st = f.state, what = f.one[of(h, p, O.does)], here: Post = [w.bodies.x[i], w.bodies.y[i]], { home } = HOME_LIST[h];
  if (what === D.runs) return [...spotOf(w, h, home.door)];
  if (what !== D.goes) return here;
  if (st[at(h, S.phase)] === P.lives) return [...(choreWay(w, h, p, i) ?? here)] as [number, number];
  if (!f.one[of(h, p, O.there)]) return [...spotOf(w, h, home.steps[p])];
  const seat = st[at(h, S.seat)] - 1;
  return seat >= 0 ? [...besideOf(w, h, p, seat, i)] : here;
}

/** A road whose houses are lived in. */
export function withVillagers(m: Mode, road: Road): Mode {
  const through = (w: World, i: number): boolean => { const d = folkDoes(w, i)?.does; return d === D.in || d === D.out || d === D.runs; };
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.folk = newFolk(); },
    director: (w) => { m.director(w); if (w.folk) { tickVillagers(w, road); tickTownsfolk(w, road.town); } },
    struck: (w, src, t, o) => {
      const who = o.p?.heal ? undefined : whoIs(w, t);
      if (!who) return m.struck?.(w, src, t, o);
      w.folk!.one[of(...who, O.hit)] = T(1);
      return 'nudge';
    },
    passes: (w, i) => through(w, i) || (m.passes?.(w, i) ?? false),
    enemies: { ...m.enemies, allyPost: (w, i) => post(w, i) ?? m.enemies?.allyPost?.(w, i) },
    pools: (w) => [...(m.pools?.(w) ?? []), w.folk!],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.folk) for (let g = 0; g < w.folk.one.length; g += ONE) if (w.folk.one[g + O.body] === i + 1) w.folk.one[g + O.body] = 0; },
  };
}
