/**
 * The gang's chief in the innkeeper's armchair, carried by four of his goblins (land-tales.ts `chief`).
 *
 * Up there nothing reaches him: what would have hurt him hurts whoever carries him nearest to it, and he throws hams. Two carriers hold
 * the chair up, and others run in to take an empty corner. With fewer than two it tips over, and for as long as he lies there he
 * can be hurt, but by no more than a third or so each time (CHAIR.floors). Then goblins pick him up and run with him to the
 * nearest of the three leaders who still stands (Tale.turns), where he fights again; with none of them left he stays where he is.
 * After the third fall, or with nobody left to carry him, he fights on foot, and at the last of his health he sits down and sulks.
 *
 * He is at one stop of the road at a time and keeps its fight open. His carriers are extra goblins of that stop. All of it is
 * w.trip.chair, one set of slots.
 * why: design/2026-12-29-the-chief-in-his-chair
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { barnBeaten } from './barn';
import { BODY, T } from './config';
import { spotHad, spotKept, turnsHad, turnsKept, type Deeds, type Kept } from './deeds';
import { EL, N_EL } from './elements';
import { strike, turnToward } from './enemies';
import { marker, nearest, taleOf, type FolkLine } from './folk';
import { len } from './geom';
import { potFlight } from './jobs';
import { spawnMissile } from './missiles';
import { spawnEnemy } from './spawn';
import type { Rest } from './mode';
import { neighbourAt, neighboursCome, neighboursGo, neighboursStand, neighboursThere, neighboursWay, NEIGHBOURS, villageComes } from './neighbours';
import { momentNow } from './moment';
import { clearWay, footNear, wayNear } from './nav';
import type { Payload } from './payload';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { wallAt, walkOf } from './walls';
import { isApart, alive, KIND, MAX_BODIES, MAX_SEATS, MISSILE, TEAM, type World } from './world';

export const CHAIR = {
  /** He keeps this far from the nearest wizard, u; goes no further from where he took his place at a stop; and how fast he is carried, u/s, and turned, turns/s. */
  keeps: [6.5, 11], leash: 13, carried: 2.4, turns: 0.45,
  /** u from a wizard at which he and his carriers notice, if nobody at the stop has before; and at which a wizard is near enough for him to be there at all; and at least how far from the camp's fire he sits. */
  sees: 13, lay: 70, fire: 4.5,
  /** Where the four carriers have hold, u ahead of the chair's middle and to its side; how near an empty corner is one to take it, and how near the chair if something stands in the way; s from one runner-in to the next, and u from which they come. */
  corners: [[1.9, -1.05], [1.9, 1.05], [-1.9, -1.05], [-1.9, 1.05]], takes: 0.7, squeeze: 3.2, refill: 2, from: 16,
  /** Fewer than this many hold it, and it falls. */
  holds: 2,
  /** More health for each friend, a share of his own. */
  friend: 0.35,
  /** A carrier's health and pace, times a goblin's own. */
  carrier: 1.6, runs: 1.7,
  /** The shares of his health that the first falls leave him at least, and the s he lies there at least, the first of them the fall itself; s that he stays up there with nobody under him before the first of them; s until he is up in it again, and s after which he gets up by himself if nobody has come (half as long again if they are on their way); u to his right that he lands; and turns off east that the chair faces at most as he lies there. */
  floors: [0.68, 0.38, 0.12], lies: 6.5, falls: 0.9, stays: 0.7, lifts: 1.2, waits: 16, lands: 2.67, shown: 0.16,
  /** With no leader left to be carried off to, those of the gang who are still about come to him instead as he is picked up, half from each of two sides: who, after his first fall and after his second. */
  comes: [[ARCH.swarmer, ARCH.caster, ARCH.swarmer, ARCH.caster, ARCH.swarmer], [ARCH.grabber, ARCH.shieldbearer, ARCH.caster, ARCH.caster, ARCH.swarmer, ARCH.swarmer]],
  /** Off to the next one: u/s; u from every wizard at which they are out of sight and there; and u from the place itself at which they have arrived. */
  flees: 4.7, gone: 46, there: 9,
  /** Hams: s from one to the next (shorter by a share for each fall), s from his reaching back to its leaving his hand, u it is thrown at most, how wide it lands, its damage and shove, and how much of your walk it is aimed ahead. */
  every: 2.6, sooner: 0.15, windup: 0.6, reach: 15, wide: 1.5, damage: 18, knock: 7, ahead: 0.85,
  /** s of getting out of the wreck before he fights on foot, and the share of his health that he has left at most by then; and u/s at which those who run are led round him once he sits. */
  stands: 1.8, winded: 0.35, round: 2,
  /** s after which it is over, whoever is still running. */
  lets: 20,
  /** s he looks at the village that has come, before he sits down. */
  faces: 3.4,
  /** Sulking: s before he has a word for whoever comes to him, s between two, and u from him that is near. */
  mutters: 9, muttered: 14, mutter: 3.4,
  /** s that a village which came to him once he sat waits there for somebody to be near. */
  called: 90,
  /** s he has for a line, and u within which it is heard. */
  says: 4, heard: 30,
} as const;

/** `off`: nobody is there (not come upon yet, or out of sight on his way to the stop he is at); carried about; fallen; on the run; on foot; sulking, which is the end of it. */
export const CHAIR_PHASE = { off: 0, borne: 1, down: 2, flees: 3, afoot: 4, sulks: 5 } as const;
const P = CHAIR_PHASE;
/** Slots of w.trip.chair. `at` the stop he is at, + 1; `t` ticks of the phase; `hp` what he had when last looked at, 0 before he has been seen; `falls`; `been` the stops he has been at, as bits by their place in Tale.turns; `up`: the fight is on; x, y, face: the chair; hx, hy where he took his place; `throwT` ticks to the next ham, and aimX, aimY where it is meant; `fill` ticks to the next runner-in; `lift` ticks he has been being lifted; `sent`: a crew was sent for in this fall; `said` the line, + 1, and `sayT` its ticks; `met` the village is coming to him, 2 once he has seen them all; `one` the four carriers' bodies, + 1, and `has` whether each has hold; `road`: he is between two stops, not at one; `threw` ticks since the last ham left his hand. */
const S = { phase: 0, body: 1, at: 2, t: 3, hp: 4, falls: 5, been: 6, up: 7, x: 8, y: 9, face: 10, hx: 11, hy: 12, throwT: 13, aimX: 14, aimY: 15, fill: 16, lift: 17, sent: 18, said: 19, sayT: 20, one: 21, has: 25, road: 29, threw: 30, met: 31 } as const;
export const CHAIR_SLOTS = 32;
/** The `place` of a goblin of his who is of no stop (they were on the run). */
const STRAY = 255;

/** What the road (trip.ts) does for him. `extra`: one more goblin at stop k, `quiet` if nobody there has noticed yet; `rouse`: the fight at stop k is on; `win`: it is over, wherever it had got to, and whoever is seen there runs. */
export interface ChairRoad {
  readonly middle: (w: World, k: number) => { readonly x: number; readonly y: number } | undefined;
  readonly fights: (w: World, k: number) => boolean; readonly laid: (w: World, k: number) => boolean; readonly won: (w: World, k: number) => boolean; readonly met: (w: World, k: number) => boolean;
  /** An enemy as strong as those of stop k are by now. */
  readonly foe: (w: World, arch: number, x: number, y: number, k: number) => number;
  readonly extra: (w: World, i: number, k: number, quiet: boolean) => void;
  readonly rouse: (w: World, k: number) => void; readonly win: (w: World, k: number) => void;
  /** Points along the roads. */
  readonly ways: (w: World) => readonly { readonly x: number; readonly y: number }[];
}

const id = (stop: string): number => STOPS.findIndex((s) => s.id === stop), HOME = id('camp');
/** Is this the gang's land? */
const his = (w: World): boolean => !!w.trip && !!marker(w, 'tale-chief');
export const chairPhase = (w: World): number => w.trip?.chair[S.phase] ?? P.off;
/** The chief's body, or -1. */
export const chiefOf = (w: World): number => { const i = (w.trip?.chair[S.body] ?? 0) - 1; return i >= MAX_SEATS && w.bodies.kind[i] ? i : -1; };
/** Is the land's story his, and not over with him? (With the camp passed by, he never was.) */
export const chairOpen = (w: World): boolean => his(w) && w.trip!.chair[S.phase] !== P.sulks;
/** Is he at stop k, so that its fight isn't over? */
export const chairAt = (w: World, k: number): boolean => { const p = chairPhase(w); return p !== P.off && p !== P.flees && p !== P.sulks && !w.trip!.chair[S.road] && w.trip!.chair[S.at] === k + 1; };
/** Has he sat down to sulk at stop k? Then whoever is left there runs. */
export const chairLeft = (w: World, k: number): boolean => chairPhase(w) === P.sulks && w.trip!.chair[S.body] > 0 && !w.trip!.chair[S.road] && w.trip!.chair[S.at] === k + 1;
/** Has he sat there so long that whoever hasn't got away from stop k by now (one too wide for the gap he is in) holds nothing up? They are strays from here on, still running. */
export function chairLets(w: World, k: number): boolean {
  if (w.trip!.chair[S.t] < T(CHAIR.lets)) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.trip!.stop[i] === k + 1 && w.bodies.kind[i] === KIND.enemy) { w.trip!.stop[i] = 0; w.trip!.place[i] = STRAY; }
  return true;
}
/** Has the village set out to him, or does it stand there, with nobody near yet to see him look round at it? */
export const villageWaits = (w: World): boolean => chairPhase(w) === P.sulks && w.trip!.chair[S.met] === 1;
/** A fight of his is on, wherever. */
export const chairFights = (w: World): boolean => { const c = w.trip?.chair; return !!c && !!c[S.up] && c[S.phase] !== P.off && c[S.phase] !== P.sulks; };
/** The stop he has fled to, for the map; -1 while he is where he always was, or where the party can see him. */
export const chairTold = (w: World): number => { const c = w.trip?.chair; return c && c[S.falls] && c[S.phase] !== P.sulks ? c[S.at] - 1 : -1; };
/** Everything a drawing of it needs: the chair, how far each part has got (s), how long since he threw (s) and since he began to say something (s, -1 when silent), where the next ham is meant (`aim`, from 0 as he reaches back to 1 as it leaves his hand), and who has hold of which corner (-1 nobody). */
export interface ChairNow { phase: number; x: number; y: number; face: number; t: number; lift: number; fleeing: boolean; roused: boolean; aim: number; aimX: number; aimY: number; threw: number; says: number; chief: number; bearers: readonly number[] }
export function chairNow(w: World): ChairNow | undefined {
  const c = w.trip?.chair;
  if (!c || c[S.phase] === P.off) return undefined;
  const wind = T(CHAIR.windup);
  return {
    phase: c[S.phase], x: c[S.x], y: c[S.y], face: c[S.face], t: Math.max(0, c[S.t]) / 60, lift: c[S.lift] / 60, fleeing: c[S.phase] === P.flees, roused: !!c[S.up],
    aim: c[S.phase] === P.borne && c[S.up] && c[S.throwT] > 0 && c[S.throwT] <= wind ? 1 - c[S.throwT] / wind : -1, aimX: c[S.aimX], aimY: c[S.aimY], threw: c[S.threw] / 60, says: c[S.said] ? c[S.sayT] / 60 : -1,
    chief: chiefOf(w), bearers: CHAIR.corners.map((_, n) => (c[S.has + n] ? c[S.one + n] - 1 : -1)),
  };
}

const corner = (c: Float64Array, n: number): [number, number] => { const [f, s] = CHAIR.corners[n], cos = cosTurns(c[S.face]), sin = sinTurns(c[S.face]); return [c[S.x] + cos * f - sin * s, c[S.y] + sin * f + cos * s]; };
/** Which corner body i carries, or runs to; -1 none. */
function cornerOf(w: World, i: number): number { const c = w.trip!.chair; for (let n = 0; n < CHAIR.corners.length; n++) if (c[S.one + n] === i + 1) return n; return -1; }
/** On their feet and able to carry. */
const fit = (w: World, i: number): boolean => { const b = w.bodies; return b.kind[i] === KIND.enemy && alive(w, i) && !b.frozen[i] && !b.stun[i] && !b.down[i] && len(b.kx[i], b.ky[i]) < 4; };
const clears = (c: Float64Array): void => { c.fill(0, S.one, S.has + CHAIR.corners.length); };
function goes(c: Float64Array, phase: number): void { c[S.phase] = phase; c[S.t] = c[S.lift] = 0; }
function says(c: Float64Array, line: number): void { c[S.said] = line + 1; c[S.sayT] = 0; }

/** Where the chief, or whoever carries him, goes: undefined for anybody else, and for him on foot in a fight. */
export function chairPost(w: World, i: number): Rest | undefined {
  const c = w.trip?.chair;
  if (!c || c[S.phase] === P.off || c[S.phase] === P.sulks) return undefined;
  const b = w.bodies;
  if (c[S.body] === i + 1) return c[S.phase] === P.afoot && c[S.up] && c[S.t] > T(CHAIR.stands) ? undefined : [b.x[i], b.y[i]];
  const n = cornerOf(w, i);
  if (n < 0) return undefined;
  if (c[S.has + n]) return [b.x[i], b.y[i]];
  const [x, y] = corner(c, n), [tx, ty] = clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : wayNear(w, i, c[S.x], c[S.y]); // (one way for all four of them)
  return [tx, ty, CHAIR.runs];
}
/** Has he not noticed anybody? */
export const chairLurks = (w: World, i: number): boolean => { const c = w.trip?.chair; return !!c && c[S.body] === i + 1 && !c[S.up] && c[S.phase] !== P.off; };
/** The chief's own body: nothing takes the last of his health (tickChair sees to what becomes of him then). */
export const isChief = (w: World, i: number): boolean => i >= MAX_SEATS && w.trip?.chair[S.body] === i + 1 && w.bodies.arch[i] === ARCH.chief;

/** Room for the chair and those who carry it. */
const roomy = (w: World, x: number, y: number): boolean => wallAt(w, x, y, 1.9) < 0;
/** Where he takes his place at stop k: near its middle, on open ground and in sight of it. */
function placeAt(w: World, k: number, m: { x: number; y: number }): [number, number] {
  const own = k === HOME ? marker(w, 'chief') : undefined, fire = k === HOME ? marker(w, 'fire') : undefined;
  const clear = (x: number, y: number): boolean => roomy(w, x, y) && (!fire || len(x - fire.x, y - fire.y) > CHAIR.fire);
  if (own && clear(own.x, own.y)) return [own.x, own.y];
  for (const r of [4, 6, 8]) for (let q = 0; q < 8; q++) { const x = m.x + cosTurns(q / 8 + 0.75) * r, y = m.y + sinTurns(q / 8 + 0.75) * r; if (clear(x, y) && clearWay(w, x, y, m.x, m.y)) return [x, y]; }
  return [m.x, m.y];
}
/** Four who carry him stand at its corners. */
function crew(w: World, k: number, road: ChairRoad, quiet: boolean): void {
  const c = w.trip!.chair;
  for (let n = 0; n < CHAIR.corners.length; n++) {
    const [x, y] = corner(c, n), i = road.foe(w, ARCH.swarmer, x, y, k);
    if (i < 0) continue;
    w.bodies.maxHp[i] *= CHAIR.carrier; w.bodies.hp[i] = w.bodies.maxHp[i];
    road.extra(w, i, k, quiet);
    c[S.one + n] = i + 1; c[S.has + n] = 1;
  }
}
/** He is at stop k, up in his chair (or, once he has done with it, on his feet), and nobody has noticed the party yet. */
function appears(w: World, k: number, road: ChairRoad): void {
  const c = w.trip!.chair, m = road.middle(w, k)!, [x, y] = placeAt(w, k, m), [seat] = nearest(w, x, y);
  c[S.face] = seat >= 0 ? atan2Turns(w.bodies.y[seat] - y, w.bodies.x[seat] - x) : 0.25;
  const i = road.foe(w, ARCH.chief, x, y, k);
  if (i < 0) return;
  const b = w.bodies, walks = c[S.falls] >= CHAIR.floors.length;
  b.maxHp[i] *= 1 + CHAIR.friend * (w.seats.active.reduce((n, on) => n + (on ? 1 : 0), 0) - 1); b.hp[i] = b.maxHp[i];
  c[S.body] = i + 1; c[S.x] = c[S.hx] = x; c[S.y] = c[S.hy] = y; c[S.up] = c[S.road] = 0; c[S.throwT] = T(CHAIR.every / 2); c[S.threw] = T(CHAIR.every);
  if (c[S.hp]) b.hp[i] = Math.min(b.maxHp[i], c[S.hp]);
  if (walks) b.hp[i] = Math.min(b.hp[i], b.maxHp[i] * CHAIR.winded);
  c[S.hp] = b.hp[i];
  b.face[i] = c[S.face];
  clears(c);
  goes(c, walks ? P.afoot : P.borne);
  if (!walks) crew(w, k, road, !road.won(w, k));
}
/** Nobody of it is there any more; what he has lost stays lost. */
function vanishes(w: World): void {
  const c = w.trip!.chair, b = w.bodies;
  for (const n of [S.body, S.one, S.one + 1, S.one + 2, S.one + 3]) { const i = c[n] - 1; if (i >= MAX_SEATS && b.kind[i] === KIND.enemy) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; } }
  // (the village had come for his last fall: then that one is still to come, and so are they)
  if (c[S.met]) { c[S.falls]--; neighboursGo(w); }
  c[S.body] = c[S.up] = c[S.road] = c[S.met] = 0; clears(c);
  goes(c, P.off);
}
/** Everybody at stop k is taken off it: so is he, if he is there. */
export function chairForgets(w: World, k: number): void { if (chairAt(w, k)) vanishes(w); }
/** Now that he has given up: who of his is left at the stop he is at, and wherever they had carried him, for them to run. */
export function chairRuns(w: World): number[] {
  const c = w.trip!.chair, t = w.trip!, out: number[] = [];
  if (chairPhase(w) !== P.sulks || !c[S.body]) return out;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && alive(w, i) && (t.stop[i] ? !c[S.road] && t.stop[i] === c[S.at] : t.place[i] === STRAY)) out.push(i);
  return out;
}
/** Body i is one of his, of no stop. */
export function chairTakes(w: World, i: number): void { w.trip!.stop[i] = 0; w.trip!.place[i] = STRAY; }
/** The stop he has himself carried to now: the nearest of the three that is still to be beaten and where he hasn't been, or -1. */
function next(w: World, road: ChairRoad): number {
  const c = w.trip!.chair;
  let best = -1, d = Infinity;
  taleOf(w)!.turns!.on.forEach((stop, n) => {
    const k = id(stop), m = road.middle(w, k);
    if (!m || road.won(w, k) || c[S.been] & (1 << n) || c[S.at] === k + 1) return;
    const e = len(m.x - c[S.x], m.y - c[S.y]);
    if (e < d) { d = e; best = k; }
  });
  return best;
}
function been(w: World): void { const c = w.trip!.chair, n = taleOf(w)!.turns!.on.findIndex((stop) => id(stop) === c[S.at] - 1); if (n >= 0) c[S.been] |= 1 << n; }

/** Who has hold of the chair: those who can't any more let go of it, those who run to an empty corner take it, and now and then another sets out for one. */
function carriers(w: World, k: number): number {
  const c = w.trip!.chair, b = w.bodies;
  let hold = 0;
  for (let n = 0; n < CHAIR.corners.length; n++) {
    const i = c[S.one + n] - 1;
    if (i < 0) continue;
    if (!fit(w, i)) { c[S.one + n] = c[S.has + n] = 0; c[S.fill] = Math.max(c[S.fill], T(CHAIR.refill)); continue; }
    const [x, y] = corner(c, n);
    // (a corner with a tent or a wall in the way is taken from as near as they get)
    if (!c[S.has + n] && (len(b.x[i] - x, b.y[i] - y) < CHAIR.takes || (len(b.x[i] - c[S.x], b.y[i] - c[S.y]) < CHAIR.squeeze && !clearWay(w, b.x[i], b.y[i], x, y)))) c[S.has + n] = 1;
    if (c[S.has + n]) hold++;
  }
  if (c[S.fill] > 0) { c[S.fill]--; return hold; }
  const n = CHAIR.corners.findIndex((_, q) => !c[S.one + q]);
  if (n < 0 || !c[S.up]) return hold;
  let by = -1, d: number = CHAIR.from;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if ((w.trip!.stop[i] ? w.trip!.stop[i] !== k + 1 || c[S.road] : w.trip!.place[i] !== STRAY) || b.arch[i] !== ARCH.swarmer || cornerOf(w, i) >= 0 || !fit(w, i)) continue;
    const e = len(b.x[i] - c[S.x], b.y[i] - c[S.y]);
    if (e < d) { d = e; by = i; }
  }
  if (by >= 0) { c[S.one + n] = by + 1; c[S.fill] = T(CHAIR.refill); }
  return hold;
}
/** Those who have hold of it are where it is, and turned as it is. */
function snap(w: World): void {
  const c = w.trip!.chair, b = w.bodies, i = c[S.body] - 1;
  for (let n = 0; n < CHAIR.corners.length; n++) { const j = c[S.one + n] - 1; if (j < 0 || !c[S.has + n]) continue; [b.x[j], b.y[j]] = corner(c, n); b.vx[j] = b.vy[j] = 0; b.face[j] = c[S.face]; }
  if (c[S.phase] === P.borne || c[S.phase] === P.flees) { b.x[i] = c[S.x]; b.y[i] = c[S.y]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = c[S.face]; b.frozen[i] = b.stun[i] = b.down[i] = 0; }
}
/** What would have hurt him up there hurts whoever carries him nearest to it. */
function passesOn(w: World, i: number): boolean {
  const c = w.trip!.chair, b = w.bodies, took = c[S.hp] - b.hp[i];
  b.hp[i] = c[S.hp]; b.burn[i] = 0;
  if (took <= 0) return false;
  const [seat] = nearest(w, b.x[i], b.y[i]);
  let by = -1, d = Infinity;
  for (let n = 0; n < CHAIR.corners.length; n++) { const j = c[S.one + n] - 1; if (j < 0 || !c[S.has + n]) continue; const e = seat >= 0 ? len(b.x[j] - b.x[seat], b.y[j] - b.y[seat]) : 0; if (e < d) { d = e; by = j; } }
  w.tally?.moved(w, i, by, took);
  if (by < 0) return true;
  b.hp[by] -= took; b.lastEl[by] = b.lastEl[i]; b.lastMix[by] = b.lastMix[i]; b.lastHit[by] = w.clock[0];
  w.events.push({ tick: w.clock[0], kind: 'hit', who: by, src: i, x: b.x[by], y: b.y[by], amount: took, look: b.lastEl[i], ...(took < 5 && { dot: 1 as const }) });
  return true;
}
/** The chair goes a step to (x, y), unless there is no room for it (`anyhow`: along a way that is known). */
function shift(w: World, x: number, y: number, speed: number, anyhow = false): boolean {
  const c = w.trip!.chair, dx = x - c[S.x], dy = y - c[S.y], d = len(dx, dy);
  if (d < 0.05) return false;
  const step = Math.min(d, (speed * BODY.pace) / 60), nx = c[S.x] + (dx / d) * step, ny = c[S.y] + (dy / d) * step;
  if (!anyhow && wallAt(w, nx, ny, 0.8) >= 0 && wallAt(w, c[S.x], c[S.y], 0.8) < 0) return false;
  c[S.x] = nx; c[S.y] = ny;
  return true;
}
function turn(c: Float64Array, to: number): void { const d = to - c[S.face] - Math.round(to - c[S.face]), most = CHAIR.turns / 60; c[S.face] += Math.max(-most, Math.min(most, d)); }

// ---- the hams

const HAM_ELS = new Uint8Array(N_EL);
HAM_ELS[EL.earth - 1] = 1;
const HAM: Payload = { counts: HAM_ELS, at: 0, heal: false, scald: false, freeze: false, shot: true, mod: null, look: EL.earth, formN: 1 };
/** He throws whatever is in reach, at whoever is nearest, some of the way ahead of their walk. */
function throws(w: World, i: number, seat: number, d: number): void {
  const c = w.trip!.chair, b = w.bodies, wind = T(CHAIR.windup);
  if (c[S.throwT] > wind || (seat >= 0 && d < CHAIR.reach) || c[S.throwT] < wind) c[S.throwT]--;
  if (c[S.throwT] === wind - 1) {
    if (seat < 0) { c[S.throwT] = wind; return; }
    const [ax, ay] = walkOf(w, seat, (CHAIR.windup + potFlight(d)) * CHAIR.ahead);
    c[S.aimX] = b.x[seat] + ax; c[S.aimY] = b.y[seat] + ay;
  }
  if (c[S.throwT] > 0) return;
  c[S.threw] = 0;
  c[S.throwT] = T(CHAIR.every * (1 - CHAIR.sooner * c[S.falls]));
  const m = w.missiles, dx = c[S.aimX] - b.x[i], dy = c[S.aimY] - b.y[i], e = len(dx, dy) || 1, j = spawnMissile(w, i, HAM, dx / e, dy / e, MISSILE.ham, b.dmgMult[i], 0, 0);
  if (j < 0) return;
  const ticks = T(potFlight(e));
  m.tx[j] = c[S.aimX]; m.ty[j] = c[S.aimY]; m.life[j] = ticks; m.arcR[j] = ticks;
  m.vx[j] = ((m.tx[j] - m.x[j]) / ticks) * 60; m.vy[j] = ((m.ty[j] - m.y[j]) / ticks) * 60;
}
/** A ham of body `src`'s comes down at (x, y). */
export function hamLands(w: World, src: number, x: number, y: number, scale: number): void {
  const b = w.bodies;
  for (let s = 0; s < b.kind.length; s++) {
    if (b.team[s] !== TEAM.players || !alive(w, s) || b.downed[s] || isApart(w, s)) continue;
    const dx = b.x[s] - x, dy = b.y[s] - y, d = len(dx, dy);
    if (d < CHAIR.wide + b.r[s]) strike(w, src, s, CHAIR.damage * scale, CHAIR.knock, d > 0.05 ? dx / d : 0, d > 0.05 ? dy / d : 1);
  }
  w.events.push({ tick: w.clock[0], kind: 'burst', who: src, x, y, amount: CHAIR.wide, look: EL.earth });
}

// ---- how it goes

/** Up there, about the stop: some way off the nearest wizard, turned to them, and throwing. */
function borne(w: World, i: number, k: number, road: ChairRoad): void {
  const c = w.trip!.chair, b = w.bodies, [seat, d] = nearest(w, c[S.x], c[S.y]);
  const hit = passesOn(w, i);
  if (!c[S.up]) { if (!road.fights(w, k) && d > CHAIR.sees && !hit) { carriers(w, k); snap(w); return; } wakes(w, k, road); }
  if (carriers(w, k) < CHAIR.holds) { falls(w, road); return; }
  if (seat >= 0) {
    const dx = c[S.x] - b.x[seat], dy = c[S.y] - b.y[seat], [least, most] = CHAIR.keeps, e = d || 1;
    turn(c, atan2Turns(-dy, -dx));
    const want = d < least ? least + 1 : d > most ? most - 1 : 0;
    let x = c[S.x], y = c[S.y];
    if (want) { x = b.x[seat] + (dx / e) * want; y = b.y[seat] + (dy / e) * want; }
    const hx = x - c[S.hx], hy = y - c[S.hy], h = len(hx, hy);
    if (h > CHAIR.leash) { x = c[S.hx] + (hx / h) * CHAIR.leash; y = c[S.hy] + (hy / h) * CHAIR.leash; }
    // (with a wall behind him, or at the end of where he goes, along it)
    if (want && !shift(w, x, y, CHAIR.carried) && d < least) { const s = i % 2 ? 1 : -1; if (!shift(w, c[S.x] - dy * s, c[S.y] + dx * s, CHAIR.carried)) shift(w, c[S.x] + dy * s, c[S.y] - dx * s, CHAIR.carried); }
  }
  snap(w);
  throws(w, i, seat, d);
}
function wakes(w: World, k: number, road: ChairRoad): void {
  const c = w.trip!.chair;
  c[S.up] = 1; road.rouse(w, k);
  says(c, c[S.phase] === P.afoot ? LINE.walks : c[S.falls] ? LINE.again : barnBeaten(w) ? LINE.alone : LINE.first);
}
/** The chair tips over, and he lies beside it. */
function falls(w: World, road: ChairRoad): void {
  const c = w.trip!.chair, b = w.bodies, i = c[S.body] - 1;
  for (let n = 0; n < CHAIR.corners.length; n++) { const j = c[S.one + n] - 1; if (j >= 0) c[S.one + n] = c[S.has + n] = 0; }
  c[S.falls]++; c[S.sent] = 0; c[S.fill] = 0;
  c[S.hp] = b.hp[i];
  goes(c, P.down);
  // (the first time it stays up there until his lads lie on the ground: down)
  if (c[S.falls] === 1) c[S.t] = -T(CHAIR.stays); else says(c, c[S.falls] === 2 ? LINE.fellAgain : LINE.last);
  // (the last of it, with all three who led them beaten: the village has seen enough)
  if (c[S.falls] >= CHAIR.floors.length && villageComes(w)) { calls(w, c[S.x], c[S.y], road); }
}
/** The village sets out to stand round him, where he is at (x, y). */
function calls(w: World, x: number, y: number, road: ChairRoad): void { const at = hidden(w, x, y, road); if (at) { neighboursCome(w, x, y, at.x, at.y); w.trip!.chair[S.met] = 1; } }
/** He lies there and can be hurt, until enough of them have come to pick him up. */
function down(w: World, i: number, k: number, road: ChairRoad): void {
  const c = w.trip!.chair, b = w.bodies, last = c[S.falls] > CHAIR.floors.length - 1, floor = b.maxHp[i] * (CHAIR.floors[c[S.falls] - 1] ?? 0);
  // (not while the chair is still up there)
  if (c[S.t] < 0) { b.hp[i] = c[S.hp]; b.x[i] = c[S.x]; b.y[i] = c[S.y]; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = c[S.face]; return; }
  if (b.hp[i] < floor) { b.hp[i] = Math.min(c[S.hp], floor); b.burn[i] = 0; }
  c[S.hp] = b.hp[i];
  // (it swings round as it goes, so that he comes down on the side the camera is on and not behind the chair)
  if (c[S.said] === LINE.lads + 1 && c[S.t] >= T(CHAIR.falls)) says(c, LINE.fell);
  const f = c[S.face] - Math.round(c[S.face]), to = Math.max(-CHAIR.shown, Math.min(CHAIR.shown, f)), left = T(CHAIR.falls * 0.6) - c[S.t];
  if (left >= 0) c[S.face] = f + (to - f) / (left + 1);
  // (or all of it as the world stands still for it: he hangs there, and falls)
  if (!c[S.t]) { const stops = momentNow(w, 'hangs', i); says(c, stops ? LINE.lads : LINE.fell); if (stops) { c[S.face] = to; c[S.t] = T(CHAIR.falls); } }
  // (over to his right as it goes, and back up into it)
  const rx = -sinTurns(c[S.face]), ry = cosTurns(c[S.face]), out = c[S.lift] ? 1 - c[S.lift] / T(CHAIR.lifts) : Math.min(1, c[S.t] / T(CHAIR.falls * 0.6)), far = CHAIR.lands * out * (wallAt(w, c[S.x] + rx * CHAIR.lands, c[S.y] + ry * CHAIR.lands, 0.6) < 0 ? 1 : 0.3);
  b.x[i] = c[S.x] + rx * far; b.y[i] = c[S.y] + ry * far; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = c[S.face];
  if (last) {
    if (c[S.t] < T(CHAIR.lies)) return;
    // (he waits for whoever is on their way to him, looks round at them all, and that is that)
    if (c[S.met] && c[S.t] < T(CHAIR.waits) && neighboursThere(w) < NEIGHBOURS.who.length - 1) return;
    if (!c[S.met]) goes(c, P.afoot);
    else if (c[S.met] === 1) { c[S.met] = 2; c[S.t] = T(CHAIR.waits); says(c, LINE.faced); if (momentNow(w, 'village', i)) c[S.t] = T(CHAIR.waits + CHAIR.faces); }
    else if (c[S.t] >= T(CHAIR.waits + CHAIR.faces)) { c[S.up] = 1; gives(w, i, k, road); }
    return;
  }
  if (c[S.t] < T(CHAIR.lies - 2.5) && !c[S.lift]) return; // (they pull themselves together first)
  // those of the stop who are left, a few at a time; and if they are too few, a crew comes from out of sight
  const hold = carriers(w, k), some = CHAIR.corners.filter((_, n) => c[S.one + n]).length;
  if (some && c[S.fill] > T(0.3)) c[S.fill] = T(0.3);
  if (some < CHAIR.holds && !c[S.sent]) { c[S.sent] = 1; send(w, k, road); }
  if (hold >= CHAIR.holds && c[S.t] >= T(CHAIR.lies)) {
    if (++c[S.lift] >= T(CHAIR.lifts)) lifted(w, k, road);
    return;
  }
  c[S.lift] = 0;
  if (c[S.t] >= T(CHAIR.waits) * (some ? 1.5 : 1)) { c[S.falls] = CHAIR.floors.length; goes(c, P.afoot); says(c, LINE.last); }
}
/** The nearest place no wizard sees and there is a way from to him, along the road if it's near; with `but`, one on another side of him than that, if there is any. */
function hidden(w: World, x: number, y: number, road: ChairRoad, but?: { x: number; y: number }): { x: number; y: number } | undefined {
  const spots: { x: number; y: number }[] = road.ways(w).filter((m) => len(m.x - x, m.y - y) < 45);
  for (const r of [28, 34, 40]) for (let q = 0; q < 12; q++) spots.push({ x: x + cosTurns(q / 12) * r, y: y + sinTurns(q / 12) * r });
  const other = (m: { x: number; y: number }): boolean => !but || (m.x - x) * (but.x - x) + (m.y - y) * (but.y - y) < 0;
  return spots.filter((m) => other(m) && len(m.x - x, m.y - y) > 12 && nearest(w, m.x, m.y)[1] > 25 && wallAt(w, m.x, m.y, 1.2) < 0).slice(0, 4).find((m) => footNear(w, m.x, m.y, x, y));
}
/** Two places like that, on two sides of him if there are. */
function twoSides(w: World, road: ChairRoad): readonly [{ x: number; y: number }, { x: number; y: number }] | undefined {
  const c = w.trip!.chair, one = hidden(w, c[S.x], c[S.y], road);
  return one && [one, hidden(w, c[S.x], c[S.y], road, one) ?? one];
}
/** What is left of the gang comes to him. Says whether anybody does. */
function rallies(w: World, k: number, road: ChairRoad): boolean {
  const who = CHAIR.comes[w.trip!.chair[S.falls] - 1], sides = who && twoSides(w, road); let some = false;
  if (sides) who.forEach((arch, n) => { const at = sides[n % 2], a = n / who.length, i = road.foe(w, arch, at.x + cosTurns(a) * 1.1, at.y + sinTurns(a) * 1.1, k); if (i >= 0) { road.extra(w, i, k, false); some = true; } });
  return some;
}
/** Four more come for him, two from each of two sides, so that no one beam has them all. */
function send(w: World, k: number, road: ChairRoad): void {
  const c = w.trip!.chair, b = w.bodies, sides = twoSides(w, road);
  if (!sides) return;
  for (let n = 0; n < CHAIR.corners.length; n++) {
    if (c[S.one + n]) continue;
    const at = sides[n % 2], i = road.foe(w, ARCH.swarmer, at.x + cosTurns(n / 4) * 0.9, at.y + sinTurns(n / 4) * 0.9, k);
    if (i < 0) continue;
    b.maxHp[i] *= CHAIR.carrier; b.hp[i] = b.maxHp[i];
    if (c[S.road]) w.trip!.place[i] = STRAY; else road.extra(w, i, k, false);
    c[S.one + n] = i + 1; c[S.has + n] = 0;
  }
}
/** He is up in it again: off to the next of the three, or, with none of them left for him, back into the fight. */
function lifted(w: World, k: number, road: ChairRoad): void {
  const c = w.trip!.chair;
  if (c[S.road]) { goes(c, P.flees); return; }
  been(w);
  const to = next(w, road);
  if (to < 0) { goes(c, P.borne); c[S.throwT] = T(CHAIR.every); if (rallies(w, k, road)) says(c, LINE.comes); return; }
  c[S.at] = to + 1; c[S.road] = 1;
  // (his carriers go with him, and leave the others to it)
  for (let n = 0; n < CHAIR.corners.length; n++) { const i = c[S.one + n] - 1; if (i >= 0) { w.trip!.stop[i] = 0; w.trip!.place[i] = STRAY; } }
  goes(c, P.flees); says(c, LINE.off);
}
/** On the run to the stop he is to be at. */
function flees(w: World, i: number, k: number, road: ChairRoad): void {
  const c = w.trip!.chair, m = road.middle(w, k)!, [, d] = nearest(w, c[S.x], c[S.y]);
  passesOn(w, i);
  if (carriers(w, -1) < CHAIR.holds) { falls(w, road); return; }
  if (d > CHAIR.gone && (nearest(w, m.x, m.y)[1] > CHAIR.gone || c[S.t] > T(40))) { vanishes(w); return; }
  const [x, y] = wayNear(w, i, m.x, m.y);
  turn(c, atan2Turns(y - c[S.y], x - c[S.x])); turn(c, atan2Turns(y - c[S.y], x - c[S.x]));
  shift(w, x, y, CHAIR.flees, true);
  snap(w);
  if (len(m.x - c[S.x], m.y - c[S.y]) > CHAIR.there) return;
  // (there, with the party on his heels)
  c[S.hx] = c[S.x]; c[S.hy] = c[S.y]; c[S.road] = 0;
  for (let n = 0; n < CHAIR.corners.length; n++) { const j = c[S.one + n] - 1; if (j >= 0) road.extra(w, j, k, false); }
  goes(c, P.borne); road.rouse(w, k); c[S.throwT] = T(CHAIR.every);
}
/** On his own two feet, like one of his brutes; and at the last of his health he has had enough. */
function afoot(w: World, i: number, k: number, road: ChairRoad): void {
  const c = w.trip!.chair, b = w.bodies;
  if (!c[S.up]) { if (!road.fights(w, k) && nearest(w, b.x[i], b.y[i])[1] > CHAIR.sees && b.hp[i] >= c[S.hp]) return; wakes(w, k, road); }
  // (the wreck takes it out of him: with nobody to pick him up he comes to it from his first fall, and would be a long time on his feet)
  const most = b.maxHp[i] * CHAIR.winded, up = T(CHAIR.stands) - c[S.t];
  if (up >= 0 && b.hp[i] > most) b.hp[i] -= (b.hp[i] - most) / (up + 1);
  c[S.hp] = b.hp[i];
  if (b.hp[i] > 1) return;
  gives(w, i, k, road); says(c, LINE.sulks);
  // (whoever led them here runs with the rest)
  if (villageComes(w, k)) calls(w, b.x[i], b.y[i], road);
}
/** He sits down, and that is the end of it. */
function gives(w: World, i: number, k: number, road: ChairRoad): void {
  const c = w.trip!.chair;
  goes(c, P.sulks); c[S.up] = c[S.sent] = 0; harmless(w, i);
  if (k !== HOME) road.win(w, HOME);
}
function harmless(w: World, i: number): void {
  const b = w.bodies;
  b.kind[i] = KIND.ally; b.team[i] = TEAM.players; b.arch[i] = ARCH.actor; b.hp[i] = b.maxHp[i] = ARCHETYPES[ARCH.actor].hp;
  b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.target[i] = -1;
}

/** He sits there: he looks round at the village once it has come to him, and later he has a word now and then for whoever comes up to him. */
function mutters(w: World, i: number): void {
  const c = w.trip!.chair, b = w.bodies, [, d] = nearest(w, b.x[i], b.y[i]);
  if (c[S.met] === 1) {
    const near = d < CHAIR.keeps[1] && (neighboursThere(w) >= NEIGHBOURS.who.length - 1 || c[S.t] > T(CHAIR.lets + 5));
    if (near || c[S.t] > T(CHAIR.called)) { c[S.met] = 2; c[S.fill] = T(CHAIR.muttered); }
    if (near) { says(c, LINE.faced); momentNow(w, 'village', i); }
    return;
  }
  if (c[S.t] < T(CHAIR.mutters)) return;
  if (c[S.fill] > 0) c[S.fill]--;
  else if (d < CHAIR.mutter && !c[S.said]) { says(c, LINE.sits + (c[S.sent]++ % 3)); c[S.fill] = T(CHAIR.muttered); }
}
/** He turns to whoever is nearest as he sits down; and those who run from there get round him and round whoever stands about him, also when they are right in their way. */
function sulks(w: World, k: number): void {
  const c = w.trip!.chair, b = w.bodies, i = c[S.body] - 1;
  if (i < 0) return;
  mutters(w, i);
  const [seat] = nearest(w, b.x[i], b.y[i]);
  if (seat >= 0 && c[S.t] < T(1)) turnToward(w, i, atan2Turns(b.y[seat] - b.y[i], b.x[seat] - b.x[i]), 0.5);
  if (w.trip!.stops[k * STOP_SLOTS] === STOP_PHASE.won) return;
  const still = [i];
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) if (neighbourAt(w, j) >= 0) still.push(j);
  for (let j = MAX_SEATS; j < MAX_BODIES; j++) {
    if (w.trip!.stop[j] !== k + 1 || b.kind[j] !== KIND.enemy) continue;
    for (const q of still) {
      const dx = b.x[j] - b.x[q], dy = b.y[j] - b.y[q], d = len(dx, dy);
      if (d > 0.01 && d < b.r[q] + b.r[j] + 0.2) { b.x[j] -= (dy / d) * CHAIR.round / 60; b.y[j] += (dx / d) * CHAIR.round / 60; break; }
    }
  }
}

/** Goblins of his whom nobody sees any more, and who don't carry him, are gone. */
function strays(w: World): void {
  const b = w.bodies, t = w.trip!;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && !t.stop[i] && t.place[i] === STRAY && cornerOf(w, i) < 0 && nearest(w, b.x[i], b.y[i])[1] > CHAIR.gone) { b.kind[i] = KIND.none; t.place[i] = 0; }
}

/** Once a tick, after the road's stops. */
export function tickChair(w: World, road: ChairRoad): void {
  if (!his(w) || !road.middle(w, HOME)) return;
  const c = w.trip!.chair;
  if (!c[S.at]) c[S.at] = HOME + 1;
  c[S.t]++; c[S.threw]++;
  if (c[S.said] && ++c[S.sayT] > T(CHAIR.says)) c[S.said] = 0;
  if ((c[S.falls] || c[S.phase] === P.sulks) && w.clock[0] % T(1) === 0) strays(w);
  const p = c[S.phase], k = c[S.at] - 1, m = road.middle(w, k)!;
  if (p === P.sulks) { sulks(w, k); return; }
  if (p === P.off) {
    if (k === HOME && road.won(w, k) && !c[S.falls]) { goes(c, P.sulks); return; } // (somebody passed the camp by, and all of it)
    if (k !== HOME && road.won(w, k)) { been(w); const to = next(w, road); c[S.at] = (to < 0 ? HOME : to) + 1; return; } // (beaten without him: he is at the next)
    if (road.laid(w, k) || (road.won(w, k) && nearest(w, m.x, m.y)[1] < CHAIR.lay)) appears(w, k, road);
    return;
  }
  const i = chiefOf(w);
  // the stop is as if nobody had come, or whoever fought there has gone back to what they did: so has he, with new carriers
  if (i < 0) { vanishes(w); return; }
  if (c[S.road] ? p !== P.flees && nearest(w, c[S.x], c[S.y])[1] > CHAIR.gone : road.won(w, k) ? nearest(w, c[S.x], c[S.y])[1] > CHAIR.lay * 1.4 : !road.laid(w, k) || (c[S.up] && !road.fights(w, k))) { vanishes(w); if (road.laid(w, k)) appears(w, k, road); return; }
  if (p === P.borne) borne(w, i, k, road);
  else if (p === P.down) down(w, i, k, road);
  else if (p === P.flees) flees(w, i, k, road);
  else if (p === P.afoot) afoot(w, i, k, road);
}

const LINE = { first: 0, fell: 1, off: 2, again: 3, fellAgain: 4, last: 5, walks: 6, sulks: 7, alone: 8, faced: 9, lads: 10, sits: 11, comes: 14 } as const;
/** What he says, by LINE; `{who}` is the leader at the stop he is off to or at. */
const LINES = [
  "Up! Up! Not you lot. The chair!",
  "I'm fine! I meant to do that! Pick me up!",
  "To {who}! Carefully! It's a good chair!",
  "{who} lives here. So wipe your feet.",
  "Who let go? WHO LET GO?",
  "Fine. FINE. I can walk. I've seen it done.",
  "I'm not tired. I'm walking on purpose.",
  "All right. All right! It wasn't even that comfortable.",
  "Where is everybody? How much silver IS there?",
  "Oh. That's everybody. Is that everybody? ...I'll just sit here, then.",
  "Lads?",
  "What? I'm sitting. It's a free field.",
  "You try finding another one with arms on both sides.",
  "I'm not getting up. You'd have to carry me. ...No?",
  "There you are! Where have you all BEEN? Get them!",
] as const;
/** What he says now, for a screen near him. */
export function chairLine(w: World, seats: readonly number[]): FolkLine | undefined {
  const c = w.trip?.chair, i = c?.[S.said] ? chiefOf(w) : -1;
  if (!c || i < 0) return undefined;
  const b = w.bodies, k = c[S.at] - 1, who = taleOf(w)?.leads?.[STOPS[k].id]?.name, n = c[S.said] - 1 === LINE.again && !who ? LINE.first : c[S.said] - 1;
  if (!seats.some((s) => len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < CHAIR.heard)) return undefined;
  return { key: `chief/${n}/${c[S.falls]}`, who: 'The chief', text: LINES[n].replace('{who}', who ?? 'the next one'), body: i, at: [b.x[i], b.y[i]] };
}

/** How far they have got with him. (With the village on its way he has his last fall still to come, as when they walk away from it: vanishes.) */
export const CHAIR_DEEDS: Deeds = {
  id: 'chief',
  busy: villageWaits,
  keep: (w) => {
    const c = w.trip!.chair;
    if (!his(w)) return {};
    if (c[S.phase] === P.sulks) {
      const i = chiefOf(w), way = neighboursWay(w);
      return { sulks: 1, ...(i >= 0 && { at: STOPS[c[S.at] - 1]?.id ?? 0, x: spotKept(w.bodies.x[i]), y: spotKept(w.bodies.y[i]), face: turnsKept(w.bodies.face[i]), way: way < 0 ? 0 : turnsKept(way) }) };
    }
    const out: Kept = { falls: c[S.falls] - (c[S.met] ? 1 : 0), hp: Math.ceil(c[S.hp]), at: STOPS[c[S.at] - 1]?.id ?? 0 };
    taleOf(w)!.turns!.on.forEach((stop, n) => { if (c[S.been] & (1 << n)) out[`been.${stop}`] = 1; });
    return out;
  },
  bring: (w, had) => {
    const c = w.trip!.chair;
    if (!his(w)) return;
    if (had('sulks')) {
      c[S.phase] = P.sulks; c[S.t] = T(CHAIR.lets);
      if (!had('x') || !had('y') || chiefOf(w) >= 0) return;
      const x = spotHad(had('x')), y = spotHad(had('y')), i = spawnEnemy(w, ARCH.chief, x, y, { face: turnsHad(had('face')) });
      if (i < 0) return;
      harmless(w, i); c[S.body] = i + 1; c[S.x] = x; c[S.y] = y; c[S.at] = Math.min(STOPS.length, had('at'));
      if (had('way')) { c[S.met] = 2; neighboursStand(w, x, y, turnsHad(had('way'))); }
      return;
    }
    c[S.falls] = Math.min(CHAIR.floors.length, had('falls')); c[S.hp] = had('hp'); c[S.at] = Math.min(STOPS.length, had('at'));
    taleOf(w)!.turns!.on.forEach((stop, n) => { if (had(`been.${stop}`)) c[S.been] |= 1 << n; });
  },
};
