/**
 * What moves by itself in the land of the long furrow (furrow-tale.ts has its people and stops as data): a goblin carries the bell to
 * and fro along a stretch of road with the ox (ox.ts) after him, and hands it to a rested one at either end. Beaten, he drops it, and
 * it is whoever's picks it up first. Once a wizard has had it, goblins wait at the log fence on the road to the farm. In the yard there
 * the yoke is fought (furrow-yard.ts), and when he sleeps at his own door, the land's story is over.
 *
 * It sits on the trip (trip.ts), which asks furrowStop, bellPost and the like for the stops that aren't like other stops. Its state is
 * w.furrow, and only a land with the marker `tale-furrow` has it, or an ox, a yoke, or anything to carry.
 */
import { spotHad, spotKept, type Deeds } from './deeds';
import { ARCH, ARCHETYPES } from './archetypes';
import { THING, carriedBy, layThing, moveThing, thingOf, withCarry, giveThing, type Thing } from './carry';
import { canAct } from './cast';
import { CELL, T } from './config';
import { EL } from './elements';
import type { FolkLine } from './folk';
import { PODDED, RUNNERS } from './furrow-tale';
import { YOKE, byYokeHook, hangBell, withYoke, yardClear, yokeHad, yokeHome, yokeKept, yokeNow, YOKE_PHASE, type YokeSite } from './furrow-yard';
import { len } from './geom';
import { BTN, type PlayerInput } from './input';
import { byMerchant } from './merchant';
import type { Mode, Rest } from './mode';
import { nightPhase, NIGHT_PHASE } from './night-camp';
import { OX, OX_DOES, hasOx, layOx, oxNow, shoulder, withOx } from './ox';
import { markerOf } from './room';
import { leansTo, PODS } from './roots';
import { giveStory } from './story-gift';
import { cellAt, surfAt, touchFloor } from './surfaces';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { EV, KIND, MAX_BODIES, MAX_SEATS, SURF, alive, type World } from './world';

export const LONG_FURROW = {
  /** u from the hook that his chest must be, for the bell to be of any use there. */
  home: 16,
  /** u/s the bell is carried at with nobody after it, and in a fight; how far to one side of the road, so that he can come back past the ox; and how far ahead of the ox he waits, u. */
  walks: 2.7, runs: 3.5, aside: 2.4, waits: 15,
  /** u from the bell that one of them picks it up, and from the end of the stretch that he hands it on. */
  takes: 1.5, hands: 2.2,
  /** Those who walk with it: u ahead of the bell and to each side, clear of what comes behind. */
  beside: [1.5, 4.2],
  /** s that the one who had it is heard after he has fallen. */
  said: 4,
  /** The load: u round it that Fire on the ground reaches it, s till it burns, and what the jump down costs whoever stands on it (health, s till he is on his feet and runs). */
  load: 2.6, catches: 0.6, falls: 14, floors: 0.8,
  /** The wallow: how wide it is, u from its middle, and how often it fills again, s. */
  wallow: 4.2, fills: 2,
  /** u from the middle of Turid's yard to its edge: the fight's numbers are made for this (furrow-yard.ts). */
  yard: 20,
  /** s after which the yoke wakes all the same, though somebody they brought along is still about in the yard, out of sight perhaps. */
  clear: 25,
  /** With the bell within reach and near a road, the ox hasn't got `moves` u further in `stuck` s, though no thorns hold him: he shoulders his way back to the road, whatever stands there. */
  stuck: 8, moves: 1.2, road: 11,
  /** u from somebody at the log fence within which he goes for whoever carries the bell, before a friend who stands nearer. */
  sees: 34,
} as const;

/** Slots: the tick a wizard first had the bell, plus one; the end the runner makes for (0 or 1); the body that had the bell last, plus one; the tick one fell with it, plus one; the tick he lay down at his door, plus one; ticks the load has been on fire, and the tick it went up, plus one; ticks the ox hasn't got on; whether he is shouldering his way; and ticks he has stood in the yard with somebody still about there; the tick one last handed it on to a rested one, plus one, and that body, plus one. */
const F = { had: 0, to: 1, last: 2, fell: 3, home: 4, heat: 5, burnt: 6, still: 7, shoves: 8, waits: 9, gave: 10, giver: 11, size: 12 } as const;
/** `at`: where the ox was when he last got on. */
export interface LongFurrow { state: Int32Array; at: Float64Array }

/** Is this the land of the long furrow? */
export const isFurrowLand = (w: World): boolean => !!markerOf(w.def, 'tale-furrow') && !!markerOf(w.def, 'hook-0');
interface Spot { readonly x: number; readonly y: number }
/** The markers `<name>-0` on, for the room last asked about: only what its own data says, so no game state. */
let runs: { def: World['def']; of: Record<string, readonly Spot[]> } | null = null;
function run(w: World, name: string): readonly Spot[] {
  if (runs?.def !== w.def) runs = { def: w.def, of: {} };
  const of = runs.of;
  if (!of[name]) { const got: Spot[] = []; for (let m = markerOf(w.def, `${name}-0`); m; m = markerOf(w.def, `${name}-${got.length}`)) got.push(m); of[name] = got; }
  return of[name];
}
const BELL = STOPS.findIndex((s) => s.id === 'bell'), HOME = STOPS.findIndex((s) => s.id === 'roadhome'), FARM = STOPS.findIndex((s) => s.id === 'farm'), LOADING = STOPS.findIndex((s) => s.id === 'loading'), WELL = STOPS.findIndex((s) => s.id === 'springwell'), WALLOW = STOPS.findIndex((s) => s.id === 'wallow');
const bell = (w: World): Thing => thingOf(w, THING.bell)!;

/** Has a wizard had the bell? */
export const bellTaken = (w: World): boolean => !!w.furrow && w.furrow.state[F.had] > 0;
/** The tick a wizard first had the bell, and the tick the ox lay down at his own door, the yoke off him; -1 before. */
export const bellTakenAt = (w: World): number => (w.furrow?.state[F.had] ?? 0) - 1;
export const oxHomeAt = (w: World): number => (w.furrow?.state[F.home] ?? 0) - 1;
export const oxHome = (w: World): boolean => !!w.furrow && w.furrow.state[F.home] > 0;
/** The tick the load went up in flames, or -1. */
export const loadBurnt = (w: World): number => (w.furrow?.state[F.burnt] ?? 0) - 1;
/** Is body i up on the load, to throw from there? It stands right on the cart (`perch`), so that what is aimed at it there hits it; the client draws it that much higher. */
export const onLoad = (w: World, i: number): boolean => !!w.furrow && !w.furrow.state[F.burnt] && w.trip!.stop[i] === LOADING + 1 && w.trip!.place[i] < 2 && w.bodies.kind[i] === KIND.enemy;

/** u to each side of the cart's middle that the two on the load stand. */
const APART = 0.85;
/** The spot on the load of its place n (0 or 1). */
export function perch(w: World, n: number): [number, number] | undefined {
  const m = markerOf(w.def, 'loading-load'), a = markerOf(w.def, 'loading-0'), b = markerOf(w.def, 'loading-1');
  if (!m || !a || !b) return undefined;
  const l = len(b.x - a.x, b.y - a.y) || 1, s = n ? APART : -APART;
  return [m.x + ((b.x - a.x) / l) * s, m.y + ((b.y - a.y) / l) * s];
}
/** Has body i come down off the load as it burnt? He has no more to throw from, and runs. */
export const offLoad = (w: World, i: number): boolean => !!w.furrow && w.furrow.state[F.burnt] > 0 && w.trip!.stop[i] === LOADING + 1 && w.trip!.place[i] < 2;

/** A stop of trip.ts that goes by rules of its own: `waits` while there is nobody at it, `over` as it ends; undefined for any other. */
export function furrowStop(w: World, k: number): 'waits' | 'over' | undefined {
  if (k === FARM) return oxHome(w) ? 'over' : 'waits';
  return k === HOME && !bellTaken(w) ? 'waits' : undefined;
}
/** Do those of stop k run for it? With the ox at home, nobody who fought for it has anything left to fight for. */
export const givesUp = (w: World, k: number): boolean => oxHome(w) && (k === BELL || k === HOME);
/** The middle of a stop that moves: the bell, until it is a wizard's. */
export function furrowMid(w: World, k: number): Spot | undefined {
  return k === BELL && w.carry && !bellTaken(w) ? bell(w) : undefined;
}
/** Where number `n` of the bell's stop stands as it is laid, if they come with the bell: the one who has it where it is, the others round him. */
export function furrowSpot(w: World, k: number, n: number): [number, number] | undefined {
  if (k === LOADING && n < 2 && !w.furrow!.state[F.burnt]) return perch(w, n);
  const m = furrowMid(w, k);
  if (!m || (n > 0 && n < RUNNERS)) return undefined;
  const a = n * 0.382, r = n ? LONG_FURROW.beside[1] : 0;
  return [m.x + cosTurns(a) * r, m.y + sinTurns(a) * r];
}
/** Whom somebody at the log fence goes for: whoever carries the bell, once that wizard is near him. Till then, whoever stands there. */
export function bellTarget(w: World, i: number): number {
  const by = w.furrow && w.trip!.stop[i] === HOME + 1 ? bell(w).by : -1;
  return by >= 0 && by < MAX_SEATS && alive(w, by) && len(w.bodies.x[by] - w.bodies.x[i], w.bodies.y[by] - w.bodies.y[i]) < LONG_FURROW.sees ? by : -1;
}

/** How many pods somebody of stop k has. */
export const podsAt = (w: World, k: number): number => (w.furrow && PODDED.includes(STOPS[k]?.id) ? PODS.each : 0);
/** Walker i at the power source runs to the arm it pulls at, whoever stands about, till it is hurt or somebody's Life draws it. */
export function wellArm(w: World, i: number): [number, number] | undefined {
  const b = w.bodies;
  if (!w.furrow || w.trip!.stop[i] !== WELL + 1 || b.arch[i] !== ARCH.rootwalker || b.hp[i] < b.maxHp[i] || leansTo(w, i) >= 0) return undefined;
  const m = markerOf(w.def, `springwell-${w.trip!.place[i] % 4}`);
  return m && [m.x, m.y];
}
/** Water stands in the wallow while the boars have it. What is frozen or burns there stays so. */
function tickWallow(w: World): void {
  const m = markerOf(w.def, 'wallow-0'), p = w.trip!.stops[WALLOW * STOP_SLOTS], r = LONG_FURROW.wallow;
  if (!m || w.clock[0] % T(LONG_FURROW.fills) || (p !== STOP_PHASE.laid && p !== STOP_PHASE.fight)) return;
  for (let y = -r; y <= r; y += CELL) for (let x = -r; x <= r; x += CELL) {
    const c = x * x + y * y > r * r ? -1 : cellAt(w, m.x + x, m.y + y);
    if (c >= 0 && (w.surf.kind[c] === SURF.none || w.surf.kind[c] === SURF.water)) touchFloor(w, c, EL.water);
  }
}

/** A runner of the bell's stop who still stands. */
const runs3 = (w: World, i: number): boolean => i >= MAX_SEATS && w.trip!.stop[i] === BELL + 1 && w.trip!.place[i] < RUNNERS && w.bodies.kind[i] === KIND.enemy && alive(w, i);
/** The runner nearest to a point, not body `but`: him, or -1, and u to him. */
function runnerNear(w: World, m: Spot, but = -1): [number, number] {
  let by = -1, d = Infinity;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (i !== but && runs3(w, i)) { const e = len(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y); if (e < d) { d = e; by = i; } }
  return [by, d];
}
/** Where the stretch goes on from (x, y) for whoever makes for its end `to`: the next point, on his own side of the road, and which way that is (turns). */
function onward(w: World, x: number, y: number, to: number): [number, number, number] {
  const pts = run(w, 'bell-walk'), step = to ? 1 : -1, last = pts.length - 1;
  let n = 0, d = Infinity;
  for (let q = 0; q <= last; q++) { const e = len(pts[q].x - x, pts[q].y - y); if (e < d) { d = e; n = q; } }
  const a = pts[n], next = pts[Math.max(0, Math.min(last, n + step))], c = n === (to ? last : 0) ? pts[n - step] : a, way = atan2Turns(next.y - c.y, next.x - c.x);
  const side = n === (to ? last : 0) ? 0 : LONG_FURROW.aside;
  return [next.x - sinTurns(way) * side, next.y + cosTurns(way) * side, way];
}
/** Pace `v` u/s as a share of body i's own. */
const share = (w: World, i: number, v: number): number => v / (ARCHETYPES[w.bodies.arch[i]].speed * w.bodies.speedMult[i]);
/**
 * Where somebody of the bell's stop goes for the bell's sake, whether or not they have noticed anybody (`busy`: nobody has): the one who
 * has it along the road, slower when the ox falls behind; the others who take turns to the bell if it lies there, or to their end of the
 * stretch; and those who walk with it at its sides. Undefined: they fight, or, once the bell is a wizard's, stand where they are.
 */
export function bellPost(w: World, i: number, busy: boolean): Rest | undefined {
  if (!w.furrow || w.trip!.stop[i] !== BELL + 1 || bellTaken(w)) return undefined;
  const b = w.bodies, t = bell(w), L = LONG_FURROW, x = b.x[i], y = b.y[i];
  if (runs3(w, i)) {
    if (t.by === i) {
      const ox = oxNow(w), [gx, gy] = onward(w, x, y, w.furrow.state[F.to]);
      return ox && len(ox.chest[0] - x, ox.chest[1] - y) > L.waits ? [x, y] : [gx, gy, share(w, i, busy ? L.walks : L.runs)];
    }
    if (t.by < 0) return runnerNear(w, t)[0] === i ? [t.x, t.y, share(w, i, OX.fast)] : undefined;
    const ends = run(w, 'bell-end'), own = [...ends].sort((p, q) => len(p.x - x, p.y - y) - len(q.x - x, q.y - y))[0];
    return own && [own.x, own.y, share(w, i, L.walks)];
  }
  if (!busy) return undefined;
  const [, , way] = onward(w, t.x, t.y, w.furrow.state[F.to]), n = w.trip!.place[i] - RUNNERS, side = n % 2 ? 1 : -1, on = L.beside[0] - 2.2 * Math.floor(n / 2), off = side * (L.beside[1] + 0.9 * Math.floor(n / 2));
  const gx = t.x + cosTurns(way) * on - sinTurns(way) * off, gy = t.y + sinTurns(way) * on + cosTurns(way) * off;
  return [gx, gy, Math.min(1.4, share(w, i, L.walks * Math.min(1.5, len(gx - x, gy - y) / 1.5)))];
}

/** Puts the ox in the middle of the bell's stretch and the bell before him; the goblins come with the party (trip.ts layStop). */
function start(w: World): void {
  const pts = run(w, 'bell-walk'), n = pts.length >> 1, p = pts[n], q = pts[Math.min(pts.length - 1, n + 2)];
  layOx(w, p.x, p.y, atan2Turns(q.y - p.y, q.x - p.x));
  layThing(w, THING.bell, q.x, q.y);
  w.furrow!.state[F.to] = 1; w.furrow!.at[0] = p.x; w.furrow!.at[1] = p.y;
}

/** Who has the bell: a wizard at last, or the next runner. */
function tickBell(w: World): void {
  const f = w.furrow!.state, t = bell(w), b = w.bodies;
  if (t.by >= 0 && t.by < MAX_SEATS) { f[F.had] ||= w.clock[0] + 1; f[F.last] = 0; return; }
  if (f[F.had]) return;
  if (t.by >= 0) {
    f[F.last] = t.by + 1;
    const pts = run(w, 'bell-walk'), end = pts[f[F.to] ? pts.length - 1 : 0];
    if (len(b.x[t.by] - end.x, b.y[t.by] - end.y) > LONG_FURROW.hands) return;
    const [next, d] = runnerNear(w, end, t.by);
    if (next >= 0 && d < 7) { f[F.gave] = w.clock[0] + 1; f[F.giver] = t.by + 1; giveThing(w, t.k, next); }
    f[F.to] = 1 - f[F.to];
    return;
  }
  const last = f[F.last] - 1;
  if (last >= 0) { if (!alive(w, last) || b.kind[last] !== KIND.enemy) f[F.fell] = w.clock[0] + 1; f[F.last] = 0; }
  const [i, d] = runnerNear(w, t);
  if (i >= 0 && d < LONG_FURROW.takes && !b.down[i]) giveThing(w, t.k, i);
}

/** Fire under the load long enough, or one of those on it burning that long, and it goes up: whoever stands on it comes down. */
function tickLoad(w: World): void {
  const f = w.furrow!.state, m = markerOf(w.def, 'loading-load'), b = w.bodies, L = LONG_FURROW;
  if (!m || f[F.burnt] || !w.trip!.stop.some((s) => s === LOADING + 1)) return;
  let on = false;
  for (let q = 0; q < 8 && !on; q++) on = surfAt(w, m.x + cosTurns(q / 8) * L.load, m.y + sinTurns(q / 8) * L.load) === SURF.fire || surfAt(w, m.x + cosTurns(q / 8) * 1.2, m.y + sinTurns(q / 8) * 1.2) === SURF.fire;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (onLoad(w, i) && alive(w, i)) {
    const at = perch(w, w.trip!.place[i]); if (at) [b.x[i], b.y[i]] = at;
    on ||= b.burn[i] > 0 && !b.scald[i];
  }
  f[F.heat] = on ? f[F.heat] + 1 : Math.max(0, f[F.heat] - 1);
  if (f[F.heat] < T(L.catches)) return;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (onLoad(w, i) && alive(w, i)) {
    const foot = markerOf(w.def, `loading-${w.trip!.place[i]}`); if (foot) { b.x[i] = foot.x; b.y[i] = foot.y; }
    b.hp[i] -= L.falls; b.lastHit[i] = w.clock[0]; b.down[i] = T(L.floors);
    w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: i, src: -1, x: b.x[i], y: b.y[i] });
  }
  f[F.burnt] = w.clock[0] + 1;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: m.x, y: m.y, amount: 1.6, look: 1 });
}

/** A bell he could walk to and doesn't: after a while he shoulders his way to the nearest bit of road, and goes on from there. */
function tickStuck(w: World): void {
  const f = w.furrow!, ox = oxNow(w), t = bell(w), L = LONG_FURROW;
  if (!ox || yokeNow(w)!.phase !== YOKE_PHASE.waits) return; // (in the yard the yoke says where he goes)
  const [x, y] = ox.chest, d = len(t.x - x, t.y - y);
  if (f.state[F.shoves]) { const to = roadBy(w, x, y); if (!to || !shoulder(w, to.x, to.y)) { f.state[F.shoves] = f.state[F.still] = 0; } return; }
  if (len(x - f.at[0], y - f.at[1]) > L.moves || ox.does === OX_DOES.bellows || ox.does === OX_DOES.strains || d < OX.goes + 0.5 || d > OX.loses) { f.state[F.still] = 0; f.at[0] = x; f.at[1] = y; return; }
  if (++f.state[F.still] < T(L.stuck)) return;
  const near = roadBy(w, t.x, t.y);
  if (near && len(near.x - t.x, near.y - t.y) < L.road) f.state[F.shoves] = 1; else f.state[F.still] = 0;
}
/** How long he has been in the yard without the yoke waking. */
function tickYard(w: World): void {
  const f = w.furrow!.state, ox = oxNow(w), y = farmSite(w);
  f[F.waits] = ox && bellTaken(w) && yokeNow(w)!.phase === YOKE_PHASE.waits && len(ox.chest[0] - y.mid.x, ox.chest[1] - y.mid.y) < y.r ? f[F.waits] + 1 : 0;
}
/** The point of the road he walked that is nearest to a spot. */
function roadBy(w: World, x: number, y: number): Spot | undefined {
  let best: Spot | undefined, d = Infinity;
  for (const name of ['furrow', 'bell-walk']) for (const m of run(w, name)) { const e = len(m.x - x, m.y - y); if (e < d) { d = e; best = m; } }
  return best;
}

/** What is called about the bell, for a screen near it: by the one who had it as he falls, to whoever is left to take it, and by one who hands it on at an end of the stretch. */
export function bellLine(w: World, seats: readonly number[]): FolkLine | undefined {
  if (!w.furrow || bellTaken(w)) return undefined;
  const f = w.furrow.state, fell = f[F.fell] >= f[F.gave], at = Math.max(f[F.fell], f[F.gave]) - 1, t = bell(w);
  if (at < 0 || w.clock[0] - at > T(LONG_FURROW.said) || !seats.some((s) => len(w.bodies.x[s] - t.x, w.bodies.y[s] - t.y) < 30)) return undefined;
  const giver = f[F.giver] - 1, b = w.bodies;
  if (!fell) return giver >= 0 && alive(w, giver) && b.kind[giver] === KIND.enemy ? { key: `bell/${at}`, who: 'Goblin', text: 'Your turn! Keep him walking!', body: giver, at: [b.x[giver], b.y[giver]] } : undefined;
  const text = runnerNear(w, t)[0] >= 0 ? "Take it! Don't stop walking!" : 'Nobody left... to walk him...';
  return { key: `bell/${at}`, who: 'Goblin', text, body: -1, at: [t.x, t.y] };
}

/** The markers of the yard, which the generator lays round the farm's own middle, whichever way its road runs. */
let site: { readonly def: unknown; readonly at: YokeSite } | null = null;
/** Turid's yard, where the yoke is fought. */
export function farmSite(w: World): YokeSite {
  if (site?.def !== w.def) {
    const m = (id: string): Spot => markerOf(w.def, id)!;
    site = { def: w.def, at: { mid: m('farm-yard-0'), r: LONG_FURROW.yard, hook: m('hook-0'), door: m('farm-door-0'), held: m('farm-held-0'), ways: [0, 1].map((k) => ({ from: m(`farm-from-${k}`), to: m(`farm-to-${k}`) })), turid: m('farm-turid-0') } };
  }
  return site.at;
}
/** May the yoke wake: the bell has been a wizard's, and nobody who ran after them is still in the yard? */
const wakes = (w: World): boolean => bellTaken(w) && (yardClear(w, farmSite(w)) || w.furrow!.state[F.waits] > T(LONG_FURROW.clear));

/** Does seat i stand at the hook with the bell? What the key does there is the yoke's to say (`hooks`). */
export function byFarmHook(w: World, i: number): boolean {
  const h = w.furrow && markerOf(w.def, 'hook-0');
  return !!h && carriedBy(w, i)?.kind === THING.bell && len(w.bodies.x[i] - h.x, w.bodies.y[i] - h.y) < YOKE.hangs;
}
/** Would the key hang the bell up for seat i, or do nothing because the ox is a way behind? Undefined: it puts the bell down, as anywhere. */
export function hooks(w: World, i: number): 'hangs' | 'alone' | undefined {
  if (!byFarmHook(w, i)) return undefined;
  if (byYokeHook(w, farmSite(w), i)) return 'hangs';
  return yokeNow(w)!.phase === YOKE_PHASE.waits && !oxByHook(w) ? 'alone' : undefined;
}
/** Has the ox come along to the hook? The bell is no use there without him. */
export function oxByHook(w: World): boolean {
  const h = markerOf(w.def, 'hook-0'), ox = oxNow(w);
  return !!h && !!ox && len(ox.chest[0] - h.x, ox.chest[1] - h.y) < LONG_FURROW.home;
}
/** The use key in a camp is the camp's, and by the merchant, with the bell in hand, his; by the hook it hangs the bell up when the yoke's last round wants it there. */
function uses(w: World, inputs: readonly PlayerInput[]): number {
  if (nightPhase(w) !== NIGHT_PHASE.cold && nightPhase(w) !== NIGHT_PHASE.morning) return (1 << MAX_SEATS) - 1;
  let used = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!inputs[i] || !w.seats.active[i] || !(inputs[i].buttons & ~w.seats.prevButtons[i] & BTN.use)) continue;
    if (byMerchant(w, i) && carriedBy(w, i)) { used |= 1 << i; continue; }
    const does = hooks(w, i);
    if (!does) continue;
    used |= 1 << i;
    // (with him a way behind it does nothing, so that the bell isn't put down there by mistake)
    if (does === 'hangs' && canAct(w, i)) hangBell(w, farmSite(w), i);
  }
  return used;
}

/** The load, and once the bell is a wizard's: where it is, where the ox is, and the yoke. (Before that it all goes on as on the first day.) */
const FURROW_DEEDS: Deeds = {
  id: 'furrow',
  keep: (w) => {
    const f = w.furrow!.state, t = bell(w), ox = oxNow(w), burnt = +(f[F.burnt] > 0);
    if (!bellTaken(w) || !ox) return { burnt };
    return { burnt, bell: 1, x: spotKept(t.x), y: spotKept(t.y), hung: +t.fixed, oxX: spotKept(ox.chest[0]), oxY: spotKept(ox.chest[1]), oxFace: Math.round((((ox.face % 1) + 1) % 1) * 60000), ...yokeKept(w) };
  },
  bring: (w, had) => {
    const f = w.furrow!, s = f.state;
    if (had('burnt')) s[F.burnt] = 1;
    if (!['bell', 'oxX', 'oxY', 'x', 'y'].every((n) => had(n) > 0)) return;
    s[F.had] = 1;
    layOx(w, spotHad(had('oxX')), spotHad(had('oxY')), had('oxFace') / 60000); [f.at[0], f.at[1]] = oxNow(w)!.chest;
    yokeHad(w, farmSite(w), had);
    moveThing(w, bell(w).k, spotHad(had('x')), spotHad(had('y')), had('hung') > 0);
    if (yokeHome(w)) s[F.home] = 1;
  },
};

/** The trip, on this land with the bell, the ox and his yoke in it, and on every other as it was. */
export function withFurrow(m: Mode): Mode {
  const inner: Mode = {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.furrow = isFurrowLand(w) ? { state: new Int32Array(F.size), at: new Float64Array(2) } : null; },
    setup: (w, opts) => { m.setup(w, opts); if (w.furrow) start(w); },
    director: (w) => { if (w.furrow && hasOx(w)) { tickBell(w); tickLoad(w); tickWallow(w); tickStuck(w); tickYard(w); if (yokeHome(w)) w.furrow.state[F.home] ||= w.clock[0] + 1; } m.director(w); },
    overWalls: (w, i) => onLoad(w, i) || (m.overWalls?.(w, i) ?? false),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.furrow ? [w.furrow] : [])],
    deeds: (w) => [...(m.deeds?.(w) ?? []), ...(w.furrow ? [FURROW_DEEDS] : [])],
  };
  return withCarry(withOx(withYoke(inner, farmSite, { ready: wakes, when: isFurrowLand, asked: true, gives: giveStory }), isFurrowLand), uses, isFurrowLand);
}
