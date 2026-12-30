/**
 * Making camp for the night anywhere on a road through the wilds. Somebody asks for one (CAMP_PRESS), picks where its fire goes, and
 * when everybody has said yes it goes dark for a moment, and the camp stands: a fire and a bedroll for each of the party, at dusk.
 * First they walk about and put bells and snares wherever they like. Then they settle down by the fire, choose what each does with the
 * evening, and sleep. In the night somebody comes in from the dark on foot, by the road more often than not, and where on that way
 * they meet a bell or a snare is where they are when the party wakes.
 * why: design/2026-12-26-camp-by-hand, code/2026-12-26-a-camp-anywhere
 */
import { ARCH, standsBy } from './archetypes';
import { workAdd } from './work';
import { CAMPING, T } from './config';
import { HOUR } from './day';
import { SINK, TIRED } from './config';
import { EL, KEYED_EL, N_EL } from './elements';
import { taleEnded, taleOf } from './folk';
import { len } from './geom';
import { OWNS, partyHas, pickWear, relight, rubbedOff, tellCarries, tellOwns, turnRod, wearNo } from './worn';
import { AIM_UNIT, BTN, CAMP_PRESS, NO_INPUT, type PlayerInput } from './input';
import { canStand, clearWay, wayFrom } from './nav';
import { packGive, packHas, packTake } from './pack';
import { CARRY_WORD, POCKET_WORD, usePocket } from './pocket';
import { getUp } from './rally';
import { nextFloat } from './rng';
import { markerOf } from './room';
import { forgetFalls } from './sink';
import { spawnEnemy } from './spawn';
import { letAllGo } from './structures';
import { restTired, TIRED_STATE, tiredState } from './tired';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { stonesFight, stopFights } from './trip'; // (each imports the other: what one takes from the other at load time has to be a function declaration)
import { settleWardLife } from './walls';
import { alive, concMax, DEVICE, KIND, MAX_BODIES, MAX_SEATS, runeMax, sinkOf, type Night, type World } from './world';

export const NIGHT = {
  /** s that a camp asked for waits for everybody's yes; that a no is shown; and that somebody has to have touched nothing for to be left out of it. */
  asks: 25, says: 3, absent: 30,
  /** s that somebody who holds something can be gone before they let go of it, and that anybody takes at most to get to their seat. */
  drops: 5, walks: 4,
  /** Ticks between two looks for room under the cursor. */
  looks: 4,
  /** u from the fire that nobody may be about, and from the middle of a village that isn't wild. */
  alone: 30, village: 45,
  /** u from a wizard that they can put the fire, and a bell or a snare. */
  reaches: 14, sets: 8,
  /** u round the fire that has to be free, and in how many of its 24 directions. */
  room: 4.2, open: 19,
  /** u from the fire that somebody can come from, the furthest first. */
  from: [23, 20, 17, 14],
  /** How much likelier they come by a road, and u from its middle that is on it. */
  byRoad: 5, road: 4,
  /** u between two things at the camp, and from the fire's middle that nobody can stand. */
  gap: 2, hot: 0.95,
  /** u from the fire that everybody has to be for the camp to be packed up. */
  leaves: 45,
  /** u from something that was set that you can take it up again; how near the cursor has to be to it, from as far off as you can set one; and u from the fire that you can settle down at it. */
  reach: 2, points: 1.5, settles: 13,
  /** u from the fire that something can be set, nearest and furthest. */
  setFrom: 4.5, setTo: 24,
  /** u from a cord of bells that somebody passes and it rings, and from a snare that it catches them. */
  hears: 1.5, catches: 1.5,
  /** How long a cord of bells is, u: the shortest and longest drawn. Under `draws` there is only its first post. */
  shortest: 2.4, longest: 10, draws: 1,
  /** u between a cord and anything else that was set. */
  beside: 0.8,
  /** s it takes to get dark for a camp to be made, that it stays dark; and the same for the night; and to get light again: for a camp, a night that wakes you, and a morning. */
  fades: 0.7, made: 0.5, falls: 1.8, black: 1, wakes: 0.7, dawns: 3,
  /** When a bell or the watch wakes you: s that it stays dark while the bells ring, that it takes to get light, and that they then stand where they were heard before they come on. */
  rings: 1, stirs: 1.4, startles: 2.2,
  /** s of quiet after the last of them, before the party sleeps on. */
  calm: 2.5,
  /** u from the fire that they are when you wake: seen by the watch; come in unheard; and all round a camp with nothing set at all. */
  far: 15, near: 8, amid: 5,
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
  first: 0.4, rest: 12,
  /** Runes you wake with, a share, when nothing was set; and s that those round you take to be on you. */
  caughtOut: 0.5, pause: 0.7,
  /** The share of your health that a cooked meal adds, until you first go down; and runes that attuning adds, until the next night. */
  meal: 0.4, attunes: 1,
  /** Each night lost brings so many fewer, down to `least`. */
  fewer: 2, least: 3,
  /** So many at once at most, however many friends there are. */
  most: 14,
  /** The share of the way from sunrise to full daylight that you wake at, so that a morning looks like one. */
  up: 0.4,
  /** s from sunrise to full daylight. */
  day: 70,
} as const;

/** The camp's hours. `cold`: there is none; `made`: it goes dark, and then there is one. */
export const NIGHT_PHASE = { cold: 0, made: 1, lit: 2, falls: 3, fight: 4, calm: 5, turns: 6, morning: 7 } as const;
/** What a wizard does with the evening. */
export const CAMP_ACT = { none: 0, cook: 1, attune: 2, watch: 3 } as const;
/** What a wizard is about to put down. */
export const HOLD = { none: 0, camp: 1, bell: 2, snare: 3 } as const;
/** Sitting by the fire: on their way there, and there. */
export const SIT = { up: 0, goes: 1, sits: 2 } as const;
/**
 * What a CAMP_PRESS says, in press1. `key`: the camp key, which does what comes next. Then the choices on the camp's panel; an attunement is `attune` and its element. In the places of the two that can't be attuned to, what takes the aim's place as well:
 * `wear`: an item by its number (aimX) is put on or off, or the rod is turned to an element (aimY), or something carried to use once is used (POCKET_WORD and its number, anywhere), or the player says what of that they carry (CARRY_WORD); `owns`: what the player owns (aimWord, worn.ts ownsWord), as they come in.
 */
export const CAMP_SAY = { key: 0, bell: 1, snare: 2, cook: 3, watch: 4, sleep: 5, attune: 6, wear: 6 + EL.shield, owns: 6 + EL.sigil } as const;
/** w.night.state slots: the phase; ticks in it; nights lost; those still to come; ticks left for everybody to say yes to a camp, and the seat that asks, plus one; why the camp can't be where it is held, or somebody was told no (CAMP_NO), their seat, plus one, and ticks left to show it. */
export const NS = { phase: 0, t: 1, lost: 2, later: 3, asks: 4, asker: 5, no: 6, told: 7, says: 8 } as const;
/** w.night.since slots: the share of the road walked at the last morning; the hour they came into this land with, until they have slept; the hour before the camp turned it to dusk; and 1 once the day is the party's own, and not the one this road begins with. */
const DS = { far: 0, came: 1, camp: 2, own: 3 } as const;
/** Why there is no camp to be made here. */
export const CAMP_NO = { yes: 0, fight: 1, near: 2, village: 3, ground: 4, food: 5, camp: 6, slept: 7 } as const;
/** Bells and snares that can lie round a camp. */
export const TRAPS = 6;
/** What w.night.at holds, an x and a y each: the fire, where they come from, and a bed and a seat by the fire for each of the party. */
const AT = { fire: 0, from: 1, bed: 2, seat: 2 + MAX_SEATS } as const;
/** w.trip.stop of the night's visitors: past every stop's own, so that they are nobody's crew and fight like anybody. */
export const NIGHT_VISITOR = 9999;

/** Those of them that say something in place of an aim, and 32 bits as that aim. */
const AIMS: readonly number[] = [CAMP_SAY.wear, CAMP_SAY.owns];
export const aimWord = (word: number): { aimX: number; aimY: number } => ({ aimX: (word << 16) >> 16, aimY: word >> 16 });

export const newNight = (): Night => ({
  state: new Int32Array(9), act: new Uint8Array(MAX_SEATS), el: new Uint8Array(MAX_SEATS), sit: new Uint8Array(MAX_SEATS), ready: new Uint8Array(MAX_SEATS), still: new Uint8Array(MAX_SEATS),
  hold: new Uint8Array(MAX_SEATS), aim: new Float64Array(MAX_SEATS * 2), was: new Uint16Array(MAX_SEATS), mute: new Uint8Array(MAX_SEATS), drag: new Uint8Array(MAX_SEATS), from: new Float64Array(MAX_SEATS * 2),
  trap: new Uint8Array(TRAPS), trapAt: new Float64Array(TRAPS * 2), trapHalf: new Float64Array(TRAPS * 2), sprung: new Uint8Array(TRAPS),
  fed: new Uint8Array(MAX_SEATS), gift: new Uint8Array(MAX_SEATS * N_EL), had: new Uint8Array(MAX_SEATS * N_EL), dark: new Float64Array(1),
  yes: new Uint8Array(MAX_SEATS), at: new Float64Array((AT.seat + MAX_SEATS) * 2), since: new Float64Array(4),
});

export interface Spot { readonly x: number; readonly y: number }
export const nightPhase = (w: World): number => w.night?.state[NS.phase] ?? NIGHT_PHASE.cold;
const spot = (w: World, n: number): Spot => ({ x: w.night!.at[n * 2], y: w.night!.at[n * 2 + 1] });
/** The camp's fire, or undefined while there is no camp. */
export const nightFire = (w: World): Spot | undefined => (nightPhase(w) >= NIGHT_PHASE.lit ? spot(w, AT.fire) : undefined);
export const nightBed = (w: World, i: number): Spot => spot(w, AT.bed + i);
/** Seat i's place by the fire. */
export const nightSeat = (w: World, i: number): Spot => spot(w, AT.seat + i);
/** On their feet between their seat and the fire. */
const bySeat = (w: World, i: number): Spot => { const m = nightSeat(w, i), f = spot(w, AT.fire); return { x: m.x + (f.x - m.x) * 0.3, y: m.y + (f.y - m.y) * 0.3 }; };
/** Something set down, or about to be: its middle, and from there to one end of it. A snare has no length. */
export interface Laid extends Spot { readonly hx: number; readonly hy: number }
/** What lies at trap k, or undefined. */
export const trapAt = (w: World, k: number): (Laid & { readonly bell: boolean; readonly sprung: boolean }) | undefined => {
  const n = w.night;
  return n && n.trap[k] ? { x: n.trapAt[k * 2], y: n.trapAt[k * 2 + 1], hx: n.trapHalf[k * 2], hy: n.trapHalf[k * 2 + 1], bell: n.trap[k] === HOLD.bell, sprung: n.sprung[k] > 0 } : undefined;
};
/** Is the fire burnt out? It is by morning. */
export const fireOut = (w: World): boolean => nightPhase(w) === NIGHT_PHASE.morning;

/** Has a fight on the road come along to the camp: somebody of a stop that is fighting, near the fire? A fight left behind elsewhere doesn't matter. */
export function nightTrouble(w: World): boolean {
  const f = nightFire(w), b = w.bodies, t = w.trip!;
  if (!f) return false;
  if (stonesFight(w, f.x, f.y)) return true;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && alive(w, i) && !standsBy(b.arch[i]) && len(b.x[i] - f.x, b.y[i] - f.y) < NIGHT.trouble && stopFights(w, t.stop[i])) return true;
  return false;
}

/** Is there anything for seat i to say or do about the evening now? */
const evening = (w: World, i: number): boolean => nightPhase(w) === NIGHT_PHASE.lit && w.seats.active[i] === 1 && alive(w, i) && !nightTrouble(w);
/** Night.fed: last night's meal holds until they go down; or until they go down twice, and they are down the first time. */
const FED = { once: 1, falls: 2, twice: 3 } as const;
/** Who cooks tonight, or -1: there is one pot. */
export const cook = (w: World): number => (w.night ? (w.items?.pot[0] ? w.items.pot[0] - 1 : w.night.act.indexOf(CAMP_ACT.cook)) : -1);
/** Does the party have the troll's ladle, so that whoever cooks can do something else as well? */
export const ladled = (w: World): boolean => partyHas(w, wearNo('ladle')) > 0;
/** Seat i's supper goes on the fire by the ladle, or comes off it. */
function stir(w: World, i: number): void {
  const pot = w.items!.pot;
  if (pot[0] === i + 1) { pot[0] = 0; packGive(w, 'provisions', 1); } else if (cook(w) < 0 && packTake(w, 'provisions')) pot[0] = i + 1;
}
/** The elements one can attune to: those with runes of their own. */
export const ATTUNES: readonly number[] = Array.from({ length: KEYED_EL }, (_, k) => k + 1).filter((e) => e !== EL.shield && e !== EL.sigil);

/** Seat i does something else with the evening. What went into the pot comes back out of it. */
function takeUp(w: World, i: number, act: number, el = 0): void {
  const n = w.night!;
  if (n.act[i] === CAMP_ACT.cook) packGive(w, 'provisions', 1);
  n.act[i] = act; n.el[i] = el; n.ready[i] = 0;
}
/** A choice on the camp's panel; the same one again takes it back. */
function choose(w: World, i: number, say: number): void {
  const n = w.night!, act = n.act[i];
  if (say === CAMP_SAY.sleep) { n.ready[i] ^= 1; return; }
  if (tiredState(w, i) === TIRED_STATE.exhausted) return;
  if (say === CAMP_SAY.cook && (w.items?.pot[0] === i + 1 || (ladled(w) && act !== CAMP_ACT.cook))) { stir(w, i); n.ready[i] = 0; }
  else if (say === CAMP_SAY.cook) {
    if (act === CAMP_ACT.cook) takeUp(w, i, CAMP_ACT.none);
    else if (cook(w) < 0 && packTake(w, 'provisions')) takeUp(w, i, CAMP_ACT.cook);
  } else if (say === CAMP_SAY.watch) takeUp(w, i, act === CAMP_ACT.watch ? CAMP_ACT.none : CAMP_ACT.watch);
  else {
    const el = say - CAMP_SAY.attune;
    if (ATTUNES.includes(el)) { if (n.el[i] === el) takeUp(w, i, CAMP_ACT.none); else takeUp(w, i, CAMP_ACT.attune, el); }
  }
}
/** The next choice after the one seat i has made, for a player without a pointer: cook, keep watch, each attunement, nothing. */
function nextChoice(w: World, i: number): void {
  const n = w.night!, all = [CAMP_SAY.cook, CAMP_SAY.watch, ...ATTUNES.map((e) => CAMP_SAY.attune + e)], now = n.act[i] === CAMP_ACT.cook ? 0 : n.act[i] === CAMP_ACT.watch ? 1 : n.act[i] === CAMP_ACT.attune ? all.indexOf(CAMP_SAY.attune + n.el[i]) : -1;
  if (ladled(w)) { // (supper goes on first, and stays on while they go through the rest)
    const mine = w.items!.pot[0] === i + 1;
    if (now < 0 && !mine && cook(w) < 0 && packHas(w, 'provisions')) choose(w, i, CAMP_SAY.cook);
    else if (now + 1 >= all.length) { takeUp(w, i, CAMP_ACT.none); if (mine) stir(w, i); }
    else choose(w, i, all[Math.max(1, now + 1)]);
  } else if (now + 1 >= all.length) takeUp(w, i, CAMP_ACT.none);
  else if (all[now + 1] === CAMP_SAY.cook && (cook(w) >= 0 || !packHas(w, 'provisions'))) choose(w, i, CAMP_SAY.watch);
  else choose(w, i, all[now + 1]);
}
/** Seat i gets up from the fire. */
function rise(w: World, i: number): void { const n = w.night!; if (n.sit[i]) { n.sit[i] = SIT.up; n.ready[i] = 0; } }

/** A cord of bells being drawn (w.night.drag): with the button down, and from a post that a click has put there. */
const DRAG = { none: 0, pulls: 1, stands: 2 } as const;
/** Trap k goes back in the pack; a snare that has caught somebody is done for. */
function gather(w: World, k: number): void {
  const n = w.night!;
  if (n.trap[k] === HOLD.bell) packGive(w, 'bell', 1);
  if (n.trap[k] === HOLD.snare && !n.sprung[k]) packGive(w, 'snare', 1);
  n.trap[k] = n.sprung[k] = 0;
}
/** u from (x, y) to the nearest of something set down. */
const offLaid = (x: number, y: number, m: Laid): number => toLine(x, y, { x: m.x - m.hx, y: m.y - m.hy }, { x: m.x + m.hx, y: m.y + m.hy });
/** The trap nearest (x, y) and nearer than `reach`, or -1. */
function trapNear(w: World, x: number, y: number, reach: number): number {
  let best = -1, d = reach;
  for (let k = 0; k < TRAPS; k++) { const m = trapAt(w, k), e = m ? offLaid(x, y, m) : Infinity; if (e < d) { d = e; best = k; } }
  return best;
}
/** Is seat i free to take up a trap, and one near enough to point at? Then their exact aim matters. */
export const canPointAtTrap = (w: World, i: number): boolean => !!w.night && evening(w, i) && !w.night.sit[i] && !w.night.hold[i] && trapNear(w, w.bodies.x[i], w.bodies.y[i], NIGHT.sets + NIGHT.points) >= 0;
/** The trap that seat i would take up now: the one they point at, else the one they stand by, or -1. */
export function trapBy(w: World, i: number): number {
  const n = w.night, b = w.bodies, dx = w.seats.aimX[i], dy = w.seats.aimY[i];
  if (!n || !evening(w, i) || n.sit[i] || n.hold[i]) return -1;
  const at = len(dx, dy) <= NIGHT.sets ? trapNear(w, b.x[i] + dx, b.y[i] + dy, NIGHT.points) : -1;
  return at >= 0 ? at : trapNear(w, b.x[i], b.y[i], NIGHT.reach);
}
/** Seat i takes trap k up, and has it in hand to put elsewhere. */
function takeTrap(w: World, i: number, k: number): void {
  const n = w.night!, what = n.trap[k];
  gather(w, k);
  if (packHas(w, what === HOLD.bell ? 'bell' : 'snare')) n.hold[i] = what;
  n.mute[i] = 1;
}
/** Where seat i's aim puts what they hold: under the cursor, or as far toward it as they reach. */
export function holdAt(w: World, i: number): Spot {
  const n = w.night!, far = n.hold[i] === HOLD.camp ? NIGHT.reaches : NIGHT.sets, dx = n.aim[i * 2], dy = n.aim[i * 2 + 1], d = len(dx, dy), k = d > far ? far / d : 1;
  return { x: w.bodies.x[i] + dx * k, y: w.bodies.y[i] + dy * k };
}
/** The bell or snare that seat i holds, as it would lie. A cord of bells runs from where they pressed to where they point, like a wall; until they have drawn it out it is only its first post, with no length. */
export function heldLaid(w: World, i: number): Laid {
  const n = w.night!, p = holdAt(w, i);
  if (n.hold[i] !== HOLD.bell) return { ...p, hx: 0, hy: 0 };
  const a = n.drag[i] ? { x: n.from[i * 2], y: n.from[i * 2 + 1] } : p, dx = p.x - a.x, dy = p.y - a.y, d = len(dx, dy);
  if (d < NIGHT.draws) return { ...a, hx: 0, hy: 0 };
  const k = Math.max(NIGHT.shortest, Math.min(NIGHT.longest, d)) / d / 2, hx = dx * k, hy = dy * k;
  return { x: a.x + hx, y: a.y + hy, hx, hy };
}
/** Can the bell or snare that seat i holds lie where they point? A cord's stakes need room to stand; between them it goes past a tree or a post. */
export function setsHere(w: World, i: number): boolean {
  const m = heldLaid(w, i), f = nightFire(w), steps = Math.ceil(len(m.hx, m.hy)), cord = w.night!.hold[i] === HOLD.bell;
  if (!f || !canStand(w, m.x - m.hx, m.y - m.hy, i) || !canStand(w, m.x + m.hx, m.y + m.hy, i)) return false;
  for (let q = -steps; q <= steps; q++) {
    const x = m.x + (steps ? (m.hx * q) / steps : 0), y = m.y + (steps ? (m.hy * q) / steps : 0), d = len(x - f.x, y - f.y);
    if (d < NIGHT.setFrom || d > NIGHT.setTo) return false;
    for (let k = 0; k < TRAPS; k++) { const o = trapAt(w, k); if (o && offLaid(x, y, o) < (cord || o.bell ? NIGHT.beside : NIGHT.gap)) return false; }
  }
  return true;
}

const TURNS = 24;
/** Parts of an hour that nightCarry tells apart. */
const HOUR_PARTS = 1000;
/** The floor's height under a point, m, as its room tells it; NaN on a stair or a ramp, or where there is none. */
function levelAt(w: World, x: number, y: number): number {
  const hd = w.def.height, rows = hd?.rows;
  if (!rows) return 0;
  const c = rows[Math.floor((y + w.dims.h / 2) / (w.dims.h / rows.length))]?.[Math.floor((x + w.dims.w / 2) / (w.dims.w / rows[0].length))] ?? '';
  return hd.metres[c ? TIERS.indexOf(c) : -1] ?? NaN;
}
/** The tiers' characters in a room's height rows, in order (content compile.mjs). */
const TIERS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** m between the fire and the rest of a camp, on land that slopes: one shelf of it. Elsewhere a camp lies on one level. */
const CAMP_LEAN = 1.6;
/** Where the seats by the fire and the beds best lie, u from the fire: both in a half ring up the screen, so that nobody is behind the flames, the beds well outside. By how many there are, so that two lie either side. */
const SEATS: readonly (readonly [number, number])[] = [[-2, -1.6], [2, -1.6], [-2.9, 0.4], [2.9, 0.4]], BEDS: readonly (readonly [number, number])[] = [[-3.6, -5.2], [3.4, -5.5], [-7.2, -1.6], [7.4, -1.9]];
/** Lays a camp for the party out round a fire at (x, y), near seat i, into `at`. Returns whether there is room for one. `seen`: only where nothing stands between seat i and it. */
function layOut(w: World, i: number, x: number, y: number, at: Float64Array, seen = true): boolean {
  const b = w.bodies, level = levelAt(w, x, y), lean = w.def.height?.slopes ? CAMP_LEAN : 0.01;
  if (Number.isNaN(level) || !canStand(w, x, y, i) || (seen && !clearWay(w, b.x[i], b.y[i], x, y))) return false;
  const free = (px: number, py: number): boolean => Math.abs(levelAt(w, px, py) - level) <= lean && canStand(w, px, py, i) && clearWay(w, x, y, px, py);
  let wide = 0;
  for (let k = 0; k < TURNS; k++) if (free(x + cosTurns(k / TURNS) * NIGHT.room, y + sinTurns(k / TURNS) * NIGHT.room)) wide++;
  if (wide < NIGHT.open) return false;
  workAdd('camp room', TURNS);
  const put = (n: number, sx: number, sy: number): void => { at[n * 2] = sx; at[n * 2 + 1] = sy; }, taken: [number, number][] = [];
  put(AT.fire, x, y);
  let order = 0;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s]) continue;
    const [cx, cy] = SEATS[order], [bx, by] = BEDS[order], d = len(bx, by), k = atan2Turns(by, bx);
    order++;
    if (!free(x + cx, y + cy)) return false;
    put(AT.seat + s, x + cx, y + cy);
    // (a tight spot brings a bed closer in, or further round)
    let lies = false;
    for (let t = 0; t < TURNS && !lies; t++) for (const share of [1, 0.8, 0.65]) {
      const turn = k + (((t + 1) >> 1) * (t & 1 ? 1 : -1)) / TURNS, px = x + cosTurns(turn) * d * share, py = y + sinTurns(turn) * d * share;
      if (![[0, 0], [0.8, 1.2], [-0.8, 1.2], [0.8, -1.2], [-0.8, -1.2]].every(([u, v]) => free(px + u, py + v)) || taken.some(([u, v]) => len(u - px, v - py) < NIGHT.gap + 0.8)) continue;
      put(AT.bed + s, px, py); taken.push([px, py]); lies = true;
      break;
    }
    if (!lies) return false;
  }
  return true;
}
const VILLAGES = ['village', 'besieged', 'taken', 'town', 'calm', 'calm2'];
/** Why seat i can't make a camp with its fire at (x, y), but for the ground there (CAMP_NO), or 0. */
function campNo(w: World, x: number, y: number): number {
  const b = w.bodies, t = w.trip!;
  if (nightPhase(w) !== NIGHT_PHASE.cold) return nightPhase(w) === NIGHT_PHASE.morning ? CAMP_NO.slept : CAMP_NO.camp;
  if (stonesFight(w, x, y)) return CAMP_NO.fight;
  let near: number = CAMP_NO.yes;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) if (b.kind[k] === KIND.enemy && alive(w, k) && !standsBy(b.arch[k]) && len(b.x[k] - x, b.y[k] - y) < NIGHT.alone) { if (stopFights(w, t.stop[k])) return CAMP_NO.fight; near = CAMP_NO.near; }
  if (near) return near;
  if (VILLAGES.some((id) => { const m = markerOf(w.def, id); return m && len(x - m.x, y - m.y) < NIGHT.village; })) return CAMP_NO.village;
  return packHas(w, 'provisions') ? CAMP_NO.yes : CAMP_NO.food;
}
/** Steps round the spot pointed at that room is looked for, u: so that a tree beside it only moves the camp a little. */
const NUDGES: readonly (readonly [number, number])[] = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [3, 0], [-3, 0], [0, 3], [0, -3]];
/** Holds the camp that seat i is about to make where they point, laid out in w.night.at: why it can't be there (CAMP_NO), or 0. */
function tryCamp(w: World, i: number): number {
  const n = w.night!, m = holdAt(w, i), no = campNo(w, m.x, m.y);
  n.at[0] = m.x; n.at[1] = m.y;
  if (no) return no;
  for (const [dx, dy] of NUDGES) if (layOut(w, i, m.x + dx, m.y + dy, n.at)) return CAMP_NO.yes;
  n.at[0] = m.x; n.at[1] = m.y;
  return CAMP_NO.ground;
}

/** Who is asked: everybody playing, but for somebody who hasn't touched a key for a good while. */
export const asked = (w: World, i: number): boolean => w.seats.active[i] === 1 && w.bodies.kind[i] === KIND.wizard && sinkOf(w)!.idle[i] < T(NIGHT.absent);
/** The seat that asks for a camp now, or -1. */
export const campAsker = (w: World): number => (w.night && w.night.state[NS.asks] > 0 ? w.night.state[NS.asker] - 1 : -1);
/** The seat that is picking a place for a camp, or -1. */
export const campHolder = (w: World): number => (w.night ? w.night.hold.indexOf(HOLD.camp) : -1);
/** The camp that is held or asked for: its fire, and whether it can be there. */
export const campAhead = (w: World): (Spot & { readonly fits: boolean }) | undefined => (w.night && (campHolder(w) >= 0 || campAsker(w) >= 0 || nightPhase(w) === NIGHT_PHASE.made) ? { ...spot(w, AT.fire), fits: campHolder(w) < 0 || !w.night.state[NS.no] } : undefined);
/** Seats that still have to say yes. */
export function yetToSay(w: World): number { let n = 0; for (let i = 0; i < MAX_SEATS; i++) if (asked(w, i) && !w.night!.yes[i]) n++; return n; }

function refuse(w: World, i: number, why: number): void { const st = w.night!.state; st[NS.no] = why; st[NS.told] = i + 1; st[NS.says] = T(NIGHT.says); }
/** The camp key: pick a place for a camp, say yes to a friend's, take your own back; and at the camp, settle down by the fire or get up from it. */
function campKey(w: World, i: number): void {
  const n = w.night!, st = n.state, by = campAsker(w);
  if (n.hold[i]) { n.hold[i] = HOLD.none; return; }
  if (evening(w, i)) {
    const f = nightFire(w)!;
    if (n.sit[i]) rise(w, i); else if (len(w.bodies.x[i] - f.x, w.bodies.y[i] - f.y) < NIGHT.settles) { n.sit[i] = SIT.goes; n.still[i] = 0; }
    return;
  }
  if (n.sit[i]) return; // (night falls)
  if (by === i) { st[NS.asks] = 0; return; }
  if (by >= 0) { n.yes[i] = 1; return; }
  if (campHolder(w) >= 0) return;
  const why = campNo(w, w.bodies.x[i], w.bodies.y[i]);
  if (why) { refuse(w, i, why); return; }
  n.hold[i] = HOLD.camp; st[NS.says] = 0;
  n.aim[i * 2] = n.aim[i * 2 + 1] = 0; st[NS.no] = tryCamp(w, i);
}
/** Seat i puts down what they hold. */
function putDown(w: World, i: number): void {
  const n = w.night!, st = n.state, what = n.hold[i];
  if (what === HOLD.camp) {
    const why = tryCamp(w, i);
    if (why) { refuse(w, i, why); return; }
    n.hold[i] = HOLD.none; n.yes.fill(0); n.yes[i] = 1; st[NS.asks] = T(NIGHT.asks); st[NS.asker] = i + 1; st[NS.says] = 0;
    return;
  }
  const k = n.trap.indexOf(HOLD.none), item = what === HOLD.bell ? 'bell' : 'snare', m = heldLaid(w, i);
  if (k < 0 || (what === HOLD.bell && !m.hx && !m.hy) || !setsHere(w, i) || !packTake(w, item)) return;
  n.trap[k] = what; n.sprung[k] = 0; n.trapAt[k * 2] = m.x; n.trapAt[k * 2 + 1] = m.y; n.trapHalf[k * 2] = m.hx; n.trapHalf[k * 2 + 1] = m.hy;
  n.hold[i] = HOLD.none;
}
/** What the pack has to put down after `now`, for a player without a pointer. */
function nextHold(w: World, now: number): number {
  for (let k = now ? now + 1 : HOLD.bell; k <= HOLD.snare; k++) if (packHas(w, k === HOLD.bell ? 'bell' : 'snare')) return k;
  return HOLD.none;
}
/** In the dark: the camp stands, it is dusk at least, and everybody is by the fire. */
function setUp(w: World): void {
  const n = w.night!, st = n.state, i = st[NS.asker] - 1, why = campNoNow(w, i), b = w.bodies;
  if (why || !packTake(w, 'provisions')) { enter(w, NIGHT_PHASE.cold); refuse(w, i, why || CAMP_NO.food); return; }
  n.act.fill(0); n.el.fill(0); n.sit.fill(0); n.ready.fill(0); n.hold.fill(0); n.trap.fill(0); n.sprung.fill(0);
  st[NS.lost] = st[NS.later] = 0;
  n.since[DS.camp] = w.day!.pos[0];
  if (w.day!.pos[0] < HOUR.dusk) w.day!.pos[0] = HOUR.dusk;
  enter(w, NIGHT_PHASE.lit);
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard) stand(w, s, bySeat(w, s));
}
/** Why the camp that was agreed on can't be made after all: somebody has come, or somebody new has joined and there is no room for them. */
function campNoNow(w: World, i: number): number {
  const n = w.night!, st = n.state, phase = st[NS.phase], x = n.at[0], y = n.at[1];
  st[NS.phase] = NIGHT_PHASE.cold;
  const no = campNo(w, x, y) || (layOut(w, i, x, y, n.at, false) ? CAMP_NO.yes : CAMP_NO.ground);
  st[NS.phase] = phase;
  return no;
}
function stand(w: World, i: number, m: Spot): void { const b = w.bodies; b.x[i] = m.x; b.y[i] = m.y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; }
/** Everybody has gone on: what was set goes back in the pack, and there is no camp any more. */
function packUp(w: World): void {
  const n = w.night!;
  for (let k = 0; k < TRAPS; k++) gather(w, k);
  for (let i = 0; i < MAX_SEATS; i++) { takeUp(w, i, CAMP_ACT.none); if (w.items?.pot[0] === i + 1) stir(w, i); rise(w, i); }
  n.hold.fill(0);
  enter(w, NIGHT_PHASE.cold);
}

/** The camp key, the choices, and putting things down and taking them up. Before the seats act. */
export function pressNight(w: World, inputs: readonly PlayerInput[]): void {
  const n = w.night, b = w.bodies;
  if (!n) return;
  for (let i = 0; i < MAX_SEATS; i++) {
    const inp = inputs[i];
    if (!inp || !w.seats.active[i] || b.kind[i] !== KIND.wizard) continue;
    const pressed = inp.buttons & ~n.was[i], held = n.hold[i];
    n.was[i] = inp.buttons;
    if (n.mute[i] && !(inp.buttons & (BTN.force | BTN.clear | BTN.use))) n.mute[i] = 0;
    if (held && (b.downed[i] || sinkOf(w)!.idle[i] > T(NIGHT.drops) || (held !== HOLD.camp && !evening(w, i)))) n.hold[i] = HOLD.none;
    if (!n.hold[i]) n.drag[i] = DRAG.none;
    const word = inp.press0 === CAMP_PRESS && (inp.press1 === CAMP_SAY.wear || inp.press1 === CAMP_SAY.owns); // (its aim is no aim)
    if (n.hold[i] && !word) { n.aim[i * 2] = inp.aimX * AIM_UNIT; n.aim[i * 2 + 1] = inp.aimY * AIM_UNIT; n.mute[i] = 1; }
    if (inp.press0 === CAMP_PRESS) {
      if (inp.press1 === CAMP_SAY.owns) tellOwns(w, i, (inp.aimX & 0xffff) | (inp.aimY << 16));
      else if (inp.press1 === CAMP_SAY.wear && inp.aimX === CARRY_WORD) tellCarries(w, i, inp.aimY);
      else if (inp.press1 === CAMP_SAY.wear && inp.aimX > POCKET_WORD) { if (!n.sit[i]) usePocket(w, i, inp.aimX - POCKET_WORD); }
      else if (inp.press1 === CAMP_SAY.key) campKey(w, i);
      else if (!evening(w, i)) continue;
      else if (inp.press1 <= CAMP_SAY.snare) { const what = inp.press1 + 1; n.hold[i] = n.hold[i] === what || !packHas(w, what === HOLD.bell ? 'bell' : 'snare') ? HOLD.none : what; n.drag[i] = DRAG.none; rise(w, i); }
      else if (inp.press1 === CAMP_SAY.wear) { if (n.sit[i] && inp.aimY) turnRod(w, i, inp.aimY); else if (n.sit[i]) pickWear(w, i, inp.aimX); }
      else if (n.sit[i]) choose(w, i, inp.press1);
    } else if (held && n.hold[i]) {
      if (pressed & BTN.clear) n.hold[i] = HOLD.none;
      else if (held === HOLD.camp) { if (pressed & BTN.force) putDown(w, i); }
      else if (n.drag[i] === DRAG.stands) { if (pressed & BTN.force) putDown(w, i); else if (pressed & BTN.use) { n.hold[i] = nextHold(w, held); n.drag[i] = DRAG.none; } }
      else if (pressed & BTN.force) { const m = holdAt(w, i); n.from[i * 2] = m.x; n.from[i * 2 + 1] = m.y; n.drag[i] = DRAG.pulls; }
      else if (n.drag[i]) {
        // (bells let go of where they were pressed: the first post stands, and the next click is the other end)
        if (!(inp.buttons & BTN.force)) { const m = heldLaid(w, i), post = held === HOLD.bell && !m.hx && !m.hy; if (!post) putDown(w, i); n.drag[i] = post && setsHere(w, i) ? DRAG.stands : DRAG.none; }
      }
      else if (pressed & BTN.use) n.hold[i] = nextHold(w, held);
    } else if (evening(w, i) && pressed & BTN.use) {
      const k = trapBy(w, i), f = nightFire(w)!;
      if (n.sit[i]) nextChoice(w, i);
      else if (k >= 0) takeTrap(w, i, k);
      else if (len(b.x[i] - f.x, b.y[i] - f.y) < NIGHT.setTo) { n.hold[i] = nextHold(w, HOLD.none); n.mute[i] = 1; }
    }
    if (n.sit[i] === SIT.sits) {
      if (pressed & BTN.force && !held) choose(w, i, CAMP_SAY.sleep);
      // (somebody who still walks as they sit down stays there: it takes letting go, and then walking off)
      const walks = Math.abs(inp.moveX) + Math.abs(inp.moveY) > 30;
      if (!walks) n.still[i] = 1; else if (n.still[i]) rise(w, i);
    }
  }
  // (looking for room is 1 to 4 ms where there is little: a click looks again)
  if (campHolder(w) >= 0 && w.clock[0] % NIGHT.looks === 0) n.state[NS.no] = tryCamp(w, campHolder(w));
  if (campAsker(w) >= 0 && !yetToSay(w)) { n.state[NS.asks] = 0; enter(w, NIGHT_PHASE.made); }
}
/** What reaches seat i's wizard of their input: nothing but walking while they hold something to put down, and nothing at all while they sit, or go to. */
export function nightHands(w: World, i: number, given: PlayerInput): PlayerInput {
  const n = w.night, b = w.bodies;
  if (!n) return given;
  // (what the aim said was no aim: they look where they looked)
  const inp = given.press0 === CAMP_PRESS && AIMS.includes(given.press1) ? { ...given, press0: 0, press1: 0, aimX: Math.round(w.seats.aimX[i] / AIM_UNIT), aimY: Math.round(w.seats.aimY[i] / AIM_UNIT) } : given;
  if (n.sit[i] === SIT.goes) {
    const m = nightSeat(w, i), dx = m.x - b.x[i], dy = m.y - b.y[i], d = len(dx, dy) || 1, go = Math.min(127, 40 + d * 60);
    return { ...NO_INPUT, moveX: Math.round((dx / d) * go), moveY: Math.round((dy / d) * go), aimX: inp.aimX, aimY: inp.aimY };
  }
  // (somebody whose player is gone stays gone: an aim would count as a touch)
  if (n.sit[i]) return !inp.aimX && !inp.aimY && !inp.buttons ? NO_INPUT : { ...NO_INPUT, aimX: (n.at[0] - b.x[i]) / AIM_UNIT, aimY: (n.at[1] - b.y[i]) / AIM_UNIT };
  if (nightPhase(w) === NIGHT_PHASE.made) return { ...NO_INPUT, aimX: inp.aimX, aimY: inp.aimY };
  return n.mute[i] ? { ...inp, buttons: 0, press0: 0, press1: 0 } : inp;
}

/** Seats that are playing: somebody whose player has left holds nobody up, nor does somebody past healing, whom the night gets up. */
const playing = (w: World, i: number): boolean => w.seats.active[i] === 1 && w.bodies.kind[i] === KIND.wizard && (w.night!.ready[i] > 0 || (sinkOf(w)!.idle[i] < T(SINK.awayAfter) && !sinkOf(w)!.out[i]));
/** Is seat i ready for the night? */
export const settled = (w: World, i: number): boolean => !!w.night && w.night.ready[i] > 0;
/** Seats that others wait for: for the panel. */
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
  // (with the gang gone home, none of it comes; and the dead who were sent home stay there)
  const of = (markerOf(w.def, 'besieged') && !(taleEnded(w) && taleOf(w)!.over.includes('besieged'))) || (markerOf(w.def, 'tale-chief') && taleEnded(w)) ? DEAD : markerOf(w.def, 'taken') ? CULT : GOBLINS;
  let friends = -1;
  for (let i = 0; i < MAX_SEATS; i++) if (playing(w, i)) friends++;
  const all = [...of.who];
  for (let f = 0; f < friends; f++) all.push(...of.more);
  return all.slice(0, Math.max(NIGHT.least, Math.min(NIGHT.most, all.length) - NIGHT.fewer * w.night!.state[NS.lost]));
}
/** Can somebody at (x, y) get to the party on foot, with room round them for the widest? Open ground alone isn't enough: a ledge may lie between. */
function reaches(w: World, x: number, y: number, berth: number): boolean {
  const i = lead(w);
  return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => canStand(w, x + u * berth, y + v * berth, i));
}
/** The seat whose ways round them the night goes by: the first of the party at the camp. */
function lead(w: World): number {
  const f = nightFire(w)!, b = w.bodies;
  let best = 0, d = Infinity;
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard) { const e = len(b.x[i] - f.x, b.y[i] - f.y); if (e < d) { d = e; best = i; } }
  return best;
}
/** Somebody of the night `dx, dy` from m, or as near to m as there is room beside the others and a way on from. */
function visitorBy(w: World, arch: number, m: Spot, dx = 0, dy = 0): number {
  const b = w.bodies, f = nightFire(w)!, took = (px: number, py: number): boolean => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isVisitor(w, i) && len(b.x[i] - px, b.y[i] - py) < NIGHT.apart * 0.7) return true; return false; };
  // (no way at all to a camp that is walled off: whoever comes then breaks through)
  const shut = !reaches(w, m.x, m.y, 0);
  for (const berth of shut ? [-1] : [NIGHT.berth, 0]) for (let q = -1; q < 60; q++) {
    const r = 7 * Math.sqrt(Math.max(0, q) / 60), a = (q * 0.382 + 1) % 1, px = m.x + (q < 0 ? dx : cosTurns(a) * r), py = m.y + (q < 0 ? dy : sinTurns(a) * r);
    if (len(px - f.x, py - f.y) < NIGHT.log || took(px, py) || !clearWay(w, m.x, m.y, px, py) || (berth >= 0 && !reaches(w, px, py, berth))) continue;
    return visitorAt(w, arch, px, py);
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

/** Did a bell or the watch wake the party tonight? */
const warned = (w: World): boolean => { const n = w.night!; return n.act.some((a, i) => a === CAMP_ACT.watch && !!w.seats.active[i]) || n.trap.some((v, k) => v === HOLD.bell && n.sprung[k] > 0); };
/** Where one of the night's visitors stands still: the bells have startled them, or they know they are seen. Until you have had time to look round, or have hurt one of them. */
export function nightStartled(w: World, i: number): [number, number] | undefined {
  if (nightPhase(w) !== NIGHT_PHASE.fight || !isVisitor(w, i) || !warned(w)) return undefined;
  const t = w.night!.state[NS.t], b = w.bodies;
  if (t > T(NIGHT.rings + NIGHT.stirs + NIGHT.startles) || left(w) < visitors(w).length - w.night!.state[NS.later]) return undefined;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) if (isVisitor(w, k) && b.hp[k] < b.maxHp[k]) return undefined;
  return [b.x[i], b.y[i]];
}

/** Where an archer of the night's stays: never further from the fire than this, so that nobody has to be hunted down in the dark. */
export function nightStand(w: World, i: number): [number, number] | undefined {
  const f = nightFire(w);
  if (!f || !isVisitor(w, i)) return undefined;
  const dx = w.bodies.x[i] - f.x, dy = w.bodies.y[i] - f.y, d = len(dx, dy);
  return d > NIGHT.strays ? [f.x + (dx / d) * NIGHT.strays * 0.9, f.y + (dy / d) * NIGHT.strays * 0.9] : undefined;
}

/** How many play in the party; somebody who has touched nothing for a while isn't counted. */
export function partySize(w: World): number { let n = 0; for (let i = 0; i < MAX_SEATS; i++) if (asked(w, i)) n++; return n; }
/** Is anything of the party's own laid out round the camp: a glyph, a turret, a wall that stands? */
function laidOut(w: World): boolean {
  const d = w.devices, f = nightFire(w)!;
  for (let k = 0; k < d.type.length; k++) if (d.type[k] !== DEVICE.none && d.owner[k] < MAX_SEATS && len(d.x[k] - f.x, d.y[k] - f.y) < 20) return true;
  return false;
}
/** The way on foot that they come by tonight, from out in the dark to the fire: from any side there is a way from, a road's sides oftenest. */
function wayTonight(w: World): Spot[] {
  const f = nightFire(w)!, i = lead(w), from: { x: number; y: number; k: number }[] = [];
  const road = (x: number, y: number): boolean => ['way', 'track'].some((name) => { for (let n = 0; ; n++) { const m = markerOf(w.def, `${name}-${n}`), o = markerOf(w.def, `${name}-${n + 1}`); if (!m) return false; if (o && toLine(x, y, m, o) < NIGHT.road) return true; } });
  let all = 0;
  for (let k = 0; k < TURNS; k++) for (const d of NIGHT.from) {
    const x = f.x + cosTurns(k / TURNS) * d, y = f.y + sinTurns(k / TURNS) * d;
    if (!reaches(w, x, y, NIGHT.berth)) continue;
    from.push({ x, y, k: road(x, y) ? NIGHT.byRoad : 1 }); all += from[from.length - 1].k;
    break;
  }
  let q = nextFloat(w.rng) * all;
  const at = from.find((m) => (q -= m.k) < 0) ?? from[0];
  if (at) return wayFrom(w, i, at.x, at.y);
  // (walled off, or on a ledge of its own: straight in, from any side)
  const turn = Math.floor(nextFloat(w.rng) * TURNS) / TURNS, out: Spot[] = [];
  for (let d = NIGHT.far; d > NIGHT.log; d -= 0.5) out.push({ x: f.x + cosTurns(turn) * d, y: f.y + sinTurns(turn) * d });
  return out;
}
function toLine(x: number, y: number, a: Spot, b: Spot): number {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)) : 0;
  return len(x - a.x - dx * t, y - a.y - dy * t);
}
/** The trap that somebody at m walks into, or -1. */
function sprungBy(w: World, m: Spot): number {
  for (let k = 0; k < TRAPS; k++) { const o = trapAt(w, k); if (o && offLaid(m.x, m.y, o) < (o.bell ? NIGHT.hears : NIGHT.catches)) return k; }
  return -1;
}

/** It is dark and everybody sleeps, or watches: what the evening was spent on counts from now, and they come. */
function deepNight(w: World): void {
  const n = w.night!, st = n.state, b = w.bodies, f = nightFire(w)!, fed = cook(w) >= 0, keeps = partySize(w) <= CAMPING.keeps;
  n.had.set(n.gift);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (w.seats.active[i]) n.gift.fill(0, i * N_EL, (i + 1) * N_EL); // (one attunement at a time: this night's, or none; whoever isn't here keeps theirs)
    if (!keeps && n.act[i] !== CAMP_ACT.watch) letAllGo(w, i);
    n.fed[i] = !fed || !w.seats.active[i] ? 0 : partyHas(w, wearNo('ladle')) === OWNS.perfect ? FED.twice : FED.once;
    if (n.act[i] === CAMP_ACT.attune) n.gift[i * N_EL + n.el[i] - 1] = NIGHT.attunes;
    n.hold[i] = HOLD.none;
  }
  const watch = n.act.some((a, i) => a === CAMP_ACT.watch && !!w.seats.active[i]), nothing = !watch && !n.trap.some((v) => v) && !laidOut(w), way = wayTonight(w), off = (m: Spot): number => len(m.x - f.x, m.y - f.y);
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i] && b.kind[i] === KIND.wizard) {
    const sat = n.sit[i] > 0; // (whoever watches has stayed by the fire)
    n.sit[i] = SIT.up; n.ready[i] = 0;
    stand(w, i, n.act[i] === CAMP_ACT.watch ? nightSeat(w, i) : nightBed(w, i));
    b.down[i] = sat && n.act[i] !== CAMP_ACT.watch ? T(0.4) : 0;
  }
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) relight(w, i); // (a crown's jewels: before the runes come back, theirs too)
  rested(w, nothing ? NIGHT.caughtOut : 1);
  w.day!.pos[0] = HOUR.night;
  const all = visitors(w);
  if (nothing) {
    const turn = nextFloat(w.rng);
    all.forEach((arch, q) => { const a = turn + q / all.length, i = visitorBy(w, arch, f, cosTurns(a) * NIGHT.amid, sinTurns(a) * NIGHT.amid); if (i >= 0) b.stun[i] = T(NIGHT.pause); });
    st[NS.later] = 0;
  } else {
    // (where on their way the party wakes to them: the first bell or snare they come to, or the watch sees them, or else they are nearly there)
    let at = way.findIndex((m) => sprungBy(w, m) >= 0 || off(m) <= (watch ? NIGHT.far : NIGHT.near));
    if (at < 0) at = way.length - 1;
    const trap = sprungBy(w, way[at]);
    if (trap >= 0 && n.trap[trap] === HOLD.bell) n.sprung[trap] = 1;
    const now = watch ? Math.max(2, Math.round(all.length * NIGHT.first)) : all.length;
    // (three side by side, rank behind rank, back along the way they came)
    for (let q = 0; q < now; q++) {
      const k = Math.max(0, at - Math.floor(q / 3) * 4), m = way[k], next = way[Math.min(way.length - 1, k + 1)], l = len(next.x - m.x, next.y - m.y) || 1, by = ((q % 3) - 1) * NIGHT.apart;
      visitorBy(w, all[q], m, -((next.y - m.y) / l) * by, ((next.x - m.x) / l) * by);
    }
    st[NS.later] = all.length - now;
  }
  n.at[AT.from * 2] = way[0].x; n.at[AT.from * 2 + 1] = way[0].y;
  enter(w, NIGHT_PHASE.fight);
}
/** Those who weren't with the first come from where the first came from. */
function theRest(w: World): void {
  const all = visitors(w), st = w.night!.state, n = Math.min(all.length, st[NS.later]), m = spot(w, AT.from);
  for (let q = 0; q < n; q++) visitorBy(w, all[all.length - 1 - q], m);
  st[NS.later] = 0;
}
/** A snare holds the first of them to step in it, bells or no bells. */
function snares(w: World): void {
  const n = w.night!, b = w.bodies;
  for (let k = 0; k < TRAPS; k++) if (n.trap[k] === HOLD.snare && n.sprung[k] < NIGHT.holds) for (let i = MAX_SEATS; i < MAX_BODIES && n.sprung[k] < NIGHT.holds; i++) {
    if (!isVisitor(w, i) || !alive(w, i) || b.root[i] || len(b.x[i] - n.trapAt[k * 2], b.y[i] - n.trapAt[k * 2 + 1]) > NIGHT.catches) continue;
    b.root[i] = T(NIGHT.holdFor); n.sprung[k]++;
  }
}
function morning(w: World): void {
  const n = w.night!;
  for (let k = 0; k < TRAPS; k++) gather(w, k);
  for (let i = 0; i < MAX_SEATS; i++) restTired(w, i, n.act[i] === CAMP_ACT.watch ? TIRED.watch : 1);
  if (w.items) w.items.pot[0] = 0;
  n.act.fill(CAMP_ACT.none); n.el.fill(0); n.sit.fill(0); n.ready.fill(0); n.state[NS.lost] = 0;
  for (let i = 0; i < MAX_SEATS; i++) { letAllGo(w, i); rubbedOff(w, i); } // (not before: a small party's things stand through the night)
  rested(w, 1);
  w.day!.pos[0] = HOUR.sunrise + NIGHT.up;
  n.since[DS.far] = w.trip!.far[0]; n.since[DS.came] = 0; n.since[DS.own] = 1;
  enter(w, NIGHT_PHASE.morning);
}
/** Everybody is down in the night: the evening again, as they had left it. Returns whether it was the night they fell in. */
export function nightLost(w: World): boolean {
  const n = w.night, p = nightPhase(w), b = w.bodies;
  if (!n || (p !== NIGHT_PHASE.fight && p !== NIGHT_PHASE.calm)) return false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isVisitor(w, i)) { b.kind[i] = KIND.none; w.trip!.stop[i] = 0; }
  for (let i = 0; i < MAX_SEATS; i++) {
    b.heldBy[i] = -1; // (whoever held them is gone)
    // (an attunement comes with the night they sleep through: until then they have what the last one gave, unless they are exhausted, and then only sleep is left to them)
    const worn = tiredState(w, i) === TIRED_STATE.exhausted;
    for (let e = i * N_EL; e < (i + 1) * N_EL; e++) n.gift[e] = worn ? 0 : n.had[e];
    if (worn) { takeUp(w, i, CAMP_ACT.none); if (w.items?.pot[0] === i + 1) stir(w, i); }
  }
  n.state[NS.lost]++; n.state[NS.later] = 0; n.fed.fill(0); n.sit.fill(0); n.ready.fill(0); n.sprung.fill(0); n.dark[0] = 1;
  enter(w, NIGHT_PHASE.lit);
  rested(w, 1);
  for (let i = 0; i < MAX_SEATS; i++) if (w.seats.active[i]) stand(w, i, bySeat(w, i));
  w.day!.pos[0] = HOUR.dusk;
  return true;
}
/** Is this day the party's own, as they woke to it at a camp or came with it from another land, and not the one this road begins with? */
export const ownDay = (w: World): boolean => !!w.night?.since[DS.own];
/** Does the night have the hour now, so that the road doesn't move it on? From the fire's lighting until it is full day again. */
export const nightHasHour = (w: World): boolean => { const p = nightPhase(w); return (p >= NIGHT_PHASE.lit && p <= NIGHT_PHASE.turns) || (ownDay(w) && w.day!.pos[0] < HOUR.clear); };
/** The share of the road since the last morning, from the share of all of it: each day has its own hours. */
export const daysShare = (w: World, far: number): number => { const s = w.night?.since[DS.far] ?? 0; return s < 1 ? Math.max(0, far - s) / (1 - s) : 1; };
/** Can the party walk about in the night here, and so leave a camp to stay up? Where a story has something for them to do in it. */
export const staysUp = (w: World): boolean => !!taleOf(w)?.hours?.some(([, h]) => h >= HOUR.late);
/** The hour of day that the party came into this land with, until they have slept: the light is never earlier than that. */
export const cameAt = (w: World): number => w.night?.since[DS.came] ?? 0;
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
  const trouble = p === NIGHT_PHASE.lit && nightTrouble(w);
  for (let i = 0; i < MAX_SEATS; i++) {
    if (n.sit[i] && (trouble || b.downed[i] || !w.seats.active[i])) rise(w, i);
    if (n.sit[i] === SIT.goes) { const m = nightSeat(w, i); if (len(b.x[i] - m.x, b.y[i] - m.y) < 0.4 || ++n.still[i] >= T(NIGHT.walks)) { n.sit[i] = SIT.sits; n.still[i] = 0; stand(w, i, m); } }
    if (n.sit[i] === SIT.sits) stand(w, i, nightSeat(w, i));
    // (a meal lasts until you first go down, one stirred with a perfect ladle until you do again)
    if (b.downed[i]) n.fed[i] = n.fed[i] >= FED.falls ? FED.falls : 0; else if (n.fed[i] === FED.falls) n.fed[i] = FED.once;
    if (f && asked(w, i)) { anybody = true; if (len(b.x[i] - f.x, b.y[i] - f.y) < NIGHT.leaves) near = true; }
  }
  // (whoever leaves a camp unslept in where there is a night to walk in has stayed up: it is that night now)
  if (f && anybody && !near && (p === NIGHT_PHASE.lit || p === NIGHT_PHASE.morning)) { if (p === NIGHT_PHASE.lit && staysUp(w)) n.since[DS.came] = HOUR.late; packUp(w); return false; }
  // (nobody stands in the flames)
  if (f && !fireOut(w)) for (let i = 0; i < MAX_BODIES; i++) {
    const dx = b.x[i] - f.x, dy = b.y[i] - f.y, d = len(dx, dy);
    if ((b.kind[i] === KIND.wizard || b.kind[i] === KIND.enemy) && d < NIGHT.hot) { b.x[i] = f.x + (d ? dx / d : 0) * NIGHT.hot; b.y[i] = f.y + (d ? dy / d : 1) * NIGHT.hot; }
  }
  switch (p) {
    case NIGHT_PHASE.cold: darker(-NIGHT.fades); if (ownDay(w)) hourOn(w, HOUR.clear, NIGHT.day); return false;
    case NIGHT_PHASE.made: darker(NIGHT.fades); if (t >= T(NIGHT.fades)) setUp(w); return false;
    case NIGHT_PHASE.lit:
      if (t > T(NIGHT.made)) darker(-NIGHT.fades);
      if (t > T(1) && !trouble && allSettled(w)) enter(w, NIGHT_PHASE.falls);
      return false;
    case NIGHT_PHASE.falls: darker(NIGHT.falls); if (t >= T(NIGHT.falls + NIGHT.black)) deepNight(w); return true;
    case NIGHT_PHASE.fight:
      if (!warned(w)) darker(-NIGHT.wakes); else if (t > T(NIGHT.rings)) darker(-NIGHT.stirs);
      snares(w);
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
/** Runes of element id that the last night by the fire has given seat i on top of their own. */
export const nightRunes = (w: World, i: number, id: number): number => w.night?.gift[i * N_EL + id - 1] ?? 0;
/** The share of their health that last night's meal adds to seat i. */
export function nightMeal(w: World, i: number): number { return w.night?.fed[i] ? NIGHT.meal : 0; }
/** Can the party go on to another land? Not while it gets dark for a camp, nor in the night. */
export const nightLets = (w: World): boolean => { const p = nightPhase(w); return p === NIGHT_PHASE.cold || p === NIGHT_PHASE.lit || p === NIGHT_PHASE.morning; };
/** The party goes on to another land: a camp that stands is packed up, into the pack that they take along, and one that nobody has slept at takes its dusk with it. Inside step(), and only where nightLets. */
export function nightLeave(w: World): void {
  if (!w.night || !nightLets(w)) return;
  w.night.state[NS.asks] = 0;
  if (nightPhase(w) === NIGHT_PHASE.lit) w.day!.pos[0] = w.night.since[DS.camp];
  packUp(w);
}
/** What of the camps outlives a land, as whole numbers up to 65535: the hour, then for each seat last night's meal and the runes of each element that attuning gave. */
export function nightCarry(w: World): number[] {
  const n = w.night;
  if (!n) return [];
  const out = [Math.round((Math.max(HOUR.dark, w.day!.pos[0]) - HOUR.dark) * HOUR_PARTS)];
  for (let i = 0; i < MAX_SEATS; i++) out.push(n.fed[i], ...n.gift.subarray(i * N_EL, (i + 1) * N_EL));
  return out;
}
/** Puts what nightCarry gave into a new land's world, and fills everybody up to what they can have with it. It can come from another player: anything that isn't such a list is left out. */
export function nightBring(w: World, from: unknown): void {
  const n = w.night;
  if (!n || !Array.isArray(from) || from.length !== 1 + MAX_SEATS * (1 + N_EL)) return;
  for (let k = 0; k < from.length; k++) if (!Number.isInteger(from[k]) || from[k] < 0 || from[k] > 65535) return; // (`every` would pass over holes)
  n.since[DS.own] = 1;
  w.day!.pos[0] = n.since[DS.came] = Math.min(HOUR.dusk, HOUR.dark + from[0] / HOUR_PARTS);
  for (let i = 0; i < MAX_SEATS; i++) {
    const at = 1 + i * (1 + N_EL);
    n.fed[i] = Math.min(FED.twice, from[at]);
    for (let e = 0; e < N_EL; e++) n.gift[i * N_EL + e] = Math.min(255, from[at + 1 + e]);
  }
  rested(w, 1);
}
/** Everybody is down on the road: the meal is over for all who fell. */
export function nightSpent(w: World): void { if (w.night) for (let i = 0; i < MAX_SEATS; i++) if (w.bodies.downed[i]) w.night.fed[i] = w.night.fed[i] >= FED.falls ? FED.once : 0; }
