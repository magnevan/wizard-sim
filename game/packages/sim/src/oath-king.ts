/**
 * The last fight of "The oath": King Sverre against the party and the knights they have won, in three rounds that each cost him a third
 * of his health. He can lose no more in one, and his wounds stay whatever happens.
 *
 * 1. His ring (doors.ts, oath-sword.ts). It walks straight for the way out of his hollow and turns slowly, so that the gaps between its
 *    doors come round. What is cast from outside hurts him a little if it finds a gap, more from inside, and wholly once the ring is
 *    broken: then he comes for the wizards himself, until new doors have come. At the way out Yrsa and the knights shove it back. Each
 *    shove costs one of them their breath, Yrsa last, and with nobody left he walks out and the round starts over.
 *    A ward on her takes a shove for them, out of its caster's Concentration, and Haste has her up again before he is back; he digs in
 *    against either, so that it can't go on for ever.
 * 2. His army (oath-march.ts). He stands on his barrow out of reach and throws gravestones, while two blocks of levy march. With both
 *    drums silent they stop dead, and he leaps down to shove them on himself, and is open for `comes.stays` s.
 * 3. His door (oath-door.ts). He hammers at Yrsa's line with it, his back to the hollow. Each of them takes so many blows (`holds`).
 *    With nobody left to hold him he walks down to the small barrows for a new army. Nobody comes out, and he is finished there.
 *
 * Walked away from, or with everybody down, a round starts over; the third goes on at the small barrows.
 * The place is an OathSite, so the fight stands wherever a story puts a hollow with one way out.
 * why: design/2026-12-29-doors-the-dead-carry, design/2026-12-29-the-army-marches, design/2026-12-29-nobody-comes-out
 */
import { doorsSaved, newOathLand } from './oath-land';
import { ARCH, ARCHETYPES } from './archetypes';
import { aurasOn, isHaste } from './auras';
import { BODY, T } from './config';
import { DOOR_IS, FORM, carriesDoor, clearForm, doorsLeft, loseDoor, doorsNow, doorsUp, dropForm, formNow, heaveOver, layForm, insideRing, moveForm, dragged, ringR, ringEdge } from './doors';
import { EL } from './elements';
import type { FolkLine } from './folk';
import { angleDiff, len } from './geom';
import { MOMENTS, moment, momentNow } from './moment';
import { newSlab, slabCovers, slabNow, slabOff, slabOn, tickSlab, type Slab } from './oath-door';
import { MARCH, allSilent, fellDrums, lurch, marchDone, marchForgets, marchOn, musters, newMarch, tickMarch, toShove, type March } from './oath-march';
import { MOVE, SWORD, kingDone, kingFaces, kingFights, kingNow, kingShifts, kingStops, kingWaits, newSword, wallBetween, type Sword } from './oath-sword';
import { chillSlowOf } from './hit';
import { getUp } from './rally';
import { allDown, forgetFalls, here } from './sink';
import { strike } from './enemies';
import { spawnAlly, spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { payWards, wardsOn, whoCanPay } from './wards';
import { EV, KIND, MAX_SEATS, TERRAIN, WARD, type World } from './world';

export const OATH = {
  /** Doors by how many wizards there are. */
  doors: [6, 7, 8, 9] as readonly number[],
  /** × his health (ARCHETYPES) for one to four wizards. */
  party: [1, 1.6, 1.95, 2.3] as readonly number[],
  /** How many of the levy fight on without their doors each time it falls open, by wizards: those whose doors burnt are among them. */
  loose: [1, 2, 2, 3] as readonly number[],
  /** u/s the ring walks, and s it takes to turn once round. */
  walks: 1.6, round: 26,
  /** The share of a spell that he takes in his ring: cast from inside it, and from outside through a gap. */
  takes: { inside: 0.65, gap: 0.15 },
  /** u it keeps from the hollow's wall. */
  clear: 2.2,
  /** u further out from the barrow's stones that it forms up, so that nobody is shut in between. */
  steps: 2,
  /** s it lies broken: as long as new doors take from the barrow; s of them that he reels before he comes; u from its middle that he keeps while it is held or goes out for good, so that his sword is clear of the doors; u from the hollow's wall that he comes meanwhile, and s before they close that he is back. */
  open: 8.2, reels: 1.4, packed: 0.3, home: { rim: 2, early: 0.5 },
  /** At the way out: s they brace, s they shove, u they shove it (and more for each knight beside Yrsa), and s it stands dazed. */
  shove: { winds: 1, takes: 1.6, far: 7, each: 1.6, daze: 0.8 },
  /** s that a shove leaves one of them on one knee, unless the ring is broken first; and s he walks, × faster, once nobody holds him, before the round starts over, the first `parts` s of which they get out of his way. */
  kneels: 75,
  /** Points of a blow that a shove is to the wards on Yrsa; and with Haste on her, s after she has knelt that she goes on to her last s of kneeling. */
  warded: 50, hasted: { after: 1.2, last: 2.4 },
  /** He digs in for each shove that a ward or Haste has won, until the ring opens or the round starts over: it throws him `each` u less far (`least` at the least), and is `dearer` points more to the wards. */
  digs: { each: 1, least: 1, dearer: 10 },
  /** The same against the stone door: points that one of its blows is to the wards on her, and more for each that they have taken; and with Haste on her, s until her line gets its breath back for one, and s more for each time it has. */
  helps: { warded: 15, dearer: 4, breath: 1.5, slower: 0.6 },
  through: { takes: 5, faster: 1.5, parts: 1.6 },
  /** s until he is out of the barrow with his doors round him, u/s that Yrsa and the knights run, and the most of them. */
  forms: 3, runs: 7, knights: 5,
  /** The share of his health a round takes. */
  share: 1 / 3,
  /** u outside the hollow and s that nobody is in it, and s that everybody is down, for the round to start over; s after it is won until the room does. `gate`: on a land, u inside its edge that he comes out for somebody: they can stand in the gateway with Yrsa and hear who is missing. `lane`: u from the middle of the way in to either file of them there. */
  gate: 7, lane: 2.4, leaves: 6, away: 6, down: 2.5, won: 9,
  /** Into his barrow: u/s he runs, s until he is seen on top of it, and s he stands there before the drums begin. */
  climbs: { runs: 8.5, within: 1.1, calls: 1.5 },
  /** Down to the levy: s his leap takes, u before the barrow that he lands, what that does to whoever is there, s he is down by wizards, u near him that he fights somebody rather than shove, u/s he goes to them, and s of his shove, of which it lands after `hits`. */
  comes: { leaps: 0.95, lands: 5.2, r: 2.6, hurts: 18, throws: 10, stays: [8.5, 7, 6.5, 6.5] as readonly number[], near: 5, goes: 4.2, shoves: 1.1, hits: 0.5 },
  /** s that a cast wall holds him where he runs, and s after setting out from which none does. */
  heaves: { takes: 1.2, last: 5 },
  /** u from him that still counts as being there in the third round, wherever he has got to. */
  about: 22,
  /** At Yrsa's line with the door: u/s there, u before her that he stands, u that the line gives way in all, and u/s from there down to the small barrows. */
  door: { goes: 5.5, before: 3.8, gives: 5, walks: 1.15 },
  /** The last levy, by wizards: at once, in all, and s between them. */
  levy: { most: [2, 3, 4, 5], all: [6, 9, 12, 14], every: [6.5, 5.5, 5, 4.5] },
} as const;
/** waits: nobody has come yet (for whichever round it is). won: the first round is, and he blows his horn. climbs: into the barrow and up on it.
 * down: among the levy. tears: the second is won, and he takes his door. door, goes, graves: the third. ended: he is dead. */
export const OATH_PHASE = { waits: 0, forms: 1, walks: 2, open: 3, won: 4, through: 5, climbs: 6, march: 7, down: 8, tears: 9, door: 10, goes: 11, graves: 12, ended: 13 } as const;
export interface OathSite { readonly mid: { x: number; y: number }; /** u from there to the wall. */ readonly r: number; readonly barrow: { x: number; y: number }; readonly out: { x: number; y: number }; /** Where he stands before the small barrows, facing them (east). */ readonly graves: { x: number; y: number } }

const LINES = 24;
/** `round`: 1 to 3. `stage`: how far a phase of several parts is. `shv`: ticks into shoving a block, `shvK` which, and `shvW` whose back his hand is on (body + 1). `held`: ticks that a wall has held him. `took`: per ally, blows of the door they have taken. `levyN`: how many of the last levy have come. `helped`: what wards and Haste on Yrsa have won in this round, and `breath` ticks until Haste gives her line a blow back. */
const S = { phase: 0, t: 1, wind: 5, shove: 6, daze: 7, king: 8, knights: 9, line: 10, lineAt: 11, party: 12, away: 13, down: 14, opened: 15, shoves: 16, fellMask: 17, fellN: 18, fellAt: 19, allies: 20, kneel: 26, spoke: 32, round: 33, stage: 34, shv: 35, shvK: 36, took: 37, levyT: 43, levyN: 44, leg: 45, helped: 46, breath: 47, shvW: 48, held: 49, said: 50, size: 50 + LINES } as const;
const A = { hp: 0, max: 1, fellX: 2, fellY: 3, fellA: 4, size: 5 } as const;
/** `state` and `at`: the slots above. `row`: the test room's own, for its bridge (oath.ts). */
export interface Oath extends Sword, March, Slab { state: Int32Array; at: Float64Array; row: Int32Array; /** What the land he is on remembers of him and his knights (oath-land.ts). */ land: Int32Array }
export const newOath = (): Oath => ({ state: new Int32Array(S.size), at: new Float64Array(A.size), row: new Int32Array(5), land: newOathLand(), ...newSword(), ...newMarch(), ...newSlab() });

export const OATH_SAYS = [
  '', "Don't go in. He's coming out.", 'His doors are wood. Burn them, or knock them flat!', 'Now! There he is!', 'Back, my king. Back inside.', 'Three hundred years. You took your time.',
  "We can't hold him!", 'You swore to me first.', 'We did. Then we got to know you.', 'Not in there with him! Get out!',
  'The drums! Stop the drums!', "They've stopped. Here he comes!", 'March, I said!', 'Behind him! He has no door on his back!', "I can't hold him!", 'Up! Your king is here!', 'Up!', 'Dismissed. Go home.', 'There go our knees. Has anyone a ward to put on me?',
] as const;
const SAYS = { out: 1, wood: 2, open: 3, back: 4, end: 5, through: 6, he: 7, she: 8, inside: 9, drums: 10, silent: 11, march: 12, behind: 13, breaks: 14, wakes: 15, up: 16, home: 17, ward: 18 } as const;
/** Which of them the king says. */
const HIS: readonly number[] = [SAYS.he, SAYS.march, SAYS.wakes, SAYS.up];
/** s into the last moment that she says it. */
const HOME = 4.2;
/** The horn: s into it that she answers him, if everything stands still for it; and if nothing does, s for each of the two lines. */
const HORN = { at: 3, spoken: 3 } as const;
const STANDS = 4;

const by = (list: readonly number[], w: World): number => list[Math.max(0, Math.min(3, w.oath!.state[S.party] - 1))];
const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
function say(w: World, line: number, again = false): void { const st = w.oath!.state; if (st[S.said + line] && !again) return; st[S.said + line] = 1; st[S.line] = line; st[S.lineAt] = w.clock[0]; }

export interface OathNow {
  round: number; stage: number; /** s into shoving a block of the levy on, or -1. */ shoving: number; /** How much of what holds him at the way out is gone, 0 to 1. */ spent: number;
  phase: number; t: number; king: number; yrsa: number; allies: readonly number[]; hp: number; doors: number;
  /** They brace, or shove: 0 to 1, 0 when they don't. */ winds: number; shoves: number; dazed: boolean; opened: number; shoved: number;
  /** Which of `allies` are out of breath, and s that each has been down on one knee for it (-1: on their feet, or on the way back). */ kneels: readonly boolean[]; knelt: readonly number[];
}
export function oathNow(w: World): OathNow | null {
  const q = w.oath;
  if (!q) return null;
  const st = q.state, at6 = Array.from({ length: 6 }, (_, k) => k).filter((k) => st[S.allies + k]), allies = at6.map((k) => st[S.allies + k] - 1);
  return { round: st[S.round], stage: st[S.stage], shoving: st[S.shv] ? (st[S.shv] - 1) / 60 : -1, spent: spent(w), phase: st[S.phase], t: st[S.t], king: st[S.king] - 1, yrsa: st[S.allies] - 1, allies, hp: q.at[A.max] ? q.at[A.hp] / q.at[A.max] : 1, doors: doorsUp(w, FORM.ring), winds: st[S.wind] / T(OATH.shove.winds), shoves: st[S.shove] / T(OATH.shove.takes), dazed: st[S.daze] > 0, opened: st[S.opened], shoved: st[S.shoves], kneels: at6.map((k) => st[S.kneel + k] > 0), knelt: at6.map((k) => (st[S.kneel + k] && st[S.kneel + k] <= T(OATH.kneels) && !(st[S.phase] === OATH_PHASE.through && st[S.t] < T(OATH.through.parts)) ? T(OATH.kneels) - st[S.kneel + k] : -60) / 60) };
}
/** The doors that came down as the ring last broke: its pose then, how many it had, which of them were wood still (as bits), and ticks since. */
export function fellNow(w: World): { x: number; y: number; a: number; n: number; mask: number; t: number } | null {
  const q = w.oath;
  if (!q?.state[S.fellN]) return null;
  return { x: q.at[A.fellX], y: q.at[A.fellY], a: q.at[A.fellA], n: q.state[S.fellN], mask: q.state[S.fellMask], t: w.clock[0] - q.state[S.fellAt] };
}
/** s since he raised his horn, or -1: while everything stands still for it, or in the midst of play where it can't (momentNow). */
export function hornNow(w: World): number {
  const st = w.oath?.state, on = moment(w);
  if (!st) return -1;
  return on?.name === 'horn' ? on.t : st[S.spoke] && st[S.t] < T(MOMENTS.horn.s) ? st[S.t] / 60 : -1;
}
/** What one of them says now. */
export function oathLine(w: World): FolkLine | undefined {
  const st = w.oath?.state;
  if (!st) return undefined;
  const on = moment(w);
  if (on?.name === 'horn') {
    const he = on.t < HORN.at, i = he ? st[S.king] - 1 : st[S.allies] - 1;
    return { key: he ? 'oath-horn' : 'oath-answer', who: he ? 'King Sverre' : 'Yrsa', text: OATH_SAYS[he ? SAYS.he : SAYS.she], body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
  }
  if (on?.name === 'dismissed' && on.t >= HOME) { const i = st[S.allies] - 1; return { key: 'oath-home', who: 'Yrsa', text: OATH_SAYS[SAYS.home], body: i, at: [w.bodies.x[i], w.bodies.y[i]] }; }
  if (!st[S.line] || w.clock[0] - st[S.lineAt] >= T(STANDS) || !st[S.allies]) return undefined;
  const he = HIS.includes(st[S.line]), i = (he ? st[S.king] : st[S.allies]) - 1;
  if (i < 0) return undefined;
  return { key: `oath-${st[S.line]}-${st[S.lineAt]}`, who: he ? 'King Sverre' : 'Yrsa', text: OATH_SAYS[st[S.line]], body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
}
export const oathOn = (w: World): boolean => { const p = w.oath?.state[S.phase]; return p !== undefined && p !== OATH_PHASE.waits && p !== OATH_PHASE.won && p !== OATH_PHASE.ended; };
/** He goes about on his own feet, with nothing before him. */
const kingOpen = (w: World): boolean => { const p = w.oath!.state[S.phase]; return p === OATH_PHASE.open || p === OATH_PHASE.down; };
const atDoor = (p: number): boolean => p === OATH_PHASE.door || p === OATH_PHASE.goes || p === OATH_PHASE.graves;
const REACHED: readonly number[] = [OATH_PHASE.walks, OATH_PHASE.open, OATH_PHASE.through, OATH_PHASE.down, OATH_PHASE.door, OATH_PHASE.goes, OATH_PHASE.graves];
/** Nothing hurts the king between his rounds, on his way out of the barrow or on top of it. */
export const kingShut = (w: World, i: number): boolean => isKing(w, i) && !REACHED.includes(w.oath!.state[S.phase]);
/** The share of what `src` does to him that body i takes, if it is the king: in his ring, or with whoever did it before his door. */
export function kingTakes(w: World, i: number, src: number): number {
  if (!isKing(w, i) || kingOpen(w)) return 1;
  if (atDoor(w.oath!.state[S.phase])) return src >= 0 && src !== i && slabCovers(w, w.bodies.x[src] - w.bodies.x[i], w.bodies.y[src] - w.bodies.y[i]) ? 0 : 1;
  return src >= 0 && src < MAX_SEATS && insideRing(w, src) ? OATH.takes.inside : OATH.takes.gap;
}
/** Does his door stop what reaches body i going (dirX, dirY) (Mode.blocks)? */
export const kingBlocks = (w: World, i: number, dirX: number, dirY: number): boolean => isKing(w, i) && atDoor(w.oath!.state[S.phase]) && slabCovers(w, -dirX, -dirY);
export const isKing = (w: World, i: number): boolean => !!w.oath && i >= MAX_SEATS && w.oath.state[S.king] === i + 1;
/** Body i's slot has somebody new in it. */
export function oathForgets(w: World, i: number): void { marchForgets(w, i); const st = w.oath?.state; if (!st) return; if (st[S.king] === i + 1) st[S.king] = 0; for (let k = 0; k < 6; k++) if (st[S.allies + k] === i + 1) st[S.allies + k] = 0; }

const ringN = (w: World): number => formNow(w, FORM.ring)?.n ?? by(OATH.doors, w);
/** u from the hollow's middle that the ring's own middle may be. */
const roams = (w: World, site: OathSite): number => site.r - ringEdge(ringN(w)) - OATH.clear;
const wayOut = (site: OathSite): readonly [number, number] => { const dx = site.out.x - site.mid.x, dy = site.out.y - site.mid.y, l = len(dx, dy); return [dx / l, dy / l]; };

// ---- the round ----

/** u from the barrow's stones to where he stands before its doorway, and u towards the hill from them that he stands on top. */
const DOORWAY = 1.9, TOP = 1.4;
/** u from the barrow that he stands to tear its door off: it leans on the stone beside the doorway. */
export const DOOR_AT = { x: 2.9, y: 2.1 } as const;
/** Is body i one of the levy in his hollow? On a land there are more of them about, at stops of their own. */
const ofHis = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.skeleton && !w.trip?.stop[i];
function to(w: World, phase: number): void { const st = w.oath!.state; st[S.phase] = phase; st[S.t] = st[S.stage] = 0; }
/** Nothing of `round` has begun: Yrsa at his door in the first (on a land in the gateway, looking out for whoever comes), else at the way out with `knights` of them. `fresh`: he has no more wounds than the rounds before it cost him. */
export function setOath(w: World, site: OathSite, knights: number, fresh: boolean, round = 1): void {
  const { state: st, at } = w.oath!, b = w.bodies, [dx, dy] = wayOut(site);
  for (const i of [st[S.king] - 1, ...Array.from({ length: 6 }, (_, k) => st[S.allies + k] - 1)]) if (i >= MAX_SEATS) b.kind[i] = KIND.none;
  const share = !fresh && at[A.max] ? at[A.hp] / at[A.max] : 1 - OATH.share * (round - 1);
  const told = st[S.said + SAYS.ward];
  st.fill(0); st[S.said + SAYS.ward] = told; clearForm(w, FORM.ring); marchDone(w); slabOff(w); st[S.round] = round;
  kingDone(w);
  let party = 0, seats = 0;
  for (let s = 0; s < MAX_SEATS; s++) { if (here(w, s)) party++; if (w.seats.active[s]) seats++; }
  st[S.party] = Math.max(1, party || seats); st[S.knights] = Math.min(OATH.knights, knights);
  at.fill(0); at[A.max] = ARCHETYPES[ARCH.king].hp * by(OATH.party, w); at[A.hp] = at[A.max] * share;
  for (let k = 0; k <= st[S.knights]; k++) {
    const atHome = !k && round === 1 && !w.trip, [x, y] = atHome ? [site.barrow.x, site.barrow.y + 2.6] : w.trip ? welcomes(w, site, k) : post(w, site, k), i = spawnAlly(w, k ? ARCH.oathKnight : ARCH.yrsa, x, y, { face: atHome ? 0.75 : w.trip ? atan2Turns(dy, dx) : atan2Turns(-dy, -dx) });
    st[S.allies + k] = i + 1;
  }
}
/** Where ally k (0: Yrsa) stands at the way out: she in the middle, the others to either side by turns, across the way. */
function post(w: World, site: OathSite, k: number): readonly [number, number] {
  const [dx, dy] = wayOut(site), off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.9, u = roams(w, site) + ringEdge(ringN(w)) + 1;
  return [site.mid.x + dx * u - dy * off, site.mid.y + dy * u + dx * off];
}
/** On a land, until he comes out: in two files that open inwards, so that each is seen, Yrsa first on the one side, all of them looking out for whoever comes, with a lane between them that wizards walk through. */
function welcomes(w: World, site: OathSite, k: number): readonly [number, number] {
  const [dx, dy] = wayOut(site), [x, y] = post(w, site, 0), row = Math.floor(k / 2), off = (k % 2 ? 1 : -1) * (OATH.lane + row * 1.5), u = row * 1.7;
  return [x - dx * u - dy * off, y - dy * u + dx * off];
}
/** On a land: is a wizard still outside the line while the fight is on? They let that one through (Mode.passes): six of them fill the whole gateway. */
export function letsBy(w: World, site: OathSite, i: number): boolean {
  const o = w.oath, st = o?.state;
  if (!w.trip || !st || i < MAX_SEATS || st[S.phase] === OATH_PHASE.waits) return false;
  let ours = false;
  for (let k = 0; k <= st[S.knights]; k++) ours ||= st[S.allies + k] === i + 1;
  if (!ours) return false;
  const b = w.bodies, [dx, dy] = wayOut(site), [px, py] = post(w, site, 0), line = (px - site.mid.x) * dx + (py - site.mid.y) * dy;
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s)) { const x = b.x[s] - site.mid.x, y = b.y[s] - site.mid.y; if (x * dx + y * dy > line - 1.2 && len(x, y) < site.r + OATH.leaves) return true; }
  return false;
}

/** Everybody has gone away: he and his army, Yrsa and her knights are taken up, and what he has left of his health is kept (oath-land.ts). */
export function oathSleeps(w: World): void {
  const st = w.oath!.state, b = w.bodies;
  for (const i of [st[S.king] - 1, ...Array.from({ length: 6 }, (_, k) => st[S.allies + k] - 1)]) if (i >= MAX_SEATS) b.kind[i] = KIND.none;
  clearForm(w, FORM.ring); marchDone(w); slabOff(w); kingDone(w);
  st[S.king] = 0; st.fill(0, S.allies, S.allies + 6); to(w, OATH_PHASE.waits);
}
function begins(w: World, site: OathSite): void {
  const { state: st } = w.oath!, n = by(OATH.doors, w), [dx, dy] = wayOut(site), u = site.r - ringEdge(n) - OATH.clear - OATH.steps;
  raise(w, 1); forgetFalls(w); // (nobody comes to him still lying on the bridge)
  if (st[S.round] > 1) {
    st[S.king] = spawnEnemy(w, ARCH.king, site.barrow.x, site.barrow.y + DOORWAY, { hp: w.oath!.at[A.max], face: 0.25 }) + 1;
    if (st[S.round] === 2) { to(w, OATH_PHASE.climbs); st[S.stage] = 1; musters(w, site, st[S.party]); } else to(w, OATH_PHASE.tears);
    return;
  }
  to(w, OATH_PHASE.forms);
  layForm(w, FORM.ring, n, site.mid.x - dx * u, site.mid.y - dy * u, atan2Turns(dy, dx), site.barrow, T(OATH.forms));
  gaps(w, n);
  st[S.king] = spawnEnemy(w, ARCH.king, site.barrow.x, site.barrow.y, { hp: w.oath!.at[A.max], face: atan2Turns(dy, dx) }) + 1;
  kingWaits(w, atan2Turns(dy, dx));
  say(w, SAYS.out);
}

/** Half its doors are gone. (Of a ring that never had all of them, two more at the least.) */
const broken = (w: World): boolean => { const { n } = formNow(w, FORM.ring)!; return doorsLeft(w, FORM.ring) <= Math.min(n - Math.ceil(n / 2), n - doorsSaved(w) - 2); };
/** The doors that never got to his hill leave gaps in it, well apart. */
function gaps(w: World, n: number): void { for (let k = 0; k < doorsSaved(w); k++) loseDoor(w, FORM.ring, (1 + k * Math.floor(n / 2)) % n); }
function fallsOpen(w: World, site: OathSite): void {
  const { state: st, at } = w.oath!, f = formNow(w, FORM.ring)!;
  let mask = 0;
  doorsNow(w).filter((d) => d.form === FORM.ring).forEach((d) => { if (d.is !== DOOR_IS.ash) mask |= 1 << (d.k - 5); });
  st[S.fellMask] = mask; st[S.fellN] = f.n; st[S.fellAt] = w.clock[0]; at[A.fellX] = f.x; at[A.fellY] = f.y; at[A.fellA] = f.a;
  let loose = 0; // (those whose doors burnt)
  for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (ofHis(w, i) && carriesDoor(w, i) < 0) loose++;
  dropForm(w, FORM.ring, Math.max(0, by(OATH.loose, w) - loose));
  layForm(w, FORM.ring, f.n, f.x, f.y, f.a, site.barrow, T(OATH.open));
  gaps(w, f.n);
  kingStops(w, st[S.king] - 1, 0.5);
  st[S.wind] = st[S.shove] = st[S.daze] = 0; st[S.helped] = 0; st[S.opened]++; st.fill(0, S.kneel, S.kneel + 6);
  to(w, OATH_PHASE.open); say(w, SAYS.open);
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: f.x, y: f.y, ev: EV.ringOpens });
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: f.x, y: f.y, amount: 2.6, look: EL.earth });
}

/** Knights who can shove, beside Yrsa. */
function stand(w: World): number { const st = w.oath!.state; let n = 0; for (let k = 1; k <= st[S.knights]; k++) if (!st[S.kneel + k]) n++; return n; }
/** Who of them kneels next: the outermost knight, and Yrsa last; -1 if nobody stands. */
function tires(w: World): number { const st = w.oath!.state; for (let k = st[S.knights]; k >= 0; k--) if (!st[S.kneel + k]) return k; return -1; }
/** The wards on Yrsa take a shove, or a blow of the door, so that nobody loses their breath for it: those of their casters who can pay it whole between them do. False if none can. */
function wardTakes(w: World, points: number, dearer: number): boolean {
  const i = w.oath!.state[S.allies] - 1, held = points + dearer * w.oath!.state[S.helped];
  const by = i < 0 ? [] : whoCanPay(w, wardsOn(w, i, WARD.ward).map((k) => w.seats.wardBy[k]), held);
  if (!by.length) return false;
  payWards(w, [{ on: i, a: { points: 0, by }, held, got: 0 }], w.oath!.state[S.king] - 1); w.oath!.state[S.helped]++;
  w.bodies.lastHit[i] = w.clock[0]; // (it flashes, as at a blow)
  return true;
}
/** Haste on Yrsa cuts her kneeling short; in the third round it gives her line its breath back, a blow at a time. */
function hastens(w: World): void {
  const st = w.oath!.state, i = st[S.allies] - 1, { after, last } = OATH.hasted;
  if (st[S.round] === 3) {
    if (i < 0 || st[S.phase] !== OATH_PHASE.door || !aurasOn(w, i).some((k) => isHaste(w, k))) { st[S.breath] = 0; return; }
    const k = tires(w), { breath, slower } = OATH.helps;
    if (k >= 0 && st[S.took + k] > 0 && ++st[S.breath] > T(breath + slower * st[S.helped])) { st[S.took + k]--; st[S.helped]++; st[S.breath] = 0; }
    return;
  }
  if (i >= 0 && st[S.kneel] > T(last) && st[S.kneel] <= T(OATH.kneels - after) && aurasOn(w, i).some((k) => isHaste(w, k))) { st[S.kneel] = T(last); st[S.helped]++; }
}
function walks(w: World, site: OathSite): void {
  const { state: st } = w.oath!, f = formNow(w, FORM.ring)!, [dx, dy] = wayOut(site), far = roams(w, site), o = OATH.shove;
  if (st[S.shove]) {
    // thrown back, slower towards the end; never into the rock
    const all = T(o.takes), left = all - st[S.shove] + 1, throws = Math.max(OATH.digs.least, o.far + o.each * stand(w) - OATH.digs.each * st[S.helped]), u = (throws * 2 * left) / (all * (all + 1));
    moveForm(w, FORM.ring, ...within(site, far, f.x - dx * u, f.y - dy * u), f.a, true);
    if (++st[S.shove] > all) { st[S.shove] = 0; st[S.daze] = T(o.daze); const k = wardTakes(w, OATH.warded, OATH.digs.dearer) ? -1 : tires(w); if (k >= 0) st[S.kneel + k] = T(OATH.kneels) + 1; } // (+ 1: until they are back in their place)
    return;
  }
  if (st[S.daze]) { st[S.daze]--; return; }
  if (!st[S.said + SAYS.ward] && w.clock[0] - st[S.lineAt] >= T(STANDS) && Array.from(st.subarray(S.kneel, S.kneel + 6)).some((v) => v > 0)) say(w, SAYS.ward);
  if (st[S.wind]) {
    if (++st[S.wind] > T(o.winds)) { st[S.wind] = 0; st[S.shove] = 1; st[S.shoves]++; say(w, SAYS.back); w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: f.x + dx * ringEdge(f.n), y: f.y + dy * ringEdge(f.n), ev: EV.shoved }); }
    return;
  }
  const gx = site.mid.x + dx * far - f.x, gy = site.mid.y + dy * far - f.y, d = len(gx, gy), drag = dragged(w, FORM.ring);
  if (d < 0.1) { if (tires(w) >= 0) st[S.wind] = 1; else { to(w, OATH_PHASE.through); say(w, SAYS.through); } return; }
  const u = Math.min(d, ((OATH.walks * BODY.pace) / 60) * drag), a = f.a + drag / T(OATH.round);
  moveForm(w, FORM.ring, f.x + (gx / d) * u, f.y + (gy / d) * u, a - Math.floor(a));
}
function within(site: OathSite, far: number, x: number, y: number): readonly [number, number] {
  const dx = x - site.mid.x, dy = y - site.mid.y, d = len(dx, dy);
  return d <= far ? [x, y] : [site.mid.x + (dx / d) * far, site.mid.y + (dy / d) * far];
}

/** Nobody holds him: out he walks, straight. True once he has got away. */
function walksOut(w: World, site: OathSite): boolean {
  const f = formNow(w, FORM.ring)!, [dx, dy] = wayOut(site), u = ((OATH.walks * BODY.pace) / 60) * OATH.through.faster * dragged(w, FORM.ring);
  moveForm(w, FORM.ring, f.x + dx * u, f.y + dy * u, f.a);
  return w.oath!.state[S.t] > T(OATH.through.takes);
}

// ---- the third round: her line ----

/**
 * Blows of the stone door that ally k (0: Yrsa) takes before they are down on one knee. All that holds the king at the way out is here
 * and in who is there to take them: about ten seconds of Yrsa alone. A ward on her takes blows for all of them, and Haste gives them back (`helps`).
 */
export const holds = (_w: World, k: number): number => (k ? 4 : 6);
/** How much of all they can take is gone, 0 to 1. */
function spent(w: World): number { const st = w.oath!.state; let all = 0, took = 0; for (let k = 0; k <= st[S.knights]; k++) { all += holds(w, k); took += Math.min(holds(w, k), st[S.took + k]); } return all ? took / all : 0; }
/** The middle of her line: it gives way as they tire. */
function lineAt(w: World, site: OathSite): readonly [number, number] { const [dx, dy] = wayOut(site), [x, y] = post(w, site, 0), u = OATH.door.gives * spent(w); return [x + dx * u, y + dy * u]; }
/** A blow falls on them: whoever stands furthest out takes it, and Yrsa when nobody else is left. True once nobody is. */
function takesBlow(w: World): boolean {
  const st = w.oath!.state, k = tires(w);
  if (k < 0) return true;
  if (wardTakes(w, OATH.helps.warded, OATH.helps.dearer)) return false;
  if (++st[S.took + k] >= holds(w, k)) st[S.kneel + k] = T(OATH.kneels);
  return tires(w) < 0;
}
/** The way between the walls at the hollow's mouth: u from its middle to either wall, and u beyond the way out that they end. */
const LANE = { half: 5.2, ends: 5 } as const;
/** Where Yrsa (`k` 0) and her knights stand once he is dead, u: beyond him as he lies, looking down at him, or west of him with the rock or the dry stone walls at his back. */
function byHim(w: World, site: OathSite, k: number): readonly [number, number] {
  const b = w.bodies, king = w.oath!.state[S.king] - 1, rock = len(b.x[king] - site.barrow.x, b.y[king] - site.barrow.y) < 8 || b.y[king] > site.out.y + LANE.ends;
  const side = k % 2 ? 1 : -1, row = Math.ceil(k / 2);
  if (rock) return [b.x[king] - 4 - 2.6 * Math.max(0, row - 1), b.y[king] - (k ? side * (row > 1 ? 1.7 : 2.9) : 0)];
  const a = 0.75 + side * 0.1 * row, r = k ? 5 : 4;
  return [b.x[king] + cosTurns(a) * r, b.y[king] + sinTurns(a) * r];
}
/** They all stand there. */
function gathered(w: World, site: OathSite): boolean {
  const st = w.oath!.state, b = w.bodies;
  for (let k = 0; k <= st[S.knights]; k++) { const i = st[S.allies + k] - 1; if (i < 0) continue; const [x, y] = byHim(w, site, k); if (len(b.x[i] - x, b.y[i] - y) > 0.6) return false; }
  return true;
}
/** The way there for body i: round him, never through him. */
function overHim(w: World, site: OathSite, k: number, i: number): readonly [number, number] {
  const b = w.bodies, king = w.oath!.state[S.king] - 1, to = byHim(w, site, k), dx = b.x[i] - b.x[king], dy = b.y[i] - b.y[king];
  // (from between the dry stone walls to the small barrows: out past the end of them first)
  if (b.y[king] > site.out.y + LANE.ends && to[0] > site.out.x + LANE.half && b.x[i] < site.out.x + LANE.half + 1 && b.y[i] < site.out.y + LANE.ends) return b.x[i] > site.out.x + LANE.half - 1.2 ? [site.out.x + LANE.half - 1.6, b.y[i]] : [Math.min(b.x[i], site.out.x + LANE.half - 1.6), site.out.y + LANE.ends + 0.8];
  if (b.y[king] > site.out.y + LANE.ends || to[1] > b.y[king] - 1 || dy < -2.6 || len(to[0] - b.x[i], to[1] - b.y[i]) < 2) return to;
  const side = (k ? k % 2 : dx >= 0) ? 1 : -1, wide = 3.4 + (k ? 1.4 : 0);
  return [b.x[king] + side * wide, dx * side < wide - 0.8 ? b.y[i] : b.y[king] - 3.4];
}
/** u from Yrsa to the knight on either side of her in that line, so that her shield has room between their blades, and from them to the next. */
const LINE = { first: 2.6, next: 1.7 } as const;
/** In the third round ally k stands in her line, kneels where they were beaten aside, and comes to where he fell. */
function lineUp(w: World, site: OathSite, k: number, i: number): void {
  const st = w.oath!.state, b = w.bodies, king = st[S.king] - 1, [dx, dy] = wayOut(site), side = k % 2 ? 1 : -1, ended = st[S.phase] === OATH_PHASE.ended;
  if (st[S.kneel + k] && !ended) {
    // (off to the side, so that he has his way)
    if (st[S.kneel + k] > T(OATH.kneels - 10)) st[S.kneel + k]--;
    const off = -(b.x[i] - site.out.x) * dy + (b.y[i] - site.out.y) * dx, room = 4.2 + (k > 2 ? 1.4 : 0);
    if (off * side < room) { b.x[i] -= dy * side * (1.6 / 60); b.y[i] += dx * side * (1.6 / 60); }
    return;
  }
  st[S.kneel + k] = 0;
  let x: number, y: number;
  // (the outer ones let those beside her go first, all of them round him by the same way)
  if (ended && king >= 0) [x, y] = k > 2 && st[S.t] < T(1.5) && !st[S.stage] ? [b.x[i], b.y[i]] : overHim(w, site, k, i);
  else { const [lx, ly] = lineAt(w, site), off = k ? side * (LINE.first + LINE.next * (Math.ceil(k / 2) - 1)) : 0; x = lx - dy * off - dx * Math.abs(off) * 0.12; y = ly + dx * off - dy * Math.abs(off) * 0.12; }
  const ex = x - b.x[i], ey = y - b.y[i], d = len(ex, ey), u = Math.min(d, (OATH.runs * BODY.pace) / 60);
  if (d > 1e-6) { b.x[i] += (ex / d) * u; b.y[i] += (ey / d) * u; }
  b.face[i] = d > 1.5 ? atan2Turns(ey, ex) : king >= 0 ? atan2Turns(b.y[king] - b.y[i], b.x[king] - b.x[i]) : atan2Turns(-dy, -dx);
}

/** Yrsa and the knights go where they are wanted. */
function tickAllies(w: World, site: OathSite): void {
  const st = w.oath!.state, b = w.bodies, [dx, dy] = wayOut(site), f = formNow(w, FORM.ring), phase = st[S.phase];
  for (let k = 0; k <= st[S.knights]; k++) {
    const i = st[S.allies + k] - 1;
    if (i < 0) continue;
    b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = 0;
    if ((!k || w.trip) && phase === OATH_PHASE.waits) continue;
    if (st[S.round] === 3 && phase !== OATH_PHASE.waits) { lineUp(w, site, k, i); continue; }
    let [x, y] = post(w, site, k), pace: number = OATH.runs;
    const down = st[S.kneel + k] > 0 && st[S.kneel + k] <= T(OATH.kneels);
    if (down && !st[S.wind] && !st[S.shove]) st[S.kneel + k]--; // (nobody gets up in the midst of a shove)
    if (down && phase !== OATH_PHASE.through) { b.face[i] = atan2Turns(-dy, -dx); continue; }
    if (f && phase === OATH_PHASE.through) {
      // they give way to either side of it
      const side = k % 2 ? 1 : -1, off = -(b.x[i] - f.x) * dy + (b.y[i] - f.y) * dx, room = ringEdge(f.n) + 0.6;
      if (Math.abs(off) >= room) continue;
      x = b.x[i] - dy * side * (room - off * side); y = b.y[i] + dx * side * (room - off * side); pace = 3.5;
    } else if (f && phase === OATH_PHASE.walks && !st[S.kneel + k]) {
      // as it comes up to them they set themselves against it, and in the shove they go with it
      const u = (x - f.x) * dx + (y - f.y) * dy - ringEdge(f.n) - b.r[i];
      if (st[S.wind] || st[S.shove]) { x -= dx * u; y -= dy * u; pace = st[S.shove] ? 60 : 3; } else pace = 3.5;
    }
    const ex = x - b.x[i], ey = y - b.y[i], d = len(ex, ey), u = Math.min(d, (pace * BODY.pace) / 60), runs = d > 2.5 && !st[S.shove];
    if (d > 1e-6) { b.x[i] += (ex / d) * u; b.y[i] += (ey / d) * u; }
    if (st[S.kneel + k] > T(OATH.kneels) && d < 0.3) st[S.kneel + k]--;
    b.face[i] = runs ? atan2Turns(ey, ex) : atan2Turns(-dy, -dx);
  }
}

/** Once a tick. `knights`: how many come if it starts over. True on the tick the room should begin again. */
export function tickOath(w: World, site: OathSite): boolean {
  const { state: st, at } = w.oath!, b = w.bodies;
  st[S.t]++;
  hastens(w); tickAllies(w, site);
  let inside = false, up = false, played = false;
  const him = st[S.round] === 3 ? st[S.king] - 1 : -1, about = (s: number): boolean => him >= 0 && len(b.x[s] - b.x[him], b.y[s] - b.y[him]) < OATH.about;
  for (let s = 0; s < MAX_SEATS; s++) played ||= here(w, s);
  // (whoever has left doesn't count, unless nobody is at the keys at all)
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (!played || here(w, s))) { up = true; if (len(b.x[s] - site.mid.x, b.y[s] - site.mid.y) < site.r + (st[S.phase] === OATH_PHASE.waits ? (w.trip ? -OATH.gate : -1) : OATH.leaves) || about(s)) inside = true; }
  if (st[S.phase] === OATH_PHASE.waits) { if (inside) begins(w, site); return false; }
  if (st[S.phase] === OATH_PHASE.won) {
    if (st[S.spoke] && st[S.t] === T(HORN.spoken)) say(w, SAYS.she);
    if (st[S.t] > (st[S.spoke] ? T(HORN.spoken * 2) : 30)) { st[S.round] = 2; st[S.spoke] = 0; to(w, OATH_PHASE.climbs); musters(w, site, st[S.party]); }
    return false;
  }
  if (st[S.phase] === OATH_PHASE.ended) return ends(w, site);
  st[S.away] = inside || !up ? 0 : st[S.away] + 1; st[S.down] = allDown(w) || !up ? st[S.down] + 1 : 0;
  if (st[S.down] > T(OATH.down) || st[S.away] > T(OATH.away)) {
    if (st[S.away]) fetch(w);
    raise(w, 1); forgetFalls(w);
    if (st[S.round] === 3) givesUp(w, site); else setOath(w, site, st[S.knights], false, st[S.round]);
    return false;
  }
  let king = st[S.king] - 1;
  if (king < 0) { king = spawnEnemy(w, ARCH.king, site.barrow.x, site.barrow.y, { hp: at[A.max] }); st[S.king] = king + 1; if (king < 0) return false; }
  const floor = Math.max(1, at[A.max] * (1 - OATH.share * st[S.round]));
  if (!kingShut(w, king)) at[A.hp] = Math.max(floor, Math.min(at[A.hp], b.hp[king]));
  if (!kingShut(w, king) && at[A.hp] <= floor + 1e-6) { if (st[S.round] === 1) won(w, king); else if (st[S.round] === 2) beaten(w, king); else dies(w, king); return false; }
  if (st[S.round] > 1) { if (st[S.round] === 2) second(w, site, king); else third(w, site, king); b.vx[king] = b.vy[king] = b.kx[king] = b.ky[king] = 0; b.maxHp[king] = at[A.max]; b.hp[king] = at[A.hp]; return false; }
  if (st[S.phase] === OATH_PHASE.forms) { if (st[S.t] > T(OATH.forms)) { to(w, OATH_PHASE.walks); say(w, SAYS.wood); } }
  else if (st[S.phase] === OATH_PHASE.open) {
    if (st[S.t] > T(OATH.open)) to(w, OATH_PHASE.walks);
  } else if (st[S.phase] === OATH_PHASE.through) {
    if (broken(w)) fallsOpen(w, site);
    else if (walksOut(w, site)) { raise(w, 1); forgetFalls(w); setOath(w, site, st[S.knights], false); return false; }
  } else {
    if (broken(w)) fallsOpen(w, site); else walks(w, site);
  }
  b.vx[king] = b.vy[king] = b.kx[king] = b.ky[king] = 0; b.maxHp[king] = at[A.max]; b.hp[king] = at[A.hp];
  if (!kingOpen(w)) b.burn[king] = b.frozen[king] = b.stun[king] = b.down[king] = 0;
  const f = formNow(w, FORM.ring)!, phase = st[S.phase];
  if (phase === OATH_PHASE.forms) {
    // out of the barrow with his doors, into the middle of them
    const k = Math.min(1, st[S.t] / T(OATH.forms)), [dx, dy] = wayOut(site);
    b.x[king] = site.barrow.x + (f.x - site.barrow.x) * k; b.y[king] = site.barrow.y + (f.y - site.barrow.y) * k; b.face[king] = atan2Turns(dy, dx);
    return false;
  }
  // (out of his ring he goes to the hollow's very rim, and is back in good time for the new doors to close round him)
  const loose = phase === OATH_PHASE.open, far = roams(w, site), home = far + ringR(f.n) - SWORD.clear, back = (T(OATH.open) - st[S.t]) / 60 - OATH.home.early;
  kingFights(w, king, { loose, rests: st[S.shove] > 0 || st[S.daze] > 0 || (loose && st[S.t] < T(OATH.reels)), near: phase === OATH_PHASE.through || st[S.wind] > 0 ? OATH.packed : Infinity, calls: phase === OATH_PHASE.walks, mx: site.mid.x, my: site.mid.y, far: Math.max(home, Math.min(site.r - OATH.home.rim, home + SWORD.comes * BODY.pace * back)) });
  if (loose) {
    // (the new doors make for wherever he has got to)
    const [x, y] = within(site, far, b.x[king], b.y[king]);
    moveForm(w, FORM.ring, x, y, f.a, true); kingShifts(w, x - f.x, y - f.y);
  } else for (let s = 0; s < MAX_SEATS; s++) if (insideRing(w, s)) say(w, SAYS.inside);
  return false;
}
// ---- the second round ----

const door = (site: OathSite): readonly [number, number] => [site.barrow.x, site.barrow.y + DOORWAY];
/** He runs for (x, y), and heaves over a cast wall in his way. True once he is there. */
function runs(w: World, king: number, x: number, y: number, pace: number): boolean {
  const b = w.bodies, dx = x - b.x[king], dy = y - b.y[king], d = len(dx, dy), u = Math.min(d, (pace * BODY.pace) / 60);
  if (d < 0.05) return true;
  const st = w.oath!.state, ahead = Math.min(d, b.r[king] + 0.7), wall = wallBetween(w, b.x[king], b.y[king], b.x[king] + (dx / d) * ahead, b.y[king] + (dy / d) * ahead);
  if (wall >= 0) {
    b.face[king] = atan2Turns(dy, dx);
    if (++st[S.held] >= T(OATH.heaves.takes) || st[S.t] > T(OATH.heaves.last)) { heaveOver(w, wall); st[S.held] = 0; }
    return false;
  }
  st[S.held] = 0;
  b.x[king] += (dx / d) * u; b.y[king] += (dy / d) * u; b.face[king] = atan2Turns(dy, dx);
  return d - u < 0.05;
}
const nextStage = (w: World): void => { w.oath!.state[S.stage]++; w.oath!.state[S.t] = 0; };
/** Where he comes down from the top. */
const lands = (site: OathSite): readonly [number, number] => [site.barrow.x, site.barrow.y + OATH.comes.lands];

function second(w: World, site: OathSite, king: number): void {
  const st = w.oath!.state, b = w.bodies, c = OATH.climbs, party = st[S.party], phase = st[S.phase];
  if (phase !== OATH_PHASE.down) b.burn[king] = b.frozen[king] = b.stun[king] = b.down[king] = 0;
  if (phase === OATH_PHASE.climbs) {
    // into the barrow, up on top of it, and the horn
    if (!st[S.stage]) { if (runs(w, king, ...door(site), c.runs)) nextStage(w); }
    else {
      b.x[king] = site.barrow.x; b.y[king] = site.barrow.y - TOP; b.face[king] = 0.25;
      if (st[S.stage] === 1) { if (st[S.t] > T(c.within)) { nextStage(w); w.events.push({ tick: w.clock[0], kind: 'note', who: king, x: b.x[king], y: b.y[king], ev: EV.kingCalls }); } }
      else if (st[S.t] > T(c.calls)) { to(w, OATH_PHASE.march); marchOn(w, true); }
    }
  } else if (phase === OATH_PHASE.march) {
    if (st[S.t] === T(3)) say(w, SAYS.drums);
    let near = -1;
    for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (near < 0 || Math.abs(b.x[s] - b.x[king]) < Math.abs(b.x[near] - b.x[king]))) near = s;
    if (near >= 0) b.face[king] = atan2Turns(b.y[near] - b.y[king], b.x[near] - b.x[king]);
    if (allSilent(w) && st[S.t] > T(1)) { fellDrums(w); marchOn(w, false); to(w, OATH_PHASE.down); st[S.opened]++; say(w, SAYS.silent); }
  } else comesDown(w, site, king);
  tickMarch(w, site, party, st[S.phase] === OATH_PHASE.march ? king : -1);
}
const holdsStill = (w: World, i: number): boolean => w.bodies.frozen[i] > 0 || w.bodies.stun[i] > 0 || w.bodies.down[i] > 0;
/** Among the levy that have stopped: he fights whoever is near him, shoves the blocks on while nobody is, and goes back up. */
function comesDown(w: World, site: OathSite, king: number): void {
  const st = w.oath!.state, b = w.bodies, o = OATH.comes, [lx, ly] = lands(site), t = st[S.t];
  if (st[S.stage] === 0) {
    const k = Math.min(1, t / T(o.leaps));
    b.x[king] = lx; b.y[king] = site.barrow.y - TOP + (ly - site.barrow.y + TOP) * k; b.face[king] = 0.25;
    if (k < 1) return;
    for (let s = 0; s < MAX_SEATS; s++) {
      const dx = b.x[s] - lx, dy = b.y[s] - ly, d = len(dx, dy);
      if (stands(w, s) && d < o.r + b.r[s]) strike(w, king, s, o.hurts, o.throws, d > 1e-6 ? dx / d : 0, d > 1e-6 ? dy / d : 1);
    }
    w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: lx, y: ly, amount: o.r, look: EL.earth, ev: EV.kingLands });
    kingDone(w); nextStage(w);
    return;
  }
  if (st[S.stage] === 1) {
    const move = kingNow(w)!.move;
    let near = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s)) near = Math.min(near, len(b.x[s] - b.x[king], b.y[s] - b.y[king]) - b.r[s]);
    if (t > T(by(o.stays, w)) && move === MOVE.none && !st[S.shv]) { nextStage(w); return; }
    if (holdsStill(w, king)) { st[S.shv] = 0; kingStops(w, king, 0.2); return; }
    if (st[S.shv]) {
      if (++st[S.shv] === T(o.hits)) { lurch(w, st[S.shvK], st[S.shvW] - 1); say(w, SAYS.march); w.events.push({ tick: w.clock[0], kind: 'note', who: king, x: b.x[king], y: b.y[king], ev: EV.ranksShoved }); }
      if (st[S.shv] > T(o.shoves)) st[S.shv] = 0;
      return;
    }
    const to_ = near > o.near && move === MOVE.none ? toShove(w, b.x[king], b.y[king]) : null;
    if (to_) { if (runs(w, king, to_.x, to_.y, o.goes * (1 - chillSlowOf(b.chill[king])))) { st[S.shv] = 1; st[S.shvK] = to_.k; st[S.shvW] = to_.who + 1; b.face[king] = 0.25; } kingFaces(w, b.face[king]); return; }
    kingFights(w, king, { loose: true, rests: false, near: Infinity, calls: false, mx: site.mid.x, my: site.mid.y, far: site.r - OATH.home.rim });
    return;
  }
  // back through his door, and new drummers with full ranks
  if (holdsStill(w, king)) return;
  if (runs(w, king, ...door(site), OATH.climbs.runs)) { kingDone(w); to(w, OATH_PHASE.climbs); st[S.stage] = 1; musters(w, site, st[S.party]); }
}
/** Two thirds of him gone: the levy fall where they stand, and he makes for his barrow. */
function beaten(w: World, king: number): void {
  const st = w.oath!.state;
  w.bodies.hp[king] = w.oath!.at[A.hp]; st[S.shv] = st[S.line] = 0;
  kingDone(w); marchDone(w, true); raise(w, 1); forgetFalls(w);
  st[S.round] = 3; st[S.helped] = 0; to(w, OATH_PHASE.tears);
}

// ---- the third round ----

function third(w: World, site: OathSite, king: number): void {
  const st = w.oath!.state, b = w.bodies, phase = st[S.phase], o = OATH.door, party = by(OATH.party, w);
  if (phase === OATH_PHASE.tears) {
    b.burn[king] = b.frozen[king] = b.stun[king] = b.down[king] = 0;
    if (!st[S.stage]) { if (runs(w, king, site.barrow.x + DOOR_AT.x, site.barrow.y + DOOR_AT.y, OATH.climbs.runs)) { nextStage(w); b.face[king] = 0.25; if (!momentNow(w, 'tears', king)) nextStage(w); } }
    else if (st[S.stage] === 1 || st[S.t] > T(MOMENTS.tears.s)) { to(w, OATH_PHASE.door); slabOn(w, king); st[S.levyT] = T(3); say(w, SAYS.behind); }
    return;
  }
  const [dx, dy] = wayOut(site);
  if (phase === OATH_PHASE.door) {
    const [x, y] = lineAt(w, site);
    levy(w, king);
    if (tickSlab(w, king, { x: x - dx * o.before, y: y - dy * o.before, face: atan2Turns(dy, dx), pace: o.goes, hammers: true, party })) {
      w.events.push({ tick: w.clock[0], kind: 'note', who: king, x: x - dx * 0.8, y: y - dy * 0.8, ev: EV.doorHammers });
      if (takesBlow(w)) { to(w, OATH_PHASE.goes); st[S.leg] = 0; say(w, SAYS.breaks); w.events.push({ tick: w.clock[0], kind: 'note', who: king, x, y, ev: EV.lineBreaks }); }
    }
    return;
  }
  // out between the walls, and along the bank
  const legs = [[site.out.x + 1.2, site.out.y + 7.4], [(site.out.x + site.graves.x) / 2 + 1, site.graves.y - 0.4], [site.graves.x, site.graves.y]] as const, last = phase === OATH_PHASE.graves, [x, y] = legs[last ? 2 : st[S.leg]];
  const near = len(b.x[king] - x, b.y[king] - y) < 0.4;
  if (!last && near) { if (++st[S.leg] > 2) to(w, OATH_PHASE.graves); return; }
  if (tickSlab(w, king, { x, y, face: last ? 0 : atan2Turns(y - b.y[king], x - b.x[king]), pace: last ? 2.5 : o.walks, hammers: last, party })) {
    say(w, st[S.said + SAYS.wakes] ? SAYS.up : SAYS.wakes, slabNow(w)!.blows % 3 === 0);
    w.events.push({ tick: w.clock[0], kind: 'note', who: king, x: x + 2.6, y, ev: EV.doorHammers });
  }
}
/** Everybody is down, or has walked off: nothing holds him, and nobody is alone with him when they come round. */
function givesUp(w: World, site: OathSite): void {
  const st = w.oath!.state, b = w.bodies, king = st[S.king] - 1;
  st[S.away] = st[S.down] = 0; forgetFalls(w);
  const [dx, dy] = wayOut(site), back = king >= 0 && len(b.x[king] - site.mid.x, b.y[king] - site.mid.y) < site.r;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && king >= 0 && len(b.x[s] - b.x[king], b.y[s] - b.y[king]) < 9) { const u = back ? 0 : site.r - 5; b.x[s] = site.mid.x + dx * u + (s - 1.5) * 1.4; b.y[s] = site.mid.y + dy * u; }
  if (st[S.phase] === OATH_PHASE.door) { for (let k = 0; k <= st[S.knights]; k++) if (!st[S.kneel + k]) { st[S.took + k] = holds(w, k); st[S.kneel + k] = T(OATH.kneels); } to(w, OATH_PHASE.goes); st[S.leg] = 0; }
}
/** The last of the levy climb out behind him, a few at a time, as long as there are any. */
function levy(w: World, king: number): void {
  const st = w.oath!.state, b = w.bodies, o = OATH.levy;
  if (st[S.levyN] >= by(o.all, w) || --st[S.levyT] > 0) return;
  let n = 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (ofHis(w, i) && b.hp[i] > 0) n++;
  st[S.levyT] = T(by(o.every, w));
  for (let k = 0; k < 2 && n < by(o.most, w) && st[S.levyN] < by(o.all, w); k++, n++) {
    const a = b.face[king] + 0.5 + (k ? 0.13 : -0.13) + 0.03 * (st[S.levyN] % 3), i = spawnEnemy(w, ARCH.skeleton, b.x[king] + cosTurns(a) * 5.5, b.y[king] + sinTurns(a) * 5.5, { face: a - Math.floor(a) });
    if (i < 0) return;
    b.down[i] = T(MARCH.rises); st[S.levyN]++;
  }
}
/** He falls, and the levy with him. */
function dies(w: World, king: number): void {
  const st = w.oath!.state, b = w.bodies;
  slabOff(w); b.hp[king] = 1; b.burn[king] = b.frozen[king] = b.stun[king] = b.down[king] = 0; b.vx[king] = b.vy[king] = 0;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (ofHis(w, i)) b.hp[i] = 0;
  raise(w, 1); forgetFalls(w); st[S.line] = 0;
  to(w, OATH_PHASE.ended);
}
/** Yrsa comes to him, takes up the horn and sends them home. True once the room may begin again. */
function ends(w: World, site: OathSite): boolean {
  const st = w.oath!.state, b = w.bodies, king = st[S.king] - 1, yrsa = st[S.allies] - 1;
  if (!st[S.stage]) {
    // (he turns south as he falls, and lies that way)
    if (king >= 0 && st[S.t] < T(0.6)) { const off = angleDiff(0.25, b.face[king]); b.face[king] += Math.max(-1 / 60, Math.min(1 / 60, off)); }
    if (yrsa < 0 || king < 0 || st[S.t] < T(2.8) || (st[S.t] < T(8.5) && !gathered(w, site))) return false;
    nextStage(w);
    if (!momentNow(w, 'dismissed', yrsa, king)) { st[S.spoke] = 1; say(w, SAYS.home); }
    return false;
  }
  if (st[S.t] === (st[S.spoke] ? T(HORN.spoken) : 20)) say(w, SAYS.end);
  return st[S.t] > T(OATH.won);
}

/** Everybody up has walked off: whoever they left lying in the hollow gets up beside one of them, not alone with him. */
function fetch(w: World): void {
  const b = w.bodies;
  let to = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (to < 0 && stands(w, s) && here(w, s)) to = s;
  for (let s = 0; s < MAX_SEATS; s++) if (to >= 0 && w.seats.active[s] && b.downed[s]) { b.x[s] = b.x[to] + (s - to) * 0.9; b.y[s] = b.y[to]; }
}
function raise(w: World, share: number): void { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, share); }
/** A third of him gone: the first round is won, and he blows his horn, with everything standing still for it if it can. */
function won(w: World, king: number): void {
  const st = w.oath!.state, b = w.bodies;
  b.hp[king] = w.oath!.at[A.hp];
  clearForm(w, FORM.ring); kingDone(w);
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (ofHis(w, i)) b.hp[i] = 0;
  raise(w, 1); forgetFalls(w);
  to(w, OATH_PHASE.won);
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: b.x[king], y: b.y[king], ev: EV.kingHorn });
  if (!momentNow(w, 'horn', st[S.allies] - 1, king)) { st[S.spoke] = 1; say(w, SAYS.he); } // (somebody is far off, or this match has seen it: he says it all the same)
}
