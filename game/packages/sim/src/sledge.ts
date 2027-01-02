/**
 * The last fight of "The war": the goblins' warlord and his shining wagon, a sledge with walls of ice, on the slope before a small fort.
 * A letter says how the battle goes, and his army does as it is read to them.
 *
 * Three rounds:
 * 1. "They came in lines." Shieldbearers walk down in step. The line falls apart when a third of it has fallen or somebody runs into it.
 * 2. "Nothing could stop the wagon." It slides down and rams the gate, stands there until brutes have hauled it up again, and so on. He can
 *    be hurt through a side whose ice is gone, by whoever stands on that side. With half his health gone, or all three sides open, it falls to pieces.
 * 3. He goes on on foot, with the last of the ice for armour, and swings the head of the ram. When that hits rock or a wall somebody raised, the ice on him cracks.
 *
 * Ice does what you'd expect (`hitsIce`): Fire melts it, Earth and Ice break it, blows chip it, Water makes it thicker, Cold makes it brittle for
 * a while: then it breaks twice as easily and melts half as fast. The goblins with buckets (buckets.ts) pour it back on where it is thinnest, and one of
 * them can close a side that melted; one that broke takes two.
 *
 * With everybody down or away the round starts over with new ice and a mended gate. The place is a SledgeSite, so that the fight stands wherever a
 * story puts a slope that runs south to a gate. why: design/2026-12-29-the-ice-on-the-wagon
 */
import { spotHad, spotKept, turnsHad, turnsKept, type Deeds, type Kept } from './deeds';
import { ARCH } from './archetypes';
import type { Blow } from './blows';
import { bucketRest, isBucketer, tickBuckets, type BucketJob } from './buckets';
import { canAct } from './cast';
import { WALL } from './compile';
import { BODY, ARMS, T } from './config';
import { EL, N_EL } from './elements';
import { strike } from './enemies';
import type { FolkLine } from './folk';
import { len } from './geom';
import { addKnock } from './hit';
import { onScreen, wayIn } from './jobs';
import type { Rest } from './mode';
import { moment, momentAgain, momentNow, type MomentName } from './moment';
import { getUp } from './rally';
import { allDown, forgetFalls, here, risesAlone } from './sink';
import { spawnAlly, spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall, segDist } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, TERRAIN, alive, type World } from './world';

export const SLEDGE = {
  /** u from its middle to its front and back, and to its sides; and how far the ram stands out before it. */
  long: 3.5, wide: 2, ram: 1.9,
  /** His health for one wizard, and × it by how many there are. */
  hp: 900, party: [1, 1.35, 1.65, 1.95] as readonly number[],
  /** By how many wizards: shields in a wave and archers behind them, goblins with buckets, and brutes at the ropes. */
  line: [6, 7, 8, 10] as readonly number[], archers: [1, 1, 2, 2] as readonly number[], buckets: [2, 2, 4, 5] as readonly number[], brutes: [2, 2, 3, 4] as readonly number[],
  /** Round 1: waves, by how many wizards; the share of a shieldbearer's health and strength they have (that strength goes for those from the sides in round 3 as well); shields in a row, u between two, u/s they march; the share of them lost that breaks the line, and u from one of them that a wizard breaks it at; s until the next wave comes whatever is left, and that they wait at most for one who hasn't got into line; how much ice the wagon starts with, and the least it has as it sets off. */
  waves: [1, 1, 2, 2] as readonly number[], frail: 0.5, tame: 0.7, row: 6, apart: 1.55, march: 1.5, breaks: 1 / 3, meets: 1.1, next: 32, forms: 7, ice: 0.75, sets: 0.5,
  /** At the gate the line beats on it: s for each blow that counts. */
  beats: 5,
  /** s it stands at the top, and of that how long it shakes first; u/s² it gains on its way down, and u/s it goes at most, by how many wizards. */
  waits: 3.5, shakes: 1.3, gains: 5.5, runs: [11.5, 12.5, 13.5, 14] as readonly number[],
  /** What it does to whoever is in its way, and u/s aside; the share of that for its own people. */
  hurts: 38, throws: 15, own: 1.5,
  /** A cast wall in its way: the share of its pace it keeps through rock or ice and through anything else, and the ice its front loses to rock or ice. */
  slows: 0.45, brushes: 0.75, cracks: 0.45,
  /** u/s under which its ram does nothing to the gate, how many it stands, and the ice each side of the wagon loses to the first such blow; to the second twice that, and so on. */
  rams: 8, gate: 3, jars: 0.12,
  /** Goblins that get in through a broken gate each time it is rammed. */
  through: 3,
  /** u/s it is hauled up with everybody at the ropes; s until new brutes come once the last has fallen; × a brute's pace on their way to the ropes; and u from one of them that he leaves them for a wizard. */
  hauls: 2.1, brutesAfter: 13, hurry: 1.9, minds: 3,
  /** He reaches out over an open side: u from his middle, s until he does and between two, damage, push. */
  reach: { far: 4.7, winds: 0.85, rest: 2.4, hurts: 20, throws: 11 },
  /** What a rune of a plain spell melts, breaks or thickens of a whole side of ice, a blow by its damage, and the share of its runes that a weapon's blow brings. */
  ices: { fire: 0.2, rock: 0.11, arcane: 0.11, spark: 0.05, water: 0.05, blow: 0.003, arms: 0.45 },
  /** × how much a side stands, by how many wizards. */
  tough: [1, 1.2, 1.4, 1.55] as readonly number[],
  /** Brittle: s, runes of Cold it takes, × what breaks it, × what melts it. */
  brittle: 6, brittles: 0.35, snaps: 2, melts: 0.5,
  /** Ice a bucket brings; and as much as a side needs to stand again once it has melted, and once it has broken. */
  bucket: 0.24, closes: 0.2, closesBroken: 0.42,
  /** s until a goblin with a bucket who fell is followed by another. */
  bucketAfter: 7,
  /** Round 3. The ice on him: the share of the harm it lets through, what a bucket adds, and what he loses by hitting something hard. His swing: u long and to either side, s he draws it back, share of that he still turns, s after it, damage, push. s he stands dazed. */
  coat: { lets: 0.2, bucket: 0.2, closes: 0.36, cracks: 0.5, worth: 1.1 },
  swing: { far: 7.2, from: 6, wide: 0.95, winds: 1.2, tracks: 0.55, rest: 1.5, hurts: 30, throws: 15, daze: 2.2 },
  /** Those who are left come from both sides: s between two lots, how many in each and how many there may be, by wizards. */
  sides: 13, lot: [2, 3, 4, 5] as readonly number[], most: [4, 6, 8, 10] as readonly number[],
  /** u beside the middle of the wreck that he comes to his feet. */
  lands: 5.2,
  /** The share of his health that round 1 (through a hole somebody made early) and round 2 leave him with at the least. */
  early: 0.8, half: 0.5,
  /** u before the gate that a wizard steps out for it to begin; u from the slope's middle that is away, and s of that, and with everybody down, for the round to start over; s after it is won until the room does. */
  begins: 7, leaves: 48, away: 6, down: 2.5, won: 16,
  /** The same two on a land, where a party has room to fall back; and nobody is away, however far, with one of his after them this near (u). */
  strays: 62, gone: 12, chased: 16,
  /** It begins for whoever is on the slope: u from its middle line to either side, and u past the wagon at its top. u from the wagon that somebody of his can be, and the fewest shields in a line. */
  field: 26, sees: 18, least: 3,
} as const;
export const SLEDGE_PHASE = { waits: 0, lines: 1, wagon: 2, foot: 3, won: 4 } as const;
/** What the sledge does. `wreck`: it has fallen to pieces. */
export const SLEDGE_DOES = { top: 0, slides: 1, stuck: 2, hauled: 3, wreck: 4 } as const;
/** Its walls: 0 on the west, 1 on the east, 2 in front. 3 is the ice he wears on foot. */
export const SIDE = { west: 0, east: 1, front: 2, coat: 3 } as const;
const SIDES = 3, PIECES = [[-1, -2.3], [-1, 0], [-1, 2.3], [1, -2.3], [1, 0], [1, 2.3], [-0.5, 1], [0.5, 1]] as const, N_PIECES = PIECES.length;
/** Which side piece n belongs to. */
const sideOf = (n: number): number => (n < 3 ? SIDE.west : n < 6 ? SIDE.east : SIDE.front);
interface Spot { readonly x: number; readonly y: number }
export interface SledgeSite {
  /** Where it waits, and where it stands with its ram at the gate: straight south of it. */ readonly top: Spot; readonly gate: Spot;
  /** Holes in the ice. */ readonly holes: readonly Spot[];
  /** Where his people come from: two at the top, two at the sides. */ readonly ways: readonly Spot[];
  /** Inside the fort, and half the width of its gate. */ readonly behind: Spot; readonly gateHalf: number;
  /** On a land (war.ts), where the party comes and goes: the gate stands open until the fight begins, a round they left waits for them, the party gets up as the road has it, and nothing starts over once it is won. What is left of his army is asked as each lot of it comes. */
  readonly army?: (w: World) => Army;
}
/** What of the warlord's army comes, against a room's: shields in a wave and archers, more or fewer; throwers of fire pots among the archers; bolt carts; goblins in a lot from the sides, more or fewer, and × the s between two lots; × the goblins with buckets; and soldiers who stand with the party. */
export interface Army { readonly line: number; readonly archers: number; readonly pots: number; readonly carts: number; readonly lot: number; readonly rest: number; readonly buckets: number; readonly friends: number }
const ROOM_ARMY: Army = { line: 0, archers: 0, pots: 0, carts: 0, lot: 0, rest: 1, buckets: 1, friends: 0 };
const armyOf = (w: World, site: SledgeSite): Army => site.army?.(w) ?? ROOM_ARMY;
const MAX_LINE = 12, MAX_HAUL = 4;
const S = {
  phase: 0, t: 1, does: 2, dt: 3, party: 4, lord: 5, reader: 6, gate: 7, wave: 8, waveT: 9, lineN: 10, marching: 11, beat: 12, hit: 13, brutesT: 14, bucketsT: 15, sidesT: 16, away: 17, down: 18,
  act: 19, actT: 20, daze: 21, line: 22, lineAt: 23, gateN: 24, won: 25, rammed: 26,
  struck: 27,
  open: 28, broken: 32, brittle: 36, member: 40, brute: 40 + MAX_LINE, piece: 40 + MAX_LINE + MAX_HAUL, said: 40 + MAX_LINE + MAX_HAUL + N_PIECES,
  /** The gate stands open; the round the party left; and nobody is near, so nobody is laid out. */
  ajar: 64 + MAX_LINE + MAX_HAUL + N_PIECES, left: 65 + MAX_LINE + MAX_HAUL + N_PIECES, asleep: 66 + MAX_LINE + MAX_HAUL + N_PIECES, /** The tarn where they drill is frozen (tarn.ts). */ tarn: 67 + MAX_LINE + MAX_HAUL + N_PIECES, /** They were all down, and the round starts over. */ again: 68 + MAX_LINE + MAX_HAUL + N_PIECES, size: 69 + MAX_LINE + MAX_HAUL + N_PIECES,
} as const;
/** acc: per piece and for his coat, this tick's melting, breaking and Water, and Cold. */
const A = { x: 0, y: 1, v: 2, hp: 3, max: 4, ice: 5, lineY: 9, face: 10, wx: 11, wy: 12, cold: 13, acc: 17, size: 17 + (N_PIECES + 1) * 4 } as const;
/** What he does: nothing, reaches out or draws back for a swing, rests after it. */
const ACT = { none: 0, winds: 1, rests: 2 } as const;
export interface Sledge { state: Int32Array; at: Float64Array }
export const tarnFrozen = (w: World): boolean => !!w.sledge!.state[S.tarn];
export const setTarnFrozen = (w: World, on: boolean): void => { w.sledge!.state[S.tarn] = +on; };
export const newSledge = (): Sledge => ({ state: new Int32Array(S.size), at: new Float64Array(A.size) });

/** Who says what, and when: `who` 0 the reader, 1 the warlord. */
const READER = 'The reader', LORD = 'The warlord';
export const SLEDGE_SAYS: readonly (readonly [who: string, text: string])[] = [
  ['', ''], [READER, "'They came in lines, in shining rows…'"], [READER, "'…and nothing could stop the wagon.'"], [READER, "It doesn't say that."], [LORD, 'It says I win!'],
  [LORD, 'More water! It has to shine!'], [LORD, 'Pull! Pull, you lumps!'], [LORD, 'My ice!'], [READER, "It says nobody's coming."], [READER, "It says we've gone home."], [LORD, '…Has anybody seen my pot?'],
  [READER, 'It says you got up again.'],
];
const SAYS = { lines: 1, wagon: 2, not: 3, win: 4, water: 5, pull: 6, ice: 7, nobody: 8, home: 9, pot: 10, again: 11 } as const;
const STANDS = 3.6;

const by = (list: readonly number[], w: World): number => list[Math.max(0, Math.min(3, w.sledge!.state[S.party] - 1))];
const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
function say(w: World, line: number, again = false): void { const st = w.sledge!.state; if (st[S.said + line] && !again) return; st[S.said + line] = 1; st[S.line] = line; st[S.lineAt] = w.clock[0]; }
const note = (w: World, ev: number, x: number, y: number, amount = 0, who = -1): void => { w.events.push({ tick: w.clock[0], kind: 'note', who, x, y, amount, ev }); };
const burst = (w: World, x: number, y: number, look: number, amount: number): void => { w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x, y, amount, look }); };

// ---- reading it ----

export interface IceNow { /** 0 to 1. */ thick: number; open: boolean; /** It broke: what lies there is in pieces, not water. */ broken: boolean; brittle: boolean }
export interface WarNow {
  phase: number; t: number; does: number; /** Ticks at that. */ doesT: number; x: number; y: number; v: number;
  /** West, east, front, and the ice he wears on foot. */ ice: readonly IceNow[];
  lord: number; reader: number; hp: number; /** Blows the gate still stands. */ gate: number;
  /** He draws back: 0 to 1, or 0; and just after it, 1 to 2. */ swing: number; face: number; /** s he has stood dazed, or -1. */ dazed: number; /** s into his blow, the draw back included, or -1. */ blow: number;
  /** Those at the ropes. */ haulers: readonly number[]; /** Shields still in step. */ marching: number; shakes: boolean; /** The gate stands open. */ ajar: boolean;
}
export function warNow(w: World): WarNow | null {
  const q = w.sledge;
  if (!q) return null;
  const { state: st, at } = q, act = st[S.act], winds = st[S.phase] === SLEDGE_PHASE.foot ? SLEDGE.swing.winds : SLEDGE.reach.winds;
  return {
    phase: st[S.phase], t: st[S.t], does: st[S.does], doesT: st[S.dt], x: at[A.x], y: at[A.y], v: at[A.v],
    ice: [0, 1, 2, 3].map((k) => ({ thick: at[A.ice + k], open: !!st[S.open + k], broken: !!st[S.broken + k], brittle: st[S.brittle + k] > 0 })),
    lord: st[S.lord] - 1, reader: st[S.reader] - 1, hp: at[A.max] ? at[A.hp] / at[A.max] : 1, gate: st[S.gate],
    swing: act === ACT.winds ? st[S.actT] / T(winds) : act === ACT.rests && st[S.struck] && st[S.actT] < 15 ? 1 + st[S.actT] / 15 : 0, face: at[A.face], dazed: st[S.daze] ? SLEDGE.swing.daze - st[S.daze] / 60 : -1,
    blow: act === ACT.none || !st[S.struck] ? -1 : st[S.actT] / 60 + (act === ACT.rests ? winds : 0),
    haulers: Array.from({ length: MAX_HAUL }, (_, k) => st[S.brute + k] - 1).filter((i) => i >= 0 && atRope(w, i)), marching: st[S.marching] ? members(w).length : 0,
    ajar: !!st[S.ajar], shakes: st[S.phase] === SLEDGE_PHASE.wagon && st[S.does] === SLEDGE_DOES.top && st[S.dt] > T(SLEDGE.waits - SLEDGE.shakes),
  };
}
export const sledgeOn = (w: World): boolean => !!w.sledge && w.sledge.state[S.phase] !== SLEDGE_PHASE.waits && w.sledge.state[S.phase] !== SLEDGE_PHASE.won;
/** Has the warlord only just given up? */
export const justGaveUp = (w: World): boolean => !!w.sledge && w.sledge.state[S.phase] === SLEDGE_PHASE.won && w.sledge.state[S.t] < T(1);
export const isLord = (w: World, i: number): boolean => !!w.sledge && i >= MAX_SEATS && w.sledge.state[S.lord] === i + 1;
const aboard = (w: World): boolean => w.sledge!.state[S.does] !== SLEDGE_DOES.wreck;
/** The side of the sledge that somebody at (x, y) stands on: a wall of ice, or -1 behind it, where the board is. */
export function sledgeSide(w: World, x: number, y: number): number {
  const at = w.sledge!.at, dx = (x - at[A.x]) / SLEDGE.wide, dy = (y - at[A.y]) / SLEDGE.long;
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? SIDE.west : SIDE.east) : dy > 0 ? SIDE.front : -1;
}
/** The share of what `src` does to him that the warlord takes: all of it through an open side, on foot little of it through his ice. */
export function lordTakes(w: World, i: number, src: number): number {
  if (!isLord(w, i)) return 1;
  const st = w.sledge!.state;
  if (!aboard(w)) return st[S.open + SIDE.coat] ? 1 : SLEDGE.coat.lets;
  if ((st[S.phase] !== SLEDGE_PHASE.wagon && st[S.phase] !== SLEDGE_PHASE.lines) || src < 0) return 0;
  const side = sledgeSide(w, w.bodies.x[src], w.bodies.y[src]);
  return side >= 0 && st[S.open + side] ? 1 : 0;
}
/** Nothing hurts him before it begins and once he is beaten. */
export const lordShut = (w: World, i: number): boolean => { const p = w.sledge?.state[S.phase]; return isLord(w, i) && (p === SLEDGE_PHASE.waits || p === SLEDGE_PHASE.won); };

/** What one of them says now. */
export function sledgeLine(w: World): FolkLine | undefined {
  const st = w.sledge?.state;
  if (!st) return undefined;
  const on = moment(w);
  let line = st[S.line], key = `sledge-${line}-${st[S.lineAt]}`;
  if (on?.name === 'letterNot') { line = on.t < 2.4 ? SAYS.not : SAYS.win; key = `sledge-m-${line}`; }
  else if (on?.name === 'letterHome') { line = on.t < 2.8 ? SAYS.nobody : SAYS.home; key = `sledge-m-${line}`; }
  else if (on?.name === 'letterLines' || on?.name === 'letterWagon') { line = on.name === 'letterLines' ? SAYS.lines : SAYS.wagon; key = `sledge-m-${line}`; }
  else if (!line || w.clock[0] - st[S.lineAt] >= T(STANDS)) return undefined;
  const [who, text] = SLEDGE_SAYS[line], i = (who === LORD ? st[S.lord] : st[S.reader]) - 1;
  return i < 0 ? undefined : { key, who, text, body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
}

// ---- the ice ----

/** Which part of the ice body i is: a piece of a wall, N_PIECES for the ice he wears, or -1. */
function pieceOf(w: World, i: number): number {
  const st = w.sledge!.state;
  if (st[S.lord] === i + 1) return !aboard(w) && st[S.phase] === SLEDGE_PHASE.foot ? N_PIECES : -1;
  for (let n = 0; n < N_PIECES; n++) if (st[S.piece + n] === i + 1) return n;
  return -1;
}
/** `melt` and `snap` in shares of a whole side, `water` too; `cold` in runes. */
function wears(w: World, n: number, melt: number, snap: number, water: number, cold: number): void {
  const at = w.sledge!.at, a = A.acc + n * 4, k = by(SLEDGE.tough, w);
  at[a] += melt / k; at[a + 1] += snap / k; at[a + 2] += water; at[a + 3] += cold;
}
/** A spell's elements reach body t. True: it was a wall of ice, and that is all they do there. */
export function hitsIce(w: World, t: number, els: Uint8Array, at: number, o: { scale: number; heal: boolean; scald: boolean; source: number }): boolean {
  if (!w.sledge || t < MAX_SEATS) return false;
  const n = pieceOf(w, t), wall = n >= 0 && n < N_PIECES;
  if (n < 0) return false;
  if (o.heal || (o.source >= 0 && w.bodies.team[o.source] === w.bodies.team[t])) return wall;
  const c = (id: number): number => els[at * N_EL + id - 1] * o.scale, k = SLEDGE.ices, worth = wall ? 1 : SLEDGE.coat.worth;
  // (steam's water is hot, and only helps the Fire)
  wears(w, n, (c(EL.fire) * k.fire + (o.scald ? c(EL.water) * k.fire * 0.4 : 0) + c(EL.arcane) * k.arcane) * worth, ((c(EL.earth) + c(EL.ice)) * k.rock + c(EL.lightning) * k.spark) * worth, o.scald ? 0 : c(EL.water) * k.water, c(EL.cold));
  return wall;
}
/** A weapon's blow at body t: it chips ice. */
export function blowsAtIce(w: World, src: number, t: number, o: Blow): 'took' | undefined {
  if (!w.sledge || t < MAX_SEATS || src >= MAX_SEATS || o.p?.heal) return undefined;
  const n = pieceOf(w, t);
  if (n < 0) return undefined;
  wears(w, n, 0, o.dmg * o.scale * SLEDGE.ices.blow, 0, 0);
  if (n === N_PIECES) return undefined;
  if (o.p) hitsIce(w, t, o.p.counts, o.p.at, { scale: o.scale * SLEDGE.ices.arms * (o.p.spell ? 1.6 : ARMS.blowPayload), heal: false, scald: false, source: src });
  return 'took';
}
/** Where the middle of side k is (the coat: where he stands). */
function sideAt(w: World, k: number): Spot {
  const { at, state: st } = w.sledge!;
  if (k === SIDE.coat) { const i = st[S.lord] - 1; return i < 0 ? { x: at[A.x], y: at[A.y] } : { x: w.bodies.x[i], y: w.bodies.y[i] }; }
  return { x: at[A.x] + (k === SIDE.west ? -SLEDGE.wide : k === SIDE.east ? SLEDGE.wide : 0), y: at[A.y] + (k === SIDE.front ? SLEDGE.long : 0) };
}
/** Side k loses `by` of its ice. */
function loses(w: World, k: number, by: number, broke: boolean): void {
  const { state: st, at } = w.sledge!;
  if (st[S.open + k] || by <= 0) return;
  const p = sideAt(w, k);
  at[A.ice + k] = Math.max(0, at[A.ice + k] - by);
  if (at[A.ice + k] > 1e-9) { if (broke && by > 0.03) note(w, EV.iceCracks, p.x, p.y, k); return; }
  at[A.ice + k] = 0; st[S.open + k] = 1; st[S.broken + k] = broke ? 1 : 0; st[S.brittle + k] = 0; at[A.cold + k] = 0;
  note(w, EV.iceOpens, p.x, p.y, k);
  burst(w, p.x, p.y, broke ? EL.ice : EL.water, 1.6);
  if (k !== SIDE.coat || !st[S.said + SAYS.ice]) say(w, SAYS.ice);
}
/** Side k gets `by` more ice, and stands again once it has enough. */
function gains(w: World, k: number, by: number): void {
  const { state: st, at } = w.sledge!, least = k === SIDE.coat ? SLEDGE.coat.closes : st[S.broken + k] ? SLEDGE.closesBroken : SLEDGE.closes;
  if (k === SIDE.coat ? aboard(w) : !aboard(w)) return;
  at[A.ice + k] = Math.min(1, at[A.ice + k] + by);
  if (st[S.open + k] && at[A.ice + k] >= least - 1e-9) { const p = sideAt(w, k); st[S.open + k] = st[S.broken + k] = 0; note(w, EV.iceCloses, p.x, p.y, k); }
}
/** Side k with this much ice, standing or not: for stills and tests. */
export function setIce(w: World, k: number, thick: number, o: { open?: boolean; broken?: boolean; brittle?: boolean } = {}): void {
  const { state: st, at } = w.sledge!;
  at[A.ice + k] = thick; st[S.open + k] = o.open ? 1 : 0; st[S.broken + k] = o.broken ? 1 : 0; st[S.brittle + k] = o.brittle ? T(SLEDGE.brittle) : 0;
}
/** What this tick's spells and blows did to the ice. A wall takes a wide spell once, however many of its pieces met it. */
function tickIce(w: World): void {
  const { state: st, at } = w.sledge!, most = [0, 0, 0, 0];
  for (let k = 0; k <= SIDE.coat; k++) {
    most.fill(0);
    for (let n = 0; n <= N_PIECES; n++) if ((n === N_PIECES ? SIDE.coat : sideOf(n)) === k) for (let q = 0; q < 4; q++) most[q] = Math.max(most[q], at[A.acc + n * 4 + q]);
    const [melt, snap, water, cold] = most;
    if (st[S.open + k]) continue;
    if (cold) { at[A.cold + k] += cold; if (at[A.cold + k] >= SLEDGE.brittles) { at[A.cold + k] = 0; st[S.brittle + k] = T(SLEDGE.brittle); } } else at[A.cold + k] = Math.max(0, at[A.cold + k] - 0.002);
    const brittle = st[S.brittle + k] > 0;
    if (brittle) st[S.brittle + k]--;
    if (water) gains(w, k, water);
    const m = melt * (brittle ? SLEDGE.melts : 1), s = snap * (brittle ? SLEDGE.snaps : 1);
    loses(w, k, m + s, s > m);
  }
  at.fill(0, A.acc, A.size);
}

const clear = (w: World, i: number, arch: number): void => { if (i >= MAX_SEATS && w.bodies.arch[i] === arch) w.bodies.kind[i] = KIND.none; };
/** The walls' bodies stand where there is ice, and he and the reader where they sit. */
function carry(w: World): void {
  const { state: st, at } = w.sledge!, b = w.bodies, on = aboard(w) && st[S.phase] !== SLEDGE_PHASE.won;
  for (let n = 0; n < N_PIECES; n++) {
    const k = sideOf(n), up = on && !st[S.open + k];
    let i = st[S.piece + n] - 1;
    if (!up) { clear(w, i, ARCH.iceWall); st[S.piece + n] = 0; continue; }
    const x = at[A.x] + PIECES[n][0] * (SLEDGE.wide - 0.35), y = at[A.y] + (k === SIDE.front ? SLEDGE.long - 0.35 : PIECES[n][1]);
    if (i < 0) { i = calls(w, ARCH.iceWall, x, y); st[S.piece + n] = i + 1; if (i < 0) continue; }
    b.x[i] = x; b.y[i] = y; b.hp[i] = b.maxHp[i]; b.burn[i] = b.burnPool[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.wet[i] = b.chill[i] = 0;
  }
  if (!on) return;
  const i = st[S.lord] - 1, r = st[S.reader] - 1;
  if (i >= 0) { b.x[i] = at[A.x]; b.y[i] = at[A.y] + 0.5; b.kx[i] = b.ky[i] = b.vx[i] = b.vy[i] = 0; if (st[S.act] !== ACT.winds) b.face[i] = 0.25; }
  if (r >= 0) { b.x[r] = at[A.x]; b.y[r] = at[A.y] - SLEDGE.long + 0.12; b.face[r] = 0.25; }
}

// ---- where everybody goes ----

const members = (w: World): number[] => { const st = w.sledge!.state, out: number[] = []; for (let k = 0; k < MAX_LINE; k++) if (st[S.member + k]) out.push(st[S.member + k] - 1); return out; };
/** Where place k of a line of n is. */
function linePlace(w: World, site: SledgeSite, k: number, n: number): readonly [number, number] {
  const row = Math.floor(k / SLEDGE.row), last = Math.floor((n - 1) / SLEDGE.row), wide = row === last ? n - row * SLEDGE.row : SLEDGE.row;
  return [site.top.x + ((k % SLEDGE.row) - (wide - 1) / 2) * SLEDGE.apart, w.sledge!.at[A.lineY] - row * 2.2];
}
const ropeAt = (w: World, k: number): readonly [number, number] => { const at = w.sledge!.at; return [at[A.x] + ((k % 2) * 2 - 1) * (k > 1 ? 3.3 : 1.5), at[A.y] - SLEDGE.long - 2.9 - (k % 2) * 0.9 - (k > 1 ? 1.5 : 0)]; };
const isBrute = (w: World, i: number): number => { const st = w.sledge!.state; for (let k = 0; k < MAX_HAUL; k++) if (st[S.brute + k] === i + 1) return k; return -1; };
function atRope(w: World, i: number): boolean { const k = isBrute(w, i), [x, y] = ropeAt(w, k), b = w.bodies; return k >= 0 && b.hp[i] > 0 && canAct(w, i) && len(b.x[i] - x, b.y[i] - y) < 1.3; }
function nearest(w: World, x: number, y: number): [number, number] {
  let s = -1, d = Infinity;
  for (let q = 0; q < MAX_SEATS; q++) if (stands(w, q)) { const e = len(w.bodies.x[q] - x, w.bodies.y[q] - y); if (e < d) { d = e; s = q; } }
  return [s, d];
}
/** Where the goblins with buckets pour: at the wall that has the least ice, and in the last round on him. */
const job = (w: World, site: SledgeSite): BucketJob => ({
  mine: ours,
  wells: site.holes,
  to: (_w, i) => {
    const { state: st, at } = w.sledge!, b = w.bodies;
    if (st[S.phase] === SLEDGE_PHASE.foot) { const l = st[S.lord] - 1; if (l < 0 || at[A.ice + SIDE.coat] >= 1) return null; const dx = b.x[i] - b.x[l], dy = b.y[i] - b.y[l], d = len(dx, dy) || 1, r = b.r[l] + 1; return { x: b.x[l] + (dx / d) * r, y: b.y[l] + (dy / d) * r, fx: b.x[l], fy: b.y[l] }; }
    if (!aboard(w) || st[S.does] === SLEDGE_DOES.slides) return null;
    const west = b.x[i] < at[A.x];
    let k = -1, least = 0.98;
    for (let q = 0; q < SIDES; q++) { const have = at[A.ice + q] - (st[S.open + q] ? 1 : 0) + (q === (west ? SIDE.east : SIDE.west) ? 0.15 : 0); if (have < least) { least = have; k = q; } }
    if (k < 0) return null;
    if (k === SIDE.front) return { x: at[A.x] + (west ? -1 : 1) * (SLEDGE.wide + 0.7), y: at[A.y] + SLEDGE.long + 0.2, fx: at[A.x], fy: at[A.y] + SLEDGE.long };
    return { x: at[A.x] + (k === SIDE.west ? -1 : 1) * (SLEDGE.wide + 1), y: at[A.y] + ((i % 3) - 1) * 1.6, fx: at[A.x], fy: at[A.y] };
  },
  poured: (_w, i) => {
    const { state: st, at } = w.sledge!;
    note(w, EV.bucket, w.bodies.x[i], w.bodies.y[i], 1, i);
    if (st[S.phase] === SLEDGE_PHASE.foot) { gains(w, SIDE.coat, SLEDGE.coat.bucket); return; }
    let k = sledgeSide(w, w.bodies.x[i], w.bodies.y[i]);
    if (w.bodies.y[i] > at[A.y] + SLEDGE.long - 0.6) k = SIDE.front;
    if (k >= 0) gains(w, k, SLEDGE.bucket);
  },
});
/** Where one of his people goes and waits, or undefined: it fights. */
export function sledgeRest(w: World, site: SledgeSite, i: number): Rest | undefined {
  const st = w.sledge?.state, b = w.bodies;
  if (!st || st[S.phase] === SLEDGE_PHASE.waits) return undefined;
  if (st[S.phase] === SLEDGE_PHASE.won) {
    if (!ours(w, i)) return undefined;
    // home, the way they came
    if (isLord(w, i)) return [b.x[i], b.y[i]];
    let to = site.ways[0], d = Infinity;
    for (const p of site.ways) { const e = len(p.x - b.x[i], p.y - b.y[i]); if (e < d) { d = e; to = p; } }
    return [to.x, to.y, 0.8];
  }
  if (isLord(w, i)) return aboard(w) || st[S.act] !== ACT.none || st[S.daze] ? [b.x[i], b.y[i]] : undefined;
  if (isBucketer(w, i) && ours(w, i)) return bucketRest(w, i, job(w, site));
  if (st[S.marching]) for (let k = 0; k < MAX_LINE; k++) if (st[S.member + k] === i + 1) { const [x, y] = linePlace(w, site, k, st[S.lineN]); return b.y[i] < y - 0.8 || Math.abs(b.x[i] - x) > 0.5 ? [x, y + 0.45, 1] : [x, y + 0.45, 0.85]; }
  const k = isBrute(w, i);
  if (k < 0 || !aboard(w)) return undefined;
  if (nearest(w, b.x[i], b.y[i])[1] < SLEDGE.minds + (st[S.does] === SLEDGE_DOES.top ? 3 : 0)) return undefined;
  const [x, y] = ropeAt(w, k);
  return st[S.does] === SLEDGE_DOES.slides ? [x + (k % 2 ? 1.5 : -1.5), y, 0.5] : [x, y, SLEDGE.hurry];
}

// ---- the fight ----

/** Whoever belongs to this fight on a land, where others are about too: he has no stop (w.trip.stop), and this for his place there. */
const WAR_TAG = 97;
const tagged = (w: World, i: number): number => { if (i >= 0 && w.trip) w.trip.place[i] = WAR_TAG; return i; };
const calls = (...a: Parameters<typeof spawnEnemy>): number => tagged(a[0], spawnEnemy(...a));
const joins = (...a: Parameters<typeof spawnAlly>): number => tagged(a[0], spawnAlly(...a));
/** Is enemy or friend i of this fight? */
const ours = (w: World, i: number): boolean => !w.trip || (!w.trip.stop[i] && w.trip.place[i] === WAR_TAG);
function wipe(w: World): void {
  const st = w.sledge!.state, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if ((b.kind[i] === KIND.enemy || isFriend(w, i)) && ours(w, i)) b.kind[i] = KIND.none;
  clear(w, st[S.reader] - 1, ARCH.reader);
}
/** From where one of his comes who comes by (x, y): on a land from past the edge of everybody's screen on that side. */
function comesBy(w: World, x: number, y: number): [number, number] {
  return (w.trip && onScreen(w, x, y) ? wayIn(w, x, y, 0) : null) ?? [x, y];
}
/** Is one of his after a wizard who stands, and close? */
export function lordsAfter(w: World): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    const s = b.target[i];
    if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && !isLord(w, i) && ours(w, i) && s >= 0 && s < MAX_SEATS && stands(w, s) && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < SLEDGE.chased) return true;
  }
  return false;
}
const goTo = (w: World, phase: number): void => { const st = w.sledge!.state; st[S.phase] = phase; st[S.t] = st[S.line] = 0; };
const does = (w: World, what: number): void => { const st = w.sledge!.state; st[S.does] = what; st[S.dt] = 0; };
const LETTERS = ['letterLines', 'letterWagon', 'letterNot', 'letterHome'] as const;
const partyNow = (w: World): number => Math.max(1, Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && (here(w, s) || !w.wilds)).length);
/** Whoever has come or gone counts from the next round on; he keeps the share of his health he has. */
function recount(w: World): void {
  const { state: st, at } = w.sledge!, was = by(SLEDGE.party, w);
  st[S.party] = partyNow(w);
  const k = by(SLEDGE.party, w) / was, i = st[S.lord] - 1;
  at[A.max] *= k; at[A.hp] *= k;
  if (i >= 0) { w.bodies.maxHp[i] = at[A.max]; w.bodies.hp[i] = at[A.hp]; }
}
/** Everything as phase `p` begins with. */
export function setSledge(w: World, site: SledgeSite, p: number): void {
  const { state: st, at } = w.sledge!, left = st[S.left];
  if (at[A.x] || at[A.y]) wipe(w);
  st.fill(0); at.fill(0);
  if (site.army) { st[S.ajar] = p === SLEDGE_PHASE.waits ? 1 : 0; st[S.left] = p === SLEDGE_PHASE.waits ? left : 0; }
  st[S.party] = partyNow(w); st[S.gate] = SLEDGE.gate;
  at[A.x] = site.top.x; at[A.y] = site.top.y; at[A.face] = 0.25;
  at[A.max] = SLEDGE.hp * by(SLEDGE.party, w); at[A.hp] = at[A.max] * (p === SLEDGE_PHASE.foot ? SLEDGE.half : 1);
  for (let k = 0; k < SIDES; k++) at[A.ice + k] = p === SLEDGE_PHASE.wagon ? 1 : SLEDGE.ice;
  st[S.lord] = calls(w, ARCH.warlord, at[A.x], at[A.y], { hp: at[A.max], face: 0.25 }) + 1;
  st[S.reader] = joins(w, ARCH.reader, at[A.x], at[A.y] - 3, { face: 0.25 }) + 1;
  goTo(w, p);
  if (p === SLEDGE_PHASE.waits) momentAgain(w, LETTERS); else friends(w, site);
  if (p === SLEDGE_PHASE.foot) falls(w, site);
  carry(w); tickGate(w, site);
}
/** Nobody is near: nobody of his is laid out, and a round that was on waits for whoever comes back. */
export function sledgeSleeps(w: World, site: SledgeSite): void {
  const { state: st } = w.sledge!, p = st[S.phase];
  if (st[S.asleep]) return;
  if (p !== SLEDGE_PHASE.won) { setSledge(w, site, SLEDGE_PHASE.waits); if (p !== SLEDGE_PHASE.waits) st[S.left] = p; }
  wipe(w);
  st[S.lord] = st[S.reader] = 0; st.fill(0, S.member, S.said); st[S.ajar] = st[S.asleep] = 1;
}
/** For a save: the round that waits for whoever comes back, or that it is won. (Nobody of his is laid out yet: sledgeSleeps.) */
export const SLEDGE_DEEDS: Deeds = {
  id: 'sledge',
  keep: (w) => {
    const { state: st, at } = w.sledge!, p = st[S.phase], b = w.bodies;
    if (p !== SLEDGE_PHASE.won) return { round: p || st[S.left] };
    const out: Kept = { won: 1, x: spotKept(at[A.x]), y: spotKept(at[A.y]), gate: Math.max(0, st[S.gate]) };
    for (const [name, i] of [['lord', st[S.lord] - 1], ['reader', st[S.reader] - 1]] as const) if (i >= 0) { out[`${name}.x`] = spotKept(b.x[i]); out[`${name}.y`] = spotKept(b.y[i]); out[`${name}.face`] = turnsKept(b.face[i]); }
    return out;
  },
  bring: (w, had) => {
    const { state: st, at } = w.sledge!;
    st[S.left] = Math.min(SLEDGE_PHASE.foot, had('round'));
    if (!had('won')) return;
    // the wagon lies where it broke, and he sits where he sat down
    wipe(w); st[S.lord] = st[S.reader] = 0;
    st[S.phase] = SLEDGE_PHASE.won; st[S.left] = 0; st[S.t] = T(60); st[S.does] = SLEDGE_DOES.wreck; st[S.dt] = T(60); st[S.open + SIDE.coat] = 1; at[A.ice + SIDE.coat] = 0;
    if (had('x') && had('y')) { at[A.x] = at[A.wx] = spotHad(had('x')); at[A.y] = at[A.wy] = spotHad(had('y')); st[S.gate] = Math.min(SLEDGE.gate, had('gate')); }
    if (had('lord.x') && had('lord.y')) { st[S.lord] = calls(w, ARCH.warlord, spotHad(had('lord.x')), spotHad(had('lord.y')), { hp: at[A.max], face: turnsHad(had('lord.face')) }) + 1; st[S.asleep] = 0; }
    if (had('reader.x') && had('reader.y')) st[S.reader] = joins(w, ARCH.reader, spotHad(had('reader.x')), spotHad(had('reader.y')), { face: turnsHad(had('reader.face')) }) + 1;
  },
};
/** Everybody was down: the round begins again. */
export function sledgeAgain(w: World, site: SledgeSite): void { const p = w.sledge!.state[S.phase]; if (p !== SLEDGE_PHASE.waits && p !== SLEDGE_PHASE.won) { setSledge(w, site, p); w.sledge!.state[S.again] = 1; } }
/** Everything stops for the reader, if it can; if not he says it all the same. */
function reads(w: World, name: MomentName, line: number): void {
  let from = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (from < 0 && stands(w, s)) from = s;
  if (from < 0 || !momentNow(w, name, w.sledge!.state[S.reader] - 1, from)) say(w, w.sledge!.state[S.again] ? SAYS.again : line, true);
  w.sledge!.state[S.again] = 0;
}
/** A soldier who stands with the party here (Army.friends). */
const isFriend = (w: World, i: number): boolean => !!w.trip && !w.trip.stop[i] && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.soldier;
/** Where he keeps to while nobody comes at him. */
export const friendPost = (w: World, site: SledgeSite, i: number): [number, number] | undefined => (w.sledge && isFriend(w, i) && ours(w, i) ? [site.gate.x + (i % 2 ? 9 : -9), site.gate.y - 1] : undefined);
const friends = (w: World, site: SledgeSite): void => { for (let k = 0, m = armyOf(w, site).friends; k < m; k++) joins(w, ARCH.soldier, site.gate.x + (k % 2 ? 9 : -9) + (k >> 1) * 1.6, site.gate.y - 1, { face: 0.75 }); };
const enemies = (w: World, arch: number): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0 && ours(w, i)) n++; return n; };

function wave(w: World, site: SledgeSite): void {
  const { state: st, at } = w.sledge!, a = armyOf(w, site), n = Math.max(SLEDGE.least, by(SLEDGE.line, w) + a.line);
  st[S.wave]++; st[S.waveT] = 0; st[S.marching] = 1; st[S.lineN] = n; st[S.beat] = 0;
  at[A.lineY] = site.top.y + SLEDGE.long + 3.5;
  for (let k = 0; k < MAX_LINE; k++) { st[S.member + k] = 0; if (k < n) { const [x, y] = linePlace(w, site, k, n); st[S.member + k] = calls(w, ARCH.shieldbearer, x + (x < at[A.x] ? -4 : 4), y - 9, { face: 0.25, hpMult: SLEDGE.frail, dmg: SLEDGE.tame }) + 1; } }
  if (st[S.wave] === 1) for (let k = 0; k < a.carts; k++) { const p = site.ways[2 + (k % 2)]; calls(w, ARCH.boltcart, ...comesBy(w, p.x, p.y - 6), { face: 0.25 }); }
  for (let k = 0, m = Math.max(0, by(SLEDGE.archers, w) + a.archers) + a.pots; k < m; k++) { const p = site.ways[k % 2]; calls(w, k < a.pots ? ARCH.firepot : ARCH.caster, ...comesBy(w, p.x + (k >> 1) * 1.4, p.y - 1), { face: 0.25 }); }
}
/** The line: on in step, until it has lost too many or somebody is in among them. */
function marches(w: World, site: SledgeSite): void {
  const { state: st, at } = w.sledge!, b = w.bodies;
  let left = 0, met = false, ready = true;
  for (let k = 0; k < MAX_LINE; k++) {
    const i = st[S.member + k] - 1;
    if (i < 0) continue;
    if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.shieldbearer || b.hp[i] <= 0) { st[S.member + k] = 0; continue; }
    left++;
    const [x, y] = linePlace(w, site, k, st[S.lineN]);
    if (len(b.x[i] - x, b.y[i] - y) > 2.6) ready = false;
    for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < b.r[s] + b.r[i] + SLEDGE.meets) met = true;
  }
  if (!st[S.marching]) return;
  // (through the gate, they turn on whoever is left)
  if (met || !st[S.gate] || left <= st[S.lineN] * (1 - SLEDGE.breaks) + 1e-9) { st[S.marching] = 0; st.fill(0, S.member, S.member + MAX_LINE); return; }
  const end = site.gate.y + SLEDGE.long + 0.4;
  if (at[A.lineY] < end) { if (ready || st[S.waveT] > T(SLEDGE.forms / BODY.pace)) at[A.lineY] = Math.min(end, at[A.lineY] + (SLEDGE.march * BODY.pace) / 60); }
  else if (++st[S.beat] >= T(SLEDGE.beats)) { st[S.beat] = 0; rammed(w, site); }
}
/** A hole in his ice counts before the wagon has run, too. */
function takesEarly(w: World): void {
  const { state: st, at } = w.sledge!, i = st[S.lord] - 1;
  if (i >= 0) at[A.hp] = Math.max(at[A.max] * SLEDGE.early, Math.min(at[A.hp], w.bodies.hp[i]));
}
function lines(w: World, site: SledgeSite): void {
  const st = w.sledge!.state;
  if (st[S.t] === 1) { reads(w, 'letterLines', SAYS.lines); wave(w, site); }
  st[S.waveT]++;
  marches(w, site);
  takesEarly(w);
  const left = enemies(w, ARCH.shieldbearer) + enemies(w, ARCH.caster) + enemies(w, ARCH.firepot) + enemies(w, ARCH.swarmer);
  if (st[S.wave] < by(SLEDGE.waves, w)) { if (left <= 1 || st[S.waveT] > T(SLEDGE.next)) wave(w, site); return; }
  if (left) return;
  recount(w); goTo(w, SLEDGE_PHASE.wagon); does(w, SLEDGE_DOES.top); st[S.gate] = SLEDGE.gate; st[S.rammed] = 0;
  // (what was thinned meanwhile stays thin, but no side is open as it sets off)
  for (let k = 0; k < SIDES; k++) { st[S.open + k] = st[S.broken + k] = 0; w.sledge!.at[A.ice + k] = Math.max(SLEDGE.sets, w.sledge!.at[A.ice + k]); }
}

/** The gate is rammed. Broken, it lets goblins in behind the party's back each time. */
function rammed(w: World, site: SledgeSite): void {
  const st = w.sledge!.state, x = site.gate.x, y = site.gate.y + SLEDGE.long + SLEDGE.ram;
  if (st[S.gate]) st[S.gate]--;
  st[S.rammed]++;
  note(w, EV.gateRammed, x, y, st[S.gate]);
  burst(w, x, y, EL.earth, st[S.gate] ? 1.2 : 2.2);
  if (st[S.gate]) return;
  tickGate(w, site);
  // (never more of them than the last round has: those who stand back would drown in them)
  for (let k = 0, m = Math.min(SLEDGE.through + by(SLEDGE.lot, w) - 2, by(SLEDGE.most, w) - enemies(w, ARCH.swarmer)); k < m; k++) calls(w, ARCH.swarmer, site.behind.x + ((k % 4) - 1.5) * 1.3, site.behind.y + (k >> 2), { face: 0.75 });
}
/** The gate is a wall of the place's own until it breaks. */
function tickGate(w: World, site: SledgeSite): void {
  const wl = w.walls, y = site.gate.y + SLEDGE.long + SLEDGE.ram, x1 = site.gate.x - site.gateHalf, x2 = site.gate.x + site.gateHalf, up = w.sledge!.state[S.gate] > 0 && !w.sledge!.state[S.ajar];
  let have = -1, free = -1;
  for (let k = MAX_WALLS - 1; k >= 0; k--) { if (wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN && wl.x1[k] === x1 && wl.y1[k] === y) have = k; else if (free < 0 && !wl.type[k] && !(wl.charge[k] > 0)) free = k; }
  if (up === have >= 0) return;
  if (!up) { wl.type[have] = WALL.none; return; }
  if (free < 0) return;
  wl.type[free] = WALL.rock; wl.owner[free] = TERRAIN; wl.born[free] = w.clock[0]; wl.hp[free] = wl.maxHp[free] = 1; wl.x1[free] = x1; wl.x2[free] = x2; wl.y1[free] = wl.y2[free] = y;
  wl.els.fill(0, free * N_EL, (free + 1) * N_EL);
}

/** On a land the gate shuts behind whoever went out first. The soldiers let the others out after them: whoever comes up to it from the yard is through. */
function letOut(w: World, site: SledgeSite): void {
  const b = w.bodies, y = site.gate.y + SLEDGE.long + SLEDGE.ram;
  if (!site.army || !w.sledge!.state[S.gate] || w.sledge!.state[S.ajar]) return;
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && b.y[s] > y && b.y[s] < y + b.r[s] + 1.2 && Math.abs(b.x[s] - site.gate.x) < site.gateHalf) b.y[s] = y - b.r[s] - 0.4;
}

/** Down the slope: over whoever is in the way, through walls that somebody raised, and into the gate. */
function slides(w: World, site: SledgeSite): void {
  const { state: st, at } = w.sledge!, b = w.bodies, wl = w.walls;
  at[A.v] = Math.min(by(SLEDGE.runs, w), at[A.v] + SLEDGE.gains / 60);
  const front = at[A.y] + SLEDGE.long + SLEDGE.ram, step = Math.min(at[A.v] / 60, site.gate.y - at[A.y]);
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!wl.type[k] || wl.owner[k] === TERRAIN) continue;
    let near = false;
    for (let q = 0; q <= 4 && !near; q++) { const x = wl.x1[k] + ((wl.x2[k] - wl.x1[k]) * q) / 4, y = wl.y1[k] + ((wl.y2[k] - wl.y1[k]) * q) / 4; near = Math.abs(x - at[A.x]) < SLEDGE.wide + 0.2 && y > at[A.y] && y < front + step; }
    if (!near) continue;
    const hard = wl.type[k] === WALL.rock || wl.type[k] === WALL.ice, x = (wl.x1[k] + wl.x2[k]) / 2, y = (wl.y1[k] + wl.y2[k]) / 2;
    damageWall(w, k, 9999, 0, x, y, 0, 0, st[S.lord] - 1);
    // (the ice on its front takes a row of walls as one)
    at[A.v] *= hard ? SLEDGE.slows : SLEDGE.brushes;
    if (hard) loses(w, SIDE.front, SLEDGE.cracks, true);
  }
  for (let i = 0; i < MAX_BODIES; i++) {
    if (!alive(w, i) || isLord(w, i) || b.arch[i] === ARCH.iceWall || (i < MAX_SEATS && (!stands(w, i) || st[S.hit] & (1 << i)))) continue;
    const dx = b.x[i] - at[A.x], dy = b.y[i] - at[A.y];
    if (Math.abs(dx) > SLEDGE.wide + b.r[i] || dy < 0 || dy > SLEDGE.long + SLEDGE.ram + b.r[i]) continue;
    const s = dx >= 0 ? 1 : -1, k = Math.min(1, at[A.v] / SLEDGE.rams);
    if (i < MAX_SEATS) { st[S.hit] |= 1 << i; strike(w, st[S.lord] - 1, i, SLEDGE.hurts * k, SLEDGE.throws, s * 0.93, 0.37); }
    else { if (b.kx[i] * s < 3 && b.kind[i] === KIND.enemy) { b.hp[i] -= SLEDGE.hurts * SLEDGE.own * k; b.lastHit[i] = w.clock[0]; b.lastDX[i] = s; b.lastDY[i] = 0.3; b.lastEl[i] = EL.earth; } addKnock(w, i, s, 0.3, 6); }
  }
  at[A.y] += Math.max(0, step);
  if (at[A.y] < site.gate.y - 1e-6) return;
  if (at[A.v] >= SLEDGE.rams) { rammed(w, site); for (let k = 0; k < SIDES; k++) loses(w, k, SLEDGE.jars * st[S.rammed], true); } else note(w, EV.gateRammed, at[A.x], front, -1);
  at[A.v] = 0; does(w, SLEDGE_DOES.stuck);
}

/** New brutes for the ropes, from the top. */
function fetchBrutes(w: World, site: SledgeSite): void {
  const st = w.sledge!.state;
  for (let k = 0; k < by(SLEDGE.brutes, w); k++) if (!st[S.brute + k]) { const p = site.ways[k % 2]; st[S.brute + k] = calls(w, ARCH.brute, ...comesBy(w, p.x, p.y + (k >> 1) * 2), { face: 0.25, hpMult: 0.7 }) + 1; }
}
function fetchBuckets(w: World, site: SledgeSite, most: number): void {
  const st = w.sledge!.state;
  if (enemies(w, ARCH.bucketer) >= most) { st[S.bucketsT] = 0; return; }
  if (++st[S.bucketsT] < T(SLEDGE.bucketAfter) && st[S.t] > 60) return;
  st[S.bucketsT] = 0;
  const p = site.holes[(st[S.t] >> 4) % site.holes.length], way = site.ways[p.x < site.top.x ? 0 : 1];
  calls(w, ARCH.bucketer, ...comesBy(w, way.x, way.y), { face: 0.25 });
}

function wagon(w: World, site: SledgeSite): void {
  const { state: st, at } = w.sledge!;
  if (st[S.t] === 1) reads(w, 'letterWagon', SAYS.wagon);
  if (st[S.t] === T(3)) say(w, SAYS.water);
  st[S.dt]++;
  const b = w.bodies;
  let left = 0, pull = 0;
  for (let k = 0; k < MAX_HAUL; k++) { const i = st[S.brute + k] - 1; if (i < 0) continue; if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.brute || b.hp[i] <= 0) { st[S.brute + k] = 0; continue; } left++; if (atRope(w, i)) pull++; }
  if (!left) { if (++st[S.brutesT] >= T(SLEDGE.brutesAfter) || st[S.t] < T(2)) { st[S.brutesT] = 0; fetchBrutes(w, site); } }
  if (st[S.does] === SLEDGE_DOES.top) { if (st[S.dt] >= T(SLEDGE.waits)) { does(w, SLEDGE_DOES.slides); st[S.hit] = 0; note(w, EV.sledgeGoes, at[A.x], at[A.y]); } }
  else if (st[S.does] === SLEDGE_DOES.slides) slides(w, site);
  else {
    // nobody at the ropes: it stands where it is
    const all = by(SLEDGE.brutes, w), up = pull ? (SLEDGE.hauls * (0.25 + (0.75 * Math.min(pull, all)) / all)) / 60 : 0;
    if (up && st[S.does] === SLEDGE_DOES.stuck && st[S.dt] > T(2.5)) { does(w, SLEDGE_DOES.hauled); say(w, SAYS.pull); }
    if (st[S.does] === SLEDGE_DOES.hauled) { at[A.v] = -up * 60; at[A.y] = Math.max(site.top.y, at[A.y] - up); if (at[A.y] <= site.top.y) { at[A.v] = 0; does(w, SLEDGE_DOES.top); } }
  }
  fetchBuckets(w, site, Math.ceil(by(SLEDGE.buckets, w) * armyOf(w, site).buckets));
  reachesOut(w);
  const i = st[S.lord] - 1;
  if (i >= 0) at[A.hp] = Math.max(at[A.max] * SLEDGE.half, Math.min(at[A.hp], b.hp[i]));
  if (at[A.hp] <= at[A.max] * SLEDGE.half + 1e-6 || (st[S.open] && st[S.open + 1] && st[S.open + 2])) falls(w, site);
}
/** Through a side with no ice he hits whoever stands close to it. */
function reachesOut(w: World): void {
  const { state: st, at } = w.sledge!, b = w.bodies, i = st[S.lord] - 1, r = SLEDGE.reach;
  if (i < 0) return;
  const at0 = (s: number): boolean => { const k = sledgeSide(w, b.x[s], b.y[s]); return stands(w, s) && k >= 0 && !!st[S.open + k] && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < r.far + b.r[s]; };
  st[S.actT]++;
  if (st[S.act] === ACT.rests) { if (st[S.actT] >= T(r.rest)) st[S.act] = ACT.none; return; }
  if (st[S.act] === ACT.none) {
    if (st[S.does] === SLEDGE_DOES.slides || !canAct(w, i)) return;
    for (let s = 0; s < MAX_SEATS; s++) if (at0(s)) { st[S.act] = ACT.winds; st[S.struck] = 1; st[S.actT] = 0; at[A.face] = b.face[i] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]); return; }
    return;
  }
  b.face[i] = at[A.face];
  if (st[S.actT] < T(r.winds)) return;
  st[S.act] = ACT.rests; st[S.actT] = 0;
  const fx = cosTurns(at[A.face]), fy = sinTurns(at[A.face]);
  note(w, EV.lordSwings, b.x[i], b.y[i], 0, i);
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!at0(s)) continue;
    const dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy) || 1;
    if ((dx * fx + dy * fy) / d > 0.35) strike(w, i, s, r.hurts, r.throws, dx / d, dy / d);
  }
}

/** The sledge falls to pieces, and he gets up out of it in what is left of the ice. */
function falls(w: World, site: SledgeSite): void {
  const { state: st, at } = w.sledge!, b = w.bodies, i = st[S.lord] - 1, r = st[S.reader] - 1;
  recount(w); does(w, SLEDGE_DOES.wreck); goTo(w, SLEDGE_PHASE.foot);
  for (let n = 0; n < N_PIECES; n++) { clear(w, st[S.piece + n] - 1, ARCH.iceWall); st[S.piece + n] = 0; }
  st.fill(0, S.brute, S.brute + MAX_HAUL); st[S.act] = ACT.rests; st[S.actT] = st[S.struck] = 0; at[A.v] = 0;
  at[A.wx] = at[A.x]; at[A.wy] = at[A.y];
  at[A.hp] = Math.min(at[A.hp], at[A.max] * SLEDGE.half); at[A.ice + SIDE.coat] = 1; st[S.open + SIDE.coat] = 0;
  if (i >= 0) { b.hp[i] = at[A.hp]; b.x[i] = at[A.x] + SLEDGE.lands; b.y[i] = Math.min(at[A.y], site.gate.y) - 1.1; }
  if (r >= 0) { b.x[r] = at[A.x] + SLEDGE.lands - 2.1; b.y[r] = Math.min(at[A.y], site.gate.y) - 0.3; }
  note(w, EV.sledgeBreaks, at[A.x], at[A.y]);
  burst(w, at[A.x], at[A.y], EL.ice, 2.6);
}

function foot(w: World, site: SledgeSite): void {
  const { state: st, at } = w.sledge!, b = w.bodies, i = st[S.lord] - 1, g = SLEDGE.swing;
  if (st[S.t] === 1) reads(w, 'letterNot', SAYS.not);
  st[S.dt]++;
  const a = armyOf(w, site);
  if (++st[S.sidesT] >= T(SLEDGE.sides * a.rest) || st[S.t] === T(2)) {
    st[S.sidesT] = 0;
    const n = Math.min(Math.max(1, by(SLEDGE.lot, w) + a.lot), by(SLEDGE.most, w) - enemies(w, ARCH.swarmer));
    for (let k = 0; k < n; k++) { const p = site.ways[2 + (k % 2)] ?? site.ways[k % 2]; calls(w, ARCH.swarmer, ...comesBy(w, p.x, p.y + (k >> 1) * 1.3), { face: 0.25, dmg: SLEDGE.tame }); }
  }
  fetchBuckets(w, site, Math.ceil((by(SLEDGE.buckets, w) * a.buckets) / 3));
  if (i < 0) return;
  at[A.hp] = Math.max(0, Math.min(at[A.hp], b.hp[i] - 1));
  if (at[A.hp] <= 0) { won(w); return; }
  st[S.actT]++;
  if (st[S.daze]) { st[S.daze]--; return; }
  if (!canAct(w, i)) { if (st[S.act] === ACT.winds) { st[S.act] = ACT.rests; st[S.actT] = st[S.struck] = 0; } return; }
  if (st[S.act] === ACT.rests) { if (st[S.actT] >= T(g.rest)) st[S.act] = ACT.none; return; }
  const [s, d] = nearest(w, b.x[i], b.y[i]);
  if (st[S.act] === ACT.none) { if (s >= 0 && d < g.from && !b.root[i]) { st[S.act] = ACT.winds; st[S.struck] = 1; st[S.actT] = 0; at[A.face] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]); } return; }
  // (he follows whoever is nearest for a while, and then the blow goes where it goes)
  if (s >= 0 && st[S.actT] < T(g.winds * g.tracks)) at[A.face] = atan2Turns(b.y[s] - b.y[i], b.x[s] - b.x[i]);
  b.face[i] = at[A.face];
  if (st[S.actT] < T(g.winds)) return;
  st[S.act] = ACT.rests; st[S.actT] = 0;
  const fx = cosTurns(at[A.face]), fy = sinTurns(at[A.face]), [far, wall] = clipRay(w, b.x[i], b.y[i], fx, fy, g.far, TEAM.enemies, true);
  note(w, EV.lordSwings, b.x[i] + fx * far, b.y[i] + fy * far, 0, i);
  for (let q = 0; q < MAX_SEATS; q++) if (stands(w, q) && segDist(b.x[q], b.y[q], b.x[i], b.y[i], b.x[i] + fx * far, b.y[i] + fy * far)[0] < g.wide + b.r[q]) strike(w, i, q, g.hurts, g.throws, fx, fy);
  if (far >= g.far - 1e-6) return;
  if (wall >= 0 && wall < MAX_WALLS) damageWall(w, wall, 9999, 0, b.x[i] + fx * far, b.y[i] + fy * far, 0, 0, i);
  st[S.daze] = T(g.daze);
  if (st[S.open + SIDE.coat]) note(w, EV.iceCracks, b.x[i], b.y[i], SIDE.coat); else loses(w, SIDE.coat, SLEDGE.coat.cracks, true);
}

function won(w: World): void {
  const { state: st, at } = w.sledge!, b = w.bodies, i = st[S.lord] - 1, r = st[S.reader] - 1;
  goTo(w, SLEDGE_PHASE.won); st[S.act] = ACT.none; st[S.daze] = 0; st[S.open + SIDE.coat] = 1; at[A.ice + SIDE.coat] = 0;
  b.hp[i] = b.maxHp[i]; b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = 0; b.kx[i] = b.ky[i] = 0;
  if (r >= 0) { const s = b.x[i] > at[A.x] ? -1 : 1; b.x[r] = b.x[i] + s * 2.4; b.y[r] = b.y[i] + 0.4; b.face[r] = s > 0 ? 0.5 : 0; }
  for (let q = MAX_SEATS; q < MAX_BODIES; q++) if (b.kind[q] === KIND.enemy && ours(w, q)) b.burn[q] = 0;
  raise(w); forgetFalls(w);
  reads(w, 'letterHome', SAYS.home);
}
const raise = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, 1); };

/** Nobody and nothing stands in the sledge. */
function makesRoom(w: World): void {
  const { state: st, at } = w.sledge!, b = w.bodies;
  if (!aboard(w)) return;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (!alive(w, i) || isLord(w, i) || b.arch[i] === ARCH.iceWall && i >= MAX_SEATS) continue;
    const dx = b.x[i] - at[A.x], dy = b.y[i] - at[A.y], ox = SLEDGE.wide + b.r[i] - Math.abs(dx), oy = SLEDGE.long + b.r[i] - Math.abs(dy);
    if (ox <= 0 || oy <= 0) continue;
    const by1 = 14 / 60;
    if (ox <= oy || st[S.does] === SLEDGE_DOES.slides) b.x[i] += (dx < 0 ? -1 : 1) * Math.min(ox, by1); else b.y[i] += (dy < 0 ? -1 : 1) * Math.min(oy, by1);
  }
}

/** Once a tick. True on the tick the room should begin again. */
export function tickSledge(w: World, site: SledgeSite): boolean {
  const { state: st, at } = w.sledge!, b = w.bodies;
  if (st[S.asleep]) { if (st[S.phase] === SLEDGE_PHASE.won) st[S.asleep] = 0; else setSledge(w, site, SLEDGE_PHASE.waits); }
  st[S.t]++;
  tickIce(w); makesRoom(w); tickGate(w, site);
  if (st[S.phase] !== SLEDGE_PHASE.won) tickBuckets(w, job(w, site));
  let up = false, near = false, out = false, played = false, rises = false; // (rises: one alone who gets up by themselves)
  for (let s = 0; s < MAX_SEATS; s++) rises ||= !!w.bodies.downed[s] && risesAlone(w, s);
  for (let s = 0; s < MAX_SEATS; s++) played ||= here(w, s);
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (!played || here(w, s))) {
    up = true;
    if (len(b.x[s] - site.top.x, b.y[s] - (site.top.y + site.gate.y) / 2) < (site.army ? SLEDGE.strays : SLEDGE.leaves)) near = true;
    if (near && b.y[s] < site.gate.y - SLEDGE.begins && b.y[s] > site.top.y - SLEDGE.sees && Math.abs(b.x[s] - site.top.x) < SLEDGE.field) out = true;
  }
  if (st[S.phase] === SLEDGE_PHASE.waits) {
    carry(w);
    if (!out) return false;
    if (st[S.left] > SLEDGE_PHASE.lines) setSledge(w, site, st[S.left]); else { recount(w); goTo(w, SLEDGE_PHASE.lines); st[S.ajar] = st[S.left] = 0; friends(w, site); }
    return false;
  }
  if (st[S.phase] === SLEDGE_PHASE.won) {
    if (st[S.t] === T(5)) say(w, SAYS.pot);
    if (site.army) st[S.ajar] = 1;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && ours(w, i) && !isLord(w, i) && (st[S.t] > T(12) || site.ways.some((p) => len(p.x - b.x[i], p.y - b.y[i]) < 1.6))) b.kind[i] = KIND.none;
    return !site.army && st[S.t] > T(SLEDGE.won);
  }
  st[S.away] = near || !up || (site.army && lordsAfter(w)) ? 0 : st[S.away] + 1; st[S.down] = allDown(w) || (!up && !rises) ? st[S.down] + 1 : 0;
  if (site.army && st[S.away] > T(SLEDGE.gone)) { const p = st[S.phase]; setSledge(w, site, SLEDGE_PHASE.waits); st[S.left] = p; return false; }
  if (!site.army && (st[S.down] > T(SLEDGE.down) || st[S.away] > T(SLEDGE.away))) {
    const fell = st[S.down] > T(SLEDGE.down);
    raise(w); forgetFalls(w); setSledge(w, site, st[S.phase]); st[S.again] = fell ? 1 : 0;
    return false;
  }
  letOut(w, site);
  if (st[S.phase] === SLEDGE_PHASE.lines) { lines(w, site); fetchBuckets(w, site, 1); } else if (st[S.phase] === SLEDGE_PHASE.wagon) wagon(w, site); else foot(w, site);
  const i = st[S.lord] - 1;
  if (i >= 0 && st[S.phase] !== SLEDGE_PHASE.won) { b.maxHp[i] = at[A.max]; b.hp[i] = Math.max(1, at[A.hp]) + (aboard(w) ? 0 : 1); if (aboard(w)) b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = 0; }
  carry(w);
  return false;
}
/** Body i's slot has somebody new in it. */
export function sledgeForgets(w: World, i: number): void {
  const st = w.sledge?.state;
  if (!st) return;
  for (const k of [S.lord, S.reader]) if (st[k] === i + 1) st[k] = 0;
  for (let k = S.member; k < S.said; k++) if (st[k] === i + 1) st[k] = 0;
}
