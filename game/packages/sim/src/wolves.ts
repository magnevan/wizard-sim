/**
 * The wolves on the lamps' land (lamps.ts): one pack, met anywhere on the open road between the stops. By day they go along with the party
 * at a distance, stand when it stands, and are off when somebody comes at them; nothing hurts them and they hurt nobody. After dark they
 * come in: first round and round, then one at a time for each wizard. They are beasts of flesh, not the stag's smoke, and fear fire: none
 * comes into the light of a weapon with Fire in it, so whoever holds one keeps a friend beside them safe too, and one that burns runs.
 * With most of them down, or nobody to be had, the rest give up. Once the story is over they only follow.
 * why: design/2026-12-29-the-lamps
 */
import { ARCH } from './archetypes';
import { carterWalks } from './carter-state';
import { BODY, T } from './config';
import { isDark } from './day';
import { EL, N_EL } from './elements';
import { marker, taleEnded } from './folk';
import { angleDiff, len } from './geom';
import type { Mode, Rest } from './mode';
import { clearWay } from './nav';
import { nightFire, nightPhase } from './night-camp';
import { deerPlaces } from './road-deer';
import { spawnEnemy } from './spawn';
import { STOPS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { workAdd } from './work';
import { AI, alive, KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const WOLVES = {
  /** How many by day; after dark, and more for each friend. */
  day: 3, night: 3, more: 1,
  /** s on open road before the first come, and between two visits; u from a stop, and from the deer's places, that is open road, and that no other enemy may be within. */
  first: 9, rests: 70, clear: 40, deer: 30, alone: 32,
  /** By day: u from the one they go along with, and more for every other one; turns off the way it goes, and between two of them; u/s at most, and once off; s that they stay; u at which they are off, and past which nobody sees them. */
  keeps: 12, wider: 1.8, beside: 0.19, apart: 0.055, pace: 6.6, runs: 9.5, stays: 45, shy: 7.5, gone: 30,
  /** After dark: u from the party that they come from; s that they only go round; u they go round at, turns ahead that they make for the share of their pace, and turns to the one before; s that one's turn lasts. */
  from: 27, circles: 6, round: 9.5, ahead: 0.045, prowls: 0.65, spread: 0.2, turn: 4.5,
  /** u round a weapon with Fire in it that none comes into; s without anybody to go for after which they give up, and s that they hunt at most. */
  light: 5.5, bored: 22, hunts: 75,
  /** s that they take at most to be out of sight once they are off: whatever stands in their way by then, they are gone. */
  leaves: 12,
  /** The share of the pack that has to be left for it to go on. */
  brave: 0.4,
} as const;
/** `off`: those of the day run; `leaves`: those of the night do. */
export const WOLF_PHASE = { none: 0, follows: 1, hunts: 2, off: 3, leaves: 4 } as const;
/** state: the phase, ticks of it, ticks of open road until they come, how many came, ticks since anybody could be had, which side of the party they are on, and whom they go along with (seat + 1). */
const S = { phase: 0, t: 1, rest: 2, came: 3, bored: 4, side: 5, who: 6, size: 7 } as const;
/** at: where the wizard they go along with was, the way that one goes (turns); then each wolf of the day: where, which way it looks, and how fast it goes. */
const A = { x: 0, y: 1, way: 2, wolves: 3 } as const, P = { x: 0, y: 1, face: 2, go: 3, size: 4 } as const;
export interface Wolves { state: Int32Array; at: Float64Array }
export const newWolves = (): Wolves => { const v = { state: new Int32Array(S.size), at: new Float64Array(A.wolves + WOLVES.day * P.size) }; v.state[S.rest] = T(WOLVES.first); return v; };

export const wolfPhase = (w: World): number => w.wolves?.state[S.phase] ?? WOLF_PHASE.none;
const standing = (w: World, s: number): boolean => !!w.seats.active[s] && w.bodies.kind[s] === KIND.wizard && alive(w, s) && !w.bodies.downed[s];
export const isGreyWolf = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.greyWolf;
/** Does this wizard hold a weapon with Fire in it, which lights the dark on this land? */
export const holdsFire = (w: World, s: number): boolean => standing(w, s) && w.seats.weaponUses[s] > 0 && (w.seats.weapon[s] === EL.fire || (w.seats.weapon[s] > 0 && w.seats.weaponEls[s * N_EL + EL.fire - 1] > 0));
/** Is this point in the light of somebody's weapon? */
export function inTorch(w: World, x: number, y: number, more = 0): boolean {
  for (let s = 0; s < MAX_SEATS; s++) if (holdsFire(w, s) && len(w.bodies.x[s] - x, w.bodies.y[s] - y) < WOLVES.light + more) return true;
  return false;
}
/** The nearest wizard on their feet to a point: seat or -1, and u to them; `dark`: only those out of the light. */
function closest(w: World, x: number, y: number, dark = false): [number, number] {
  let s = -1, d = Infinity;
  for (let q = 0; q < MAX_SEATS; q++) if (standing(w, q) && !(dark && inTorch(w, w.bodies.x[q], w.bodies.y[q]))) { const e = len(w.bodies.x[q] - x, w.bodies.y[q] - y); if (e < d) { d = e; s = q; } }
  return [s, d];
}
/** u from a point to the nearest of the party, down or not. */
const nearAny = (w: World, x: number, y: number): number => { let d = Infinity; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y)); return d; };

/** Is this open road, with nothing else going on? */
function openRoad(w: World, x: number, y: number): boolean {
  if (nightPhase(w) !== 0 || nightFire(w) || carterWalks(w)) return false;
  for (const { at } of STOPS) { const m = marker(w, at); if (m && len(m.x - x, m.y - y) < WOLVES.clear) return false; }
  return deerPlaces(w).every((m) => len(m.x - x, m.y - y) >= WOLVES.deer);
}
function otherFoes(w: World, x: number, y: number): boolean {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] !== ARCH.greyWolf && alive(w, i) && len(b.x[i] - x, b.y[i] - y) < WOLVES.alone) return true;
  return false;
}
function pack(w: World): number[] { const all: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (isGreyWolf(w, i) && alive(w, i)) all.push(i); return all; }

const phase = (w: World, to: number): void => { const st = w.wolves!.state; st[S.phase] = to; st[S.t] = st[S.bored] = 0; if (to === WOLF_PHASE.none) st[S.rest] = T(WOLVES.rests); };

/** Where wolf k of the day would go. */
function besides(w: World, k: number, d: number = WOLVES.keeps): [number, number] {
  const a = w.wolves!.at, turn = a[A.way] + w.wolves!.state[S.side] * (WOLVES.beside + WOLVES.apart * k), r = d + (k & 1) * WOLVES.wider;
  return [a[A.x] + cosTurns(turn) * r, a[A.y] + sinTurns(turn) * r];
}
/** They come, if there is a side to come from. */
function comes(w: World, s: number): void {
  const st = w.wolves!.state, a = w.wolves!.at, b = w.bodies, x = b.x[s], y = b.y[s];
  if (isDark(w) && !taleEnded(w)) {
    let p = 0; for (let q = 0; q < MAX_SEATS; q++) if (standing(w, q)) p++;
    const most = WOLVES.night + WOLVES.more * (p - 1); let n = 0;
    // (from both sides of the way ahead, so that going on is no way out)
    for (let q = 0; q < 16 && n < most; q++) {
      const turn = a[A.way] + (q & 1 ? 1 : -1) * (0.13 + 0.05 * (q >> 1)), fx = x + cosTurns(turn) * WOLVES.from, fy = y + sinTurns(turn) * WOLVES.from;
      if (closest(w, fx, fy)[1] > WOLVES.from - 4 && clearWay(w, fx, fy, x, y) && spawnEnemy(w, ARCH.greyWolf, fx, fy, { face: (turn + 1.5) % 1 }) >= 0) n++;
    }
    if (n) { phase(w, WOLF_PHASE.hunts); st[S.came] = n; }
    return;
  }
  for (const side of st[S.side] < 0 ? [1, -1] : [-1, 1]) {
    st[S.side] = side;
    if (![0, 1, 2].every((k) => clearWay(w, x, y, ...besides(w, k, WOLVES.from)))) continue;
    for (let k = 0; k < WOLVES.day; k++) { const o = A.wolves + k * P.size; [a[o + P.x], a[o + P.y]] = besides(w, k, WOLVES.from); a[o + P.face] = (a[A.way] + 1) % 1; a[o + P.go] = 0; }
    phase(w, WOLF_PHASE.follows); st[S.came] = WOLVES.day;
    return;
  }
}

/** A tick of wolf k's way to a point: round what stands in it, as far as that goes. */
function trots(w: World, k: number, tx: number, ty: number, speed: number, looks?: number): void {
  const a = w.wolves!.at, o = A.wolves + k * P.size, x = a[o + P.x], y = a[o + P.y], d = len(tx - x, ty - y);
  // (it gathers pace and slows down, and stands until it is some way off its place)
  const want = d < (a[o + P.go] > 0.3 ? 0.6 : 2.6) ? 0 : Math.min(speed, 1.6 + d * 1.1);
  a[o + P.go] += Math.max(-0.25, Math.min(0.16, want - a[o + P.go]));
  const way = want > 0 ? atan2Turns(ty - y, tx - x) : looks ?? a[o + P.face];
  a[o + P.face] = (a[o + P.face] + Math.max(-0.014, Math.min(0.014, angleDiff(way, a[o + P.face]))) + 1) % 1;
  if (a[o + P.go] < 0.3) return;
  for (const off of [0, 0.08, -0.08, 0.17, -0.17]) {
    const turn = a[o + P.face] + off, ux = cosTurns(turn), uy = sinTurns(turn), step = (a[o + P.go] * BODY.pace) / 60;
    if (!clearWay(w, x, y, x + ux * (step + 0.6), y + uy * (step + 0.6))) continue;
    a[o + P.x] = x + ux * step; a[o + P.y] = y + uy * step;
    return;
  }
  a[o + P.go] = 0;
}
function follows(w: World): void {
  const st = w.wolves!.state, a = w.wolves!.at, b = w.bodies, off = st[S.phase] === WOLF_PHASE.off;
  let seen = false;
  for (let k = 0; k < WOLVES.day; k++) {
    const o = A.wolves + k * P.size, x = a[o + P.x], y = a[o + P.y], [s, d] = closest(w, x, y);
    if (nearAny(w, x, y) < WOLVES.gone) seen = true;
    if (!off && d < WOLVES.shy) { phase(w, WOLF_PHASE.off); return; }
    if (off) { const fx = s < 0 ? a[A.x] : b.x[s], fy = s < 0 ? a[A.y] : b.y[s], l = len(x - fx, y - fy) || 1; trots(w, k, x + ((x - fx) / l) * 12, y + ((y - fy) / l) * 12, WOLVES.runs); }
    else trots(w, k, ...besides(w, k), WOLVES.pace, s >= 0 ? atan2Turns(b.y[s] - y, b.x[s] - x) : undefined);
  }
  if (off ? !seen || st[S.t] > T(WOLVES.leaves) : !seen) phase(w, WOLF_PHASE.none);
  else if (!off && (st[S.t] > T(WOLVES.stays) || (isDark(w) && !taleEnded(w)))) phase(w, WOLF_PHASE.off);
}
function hunts(w: World): void {
  const st = w.wolves!.state, b = w.bodies, off = st[S.phase] === WOLF_PHASE.leaves;
  for (const i of pack(w)) if (nearAny(w, b.x[i], b.y[i]) > WOLVES.gone + (off ? 0 : 20) || (off && st[S.t] > T(WOLVES.leaves))) b.kind[i] = KIND.none;
  const all = pack(w);
  if (!all.length) { phase(w, WOLF_PHASE.none); return; }
  if (off) return;
  st[S.bored] = all.some((i) => closest(w, b.x[i], b.y[i], true)[0] >= 0) ? 0 : st[S.bored] + 1;
  // (somebody they are at has to be on the open road still, whoever else is elsewhere)
  const on = all.some((i) => { const [s] = closest(w, b.x[i], b.y[i]); return s >= 0 && openRoad(w, b.x[s], b.y[s]); });
  if (all.length < st[S.came] * WOLVES.brave || st[S.bored] > T(WOLVES.bored) || st[S.t] > T(WOLVES.hunts) || !isDark(w) || taleEnded(w) || !on) phase(w, WOLF_PHASE.leaves);
}

export function tickWolves(w: World): void {
  const st = w.wolves!.state, a = w.wolves!.at, b = w.bodies;
  if (st[S.phase] === WOLF_PHASE.none) { // whoever is out on the open road: the one it was, if it can be
    const was = st[S.who] - 1; let s = was >= 0 && standing(w, was) && openRoad(w, b.x[was], b.y[was]) ? was : -1;
    for (let q = 0; q < MAX_SEATS && s < 0; q++) if (standing(w, q) && openRoad(w, b.x[q], b.y[q])) s = q;
    if (s >= 0 && s !== was) { a[A.x] = b.x[s]; a[A.y] = b.y[s]; st[S.who] = s + 1; }
    else if (s < 0) st[S.who] = 0;
  }
  const s = st[S.who] - 1, there = s >= 0 && standing(w, s);
  if (there) {
    // the way they go, not every turn of it
    const dx = b.x[s] - a[A.x], dy = b.y[s] - a[A.y], d = len(dx, dy);
    if (d > 0.03 && d < 1) a[A.way] = (a[A.way] + Math.max(-0.004, Math.min(0.004, angleDiff(atan2Turns(dy, dx), a[A.way]))) + 1) % 1;
    a[A.x] = b.x[s]; a[A.y] = b.y[s];
  }
  st[S.t]++;
  if (st[S.phase] === WOLF_PHASE.none) {
    if (!there) return;
    if (st[S.rest] > 0) { st[S.rest]--; return; }
    if (st[S.t] % 30 === 0 && !otherFoes(w, b.x[s], b.y[s])) comes(w, s);
    return;
  }
  workAdd('wolves', WOLVES.day);
  if (st[S.phase] === WOLF_PHASE.hunts || st[S.phase] === WOLF_PHASE.leaves) { hunts(w); return; }
  if (st[S.phase] === WOLF_PHASE.follows && !(there && openRoad(w, b.x[s], b.y[s]))) phase(w, WOLF_PHASE.off);
  follows(w);
}

/** Who wolf i of the night goes for: the nearest wizard out of the light. */
const prey = (w: World, i: number): number => closest(w, w.bodies.x[i], w.bodies.y[i], true)[0];
/** Where it goes when it isn't after anybody; undefined: it goes for its prey. */
export function greyWolfRest(w: World, i: number): Rest | undefined {
  const b = w.bodies, st = w.wolves!.state, [s, d] = closest(w, b.x[i], b.y[i]);
  if (s < 0) { const { x: ax, y: ay } = { x: w.wolves!.at[A.x], y: w.wolves!.at[A.y] }, l = len(b.x[i] - ax, b.y[i] - ay) || 1; return [b.x[i] + ((b.x[i] - ax) / l) * 8, b.y[i] + ((b.y[i] - ay) / l) * 8, 1.1]; } // (they are all down)
  const x = b.x[i] - b.x[s], y = b.y[i] - b.y[s], a = d > 1e-6 ? atan2Turns(y, x) : (i % 8) / 8, to = (turn: number, r: number, pace: number): Rest => [b.x[s] + cosTurns(turn) * r, b.y[s] + sinTurns(turn) * r, pace];
  if (st[S.phase] !== WOLF_PHASE.hunts) return to(a, d + 10, 1.9);
  if (b.burn[i] > 0) return to(a, Math.max(d, WOLVES.round) + 4, 1.8);
  const lit = inTorch(w, b.x[i], b.y[i]);
  if (lit) return to(a + 0.03, WOLVES.light + 3.2, 1.6);
  if (prey(w, i) >= 0) {
    if (b.ai[i] !== AI.approach) return undefined;
    const all = pack(w); let p = 0; for (let q = 0; q < MAX_SEATS; q++) if (standing(w, q)) p++;
    if (st[S.t] > T(WOLVES.circles) && (all.indexOf(i) + Math.floor(st[S.t] / T(WOLVES.turn))) % all.length < p) return undefined;
  }
  // (left behind, they make up for it; and all go the same way round, each keeping off the one before it)
  const r = holdsFire(w, s) ? WOLVES.light + 3.2 : WOLVES.round, close = pack(w).some((j) => { const on = j === i ? 0 : angleDiff(atan2Turns(b.y[j] - b.y[s], b.x[j] - b.x[s]), a); return on > 0 && on < WOLVES.spread; });
  return to(a + (close ? 0.01 : WOLVES.ahead), r, d > r + 2.5 ? 1.1 : close ? 0.3 : WOLVES.prowls);
}

/** One to be drawn: those of the day. */
export interface WolfNow { x: number; y: number; face: number; go: number }
export function wolvesNow(w: World): WolfNow[] {
  if (!w.wolves || (wolfPhase(w) !== WOLF_PHASE.follows && wolfPhase(w) !== WOLF_PHASE.off)) return [];
  const a = w.wolves.at;
  return Array.from({ length: WOLVES.day }, (_, k) => { const o = A.wolves + k * P.size; return { x: a[o + P.x], y: a[o + P.y], face: a[o + P.face], go: a[o + P.go] }; });
}

/** The night's wolves by their own rules. */
export const wolfRules = (m: Mode): Mode['enemies'] => ({
  ...m.enemies,
  restAt: (w, i) => (w.wolves && isGreyWolf(w, i) ? greyWolfRest(w, i) : m.enemies?.restAt?.(w, i)),
  target: (w, i) => (w.wolves && isGreyWolf(w, i) ? prey(w, i) : m.enemies?.target?.(w, i) ?? -1),
});
