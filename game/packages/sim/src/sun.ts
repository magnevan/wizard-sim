/**
 * The last fight of "The spare sun": the high priest of the sun cult in the light of an old Fire well, beside the pit his people opened to get at it.
 *
 * Light falls on him from three big mirrors round the pit. While any of it reaches him nothing hurts him, and it burns whoever else is in its way.
 *
 * 1. Round the mirrors. Each breaks like anything else, in any order, and has a priest beside it (Fire, Life or Shield: casters.ts), who comes for the
 *    party once it is gone. A wall that somebody raises stops the light too, until the light has eaten through it, as fast for one light as for three. While a mirror stands he keeps half his
 *    health. He marks the ground under a wizard, and light comes down there.
 * 2. With the last mirror gone the pit is the only light. He comes down and goes round its edge, and every so often holds the pit's light behind
 *    him: it shields him, and goes on past him over the field. A wall between him and the pit takes it from him and leaves him blind for a while.
 *
 * Nobody dies here: a beaten cultist throws off his hood and runs. With everybody down the round starts over; with everybody away for long enough, one broken mirror stands again too, a cracked one.
 * The place is a SunSite, so that the fight stands wherever a story puts a pit. why: design/2026-12-30-the-priest-in-the-light
 */
import { ARCH } from './archetypes';
import { canAct } from './cast';
import { giveElement } from './casters';
import { BODY, CASTING, T } from './config';
import { EL, N_EL } from './elements';
import type { FolkLine } from './folk';
import { angleDiff, len } from './geom';
import { addKnock, applyHit } from './hit';
import type { Rest } from './mode';
import { moment, momentAgain, momentNow, momentRan, type MomentName } from './moment';
import { hitOpts, stored } from './payload';
import { getUp } from './rally';
import { allDown, forgetFalls, here, risesAlone } from './sink';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { clipRay, damageWall, isField, segDist } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TEAM, TERRAIN, alive, type World } from './world';

export const SUN = {
  /** u from the pit's middle to its rim. */
  rim: 7,
  /** His health for one wizard, and × it, and × a mirror's, by how many there are. The share he keeps while a mirror stands. */
  hp: 620, party: [1, 1.4, 1.7, 2] as readonly number[], half: 0.5,
  /** What a mirror stands, and × that for one that came cracked. */
  mirror: 210, cracked: 0.5,
  /** The light: u to either side of its middle, s between two burns and each one's Fire in runes, × that for his own people; s it takes through a wall. */
  beam: { wide: 0.6, every: 0.25, burns: 0.3, own: 0.6, eats: 3 },
  /** He calls light down: s between two, at the mirrors and at the pit; s it is marked; u round the mark; its Fire in runes, u/s it throws. How many at once at the pit, u apart, away from him. */
  falls: { rest: 5.2, sooner: 4.4, warns: 1.25, r: 1.9, hurts: 1.7, throws: 7, row: 3, apart: 3.4 },
  /** At the pit's edge: u from the pit's middle that he goes, turns of the way round he looks ahead, u from him that somebody has to be for him to stay. */
  edge: { r: 8.7, ahead: 0.06, near: 2.2 },
  /** He holds the pit's light: s between two, until it comes and that it lasts; u past him that it goes, turns a second he takes it round at. s he is blind when it is taken from him, and × what he takes then. */
  holds: { rest: 9, warns: 1.3, lasts: 5, far: 13, turns: 0.042, blind: 4, opens: 1.5 },
  /** His people, while somebody is there: s between two lots, and after a mirror breaks, how many in each and how many there may be, by wizards; every how many-th lot brings a big one. Their share of a cultist's health. */
  lot: { rest: 15, n: [2, 3, 4, 4] as readonly number[], most: [4, 6, 7, 8] as readonly number[], big: 3, hp: 0.8 },
  /** A priest's share of a masked priest's health. */
  priest: 0.8,
  /** One who has had enough: u/s he runs, and the longest he does, s. */
  runs: { speed: 6.4, most: 9 },
  /** It begins this many u from the pit's middle, or once a mirror or its priest is hurt; u that is away, s of that, and with everybody down, till the round starts over; s after it is won until the room does. */
  begins: 19, leaves: 32, away: 30, down: 2.5, won: 26,
  /** s from the end (or into its moment, where all stands still for it) that the lid goes on, that it takes, and into that moment that he speaks. */
  lid: { from: 1, takes: 4, speaks: 4.7 },
  /** Once it lies shut: s until he gets up and goes, and u/s that he walks. s between two who say something as they run. */
  goes: { after: 12.5, speed: 2.6 }, hats: 9,
} as const;
export const SUN_PHASE = { waits: 0, light: 1, edge: 2, won: 3 } as const;
/** What he does with the pit's light: nothing, reaches for it, holds it, or is blind because it was taken from him. */
export const HOLDS = { none: 0, warns: 1, on: 2, blind: 3 } as const;
export const MIRRORS = 3;
/** The element of the priest beside each mirror. */
const PRIESTS = [EL.fire, EL.life, EL.shield] as const;

interface Spot { readonly x: number; readonly y: number }
export interface SunSite {
  readonly pit: Spot;
  /** The platform he stands on while the mirrors do. */ readonly dais: Spot;
  /** The mirrors, and where the priest of each keeps to. */ readonly mirrors: readonly Spot[]; readonly posts: readonly Spot[];
  /** Where his people come from, and run to. */ readonly ways: readonly Spot[];
  /** What he goes off towards once it is over; without it, by the nearest way. */ readonly home?: Spot;
}

const MARKS = 4;
const S = {
  phase: 0, t: 1, party: 2, priest: 3, /** Any light on him now. */ lit: 4, fallT: 5, holds: 6, holdT: 7, restT: 8, lotT: 9, lots: 10, away: 11, down: 12, line: 13, lineAt: 14,
  /** Per mirror: its body + 1, and its priest's; it has been broken; it came cracked; ticks its light has been stopped. */
  mirror: 15, by: 15 + MIRRORS, broken: 15 + 2 * MIRRORS, cracked: 15 + 3 * MIRRORS, wall: 15 + 4 * MIRRORS,
  /** Per mark: ticks since he made it, or 0. */
  mark: 15 + 5 * MIRRORS, said: 15 + 5 * MIRRORS + MARKS, /** How often he has called light down. */ calls: 31 + 5 * MIRRORS + MARKS, /** The round has started over with nobody there, and waits for somebody to come. */ quiet: 32 + 5 * MIRRORS + MARKS,
  /** The lid went on while everything stood still for it: 1, or 2 if they went on before he had spoken. */ lidded: 33 + 5 * MIRRORS + MARKS, /** What the last of his people to say something said (HATS), and who it was. */ hat: 34 + 5 * MIRRORS + MARKS, hatBy: 35 + 5 * MIRRORS + MARKS, size: 36 + 5 * MIRRORS + MARKS,
} as const;
const A = { hp: 0, max: 1, /** How far each mirror's light gets, u, and the pit's. */ reach: 2, turn: 3 + MIRRORS, mark: 4 + MIRRORS, size: 4 + MIRRORS + MARKS * 2 } as const;
/** `ran`: per body, the ticks since a cultist threw off his hood; `was`: what he was. */
/** `land`: what is only on a land (sun-land.ts), and `way`: per body, which way one runs there. */
export interface Sun { state: Int32Array; at: Float64Array; ran: Int32Array; was: Uint8Array; land: Int32Array; way: Float64Array }
/** w.sun.land slots: the spade by the road (SPADE), which side of them the party came from; what was said last, when and by whom; when somebody last ran with a word, and how many have; whether the pit's people stand there, and else how its fight was left (`cracked`: which mirrors were, bits); and the morning (DAWN). */
export const SUN_LAND = { spade: 0, offered: 1, line: 2, lineAt: 3, who: 4, hatAt: 5, hats: 6, laid: 7, phase: 8, stand: 9, dawn: 10, /** by seat */ side: 11, cracked: 11 + MAX_SEATS, size: 12 + MAX_SEATS } as const;
/** Has the sun come up for those who waited for it on the hill (DAWN.up)? */
export const sunRose = (w: World): boolean => w.sun?.land[SUN_LAND.dawn] === 2;
export const newSun = (): Sun => ({ state: new Int32Array(S.size), at: new Float64Array(A.size), ran: new Int32Array(MAX_BODIES), was: new Uint8Array(MAX_BODIES), land: new Int32Array(SUN_LAND.size), way: new Float64Array(MAX_BODIES) });

const PRIEST = 'The high priest', CULTIST = 'A cultist', STANDS = 3.4;
export const SUN_SAYS: readonly (readonly [who: string, text: string])[] = [
  ['', ''], [PRIEST, "The sun is going out! But we've found the spare!"], [PRIEST, 'It keeps me safe. It loves me!'], [PRIEST, 'That was brass! Do you know what brass costs?'],
  [PRIEST, 'More light! Turn them to me!'], [PRIEST, 'Then I go down to it myself.'], [PRIEST, 'Look at it! Look at it!'], [PRIEST, 'Where did it go?'],
  [PRIEST, "It's dark. …Is it dark for everybody?"], [CULTIST, ''], [PRIEST, 'You came back! So did the mirror.'],
];
/** What somebody says who has thrown off the hood, at the pit and anywhere on its land, by turns. */
export const HATS = ['I only came for the hat!', "I'm only a baker!", 'My mother told me not to join things!', "Is it over? I've left something in the oven!", 'Keep the hood! It itches!', 'I thought it was a choir!', "They said there'd be soup!", "I've got a cold as well!"] as const;
const SAYS = { spare: 1, safe: 2, brass: 3, more: 4, down: 5, look: 6, gone: 7, dark: 8, hat: 9, again: 10 } as const;
const MOMENTS_HERE = ['sunLit', 'sunDown', 'sunLid'] as const satisfies readonly MomentName[];

const st = (w: World): Int32Array => w.sun!.state;
const by = (list: readonly number[], w: World): number => list[Math.max(0, Math.min(3, st(w)[S.party] - 1))];
const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
const note = (w: World, ev: number, x: number, y: number, amount = 0, who = -1): void => { w.events.push({ tick: w.clock[0], kind: 'note', who, x, y, amount, ev }); };
const burst = (w: World, x: number, y: number, look: number, amount: number): void => { w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x, y, amount, look }); };
function say(w: World, line: number, again = false): void { const q = st(w); if (q[S.said + line] && !again) return; q[S.said + line] = 1; q[S.line] = line; q[S.lineAt] = w.clock[0]; }
const fire = new Uint8Array(N_EL); fire[EL.fire - 1] = 1;
const FIRE = stored(fire, 0, 0, 0, EL.fire);

/** Whoever belongs to this fight on a land, where others are about too: he has no stop (w.trip.stop), and this for his place there. */
const SUN_TAG = 98;
const calls = (...a: Parameters<typeof spawnEnemy>): number => { const i = spawnEnemy(...a), w = a[0]; if (i >= 0 && w.trip) { w.trip.stop[i] = 0; w.trip.place[i] = SUN_TAG; } return i; };
const ours = (w: World, i: number): boolean => i >= MAX_SEATS && (!w.trip || (!w.trip.stop[i] && w.trip.place[i] === SUN_TAG));

// ---- reading it ----

export interface SunNow {
  phase: number; t: number; /** The high priest's body, or -1; the share of his health he has; light is on him. */ priest: number; hp: number; lit: boolean;
  mirrors: readonly { /** -1: broken. */ body: number; /** What is left of it. */ whole: number; cracked: boolean; /** u its light gets, and whether that is all the way. */ reach: number; stopped: boolean }[];
  /** s since he last called light down. */ called: number;
  /** What he does with the pit's light (HOLDS), for how many s; which way it goes, turns; u it reaches from the pit's middle. */ holds: number; holdT: number; turn: number; reach: number;
  /** Where light is about to come down: 0 to 1. */ marks: readonly { x: number; y: number; k: number }[];
  /** How far the lid is on: 0 to 1; and s since it lies shut, less than 0 before that. */ lid: number; shut: number;
}
export function sunNow(w: World): SunNow | null {
  if (!w.sun) return null;
  const { state: q, at } = w.sun, b = w.bodies, on = moment(w), lid = SUN.lid.from + SUN.lid.takes;
  // (s since the end, as the lid goes by them: what comes after its moment is counted from where the lid lies shut, and without one from where he has said how dark it is)
  const over = q[S.phase] !== SUN_PHASE.won ? 0 : on?.name === 'sunLid' ? Math.min(on.t, lid) : q[S.lidded] ? lid + Math.max(0, q[S.t] / 60 - (q[S.lidded] === 2 ? STANDS : 0)) : Math.max(Math.min(q[S.t] / 60, lid), q[S.t] / 60 - STANDS);
  return {
    phase: q[S.phase], t: q[S.t], priest: q[S.priest] - 1, hp: at[A.max] ? at[A.hp] / at[A.max] : 1, lit: !!q[S.lit],
    mirrors: Array.from({ length: MIRRORS }, (_, k) => { const i = q[S.mirror + k] - 1; return { body: i, whole: i < 0 ? 0 : b.hp[i] / b.maxHp[i], cracked: !!q[S.cracked + k], reach: at[A.reach + k], stopped: q[S.wall + k] > 0 }; }),
    called: q[S.fallT] / 60,
    holds: q[S.holds], holdT: q[S.holdT] / 60, turn: at[A.turn], reach: at[A.reach + MIRRORS],
    marks: Array.from({ length: MARKS }, (_, k) => ({ x: at[A.mark + k * 2], y: at[A.mark + k * 2 + 1], k: q[S.mark + k] / T(SUN.falls.warns) })).filter((m) => m.k > 0),
    lid: Math.max(0, Math.min(1, (over - SUN.lid.from) / SUN.lid.takes)), shut: over - lid,
  };
}
export const sunOn = (w: World): boolean => !!w.sun && (st(w)[S.phase] === SUN_PHASE.light || st(w)[S.phase] === SUN_PHASE.edge);
export const isSunPriest = (w: World, i: number): boolean => !!w.sun && i >= MAX_SEATS && st(w)[S.priest] === i + 1;
const mirrorOf = (w: World, i: number): number => { if (w.sun) for (let k = 0; k < MIRRORS; k++) if (i >= MAX_SEATS && st(w)[S.mirror + k] === i + 1) return k; return -1; };
/** Nothing hurts him in the light, nor before it begins and once he is beaten. */
export const sunShut = (w: World, i: number): boolean => isSunPriest(w, i) && (!!st(w)[S.lit] || !sunOn(w));
/** The share of a blow he takes. */
export const sunTakes = (w: World, i: number): number => (isSunPriest(w, i) && st(w)[S.holds] === HOLDS.blind ? SUN.holds.opens : 1);
/** Nobody of this fight dies: he is beaten, a mirror breaks, and the others throw off their hoods. */
export const sunSpares = (w: World, i: number): boolean => !!w.sun && ours(w, i) && (isSunPriest(w, i) || mirrorOf(w, i) >= 0 || quits(w, i));
/** Is body i one of the cult, who all run once they have had enough? */
export const quits = (w: World, i: number): boolean => { const a = w.bodies.arch[i]; return w.bodies.kind[i] === KIND.enemy && (a === ARCH.cultist || a === ARCH.cultBruiser || a === ARCH.cultPriest); };
/** A cultist without his hood: s since he threw it off and what he was, or undefined. */
export const hoodless = (w: World, i: number): { t: number; was: number } | undefined => (w.sun?.ran[i] ? { t: w.sun.ran[i] / 60, was: w.sun.was[i] } : undefined);

/** What one of them says now. */
export function sunLine(w: World): FolkLine | undefined {
  if (!w.sun) return undefined;
  const q = st(w), on = moment(w), name = on?.name;
  let line = q[S.line], key = `sun-${line}-${q[S.lineAt]}`;
  if (name === 'sunLit') line = SAYS.spare; else if (name === 'sunDown') line = SAYS.down; else if (name === 'sunLid') { if (on!.t < SUN.lid.speaks) return undefined; line = SAYS.dark; }
  else if (!line || w.clock[0] - q[S.lineAt] >= T(STANDS)) return undefined;
  if (on) key = `sun-m-${line}`;
  const [who, text] = SUN_SAYS[line], i = who === PRIEST ? q[S.priest] - 1 : w.sun.ran[q[S.hatBy]] ? q[S.hatBy] : -1;
  return i < 0 ? undefined : { key, who, text: text || HATS[q[S.hat]], body: i, at: [w.bodies.x[i], w.bodies.y[i]] };
}

// ---- the light ----

/** Everybody but him in a stretch of light burns. */
function burns(w: World, x1: number, y1: number, x2: number, y2: number): void {
  const b = w.bodies, i0 = st(w)[S.priest] - 1;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (!alive(w, i) || i === i0 || (i < MAX_SEATS ? !stands(w, i) : b.kind[i] === KIND.enemy && !quits(w, i))) continue;
    if (segDist(b.x[i], b.y[i], x1, y1, x2, y2)[0] < SUN.beam.wide + b.r[i]) applyHit(w, i, FIRE.counts, 0, hitOpts(FIRE, i0, SUN.beam.burns * (i < MAX_SEATS ? 1 : SUN.beam.own)));
  }
}
/** Light eats at wall k that stops it, at (x, y): rock and ice by what they stand, a barrier by its holder's Concentration. */
function eats(w: World, k: number, x: number, y: number): void {
  if (k < 0 || k >= MAX_WALLS) return;
  damageWall(w, k, ((isField(w, k) ? CASTING.concMax / CASTING.barrierBlow : w.walls.maxHp[k]) * SUN.beam.every) / SUN.beam.eats, 0, x, y, 0, 0, st(w)[S.priest] - 1);
}
/** How far light from (x, y) gets towards (tx, ty), burning as it goes, and eating at what stops it unless that is in `eaten` already. True if it gets there. */
function shines(w: World, slot: number, x: number, y: number, tx: number, ty: number, burn: boolean, eaten: number[] = []): boolean {
  const d = len(tx - x, ty - y) || 1, dx = (tx - x) / d, dy = (ty - y) / d, [far, k] = clipRay(w, x, y, dx, dy, d, TEAM.enemies);
  w.sun!.at[A.reach + slot] = far;
  if (burn) { burns(w, x, y, x + dx * far, y + dy * far); if (!eaten.includes(k)) { eaten.push(k); eats(w, k, x + dx * far, y + dy * far); } }
  return far >= d - 1e-6;
}
function tickLight(w: World, site: SunSite): void {
  const { state: q, at } = w.sun!, b = w.bodies, i = q[S.priest] - 1, burn = w.clock[0] % T(SUN.beam.every) === 0 && sunOn(w), eaten: number[] = [];
  q[S.lit] = 0;
  if (i < 0) return;
  for (let k = 0; k < MIRRORS; k++) {
    if (!q[S.mirror + k]) { at[A.reach + k] = 0; q[S.wall + k] = 0; continue; }
    if (shines(w, k, site.mirrors[k].x, site.mirrors[k].y, b.x[i], b.y[i], burn, eaten)) { q[S.lit] = 1; q[S.wall + k] = 0; } else q[S.wall + k]++;
  }
  at[A.reach + MIRRORS] = 0;
  if (q[S.holds] !== HOLDS.on) return;
  // out of the pit, to him, and on past him
  const fx = cosTurns(at[A.turn]), fy = sinTurns(at[A.turn]);
  if (!shines(w, MIRRORS, site.pit.x, site.pit.y, b.x[i], b.y[i], false)) { blinds(w); return; }
  q[S.lit] = 1;
  const reach = SUN.edge.r + SUN.holds.far, x = site.pit.x + fx * SUN.rim, y = site.pit.y + fy * SUN.rim;
  shines(w, MIRRORS, x, y, site.pit.x + fx * reach, site.pit.y + fy * reach, burn);
  at[A.reach + MIRRORS] += SUN.rim;
}
/** The pit's light is taken from him. */
function blinds(w: World): void {
  const q = st(w), i = q[S.priest] - 1;
  q[S.holds] = HOLDS.blind; q[S.holdT] = 0; q[S.lit] = 0;
  note(w, EV.sunBlind, w.bodies.x[i], w.bodies.y[i], 0, i); say(w, SAYS.gone, true);
}

/** Marks the ground at (x, y). */
function marks(w: World, x: number, y: number): void {
  const { state: q, at } = w.sun!;
  for (let k = 0; k < MARKS; k++) if (!q[S.mark + k]) { q[S.mark + k] = 1; at[A.mark + k * 2] = x; at[A.mark + k * 2 + 1] = y; note(w, EV.sunMark, x, y); return; }
}
function tickMarks(w: World): void {
  const { state: q, at } = w.sun!, b = w.bodies, f = SUN.falls;
  for (let k = 0; k < MARKS; k++) {
    if (!q[S.mark + k] || ++q[S.mark + k] < T(f.warns)) continue;
    q[S.mark + k] = 0;
    const x = at[A.mark + k * 2], y = at[A.mark + k * 2 + 1];
    note(w, EV.sunFalls, x, y);
    for (let i = 0; i < MAX_BODIES; i++) {
      if (i < MAX_SEATS ? !stands(w, i) : !alive(w, i) || !quits(w, i) || !ours(w, i)) continue;
      const dx = b.x[i] - x, dy = b.y[i] - y, d = len(dx, dy);
      if (d > f.r + b.r[i]) continue;
      applyHit(w, i, FIRE.counts, 0, hitOpts(FIRE, q[S.priest] - 1, f.hurts * (i < MAX_SEATS ? 1 : SUN.beam.own)));
      if (d > 0.05) addKnock(w, i, dx / d, dy / d, f.throws);
    }
  }
}
function nearest(w: World, x: number, y: number, not = -1): number {
  let s = -1, d = Infinity;
  for (let k = 0; k < MAX_SEATS; k++) if (k !== not && stands(w, k)) { const e = len(w.bodies.x[k] - x, w.bodies.y[k] - y); if (e < d) { d = e; s = k; } }
  return s;
}
/** By turns under each wizard who hasn't gone off; at the pit in a row that runs away from him. */
function callsLight(w: World, site: SunSite, row: number): void {
  const q = st(w), b = w.bodies, i = q[S.priest] - 1, who: number[] = [];
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && len(b.x[s] - site.pit.x, b.y[s] - site.pit.y) < SUN.leaves) who.push(s);
  if (!who.length) return;
  const n = q[S.calls]++, s = who[n % who.length], dx = b.x[s] - b.x[i], dy = b.y[s] - b.y[i], d = len(dx, dy) || 1;
  b.face[i] = atan2Turns(dy, dx);
  for (let k = 0; k < row; k++) marks(w, b.x[s] + (dx / d) * SUN.falls.apart * k, b.y[s] + (dy / d) * SUN.falls.apart * k);
  if (row === 1 && who.length > 2) { const o = who[(n + 1) % who.length]; marks(w, b.x[o], b.y[o]); }
}

// ---- his people ----

/** Whoever has had enough: his hood comes off, and he is nobody's enemy from here on. */
export function throwsHood(w: World, i: number): void {
  const { ran, was, state: q } = w.sun!, b = w.bodies;
  was[i] = b.arch[i]; ran[i] = 1;
  b.kind[i] = KIND.ally; b.team[i] = TEAM.players; b.arch[i] = ARCH.runaway; b.hp[i] = b.maxHp[i] = 999;
  b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.wet[i] = b.chill[i] = b.root[i] = 0; b.kx[i] = b.ky[i] = 0; b.ai[i] = b.aiT[i] = 0;
  if (w.magic) w.magic.el[i] = w.magic.cast[i] = 0;
  for (let k = 0; k < MIRRORS; k++) if (q[S.by + k] === i + 1) q[S.by + k] = 0;
  note(w, EV.hoodOff, b.x[i], b.y[i], was[i], i); if (ours(w, i) && (!q[S.line] || w.clock[0] - q[S.lineAt] >= T(STANDS))) { const k = nextHat(w); if (k >= 0) { q[S.hat] = k; q[S.hatBy] = i; say(w, SAYS.hat, true); } }
}
/** Which of HATS one who runs says now, or -1: somebody has only just said something. */
export function nextHat(w: World): number {
  const l = w.sun!.land, at = l[SUN_LAND.hatAt];
  if (at && w.clock[0] - at <= T(SUN.hats)) return -1;
  l[SUN_LAND.hatAt] = w.clock[0];
  return l[SUN_LAND.hats]++ % HATS.length;
}
/** One step of body i's way off to `to`, `d` u from it, round the pit if that lies in the way. */
function strides(w: World, site: SunSite, i: number, to: Spot, d: number, speed: number): void {
  const b = w.bodies, step = Math.min(d, (speed * BODY.pace) / 60), dx = (to.x - b.x[i]) / d, dy = (to.y - b.y[i]) / d;
  let x = b.x[i] + dx * step, y = b.y[i] + dy * step;
  const px = x - site.pit.x, py = y - site.pit.y, e = len(px, py) || 1, out = SUN.rim + 1;
  if (e < out) { x = site.pit.x + (px / e) * out; y = site.pit.y + (py / e) * out; }
  b.face[i] = atan2Turns(y - b.y[i], x - b.x[i]); b.x[i] = x; b.y[i] = y;
}
/** The way off nearest to a point, and how far it is from body i. */
function wayBy(w: World, site: SunSite, i: number, p: Spot): [Spot, number] {
  let to = site.ways[0], d = Infinity;
  for (const q of site.ways) { const e = len(q.x - p.x, q.y - p.y); if (e < d) { d = e; to = q; } }
  return [to, len(to.x - w.bodies.x[i], to.y - w.bodies.y[i])];
}
function tickRuns(w: World, site: SunSite): void {
  const { ran } = w.sun!, b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] === KIND.enemy && ours(w, i) && quits(w, i) && b.hp[i] <= 1) { throwsHood(w, i); continue; }
    if (!ran[i] || !ours(w, i)) continue;
    ran[i]++;
    const [to, d] = wayBy(w, site, i, { x: b.x[i], y: b.y[i] });
    if (d < 0.6 || ran[i] > T(SUN.runs.most)) { b.kind[i] = KIND.none; ran[i] = 0; continue; }
    // (a moment to get it off, and then round the pit if that lies in the way)
    if (ran[i] < T(0.5)) continue;
    strides(w, site, i, to, d, SUN.runs.speed);
  }
}
/** It is over, the lid lies shut and he has said what he had to: he gets up and goes. */
function goesOff(w: World, site: SunSite): void {
  const q = st(w), b = w.bodies, i = q[S.priest] - 1;
  if (i < 0 || sunNow(w)!.shut < SUN.goes.after) return;
  const [to, d] = wayBy(w, site, i, site.home ?? { x: b.x[i], y: b.y[i] });
  // (on a land he waits there until nobody looks: sun-land.ts)
  if (d < 0.6) { if (!w.trip) { b.kind[i] = KIND.none; q[S.priest] = 0; } } else strides(w, site, i, to, d, SUN.goes.speed);
}
const cultists = (w: World): number => { let n = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && ours(w, i) && (w.bodies.arch[i] === ARCH.cultist || w.bodies.arch[i] === ARCH.cultBruiser)) n++; return n; };
function fetches(w: World, site: SunSite): void {
  const q = st(w);
  if (q[S.away] || ++q[S.lotT] < T(SUN.lot.rest)) return;
  q[S.lotT] = 0; q[S.lots]++;
  const n = Math.min(by(SUN.lot.n, w), by(SUN.lot.most, w) - cultists(w)), p = site.ways[q[S.lots] % site.ways.length];
  for (let k = 0; k < n; k++) calls(w, k === 0 && q[S.lots] % SUN.lot.big === 0 ? ARCH.cultBruiser : ARCH.cultist, p.x + ((k % 3) - 1) * 1.2, p.y + Math.floor(k / 3) * 1.2, { hpMult: SUN.lot.hp });
}

// ---- the fight ----

const goTo = (w: World, phase: number): void => { const q = st(w); q[S.phase] = phase; q[S.t] = q[S.line] = 0; };
const partyNow = (w: World): number => Math.max(1, Array.from({ length: MAX_SEATS }, (_, s) => s).filter((s) => w.seats.active[s] && (here(w, s) || !w.wilds)).length);
/** Whoever has come or gone counts from the next round on; he keeps the share of his health he has. */
function recount(w: World): void {
  const { state: q, at } = w.sun!, was = by(SUN.party, w);
  q[S.party] = partyNow(w);
  const k = by(SUN.party, w) / was; at[A.max] *= k; at[A.hp] *= k;
  shows(w);
}
/** His body has 1 more than is left of him, so that no blow kills it. */
function shows(w: World): void { const { state: q, at } = w.sun!, i = q[S.priest] - 1; if (i >= 0) { w.bodies.maxHp[i] = at[A.max]; w.bodies.hp[i] = at[A.hp] + 1; } }
/** What is left of him after this tick's blows. */
const left = (w: World): number => Math.min(w.sun!.at[A.hp], w.bodies.hp[st(w)[S.priest] - 1] - 1);
function raises(w: World, site: SunSite, k: number): void {
  const q = st(w), m = site.mirrors[k], p = site.posts[k], hp = SUN.mirror * by(SUN.party, w);
  const i = calls(w, ARCH.mirror, m.x, m.y, { hp, face: atan2Turns(site.dais.y - m.y, site.dais.x - m.x) });
  if (i >= 0 && q[S.cracked + k]) w.bodies.hp[i] = hp * SUN.cracked;
  q[S.mirror + k] = i + 1; q[S.broken + k] = 0;
  if (q[S.by + k]) return;
  const c = calls(w, ARCH.cultPriest, p.x, p.y, { hpMult: SUN.priest * by(SUN.party, w), face: 0.25 });
  q[S.by + k] = c + 1;
  if (c >= 0) giveElement(w, c, PRIESTS[k], 2 + k);
}
function wipe(w: World): void {
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i) && (w.bodies.kind[i] === KIND.enemy || w.sun!.ran[i])) { w.bodies.kind[i] = KIND.none; w.sun!.ran[i] = w.sun!.was[i] = 0; if (w.trip) w.trip.place[i] = 0; }
}
/** Everything as phase `p` begins with; `stand`: which mirrors do (bits), `cracked`: which of them came that way. */
export function setSun(w: World, site: SunSite, p: number, stand = p === SUN_PHASE.edge || p === SUN_PHASE.won ? 0 : 7, cracked = 0): void {
  const { state: q, at } = w.sun!;
  wipe(w); q.fill(0); at.fill(0);
  q[S.party] = partyNow(w); goTo(w, p);
  at[A.max] = SUN.hp * by(SUN.party, w); at[A.hp] = at[A.max] * (p === SUN_PHASE.edge ? SUN.half : 1);
  q[S.priest] = calls(w, ARCH.sunpriest, site.dais.x, site.dais.y, { hp: at[A.max], face: 0.25 }) + 1;
  for (let k = 0; k < MIRRORS; k++) { q[S.cracked + k] = (cracked >> k) & 1; if (stand & (1 << k)) raises(w, site, k); else q[S.broken + k] = 1; }
  if (p === SUN_PHASE.waits) momentAgain(w, MOMENTS_HERE); else q[S.lotT] = T(SUN.lot.rest - 3);
  shows(w); tickLight(w, site); holdsHim(w, site);
}
/** Everything stops for him, if it can; if not he says it all the same. */
function acts(w: World, name: MomentName, line: number): boolean {
  const from = nearest(w, w.bodies.x[st(w)[S.priest] - 1], w.bodies.y[st(w)[S.priest] - 1]);
  if (from >= 0 && momentNow(w, name, st(w)[S.priest] - 1, from)) return true;
  say(w, line);
  return false;
}
/** On his platform he stays where he is; at the pit he does while he has its light. */
function holdsHim(w: World, site: SunSite): void {
  const { state: q, at } = w.sun!, b = w.bodies, i = q[S.priest] - 1;
  if (i < 0) return;
  const p = q[S.phase], put = (x: number, y: number): void => { b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; };
  if (p === SUN_PHASE.waits || p === SUN_PHASE.light) put(site.dais.x, site.dais.y);
  else if (p === SUN_PHASE.edge && (q[S.holds] === HOLDS.warns || q[S.holds] === HOLDS.on)) { put(site.pit.x + cosTurns(at[A.turn]) * SUN.edge.r, site.pit.y + sinTurns(at[A.turn]) * SUN.edge.r); b.face[i] = at[A.turn]; }
  if (q[S.lit]) b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = b.wet[i] = b.chill[i] = 0;
}

function light(w: World, site: SunSite): void {
  const { state: q, at } = w.sun!, b = w.bodies, i = q[S.priest] - 1;
  let up = 0;
  for (let k = 0; k < MIRRORS; k++) {
    const m = q[S.mirror + k] - 1;
    if (m < 0) continue;
    if (b.hp[m] > 1) { up++; b.frozen[m] = b.stun[m] = b.down[m] = b.wet[m] = b.chill[m] = b.root[m] = 0; b.x[m] = site.mirrors[k].x; b.y[m] = site.mirrors[k].y; continue; }
    b.kind[m] = KIND.none; q[S.mirror + k] = 0; q[S.broken + k] = 1; q[S.by + k] = 0; q[S.lotT] = 0;
    note(w, EV.mirrorBreaks, site.mirrors[k].x, site.mirrors[k].y, k); burst(w, site.mirrors[k].x, site.mirrors[k].y, EL.fire, 1.6); say(w, SAYS.brass);
  }
  if (!up) { at[A.hp] = Math.max(at[A.max] * SUN.half, left(w)); recount(w); goTo(w, SUN_PHASE.edge); q[S.lit] = q[S.fallT] = 0; q[S.restT] = T(SUN.holds.rest - 4); return; }
  const half = at[A.max] * SUN.half;
  if (at[A.hp] > half && left(w) <= half) say(w, SAYS.more);
  at[A.hp] = Math.max(half, left(w));
  if (q[S.t] === T(12)) say(w, SAYS.safe);
  if (++q[S.fallT] >= T(SUN.falls.rest) && canAct(w, i)) { q[S.fallT] = 0; callsLight(w, site, 1); }
  fetches(w, site);
}

const turnTo = (w: World, site: SunSite, s: number): number => atan2Turns(w.bodies.y[s] - site.pit.y, w.bodies.x[s] - site.pit.x);
function edge(w: World, site: SunSite): void {
  const { state: q, at } = w.sun!, b = w.bodies, i = q[S.priest] - 1, h = SUN.holds;
  if (q[S.t] === 1) acts(w, 'sunDown', SAYS.down);
  fetches(w, site);
  if (i < 0) return;
  at[A.hp] = Math.max(0, left(w));
  if (at[A.hp] <= 0) { won(w); return; }
  const s = nearest(w, b.x[i], b.y[i]);
  q[S.holdT]++;
  if (q[S.holds] === HOLDS.blind) { if (q[S.holdT] >= T(h.blind)) { q[S.holds] = HOLDS.none; q[S.restT] = 0; } return; }
  if (q[S.holds] === HOLDS.warns) { if (q[S.holdT] >= T(h.warns)) { q[S.holds] = HOLDS.on; q[S.holdT] = 0; note(w, EV.sunHeld, b.x[i], b.y[i], 0, i); say(w, SAYS.look, true); } return; }
  if (q[S.holds] === HOLDS.on) {
    if (q[S.holdT] >= T(h.lasts)) { q[S.holds] = HOLDS.none; q[S.restT] = 0; return; }
    if (s >= 0) { const d = angleDiff(turnTo(w, site, s), at[A.turn]), most = h.turns / 60; at[A.turn] += Math.max(-most, Math.min(most, d)); }
    return;
  }
  if (!canAct(w, i)) return;
  if (++q[S.restT] >= T(h.rest) && s >= 0 && len(b.x[i] - site.pit.x, b.y[i] - site.pit.y) < SUN.edge.r + 1.2) { q[S.holds] = HOLDS.warns; q[S.holdT] = 0; at[A.turn] = atan2Turns(b.y[i] - site.pit.y, b.x[i] - site.pit.x); note(w, EV.sunMark, b.x[i], b.y[i], 1, i); return; }
  if (++q[S.fallT] >= T(SUN.falls.sooner)) { q[S.fallT] = 0; callsLight(w, site, SUN.falls.row); }
}
function won(w: World): void {
  const { state: q, at } = w.sun!, b = w.bodies, i = q[S.priest] - 1;
  goTo(w, SUN_PHASE.won); at[A.hp] = 0; q[S.holds] = q[S.lit] = 0; q.fill(0, S.mark, S.mark + MARKS);
  b.hp[i] = b.maxHp[i]; b.burn[i] = b.frozen[i] = b.stun[i] = b.down[i] = 0; b.kx[i] = b.ky[i] = 0;
  for (let k = MAX_SEATS; k < MAX_BODIES; k++) if (b.kind[k] === KIND.enemy && ours(w, k) && quits(w, k)) throwsHood(w, k);
  raise(w); forgetFalls(w);
  q[S.lidded] = +acts(w, 'sunLid', 0);
}
const raise = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && w.bodies.downed[s]) getUp(w, s, 1); };

/** The round once more: what is broken stays so, but for one mirror that they have had time to set up again, cracked, if the party went `away`. */
function again(w: World, site: SunSite, away: boolean): void {
  const q = st(w), p = q[S.phase];
  let stand = 0, cracked = 0, up = -1;
  for (let k = 0; k < MIRRORS; k++) { if (q[S.mirror + k]) stand |= 1 << k; else if (up < 0) up = k; if (q[S.cracked + k]) cracked |= 1 << k; }
  if (!away) up = -1;
  if (p === SUN_PHASE.light && up >= 0) { stand |= 1 << up; cracked |= 1 << up; }
  setSun(w, site, p, p === SUN_PHASE.edge ? 0 : stand, cracked);
  st(w)[S.quiet] = +away; comesDownOnce(w);
  if (p === SUN_PHASE.light && up >= 0) { note(w, EV.mirrorUp, site.mirrors[up].x, site.mirrors[up].y, up); st(w)[S.quiet] = 2; }
}

/** He has come down to the pit once, and doesn't say so again. */
function comesDownOnce(w: World): void { const q = st(w); if (q[S.phase] === SUN_PHASE.edge) q[S.t] = 1; }

/** Everybody was down on a land: the round begins again (trip.ts has them up). */
export const sunAgain = (w: World, site: SunSite): void => { if (sunOn(w)) { again(w, site, false); st(w)[S.quiet] = 1; } };
/** Is his fight on, and somebody there for it? */
export const sunRages = (w: World): boolean => sunOn(w) && !st(w)[S.quiet];
/** What his fight is like: its phase, and which mirrors stand and which are cracked (bits). */
export function sunLeft(w: World): { phase: number; stand: number; cracked: number } {
  const q = st(w);
  let stand = 0, cracked = 0;
  for (let k = 0; k < MIRRORS; k++) { if (q[S.mirror + k]) stand |= 1 << k; if (q[S.cracked + k]) cracked |= 1 << k; }
  return { phase: q[S.phase], stand, cracked };
}
/** It has long been over, and nobody is there. */
export function sunLies(w: World): void { const q = st(w); q[S.phase] = SUN_PHASE.won; q[S.t] = T(600); q[S.lidded] = 1; }
/** Everybody has gone from the land's pit: nobody stands there, until setSun. What it was like: its phase, and which mirrors stood and which were cracked (bits). */
export function sunSleeps(w: World): { phase: number; stand: number; cracked: number } {
  const q = st(w), left = sunLeft(w);
  wipe(w);
  for (let k = 0; k < MIRRORS; k++) q[S.mirror + k] = q[S.by + k] = 0;
  q[S.priest] = q[S.lit] = q[S.holds] = 0; q.fill(0, S.mark, S.mark + MARKS);
  return left;
}
/** The pit as it is laid out for whoever comes back to a fight they left: nothing happens until they are there. */
export function sunWaits(w: World, site: SunSite, phase: number, stand: number, cracked: number): void {
  // (one mirror that was broken has been set up again, cracked)
  const more = phase === SUN_PHASE.light ? ~stand & 7 & -(~stand & 7) : 0;
  setSun(w, site, phase, stand | more, cracked | more); st(w)[S.quiet] = phase === SUN_PHASE.waits ? 0 : more ? 2 : 1; comesDownOnce(w);
}

/** Once a tick. True on the tick the room should begin again. */
export function tickSun(w: World, site: SunSite): boolean {
  const q = st(w), b = w.bodies;
  q[S.t]++;
  tickRuns(w, site);
  let up = false, near = false, out = false, played = false, rises = false; // (rises: one alone who gets up by themselves)
  for (let s = 0; s < MAX_SEATS; s++) { rises ||= !!b.downed[s] && risesAlone(w, s); played ||= here(w, s); }
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s) && (!played || here(w, s))) {
    const d = len(b.x[s] - site.pit.x, b.y[s] - site.pit.y);
    up = true; near ||= d < SUN.leaves; out ||= d < SUN.begins;
  }
  if (q[S.phase] === SUN_PHASE.waits) {
    tickLight(w, site); holdsHim(w, site);
    for (let k = 0; k < MIRRORS; k++) { const m = q[S.mirror + k] - 1, c = q[S.by + k] - 1; out ||= (m >= 0 && b.hp[m] < b.maxHp[m] * (q[S.cracked + k] ? SUN.cracked : 1) - 0.5) || (c >= 0 && b.hp[c] < b.maxHp[c] - 0.5); }
    if (out) { recount(w); goTo(w, SUN_PHASE.light); q[S.lotT] = T(SUN.lot.rest - 3); acts(w, 'sunLit', SAYS.spare); }
    return false;
  }
  if (q[S.phase] === SUN_PHASE.won) {
    goesOff(w, site); if (q[S.lidded] && q[S.t] === 1 && momentRan(w) < SUN.lid.speaks) q[S.lidded] = 2;
    if (q[S.lidded] ? q[S.lidded] === 2 && q[S.t] === 1 : q[S.t] === T(SUN.lid.speaks)) say(w, SAYS.dark);
    if (!q[S.lidded] && q[S.t] === T(SUN.lid.from + SUN.lid.takes)) note(w, EV.lidCloses, site.pit.x, site.pit.y);
    return q[S.t] > T(SUN.won);
  }
  if (q[S.quiet]) { if (!near) { q[S.t] = 0; comesDownOnce(w); holdsHim(w, site); tickLight(w, site); return false; } if (q[S.quiet] === 2) say(w, SAYS.again); q[S.quiet] = 0; }
  q[S.away] = near || !up ? 0 : q[S.away] + 1; q[S.down] = !w.trip && (allDown(w) || (!up && !rises)) ? q[S.down] + 1 : 0;
  if (q[S.down] > T(SUN.down) || q[S.away] > T(SUN.away)) { if (!w.trip) { raise(w); forgetFalls(w); } const away = q[S.down] <= T(SUN.down); again(w, site, away); return false; }
  if (q[S.phase] === SUN_PHASE.light) light(w, site); else edge(w, site);
  tickMarks(w); holdsHim(w, site); tickLight(w, site);
  if (sunOn(w)) shows(w);
  return false;
}
/** Where one of his people goes and waits, or undefined: it fights. He himself goes round the pit's edge, to where the nearest wizard is. */
export function sunRest(w: World, site: SunSite, i: number): Rest | undefined {
  if (!w.sun || !ours(w, i)) return undefined;
  const { state: q, at } = w.sun, b = w.bodies;
  if (!isSunPriest(w, i)) return q[S.phase] === SUN_PHASE.waits && !mirrorPost(w, site, i) ? [b.x[i], b.y[i]] : undefined;
  if (q[S.phase] !== SUN_PHASE.edge || q[S.holds]) return [b.x[i], b.y[i]];
  const s = nearest(w, b.x[i], b.y[i]);
  if (s < 0) return [b.x[i], b.y[i]];
  const a = atan2Turns(b.y[i] - site.pit.y, b.x[i] - site.pit.x), d = angleDiff(turnTo(w, site, s), a), to = a + Math.max(-SUN.edge.ahead, Math.min(SUN.edge.ahead, d));
  at[A.turn] = a;
  return [site.pit.x + cosTurns(to) * SUN.edge.r, site.pit.y + sinTurns(to) * SUN.edge.r];
}
/** The spot a mirror's priest keeps to while it stands. */
export function mirrorPost(w: World, site: SunSite, i: number): [number, number] | undefined {
  if (w.sun) for (let k = 0; k < MIRRORS; k++) if (st(w)[S.by + k] === i + 1 && st(w)[S.mirror + k]) return [site.posts[k].x, site.posts[k].y];
  return undefined;
}
/** Body i's slot has somebody new in it. */
export function sunForgets(w: World, i: number): void {
  if (!w.sun) return;
  const q = st(w);
  w.sun.ran[i] = w.sun.was[i] = 0;
  if (q[S.priest] === i + 1) q[S.priest] = 0;
  for (let k = 0; k < MIRRORS; k++) { if (q[S.mirror + k] === i + 1) q[S.mirror + k] = 0; if (q[S.by + k] === i + 1) q[S.by + k] = 0; }
}
