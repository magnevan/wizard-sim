/**
 * Making camp in the wilds (trip.ts), wherever the party stands. Somebody asks for it (CAMP_PRESS), and once everybody else has said
 * yes the camp is set up there: a fire, bedrolls, a stone to attune at, a log to keep watch from, and three ways in, the most open
 * ones there are. No scene knows of it: the ground is searched for room when it is asked for, and w.night.at holds what lies where.
 *
 * Everything there is a thing you walk up to and use. The evening has no end of its own. Once everybody lies down or keeps watch it
 * goes dark, and whoever comes that night finds the camp as it was left: heard from afar, or in the middle of it. The night's dice
 * are thrown when the party first falls asleep, and hold until the night is over: who loses has the same evening again, knowing which
 * way they come. A camp that everybody walks away from is packed up. All of it lives in w.night and runs inside step().
 * why: design/2026-12-26-camp-anywhere, design/2026-12-26-make-camp
 */
import { ARCH, standsBy } from './archetypes';
import { BTN, CAMP_PRESS, type PlayerInput } from './input';
import { SINK, T } from './config';
import { HOUR } from './day';
import { EL, KEYED_EL, N_EL } from './elements';
import { len } from './geom';
import { canStand, clearWay } from './nav';
import { packGive, packHas, packTake } from './pack';
import { getUp } from './rally';
import { nextFloat, nextInt } from './rng';
import { markerOf } from './room';
import { forgetFalls } from './sink';
import { spawnEnemy } from './spawn';
import { restTired } from './tired';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { stopFights } from './trip'; // (each imports the other: what one takes from the other at load time has to be a function declaration)
import { settleWardLife } from './walls';
import { alive, concMax, DEVICE, KIND, MAX_BODIES, MAX_SEATS, QUEUE_MAX, runeMax, sinkOf, type Night, type World } from './world';

export const NIGHT = {
  /** s that a camp asked for waits for everybody's yes; that a no is shown; and that somebody has to have touched nothing for to be left out of it. */
  asks: 25, says: 4, absent: 30,
  /** u from the one who asks that nobody may be about, and from the middle of a village that isn't wild. */
  alone: 30, village: 45,
  /** u from who asks that the ground is searched for room, how open it has to be round the fire, and in how many of its 24 directions. */
  search: 9, room: 5.4, open: 19,
  /** u from the fire to the stakes at a way in, how far a way in has to be open at least, and turns between two of them. */
  stakes: 8.2, way: 10, between: 0.2,
  /** How much less a way in counts for that leads down the screen, where the runes' panel lies. */
  below: 4,
  /** u between two things at the camp, and from the fire's middle that nobody can stand. */
  gap: 2, hot: 0.95,
  /** u from the fire that everybody has to be for the camp to be packed up. */
  leaves: 45,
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
  /** u between them as they come in, and that each has to have free on every side. */
  apart: 1.8, berth: 1,
  /** u from the fire that an enemy who is after the party keeps everybody from their evening. */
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

/** The camp's hours. `cold`: there is none. */
export const NIGHT_PHASE = { cold: 0, lit: 1, falls: 2, fight: 3, calm: 4, turns: 5, morning: 6 } as const;
/** What a wizard does with the evening. */
export const CAMP_ACT = { none: 0, cook: 1, attune: 2, watch: 3 } as const;
/** w.night.state slots: the phase; ticks in it; the way in they take, plus one, once the dice are thrown (0: nobody comes, -1: not thrown); nights lost; those still to come; ticks left for everybody to say yes to a camp, and the seat that asks, plus one; why somebody was told no (CAMP_NO), their seat, plus one, and ticks left to show it. */
export const NS = { phase: 0, t: 1, side: 2, lost: 3, later: 4, asks: 5, asker: 6, no: 7, told: 8, says: 9 } as const;
/** Why there is no camp to be made here. */
export const CAMP_NO = { yes: 0, fight: 1, near: 2, village: 3, ground: 4, food: 5, camp: 6, slept: 7 } as const;
export const NIGHT_SIDES = 3;
/** What w.night.at holds, an x and a y each: the fire, the stone, the lookout's log, a bed for each seat and the ways in. */
const AT = { fire: 0, stone: 1, lookout: 2, bed: 3, side: 3 + MAX_SEATS } as const;
/** w.trip.stop of the night's visitors: past every stop's own, so that they are nobody's crew and fight like anybody. */
export const NIGHT_VISITOR = 210;

export const newNight = (): Night => ({
  state: Int32Array.of(0, 0, -1, 0, 0, 0, 0, 0, 0, 0), act: new Uint8Array(MAX_SEATS), el: new Uint8Array(MAX_SEATS), bed: new Uint8Array(MAX_SEATS), set: new Uint8Array(NIGHT_SIDES * 2),
  fed: new Uint8Array(MAX_SEATS), gift: new Uint8Array(MAX_SEATS), dark: new Float64Array(1),
  yes: new Uint8Array(MAX_SEATS), at: new Float64Array((AT.side + NIGHT_SIDES) * 2), since: new Float64Array(1), still: new Uint8Array(MAX_SEATS),
});

export interface Spot { readonly x: number; readonly y: number }
export const nightPhase = (w: World): number => w.night?.state[NS.phase] ?? NIGHT_PHASE.cold;
const spot = (w: World, n: number): Spot => ({ x: w.night!.at[n * 2], y: w.night!.at[n * 2 + 1] });
/** The camp's fire, or undefined while there is no camp. */
export const nightFire = (w: World): Spot | undefined => (nightPhase(w) !== NIGHT_PHASE.cold ? spot(w, AT.fire) : undefined);
export const nightStone = (w: World): Spot => spot(w, AT.stone);
export const nightLookout = (w: World): Spot => spot(w, AT.lookout);
export const nightBed = (w: World, i: number): Spot => spot(w, AT.bed + i);
/** The way in `k`, at its stakes. */
export const nightSide = (w: World, k: number): Spot => spot(w, AT.side + k);
export const bellAt = (w: World, k: number): boolean => !!w.night?.set[k * 2];
export const snareAt = (w: World, k: number): boolean => !!w.night?.set[k * 2 + 1];
/** The way they came in by tonight, once you wake to them, or -1. */
export const cameBy = (w: World): number => (nightPhase(w) === NIGHT_PHASE.fight ? w.night!.state[NS.side] - 1 : -1);

/** Has a fight on the road come along to the camp: somebody of a stop that is fighting, near the fire? A fight left behind elsewhere doesn't matter. */
export function nightTrouble(w: World): boolean {
  const f = nightFire(w), b = w.bodies, t = w.trip!;
  if (!f) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && !standsBy(b.arch[i]) && len(b.x[i] - f.x, b.y[i] - f.y) < NIGHT.trouble && stopFights(w, t.stop[i])) return true;
  return false;
}

/** Something at the camp a wizard can use: a bed by its number, a way in by its. */
export interface CampThing { readonly what: 'fire' | 'stone' | 'lookout' | 'bed' | 'side'; readonly n: number; readonly x: number; readonly y: number }
/** The thing nearest seat i within reach, or undefined. Beds somebody lies in are taken. */
export function campThing(w: World, i: number): CampThing | undefined {
  const f = nightFire(w), b = w.bodies, p = nightPhase(w);
  if (!f || p > NIGHT_PHASE.lit || len(b.x[i] - f.x, b.y[i] - f.y) > 20 || !alive(w, i)) return undefined;
  let best: CampThing | undefined, d: number = NIGHT.reach;
  const at = (what: CampThing['what'], n: number, m: Spot): void => { const e = len(b.x[i] - m.x, b.y[i] - m.y); if (e < d) { d = e; best = { what, n, x: m.x, y: m.y }; } };
  at('fire', 0, f); at('stone', 0, nightStone(w)); at('lookout', 0, nightLookout(w));
  for (let n = 0; n < MAX_SEATS; n++) if (!w.night!.bed.includes(n + 1)) at('bed', n, nightBed(w, n));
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
  if (thing.what === 'fire') {
    if (act === CAMP_ACT.cook) takeUp(w, i, CAMP_ACT.none);
    else if (cook(w) < 0 && packTake(w, 'provisions')) takeUp(w, i, CAMP_ACT.cook);
  } else if (thing.what === 'stone') {
    const el = attuneTo(w, i);
    if (el) { takeUp(w, i, CAMP_ACT.attune); n.el[i] = el; }
  } else if (thing.what === 'lookout') takeUp(w, i, act === CAMP_ACT.watch ? CAMP_ACT.none : CAMP_ACT.watch);
  else if (thing.what === 'bed') {
    if (act === CAMP_ACT.watch) n.act[i] = CAMP_ACT.none;
    n.bed[i] = thing.n + 1; n.still[i] = 0; b.x[i] = thing.x; b.y[i] = thing.y; b.vx[i] = b.vy[i] = 0;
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

const TURNS = 24;
/** The floor's level under a point, as its room tells it; '' where a slope runs or there is none. */
function levelAt(w: World, x: number, y: number): string {
  const rows = w.def.height?.rows;
  if (!rows) return '-';
  const c = rows[Math.floor((y + w.dims.h / 2) / (w.dims.h / rows.length))]?.[Math.floor((x + w.dims.w / 2) / (w.dims.w / rows[0].length))] ?? '';
  return c === '/' ? '' : c;
}
/** Three ways in to a fire at f, as turns: the most open there are, well apart; undefined if there aren't three. */
function waysIn(open: readonly number[]): number[] | undefined {
  let best: number[] | undefined, most = 0;
  const far = open.map((o, k) => (o >= NIGHT.way ? Math.min(o, NIGHT.far) - (k > TURNS / 8 && k < (TURNS * 3) / 8 ? NIGHT.below : 0) : 0)), apart = (a: number, b: number): number => { const d = Math.abs(a - b) / TURNS; return Math.min(d, 1 - d); };
  for (let a = 0; a < TURNS; a++) for (let b = a + 1; far[a] && b < TURNS; b++) for (let c = b + 1; far[b] && c < TURNS; c++) {
    const near = Math.min(apart(a, b), apart(b, c), apart(a, c));
    if (!far[c] || near < NIGHT.between) continue;
    const s = far[a] + far[b] + far[c] + near * 30;
    if (s > most) { most = s; best = [a / TURNS, b / TURNS, c / TURNS]; }
  }
  return best;
}
/** Where things would best lie round the fire: the beds in a half ring up the screen, so that nobody lies behind its flames, the stone and the log below. */
const LAID: readonly (readonly [number, number, number])[] = [[AT.bed, -2, -3.7], [AT.bed + 1, 2, -3.7], [AT.bed + 2, -4.5, -1.2], [AT.bed + 3, 4.5, -1.2], [AT.stone, -4.4, 3], [AT.lookout, 4.4, 3.2]];
/** Lays a camp out near seat i, into `at`. Returns whether there is room for one. */
function layOut(w: World, i: number, at: Float64Array): boolean {
  const b = w.bodies, px = b.x[i], py = b.y[i];
  for (let q = 0; q < 60; q++) {
    // (outward from a step in front of them, round and round)
    const r = NIGHT.search * Math.sqrt(q / 60), a = (0.25 + q * 0.382) % 1, x = px + cosTurns(a) * r, y = py + sinTurns(a) * r, level = levelAt(w, x, y);
    if (!level || !canStand(w, x, y, i) || !clearWay(w, px, py, x, y)) continue;
    const to = (k: number, d: number): [number, number] => [x + cosTurns(k) * d, y + sinTurns(k) * d], free = (k: number, d: number): boolean => { const [ex, ey] = to(k, d); return canStand(w, ex, ey, i) && clearWay(w, x, y, ex, ey); };
    const open: number[] = [];
    let wide = 0;
    for (let k = 0; k < TURNS; k++) {
      let d = 0;
      for (const far of [NIGHT.room, NIGHT.way, NIGHT.far]) { if (!free(k / TURNS, far) || (far === NIGHT.room && levelAt(w, ...to(k / TURNS, far)) !== level)) break; d = far; }
      open.push(d); if (d) wide++;
    }
    if (wide < NIGHT.open) continue;
    const ways = waysIn(open);
    if (!ways) continue;
    const put = (n: number, sx: number, sy: number): void => { at[n * 2] = sx; at[n * 2 + 1] = sy; };
    put(AT.fire, x, y);
    ways.forEach((k, n) => put(AT.side + n, ...to(k, NIGHT.stakes)));
    const taken = [AT.side, AT.side + 1, AT.side + 2];
    const fits = LAID.every(([n, dx, dy]) => {
      const d = len(dx, dy), k = atan2Turns(dy, dx);
      for (let t = 0; t < TURNS; t++) for (const out of [d, d * 1.2]) {
        const turn = k + (((t + 1) >> 1) * (t & 1 ? 1 : -1)) / TURNS, [sx, sy] = to(turn, out);
        if (levelAt(w, sx, sy) !== level || !free(turn, out + 0.6) || taken.some((o) => len(at[o * 2] - sx, at[o * 2 + 1] - sy) < NIGHT.gap)) continue;
        put(n, sx, sy); taken.push(n);
        return true;
      }
      return false;
    });
    if (fits) return true;
  }
  return false;
}
/** Why seat i can't have a camp set up where they stand (CAMP_NO), or 0; with `at`, where everything would lie. */
export function campNo(w: World, i: number, at?: Float64Array): number {
  const n = w.night!, b = w.bodies, t = w.trip!, far = (m: Spot | undefined): number => (m ? len(b.x[i] - m.x, b.y[i] - m.y) : Infinity);
  if (nightPhase(w) !== NIGHT_PHASE.cold) return nightPhase(w) === NIGHT_PHASE.morning ? CAMP_NO.slept : CAMP_NO.camp;
  let near: number = CAMP_NO.yes;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) if (b.kind[k] === KIND.enemy && alive(w, k) && !standsBy(b.arch[k]) && len(b.x[k] - b.x[i], b.y[k] - b.y[i]) < NIGHT.alone) { if (stopFights(w, t.stop[k])) return CAMP_NO.fight; near = CAMP_NO.near; }
  if (near) return near;
  if (VILLAGES.some((id) => far(markerOf(w.def, id)) < NIGHT.village)) return CAMP_NO.village;
  if (!packHas(w, 'provisions')) return CAMP_NO.food;
  return layOut(w, i, at ?? new Float64Array(n.at.length)) ? CAMP_NO.yes : CAMP_NO.ground;
}
const VILLAGES = ['village', 'besieged', 'taken', 'town'];
/** Who is asked: everybody playing, but for somebody who hasn't touched a key for a good while. */
export const asked = (w: World, i: number): boolean => w.seats.active[i] === 1 && w.bodies.kind[i] === KIND.wizard && sinkOf(w)!.idle[i] < T(NIGHT.absent);
/** The seat that asks for a camp now, or -1. */
export const campAsker = (w: World): number => (w.night && w.night.state[NS.asks] > 0 ? w.night.state[NS.asker] - 1 : -1);
/** Seats that still have to say yes. */
export function yetToSay(w: World): number { let n = 0; for (let i = 0; i < MAX_SEATS; i++) if (asked(w, i) && !w.night!.yes[i]) n++; return n; }

/** The camp key: ask for a camp here, say yes to a friend's, or take your own back. */
function pressCamp(w: World, i: number): void {
  const n = w.night!, st = n.state, by = campAsker(w), no = (why: number): void => { st[NS.no] = why; st[NS.told] = i + 1; st[NS.says] = T(NIGHT.says); };
  if (by === i) { st[NS.asks] = 0; return; }
  if (by >= 0) { n.yes[i] = 1; return; }
  const why = campNo(w, i);
  if (why) { no(why); return; }
  n.yes.fill(0); n.yes[i] = 1; st[NS.asks] = T(NIGHT.asks); st[NS.asker] = i + 1; st[NS.says] = 0;
}
/** Everybody has said yes: the camp is set up where the one who asked stands now. */
function setUp(w: World): void {
  const n = w.night!, st = n.state, i = campAsker(w), why = campNo(w, i, n.at);
  st[NS.asks] = 0;
  if (why || !packTake(w, 'provisions')) { st[NS.no] = why || CAMP_NO.food; st[NS.told] = i + 1; st[NS.says] = T(NIGHT.says); return; }
  n.act.fill(0); n.el.fill(0); n.bed.fill(0); n.set.fill(0);
  st[NS.side] = -1; st[NS.lost] = st[NS.later] = 0;
  enter(w, NIGHT_PHASE.lit);
}
/** Everybody has gone on: what was set goes back in the pack, and there is no camp any more. */
function packUp(w: World): void {
  const n = w.night!;
  for (let k = 0; k < NIGHT_SIDES; k++) gather(w, k);
  for (let i = 0; i < MAX_SEATS; i++) takeUp(w, i, CAMP_ACT.none);
  n.bed.fill(0);
  enter(w, NIGHT_PHASE.cold);
}

/** The camp key, the use key at the camp, and getting up from a bed by walking off. Before the seats act. */
export function pressNight(w: World, inputs: readonly PlayerInput[]): void {
  const n = w.night;
  if (!n) return;
  for (let i = 0; i < MAX_SEATS; i++) if (inputs[i]?.press0 === CAMP_PRESS && w.seats.active[i] && w.bodies.kind[i] === KIND.wizard) pressCamp(w, i);
  if (campAsker(w) >= 0 && !yetToSay(w)) setUp(w);
  if (n.state[NS.phase] !== NIGHT_PHASE.lit) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !w.seats.active[i] || !alive(w, i)) continue;
    if (n.bed[i]) {
      // (somebody who still walks as they lie down stays there: it takes letting go, and then walking off)
      const walks = Math.abs(inp.moveX) + Math.abs(inp.moveY) > 30;
      if (!walks) n.still[i] = 1; else if (n.still[i]) { n.bed[i] = 0; w.bodies.down[i] = 0; }
      continue;
    }
    if (!(inp.buttons & ~w.seats.prevButtons[i] & BTN.use) || nightTrouble(w)) continue;
    const thing = campThing(w, i);
    if (thing) use(w, i, thing);
  }
}

const watches = (w: World, i: number): boolean => { const m = nightLookout(w), b = w.bodies; return w.night!.act[i] === CAMP_ACT.watch && len(b.x[i] - m.x, b.y[i] - m.y) < NIGHT.reach + 0.6; };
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
  for (let i = 0; i < MAX_SEATS; i++) if (playing(w, i)) friends++;
  const all = [...of.who];
  for (let f = 0; f < friends; f++) all.push(...of.more);
  return all.slice(0, Math.max(NIGHT.least, Math.min(NIGHT.most, all.length) - NIGHT.fewer * w.night!.state[NS.lost]));
}
/** Can somebody at (x, y) get to the party on foot, with room round them for the widest? Open ground alone isn't enough: a ledge may lie between. */
function reaches(w: World, x: number, y: number, berth: number): boolean {
  for (let i = 0; i < MAX_SEATS; i++) if (playing(w, i)) return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => canStand(w, x + u * berth, y + v * berth, i));
  return false;
}
/** One of them all round a camp with nothing set: `out` u from the fire at angle a, or as near to that as the ground is open. */
function round(w: World, arch: number, a: number, out: number): number {
  const f = nightFire(w)!, c = cosTurns(a), s = sinTurns(a);
  let r = out;
  while (r > NIGHT.log + 1 && !(clearWay(w, f.x + c * NIGHT.log, f.y + s * NIGHT.log, f.x + c * r, f.y + s * r) && reaches(w, f.x + c * r, f.y + s * r, NIGHT.berth))) r -= 0.5;
  return visitorAt(w, arch, f.x + c * r, f.y + s * r);
}
/** One of them on way in k: `out` u from the fire and `aside` u off its middle, or as near to that as there is open ground from the stakes there. */
function onWay(w: World, arch: number, k: number, out: number, aside: number): number {
  const f = nightFire(w)!, m = nightSide(w, k), d = len(m.x - f.x, m.y - f.y) || 1, ux = (m.x - f.x) / d, uy = (m.y - f.y) / d;
  // (a narrow way in has no room to spare; and nobody has a way in to a camp walled off, or with the party gone far from it)
  for (const berth of [NIGHT.berth, 0, -1]) for (let on = out - d; on > (berth < 0 ? -1 : (out - d) / 2); on -= 0.5) for (const by of [aside, aside / 2, 0]) {
    const x = m.x + ux * on - uy * by, y = m.y + uy * on + ux * by;
    if (clearWay(w, m.x, m.y, x, y) && (berth < 0 || reaches(w, x, y, berth))) return visitorAt(w, arch, x, y);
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
/** Those who weren't with the first come in the same way. */
function theRest(w: World): void {
  const all = visitors(w), st = w.night!.state, n = Math.min(all.length, st[NS.later]);
  for (let q = 0; q < n; q++) onWay(w, all[all.length - 1 - q], st[NS.side] - 1, NIGHT.far + 1 + Math.floor(q / 3) * NIGHT.apart, ((q % 3) - 1) * NIGHT.apart);
  st[NS.later] = 0;
}
function morning(w: World): void {
  const n = w.night!, k = n.state[NS.side] - 1;
  if (k >= 0) n.set[k * 2 + 1] = 0; // (a snare that caught somebody is done for)
  for (let q = 0; q < NIGHT_SIDES; q++) gather(w, q);
  n.act.fill(CAMP_ACT.none); n.bed.fill(0); n.state[NS.lost] = 0;
  rested(w, 1);
  for (let i = 0; i < MAX_SEATS; i++) restTired(w, i);
  w.day!.pos[0] = HOUR.sunrise + NIGHT.up;
  n.since[0] = w.trip!.far[0];
  enter(w, NIGHT_PHASE.morning);
}
/** Everybody is down in the night: the evening again, as they had left it. Returns whether it was the night they fell in. */
export function nightLost(w: World): boolean {
  const n = w.night, p = nightPhase(w), b = w.bodies;
  if (!n || (p !== NIGHT_PHASE.fight && p !== NIGHT_PHASE.calm)) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isVisitor(w, i)) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
  for (let i = 0; i < MAX_SEATS; i++) b.heldBy[i] = -1; // (whoever held them is gone)
  n.state[NS.lost]++; n.state[NS.later] = 0; n.fed.fill(0); n.gift.fill(0); n.bed.fill(0); n.dark[0] = 1;
  enter(w, NIGHT_PHASE.lit);
  rested(w, 1);
  for (let i = 0; i < MAX_SEATS; i++) { const m = nightBed(w, i); if (w.seats.active[i]) { b.x[i] = m.x; b.y[i] = m.y + 1.4; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; } }
  w.day!.pos[0] = HOUR.dusk;
  return true;
}
/** Does the night have the hour now, so that the road doesn't move it on? From the fire's lighting until it is full day again. */
export const nightHasHour = (w: World): boolean => { const p = nightPhase(w); return (p >= NIGHT_PHASE.lit && p <= NIGHT_PHASE.turns) || w.day!.pos[0] < HOUR.clear; };
/** The share of the road since the last morning, from the share of all of it: each day has its own hours. */
export const daysShare = (w: World, far: number): number => { const s = w.night?.since[0] ?? 0; return s < 1 ? Math.max(0, far - s) / (1 - s) : 1; };
/** The hour moves on toward `to`, at so many s an hour. From the morning's gold it goes straight to the clear afternoon, which looks the same: the storm between them is the opening's. */
function hourOn(w: World, to: number, s: number): void {
  const p = w.day!.pos;
  if (p[0] < to) p[0] = Math.min(to, p[0] + 1 / T(s));
  if (p[0] >= HOUR.gold && p[0] < HOUR.clear) p[0] = HOUR.clear;
}

/** A tick of the camp, or of there being none. Returns whether the night has the party: the road's own fights wait. */
export function tickNight(w: World): boolean {
  const n = w.night, b = w.bodies;
  if (!n) return false;
  const st = n.state, t = ++st[NS.t], p = st[NS.phase], f = nightFire(w), darker = (s: number): void => { n.dark[0] = Math.max(0, Math.min(1, n.dark[0] + 1 / T(s))); };
  if (st[NS.asks]) st[NS.asks]--;
  if (st[NS.says]) st[NS.says]--;
  let near = false, anybody = false;
  for (let i = 0; i < MAX_SEATS; i++) {
    if (n.bed[i] && w.seats.active[i]) b.down[i] = Math.max(b.down[i], 2);
    if (b.downed[i]) n.fed[i] = 0; // (a meal lasts until you first go down)
    if (f && asked(w, i)) { anybody = true; if (len(b.x[i] - f.x, b.y[i] - f.y) < NIGHT.leaves) near = true; }
  }
  if (f && anybody && !near && (p === NIGHT_PHASE.lit || p === NIGHT_PHASE.morning)) { packUp(w); return false; }
  // (nobody stands in the flames)
  if (f) for (let i = 0; i < MAX_BODIES; i++) {
    const dx = b.x[i] - f.x, dy = b.y[i] - f.y, d = len(dx, dy);
    if ((b.kind[i] === KIND.wizard || b.kind[i] === KIND.enemy) && d < NIGHT.hot) { b.x[i] = f.x + (d ? dx / d : 0) * NIGHT.hot; b.y[i] = f.y + (d ? dy / d : 1) * NIGHT.hot; }
  }
  switch (p) {
    case NIGHT_PHASE.cold: darker(-NIGHT.dawns); hourOn(w, HOUR.clear, NIGHT.day); return false;
    case NIGHT_PHASE.lit:
      darker(-NIGHT.falls);
      hourOn(w, HOUR.dusk, NIGHT.evening);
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
      hourOn(w, HOUR.clear, NIGHT.day);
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
