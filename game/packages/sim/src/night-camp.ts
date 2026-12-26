/**
 * Making camp on a road through the wilds (trip.ts): a clearing with a cold fire. Everything there is a thing you walk up to and use:
 * the fire (light it, then cook on it), the bedrolls, the lookout's log, the old stone to attune at, and the three ways in, each of
 * which can have a bell and a snare. The evening has no end of its own. Once everybody lies down or keeps watch it goes dark, and
 * whoever comes that night finds the camp as it was left: heard from afar, or in the middle of it.
 *
 * The night's dice are thrown when the party first falls asleep, and hold until the night is over: who loses has the same evening
 * again, knowing which way they come. All of it lives in w.night and runs inside step().
 * why: design/2026-12-26-make-camp
 */
import { ARCH } from './archetypes';
import { BTN, type PlayerInput } from './input';
import { SINK, T } from './config';
import { HOUR } from './day';
import { EL, KEYED_EL, N_EL } from './elements';
import { len } from './geom';
import { clearWay } from './nav';
import { packGive, packTake } from './pack';
import { getUp } from './rally';
import { nextFloat, nextInt } from './rng';
import { markerOf } from './room';
import { forgetFalls } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { stopFights } from './trip'; // (each imports the other: what one takes from the other at load time has to be a function declaration)
import { settleWardLife } from './walls';
import { alive, concMax, DEVICE, KIND, MAX_BODIES, MAX_SEATS, QUEUE_MAX, runeMax, sinkOf, type Night, type World } from './world';

export const NIGHT = {
  /** u from a thing at the camp that you can use it. */
  reach: 2.2,
  /** s it takes to get dark, that it stays dark, and to get light again: for a night that wakes you, and for a morning. */
  falls: 1.8, black: 1, wakes: 0.7, dawns: 3,
  /** s of quiet after the last of them, before the party sleeps on. */
  calm: 2.5,
  /** The chance that somebody comes. */
  comes: 1,
  /** u from the fire that they are when you wake: heard or seen; caught in a snare; come in where nothing was set; and all round a camp with nothing set at all. */
  far: 15, caught: 10, near: 8, amid: 5,
  /** u between them as they come in. */
  apart: 1.8,
  /** u from the fire that an enemy who is after the party keeps a camp from being made. */
  trouble: 25,
  /** u from the fire that an archer keeps within. */
  strays: 14,
  /** u from the fire's middle that is clear of its logs. */
  log: 2.4,
  /** A snare holds this many of them, for so many s. */
  holds: 2, holdFor: 6,
  /** With somebody on watch only this share of them has come in when you wake. The rest come up the path so many s later. */
  first: 0.4, rest: 8,
  /** Runes you wake with, a share, when nothing was set; and s that those round you take to be on you. */
  caughtOut: 0.5, pause: 0.7,
  /** The share of your health that a cooked meal adds, until you first go down; and runes that attuning adds. */
  meal: 0.4, attunes: 1,
  /** Each night lost brings so many fewer, down to `least`. */
  fewer: 2, least: 3,
  /** So many at once at most, however many friends there are. */
  most: 14,
  /** s that an hour of the evening takes once the fire is lit: the camp is made as the light goes. */
  evening: 14,
  /** The share of the way from sunrise to full daylight that you wake at, so that a morning looks like one. */
  up: 0.4,
  /** s from sunrise to full daylight. */
  day: 70,
} as const;

/** The camp's hours. `cold`: nobody has lit the fire. */
export const NIGHT_PHASE = { cold: 0, lit: 1, falls: 2, fight: 3, calm: 4, turns: 5, morning: 6 } as const;
/** What a wizard does with the evening. */
export const CAMP_ACT = { none: 0, cook: 1, attune: 2, watch: 3 } as const;
/** w.night.state slots: the phase; ticks in it; the way in they take, plus one, once the dice are thrown (0: nobody comes, -1: not thrown); nights lost; those still to come up the path. */
export const NS = { phase: 0, t: 1, side: 2, lost: 3, later: 4 } as const;
export const NIGHT_SIDES = 3;
/** w.trip.stop of the night's visitors: past every stop's own, so that they are nobody's crew and fight like anybody. */
export const NIGHT_VISITOR = 210;

export const newNight = (): Night => ({
  state: Int32Array.of(0, 0, -1, 0, 0), act: new Uint8Array(MAX_SEATS), el: new Uint8Array(MAX_SEATS), bed: new Uint8Array(MAX_SEATS), set: new Uint8Array(NIGHT_SIDES * 2),
  fed: new Uint8Array(MAX_SEATS), gift: new Uint8Array(MAX_SEATS), dark: new Float64Array(1),
});

export interface Spot { readonly x: number; readonly y: number }
export const nightFire = (w: World): Spot | undefined => (w.night ? markerOf(w.def, 'night-fire') : undefined);
export const nightPhase = (w: World): number => w.night?.state[NS.phase] ?? NIGHT_PHASE.cold;
/** The way in `k`: 0 the path, then the two edges of the wood. */
export const nightSide = (w: World, k: number): Spot => markerOf(w.def, `night-side-${k}`)!;
export const bellAt = (w: World, k: number): boolean => !!w.night?.set[k * 2];
export const snareAt = (w: World, k: number): boolean => !!w.night?.set[k * 2 + 1];
/** The way they came in by tonight, once you wake to them, or -1. */
export const cameBy = (w: World): number => (nightPhase(w) === NIGHT_PHASE.fight ? w.night!.state[NS.side] - 1 : -1);

/** Has a fight on the road come along to the camp: somebody of a stop that is fighting, near the fire? A fight left behind elsewhere doesn't matter. */
export function nightTrouble(w: World): boolean {
  const f = nightFire(w), b = w.bodies, t = w.trip!;
  if (!f) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && b.arch[i] !== ARCH.lamp && len(b.x[i] - f.x, b.y[i] - f.y) < NIGHT.trouble && stopFights(w, t.stop[i])) return true;
  return false;
}

/** Something at the camp a wizard can use: a bed by its number, a way in by its. */
export interface CampThing { readonly what: 'fire' | 'stone' | 'lookout' | 'bed' | 'side'; readonly n: number; readonly x: number; readonly y: number }
/** The thing nearest seat i within reach, or undefined. Beds somebody lies in are taken. */
export function campThing(w: World, i: number): CampThing | undefined {
  const f = nightFire(w), b = w.bodies, p = nightPhase(w);
  if (!f || p > NIGHT_PHASE.lit || len(b.x[i] - f.x, b.y[i] - f.y) > 20 || !alive(w, i)) return undefined;
  let best: CampThing | undefined, d: number = NIGHT.reach;
  const at = (what: CampThing['what'], n: number, m: Spot | undefined): void => { const e = m ? len(b.x[i] - m.x, b.y[i] - m.y) : Infinity; if (e < d) { d = e; best = { what, n, x: m!.x, y: m!.y }; } };
  at('fire', 0, f);
  if (p === NIGHT_PHASE.cold) return best;
  at('stone', 0, markerOf(w.def, 'night-stone')); at('lookout', 0, markerOf(w.def, 'night-lookout'));
  for (let n = 0; n < MAX_SEATS; n++) if (!w.night!.bed.includes(n + 1)) at('bed', n, markerOf(w.def, `night-bed-${n}`));
  for (let n = 0; n < NIGHT_SIDES; n++) at('side', n, nightSide(w, n));
  return best;
}
/** The element that seat i would attune to: the first in their hands that has a pool, or 0. */
export function attuneTo(w: World, i: number): number {
  const s = w.seats;
  for (let k = 0; k < s.queueLen[i]; k++) { const e = s.queue[i * QUEUE_MAX + k]; if (e && e <= KEYED_EL && e !== EL.shield && e !== EL.sigil) return e; }
  return 0;
}
/** Who cooks tonight, or -1: there is one pot. */
export const cook = (w: World): number => (w.night ? w.night.act.indexOf(CAMP_ACT.cook) : -1);

/** Seat i does something else with the evening. What went into the pot comes back out of it. */
function takeUp(w: World, i: number, act: number): void {
  const n = w.night!;
  if (n.act[i] === CAMP_ACT.cook) packGive(w, 'provisions', 1);
  n.act[i] = act; n.el[i] = 0;
}
function use(w: World, i: number, thing: CampThing): void {
  const n = w.night!, act = n.act[i], b = w.bodies;
  if (n.state[NS.phase] === NIGHT_PHASE.cold) {
    if (!packTake(w, 'provisions')) return;
    n.state[NS.phase] = NIGHT_PHASE.lit; n.state[NS.t] = 0;
  } else if (thing.what === 'fire') {
    if (act === CAMP_ACT.cook) takeUp(w, i, CAMP_ACT.none);
    else if (cook(w) < 0 && packTake(w, 'provisions')) takeUp(w, i, CAMP_ACT.cook);
  } else if (thing.what === 'stone') {
    const el = attuneTo(w, i);
    if (el) { takeUp(w, i, CAMP_ACT.attune); n.el[i] = el; }
  } else if (thing.what === 'lookout') takeUp(w, i, act === CAMP_ACT.watch ? CAMP_ACT.none : CAMP_ACT.watch);
  else if (thing.what === 'bed') {
    if (act === CAMP_ACT.watch) n.act[i] = CAMP_ACT.none;
    n.bed[i] = thing.n + 1; b.x[i] = thing.x; b.y[i] = thing.y; b.vx[i] = b.vy[i] = 0;
  } else {
    const bell = thing.n * 2, snare = bell + 1;
    if (!n.set[bell] && packTake(w, 'bell')) n.set[bell] = 1;
    else if (!n.set[snare] && packTake(w, 'snare')) n.set[snare] = 1;
    else gather(w, thing.n);
  }
}
/** What was set at way in k goes back in the pack. */
function gather(w: World, k: number): void {
  const n = w.night!;
  if (n.set[k * 2]) packGive(w, 'bell', 1);
  if (n.set[k * 2 + 1]) packGive(w, 'snare', 1);
  n.set[k * 2] = n.set[k * 2 + 1] = 0;
}

/** The use key at the camp, and getting up from a bed by walking off. Before the seats act. */
export function pressNight(w: World, inputs: readonly PlayerInput[]): void {
  const n = w.night;
  if (!n || n.state[NS.phase] > NIGHT_PHASE.lit) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !w.seats.active[i] || !alive(w, i)) continue;
    if (n.bed[i]) { if (Math.abs(inp.moveX) + Math.abs(inp.moveY) > 30) { n.bed[i] = 0; w.bodies.down[i] = 0; } continue; }
    if (!(inp.buttons & ~w.seats.prevButtons[i] & BTN.use) || nightTrouble(w)) continue;
    const thing = campThing(w, i);
    if (thing) use(w, i, thing);
  }
}

const watches = (w: World, i: number): boolean => { const m = markerOf(w.def, 'night-lookout'), b = w.bodies; return w.night!.act[i] === CAMP_ACT.watch && !!m && len(b.x[i] - m.x, b.y[i] - m.y) < NIGHT.reach + 0.6; };
/** Is seat i ready for the night: lying down, or at the lookout? */
export const settled = (w: World, i: number): boolean => !!w.night && (w.night.bed[i] > 0 || watches(w, i));
/** Seats that are playing: somebody whose player has left holds nobody up, nor does somebody past healing, whom the night gets up. */
const playing = (w: World, i: number): boolean => w.seats.active[i] === 1 && w.bodies.kind[i] === KIND.wizard && (w.night!.bed[i] > 0 || (sinkOf(w)!.idle[i] < T(SINK.awayAfter) && !sinkOf(w)!.out[i]));
/** Seats still up while others wait for them: for the HUD. */
export function stillUp(w: World): number { let n = 0; for (let i = 0; i < MAX_SEATS; i++) if (playing(w, i) && !settled(w, i)) n++; return n; }
function allSettled(w: World): boolean { let any = false; for (let i = 0; i < MAX_SEATS; i++) if (playing(w, i)) { if (!settled(w, i)) return false; any = true; } return any; }

/** Everybody on their feet with all they have, or with `share` of their runes. */
function rested(w: World, share: number): void {
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || w.bodies.kind[i] !== KIND.wizard) continue;
    getUp(w, i, 1);
    settleWardLife(w, i); w.bodies.hp[i] = w.bodies.maxHp[i]; // (the meal's share is full too)
    for (let e = 1; e <= N_EL; e++) w.seats.runes[i * N_EL + e - 1] = runeMax(w, i, e) * share;
    w.seats.conc[i] = concMax(w, i);
  }
  forgetFalls(w);
}
function enter(w: World, phase: number): void { const s = w.night!.state; s[NS.phase] = phase; s[NS.t] = 0; }

interface Party { readonly who: readonly number[]; readonly more: readonly number[] }
/** Who comes, by what the road is about: goblins, the dead or the cult. The first of `who` are first in; `more` for each friend. */
const GOBLINS: Party = { who: [ARCH.swarmer, ARCH.swarmer, ARCH.shieldbearer, ARCH.caster, ARCH.swarmer], more: [ARCH.grabber, ARCH.swarmer, ARCH.swarmer] };
const DEAD: Party = { who: Array(7).fill(ARCH.skeleton), more: Array(4).fill(ARCH.skeleton) }; // (no knight: one so big wedges itself in among the camp's things)
const CULT: Party = { who: [ARCH.cultist, ARCH.cultist, ARCH.cultBruiser, ARCH.cultist, ARCH.cultist], more: [ARCH.cultist, ARCH.cultist, ARCH.cultist] };
function visitors(w: World): number[] {
  const of = markerOf(w.def, 'besieged') ? DEAD : markerOf(w.def, 'taken') ? CULT : GOBLINS;
  let friends = -1;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) friends++;
  const all = [...of.who];
  for (let f = 0; f < friends; f++) all.push(...of.more);
  return all.slice(0, Math.max(NIGHT.least, Math.min(NIGHT.most, all.length) - NIGHT.fewer * w.night!.state[NS.lost]));
}
/** One of them all round a camp with nothing set: `out` u from the fire at angle a, or as near to that as the ground is open. */
function round(w: World, arch: number, a: number, out: number): number {
  const f = nightFire(w)!, c = cosTurns(a), s = sinTurns(a);
  let r = out;
  while (r > NIGHT.log + 1 && !clearWay(w, f.x + c * NIGHT.log, f.y + s * NIGHT.log, f.x + c * r, f.y + s * r)) r -= 0.5;
  return visitorAt(w, arch, f.x + c * r, f.y + s * r);
}
/** One of them on way in k: `out` u from the fire and `aside` u off its middle, or as near to that as there is open ground from the stakes there. */
function onWay(w: World, arch: number, k: number, out: number, aside: number): number {
  const f = nightFire(w)!, m = nightSide(w, k), far = (k === 0 && markerOf(w.def, 'night-from')) || undefined, d = len(m.x - f.x, m.y - f.y) || 1, tx = far ? far.x - m.x : m.x - f.x, ty = far ? far.y - m.y : m.y - f.y, l = len(tx, ty) || 1;
  const ux = tx / l, uy = ty / l;
  for (let on = out - d; on > -1; on -= 0.5) for (const by of [aside, aside / 2, 0]) {
    const x = m.x + ux * on - uy * by, y = m.y + uy * on + ux * by;
    if (clearWay(w, m.x, m.y, x, y)) return visitorAt(w, arch, x, y);
  }
  return visitorAt(w, arch, m.x, m.y);
}
function visitorAt(w: World, arch: number, x: number, y: number): number {
  const f = nightFire(w)!, i = spawnEnemy(w, arch, x, y, { face: atan2Turns(f.y - y, f.x - x) });
  if (i >= 0) { w.trip!.stop[i] = NIGHT_VISITOR; w.trip!.place[i] = 0; }
  return i;
}
const isVisitor = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === NIGHT_VISITOR;
const left = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isVisitor(w, i) && alive(w, i)) n++; return n; };

/** Where an archer of the night's stays: never further from the fire than this, so that nobody has to be hunted down in the dark. */
export function nightStand(w: World, i: number): [number, number] | undefined {
  const f = nightFire(w);
  if (!f || !isVisitor(w, i)) return undefined;
  const dx = w.bodies.x[i] - f.x, dy = w.bodies.y[i] - f.y, d = len(dx, dy);
  return d > NIGHT.strays ? [f.x + (dx / d) * NIGHT.strays * 0.9, f.y + (dy / d) * NIGHT.strays * 0.9] : undefined;
}

/** Is anything of the party's own laid out round the camp: a glyph, a turret, a wall that stands? */
function laidOut(w: World): boolean {
  const d = w.devices, f = nightFire(w)!;
  for (let k = 0; k < d.type.length; k++) if (d.type[k] !== DEVICE.none && d.owner[k] < MAX_SEATS && len(d.x[k] - f.x, d.y[k] - f.y) < 20) return true;
  return false;
}
/** It is dark and everybody sleeps, or watches: what the evening was spent on counts from now, and they come, or nobody does. */
function deepNight(w: World): void {
  const n = w.night!, st = n.state, b = w.bodies, fed = cook(w) >= 0;
  for (let i = 0; i < MAX_SEATS; i++) { n.fed[i] = fed && w.seats.active[i] ? 1 : 0; n.gift[i] = n.act[i] === CAMP_ACT.attune ? n.el[i] : 0; }
  if (st[NS.side] < 0) st[NS.side] = nextFloat(w.rng) < NIGHT.comes ? 1 + nextInt(w.rng, 0, NIGHT_SIDES - 1) : 0;
  if (!st[NS.side]) { morning(w); return; }
  const k = st[NS.side] - 1, bell = bellAt(w, k), snare = snareAt(w, k), watch = n.act.some((a, i) => a === CAMP_ACT.watch && !!w.seats.active[i]), known = bell || snare || watch;
  const nothing = !watch && !n.set.some((v) => v) && !laidOut(w);
  rested(w, nothing ? NIGHT.caughtOut : 1);
  w.day!.pos[0] = HOUR.night;
  const all = visitors(w), now = watch ? Math.max(2, Math.round(all.length * NIGHT.first)) : all.length, f = nightFire(w)!, m = nightSide(w, k), way = atan2Turns(m.y - f.y, m.x - f.x);
  let held = 0;
  for (let q = 0; q < now; q++) {
    if (nothing) { const i = round(w, all[q], (way + q / now) % 1, NIGHT.amid); if (i >= 0) b.stun[i] = T(NIGHT.pause); continue; }
    const trapped = snare && held < NIGHT.holds && all[q] !== ARCH.caster, out = (trapped ? NIGHT.caught : (known ? NIGHT.far : NIGHT.near) + Math.floor(q / 3) * NIGHT.apart);
    // (three side by side across the way in, rank behind rank)
    const i = onWay(w, all[q], k, out, ((q % 3) - 1) * NIGHT.apart);
    if (i >= 0 && trapped) { b.root[i] = T(NIGHT.holdFor); held++; }
  }
  st[NS.later] = all.length - now;
  for (let i = 0; i < MAX_SEATS; i++) if (n.bed[i]) { n.bed[i] = 0; b.down[i] = T(0.4); }
  enter(w, NIGHT_PHASE.fight);
}
/** Those who weren't with the first come up the path. */
function theRest(w: World): void {
  const all = visitors(w), st = w.night!.state, m = markerOf(w.def, 'night-from') ?? nightSide(w, 0), n = Math.min(all.length, st[NS.later]);
  for (let q = 0; q < n; q++) { const a = (q * 0.382) % 1, r = Math.min(2.6, 0.9 * Math.sqrt(q)); visitorAt(w, all[all.length - 1 - q], m.x + cosTurns(a) * r, m.y + sinTurns(a) * r); }
  st[NS.later] = 0;
}
function morning(w: World): void {
  const n = w.night!, k = n.state[NS.side] - 1;
  if (k >= 0) n.set[k * 2 + 1] = 0; // (a snare that caught somebody is done for)
  for (let q = 0; q < NIGHT_SIDES; q++) gather(w, q);
  n.act.fill(CAMP_ACT.none); n.bed.fill(0); n.state[NS.lost] = 0;
  rested(w, 1);
  w.day!.pos[0] = HOUR.sunrise + NIGHT.up;
  enter(w, NIGHT_PHASE.morning);
}
/** Everybody is down in the night: the evening again, as they had left it. Returns whether it was the night they fell in. */
export function nightLost(w: World): boolean {
  const n = w.night, p = nightPhase(w), b = w.bodies;
  if (!n || (p !== NIGHT_PHASE.fight && p !== NIGHT_PHASE.calm)) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isVisitor(w, i)) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
  n.state[NS.lost]++; n.state[NS.later] = 0; n.fed.fill(0); n.gift.fill(0); n.bed.fill(0); n.dark[0] = 1;
  enter(w, NIGHT_PHASE.lit);
  rested(w, 1);
  for (let i = 0; i < MAX_SEATS; i++) { const m = markerOf(w.def, `night-bed-${i}`); if (w.seats.active[i] && m) { b.x[i] = m.x; b.y[i] = m.y + 1.4; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; } }
  w.day!.pos[0] = HOUR.dusk;
  return true;
}
/** Does the night have the hour now, so that the road doesn't move it on? */
export const nightHasHour = (w: World): boolean => nightPhase(w) >= NIGHT_PHASE.lit;

/** A tick of the camp. Returns whether the night has the party: the road's own fights wait. */
export function tickNight(w: World): boolean {
  const n = w.night, b = w.bodies;
  if (!n || !nightFire(w)) return false;
  const st = n.state, t = ++st[NS.t], p = st[NS.phase], darker = (s: number): void => { n.dark[0] = Math.max(0, Math.min(1, n.dark[0] + 1 / T(s))); };
  for (let i = 0; i < MAX_SEATS; i++) {
    if (n.bed[i] && w.seats.active[i]) b.down[i] = Math.max(b.down[i], 2);
    if (b.downed[i]) n.fed[i] = 0; // (a meal lasts until you first go down)
  }
  switch (p) {
    case NIGHT_PHASE.lit:
      darker(-NIGHT.falls);
      w.day!.pos[0] = Math.min(HOUR.dusk, w.day!.pos[0] + 1 / T(NIGHT.evening));
      if (t > T(1) && !nightTrouble(w) && allSettled(w)) enter(w, NIGHT_PHASE.falls);
      return false;
    case NIGHT_PHASE.falls: darker(NIGHT.falls); if (t >= T(NIGHT.falls + NIGHT.black)) deepNight(w); return true;
    case NIGHT_PHASE.fight:
      darker(-NIGHT.wakes);
      if (st[NS.later] && t >= T(NIGHT.rest)) theRest(w);
      if (!left(w) && !st[NS.later]) enter(w, NIGHT_PHASE.calm);
      return true;
    case NIGHT_PHASE.calm: if (t >= T(NIGHT.calm)) enter(w, NIGHT_PHASE.turns); return true;
    case NIGHT_PHASE.turns: darker(NIGHT.falls); if (t >= T(NIGHT.falls + NIGHT.black)) morning(w); return true;
    case NIGHT_PHASE.morning:
      darker(-NIGHT.dawns);
      if (w.day!.pos[0] < HOUR.gold) w.day!.pos[0] = Math.min(HOUR.gold, w.day!.pos[0] + 1 / T(NIGHT.day));
      return false;
  }
  return false;
}
/** Runes of element id that the last camp gave seat i on top of their own. */
export const nightRunes = (w: World, i: number, id: number): number => (w.night && w.night.gift[i] === id && id ? NIGHT.attunes : 0);
/** The share of their health that last night's meal adds to seat i. */
export function nightMeal(w: World, i: number): number { return w.night?.fed[i] ? NIGHT.meal : 0; }
/** Everybody is down on the road: the meal is over for all who fell. */
export function nightSpent(w: World): void { if (w.night) for (let i = 0; i < MAX_SEATS; i++) if (w.bodies.downed[i]) w.night.fed[i] = 0; }
