/**
 * Doors that the dead carry for shields ("The oath"): a row of them as wide as a bridge, or a square with somebody inside. The
 * rule of a door is its own, whoever carries it:
 *
 * - Fire catches on it from any side, unless it is soaked. It burns for a while, lights the next one, and is ash. Whoever a
 *   burning door is pushed against burns too.
 * - Water puts it out and soaks it. Lightning goes through soaked wood into whoever carries it, and on along every soaked door beside it.
 *   Cold freezes a soaked door: it can't be lifted, so the formation drags it, and a rock or Ice breaks it for good.
 * - Earth knocks it flat. Whoever carried it stands bare meanwhile, and lifts it again after a while if they still can: a door whose
 *   carrier fell is lost.
 * - Everything else stops at the wood.
 *
 * What carries doors is a formation: a pose that moves as one, so it can't come apart or catch on its own people. Wizards are
 * pushed out of its way. A cast wall stops it whole, for as long as the levy need to heave the wall over (`heaves`), and then nothing
 * stops it for a while: that is what keeps it from ever standing stuck. Forks reach out on its front side only.
 *
 * Each door is two bodies side by side (ARCH.door), so shots, beams and sprays meet it as they meet anybody; hit.ts hands over what
 * they carried. why: design/2026-12-29-doors-the-dead-carry, code/2026-12-29-a-formation-is-one-pose
 */
import { ARCH } from './archetypes';
import { WALL, solidWall } from './compile';
import { DAMAGE, STRUCT, T } from './config';
import { EL } from './elements';
import { strike } from './enemies';
import { len } from './geom';
import { addKnock, ignite } from './hit';
import type { Mode } from './mode';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { damageWall, isField, rayHitsSeg, segLen } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, MAX_WALLS, TERRAIN, alive, type World } from './world';
import { workAdd } from './work';

export const DOORS = {
  /** u a door is wide, and from its middle to each of its two bodies. */
  wide: 2.4, half: 0.58,
  /** Fire that lights one, Earth that knocks one flat, Water that soaks one: in runes of a plain spell. What is short of it is lost over `fades` s. */
  catches: 0.9, falls: 0.9, soaks: 0.35, fades: 3,
  /** s it burns before it is ash, s until it lights the next one and again another, and u to that one's middle. */
  burns: 6, spreads: 3, reach: 2.8,
  /** s it stays soaked, and s it lies flat. */
  soaked: 9, flat: 5,
  /** Lightning on a soaked one: the share of its damage that whoever carries it takes, and of that what each soaked door further on passes. */
  shocks: 0.45, passes: 0.35,
  /** Cold (or Ice), in runes, that freezes a soaked one, s it stays frozen, the runes of Earth or Ice that break it then, and the share of a formation's pace that it loses with all of its doors frozen. */
  freezes: 0.7, frozen: 7, breaks: 0.9, drags: 0.8,
  /** Touching a burning one: u from the wood, damage, and s until it burns the same wizard again. */
  hot: 0.75, sears: 9, again: 1,
  /** u behind the wood that whoever carries it stands. */
  behind: 0.6,
  /** A cast wall holds a formation for this many s; then it is heaved over, and for `strides` s they walk through any. */
  heaves: 2.5, strides: 3,
  /** Forks: u they reach past the doors, s they are drawn back first, damage, knock (u/s), and s until the next thrust. */
  forks: { reach: 2.6, draws: 0.8, hurts: 13, throws: 7, rest: 2.2 },
  /** u/s at which a wizard inside is put out again. */
  puts: 14,
} as const;
/** gone: no door there. comes: on its way in, on somebody's back, and nothing touches it. up, flat. ash: burnt, or left lying by somebody who fell. */
export const DOOR_IS = { gone: 0, comes: 1, up: 2, flat: 3, ash: 4 } as const;
/** The formations a world has room for: a row (slots 0 to 4) and a square (5 to 13). */
export const FORM = { row: 0, square: 1 } as const;
const FIRST = [0, 5, 14] as const;
export const MAX_DOORS = 14, MAX_FORMS = 2;

/** A formation's slots, then a door's. */
const F = { doors: 0, held: 1, strides: 2, fork: 3, rest: 4, front: 5, size: 6 } as const, FA = { x: 0, y: 1, a: 2, fromX: 3, fromY: 4, size: 5 } as const;
const D = { is: 0, t: 1, soak: 2, a: 3, b: 4, who: 5, src: 6, lit: 7, next: 8, ice: 9, size: 10 } as const, DA = { heat: 0, earth: 1, fire: 2, water: 4, rock: 6, cold: 8, ice: 10, spark: 12, frost: 14, crack: 15, size: 16 } as const;
/** Formations, then doors, in both; `sear`: per seat, ticks until a burning door burns it again. */
export interface Doors { n: Int32Array; at: Float64Array; sear: Int32Array }
export const newDoors = (): Doors => ({ n: new Int32Array(MAX_FORMS * F.size + MAX_DOORS * D.size), at: new Float64Array(MAX_FORMS * FA.size + MAX_DOORS * DA.size), sear: new Int32Array(MAX_SEATS) });
const f0 = (f: number): number => f * F.size, fa0 = (f: number): number => f * FA.size;
const d0 = (k: number): number => MAX_FORMS * F.size + k * D.size, da0 = (k: number): number => MAX_FORMS * FA.size + k * DA.size;
const formOfDoor = (k: number): number => (k < FIRST[1] ? FORM.row : FORM.square);

/** How many doors stand on a square's four sides, its front first. */
export const SIDES: Readonly<Record<number, readonly number[]>> = { 4: [1, 1, 1, 1], 6: [2, 1, 2, 1], 8: [2, 2, 2, 2], 9: [3, 2, 2, 2] };
const HALVES: Readonly<Record<number, readonly [number, number]>> = Object.fromEntries(Object.entries(SIDES).map(([n, s]) => [n, [Math.max(1.9, (Math.max(s[1], s[3]) * DOORS.wide) / 2), Math.max(1.9, (Math.max(s[0], s[2]) * DOORS.wide) / 2)] as const]));
/** u from a square's middle to its front and back, and to its other two sides. */
export const squareHalf = (n: number): readonly [number, number] => HALVES[n];
/** u from a square's middle to its corners. */
export const squareReach = (n: number): number => { const [a, b] = squareHalf(n); return len(a, b); };

export interface Place { x: number; y: number; /** The way it looks, turns. */ face: number; side: number }
/** The place last worked out: read before the next one is, so that a tick makes no objects. */
const P = { x: 0, y: 0, face: 0, side: 0 };
/** Where door `k` (from 0) of a formation of `n` in this pose stands, into P. */
function placeIn(f: number, n: number, k: number, x: number, y: number, a: number): Place {
  if (f === FORM.row) { const off = (k - (n - 1) / 2) * DOORS.wide; P.x = x - sinTurns(a) * off; P.y = y + cosTurns(a) * off; P.face = a; P.side = 0; return P; }
  const s = SIDES[n], half = squareHalf(n);
  let side = 0;
  while (k >= s[side]) k -= s[side++];
  const face = a + side * 0.25, out = half[side % 2], along = half[1 - (side % 2)], off = (k - (s[side] - 1) / 2) * ((2 * along) / s[side]);
  P.x = x + cosTurns(face) * out - sinTurns(face) * off; P.y = y + sinTurns(face) * out + cosTurns(face) * off; P.face = face - Math.floor(face); P.side = side;
  return P;
}
/** Where door k of the world is now, into P; one on its way in is somewhere between its place and where it came from. */
function poseOf(w: World, k: number): Place {
  const q = w.doors!, s = d0(k), f = formOfDoor(k), a = fa0(f);
  placeIn(f, q.n[f0(f) + F.doors], k - FIRST[f], q.at[a + FA.x], q.at[a + FA.y], q.at[a + FA.a]);
  if (q.n[s + D.is] === DOOR_IS.comes) {
    const left = q.n[s + D.t] / Math.max(1, q.n[s + D.next]), fx = q.at[a + FA.fromX], fy = q.at[a + FA.fromY];
    if (left > 0.06) P.face = atan2Turns(P.y - fy, P.x - fx);
    P.x += (fx - P.x) * left; P.y += (fy - P.y) * left;
  }
  return P;
}

// ---- reading it ----

export interface DoorNow extends Place { k: number; form: number; is: number; /** Ticks at that. */ t: number; /** 0: whole, 1: ash. */ burnt: number; soaked: boolean; frozen: boolean; /** Whoever carries it, or -1. */ who: number }
export interface FormNow { form: number; n: number; x: number; y: number; a: number; /** Doors that stand. */ up: number; /** A cast wall holds it. */ held: boolean; /** 0 to 1: how far its forks are drawn back, and 1 to 2 as they thrust. */ fork: number; /** The way its forks point, turns. */ front: number }
export function formNow(w: World, f: number): FormNow | null {
  const q = w.doors;
  if (!q || !q.n[f0(f) + F.doors]) return null;
  const s = f0(f), a = fa0(f), fork = q.n[s + F.fork], draws = T(DOORS.forks.draws);
  return { form: f, n: q.n[s + F.doors], x: q.at[a + FA.x], y: q.at[a + FA.y], a: q.at[a + FA.a], up: doorsUp(w, f), held: q.n[s + F.held] > 0, fork: fork > 0 ? fork / draws : q.n[s + F.rest] > T(DOORS.forks.rest) - 12 ? 1 + (T(DOORS.forks.rest) - q.n[s + F.rest]) / 12 : 0, front: q.at[a + FA.a] + q.n[s + F.front] * 0.25 };
}
/** Door k as it stands or lies now, or null. */
export function doorNow(w: World, k: number): DoorNow | null {
  const n = w.doors!.n, s = d0(k);
  if (!n[s + D.is]) return null;
  return { ...poseOf(w, k), k, form: formOfDoor(k), is: n[s + D.is], t: n[s + D.t], burnt: n[s + D.lit] / T(DOORS.burns), soaked: n[s + D.soak] > 0, frozen: n[s + D.ice] > 0, who: n[s + D.who] - 1 };
}
export function doorsNow(w: World): DoorNow[] { const all: DoorNow[] = []; if (w.doors) for (let k = 0; k < MAX_DOORS; k++) { const d = doorNow(w, k); if (d) all.push(d); } return all; }
export function doorsUp(w: World, f: number): number { let n = 0; for (let k = FIRST[f]; k < FIRST[f + 1]; k++) if (w.doors!.n[d0(k) + D.is] === DOOR_IS.up) n++; return n; }
/** Doors that aren't lost: they stand, lie flat or are on their way. */
export function doorsLeft(w: World, f: number): number { let n = 0; for (let k = FIRST[f]; k < FIRST[f + 1]; k++) { const is = w.doors!.n[d0(k) + D.is]; if (is !== DOOR_IS.gone && is !== DOOR_IS.ash) n++; } return n; }
/** The door body i carries, or -1; and the one it is a half of. */
export function carriesDoor(w: World, i: number): number { if (w.doors && i >= MAX_SEATS) for (let k = 0; k < MAX_DOORS; k++) if (w.doors.n[d0(k) + D.who] === i + 1) return k; return -1; }
function doorOf(w: World, i: number): number { if (w.doors) for (let k = 0; k < MAX_DOORS; k++) if (w.doors.n[d0(k) + D.a] === i + 1 || w.doors.n[d0(k) + D.b] === i + 1) return k; return -1; }

// ---- laying it out, and moving it ----

function clearBody(w: World, i: number, arch: number): void { if (i >= MAX_SEATS && w.bodies.arch[i] === arch && w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none; }
/** Door k is no more. Whoever carried it: `keeps` them, on their own feet from now on. */
function clearDoor(w: World, k: number, keeps = false): void {
  const { n, at } = w.doors!, s = d0(k), a = da0(k);
  clearBody(w, n[s + D.a] - 1, ARCH.door); clearBody(w, n[s + D.b] - 1, ARCH.door);
  if (!keeps) clearBody(w, n[s + D.who] - 1, ARCH.skeleton);
  n.fill(0, s, s + D.size); at.fill(0, a, a + DA.size);
}
export function clearForm(w: World, f: number, keeps = false): void {
  for (let k = FIRST[f]; k < FIRST[f + 1]; k++) clearDoor(w, k, keeps);
  w.doors!.n.fill(0, f0(f), f0(f) + F.size); w.doors!.at.fill(0, fa0(f), fa0(f) + FA.size);
}
/** A formation of `n` new doors with its middle at (x, y), looking `a`. With `from`, they are carried there in `ticks`. */
export function layForm(w: World, f: number, n: number, x: number, y: number, a: number, from?: { x: number; y: number }, ticks = 0): void {
  clearForm(w, f);
  const q = w.doors!, p = fa0(f);
  q.n[f0(f) + F.doors] = n;
  q.at[p + FA.x] = x; q.at[p + FA.y] = y; q.at[p + FA.a] = a; q.at[p + FA.fromX] = from?.x ?? x; q.at[p + FA.fromY] = from?.y ?? y;
  for (let k = FIRST[f]; k < FIRST[f] + n; k++) {
    const s = d0(k);
    q.n[s + D.is] = from ? DOOR_IS.comes : DOOR_IS.up; q.n[s + D.t] = q.n[s + D.next] = from ? ticks : 0;
    if (!from) q.n[s + D.next] = 0;
    const d = doorNow(w, k)!, who = spawnEnemy(w, ARCH.skeleton, d.x, d.y, { face: d.face });
    q.n[s + D.who] = who + 1;
  }
}

/** The lines of doors a formation is, in a pose: one for a row, four round a square. */
function edges(f: number, n: number, x: number, y: number, a: number): number[][] {
  const c = cosTurns(a), s = sinTurns(a);
  if (f === FORM.row) { const h = (n * DOORS.wide) / 2; return [[x - s * h, y + c * h, x + s * h, y - c * h]]; }
  const [hx, hy] = squareHalf(n), p = [[hx, -hy], [hx, hy], [-hx, hy], [-hx, -hy]].map(([u, v]) => [x + c * u - s * v, y + s * u + c * v]);
  return p.map((q, i) => [...q, ...p[(i + 1) % 4]]);
}
function segsMeet(p: readonly number[], x1: number, y1: number, x2: number, y2: number, within: number): boolean {
  const dx = p[2] - p[0], dy = p[3] - p[1], l = len(dx, dy);
  if (l > 1e-9) { const t = rayHitsSeg(p[0], p[1], dx / l, dy / l, x1, y1, x2, y2); if (t >= 0 && t <= l) return true; }
  return Math.min(segLen(p[0], p[1], x1, y1, x2, y2), segLen(p[2], p[3], x1, y1, x2, y2), segLen(x1, y1, p[0], p[1], p[2], p[3]), segLen(x2, y2, p[0], p[1], p[2], p[3])) < within;
}
/** The cast walls a formation in this pose would stand in; with `inside`, those that lie wholly within a square instead. */
function wallsAt(w: World, f: number, n: number, x: number, y: number, a: number, inside = false): number[] {
  const wl = w.walls, all = edges(f, n, x, y, a), hit: number[] = [], r = n * DOORS.wide;
  for (let k = 0; k < MAX_WALLS; k++) {
    if (!solidWall(wl.type[k]) && !isField(w, k)) continue;
    if (segLen(x, y, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k]) > r) continue;
    if (inside) {
      const dx = (wl.x1[k] + wl.x2[k]) / 2 - x, dy = (wl.y1[k] + wl.y2[k]) / 2 - y, c = cosTurns(a), s = sinTurns(a), [hx, hy] = squareHalf(n);
      if (Math.abs(dx * c + dy * s) < hx && Math.abs(dy * c - dx * s) < hy) hit.push(k);
    } else if (all.some((e) => segsMeet(e, wl.x1[k], wl.y1[k], wl.x2[k], wl.y2[k], STRUCT.wallThickness + 0.1))) hit.push(k);
  }
  return hit;
}
function heaveOver(w: World, k: number): void {
  const wl = w.walls;
  if (solidWall(wl.type[k])) { damageWall(w, k, 1e6); return; }
  w.events.push({ tick: w.clock[0], kind: 'burst', who: wl.owner[k], x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.8, look: EL.shield, ev: EV.wallBreak });
  wl.type[k] = WALL.none;
}
/**
 * The formation takes this pose, if no cast wall is in its way: then it stands still and heaves, and is through after DOORS.heaves s.
 * `anyway`: it is thrown there, and no wall holds it. True if it moved.
 */
export function moveForm(w: World, f: number, x: number, y: number, a: number, anyway = false): boolean {
  const q = w.doors!, s = f0(f), p = fa0(f), hit = wallsAt(w, f, q.n[s + F.doors], x, y, a);
  if (hit.length && !anyway && !q.n[s + F.strides]) {
    if (++q.n[s + F.held] < T(DOORS.heaves)) return false;
    q.n[s + F.strides] = T(DOORS.strides);
  }
  for (const k of hit) heaveOver(w, k);
  if (f === FORM.square) for (const k of wallsAt(w, f, q.n[s + F.doors], x, y, a, true)) heaveOver(w, k); // (one raised in its midst holds nobody up)
  q.n[s + F.held] = 0;
  q.at[p + FA.x] = x; q.at[p + FA.y] = y; q.at[p + FA.a] = a;
  return true;
}
/** Doors that stand on side `side` of a formation; with `free`, those that aren't frozen. */
export function sideUp(w: World, f: number, side: number, free = false): number {
  const q = w.doors!, n = q.n[f0(f) + F.doors];
  let up = 0;
  for (let k = 0; k < n; k++) { const s = d0(FIRST[f] + k); if (q.n[s + D.is] === DOOR_IS.up && !(free && q.n[s + D.ice]) && (f === FORM.row ? 0 : placeIn(f, n, k, 0, 0, 0).side) === side) up++; }
  return up;
}
/** The share of its pace that a formation has, dragging its frozen doors. */
export function dragged(w: World, f: number): number {
  const { n } = w.doors!, up = doorsUp(w, f);
  let ice = 0;
  for (let k = FIRST[f]; k < FIRST[f + 1]; k++) if (n[d0(k) + D.is] === DOOR_IS.up && n[d0(k) + D.ice]) ice++;
  return up ? 1 - (DOORS.drags * ice) / up : 1;
}
export function setFront(w: World, f: number, side: number): void { const s = f0(f); if (w.doors!.n[s + F.front] !== side) { w.doors!.n[s + F.front] = side; w.doors!.n[s + F.fork] = 0; } }

// ---- what hits it ----

/** Runes of these met body i, half of a door (hit.ts). `src`: whose. True if the wood just stopped it all. */
export function hitsDoor(w: World, i: number, src: number, fire: number, water: number, earth: number, cold = 0, ice = 0, spark = 0): boolean {
  const k = doorOf(w, i);
  if (k < 0) return false;
  const { n, at } = w.doors!, s = d0(k), a = da0(k), b = n[s + D.b] === i + 1 ? 1 : 0;
  const bites = fire > 0 || water > 0 || earth > 0 || (n[s + D.soak] > 0 && (cold > 0 || ice > 0 || spark > 0)) || (n[s + D.ice] > 0 && ice > 0);
  at[a + DA.fire + b] += fire; at[a + DA.water + b] += water; at[a + DA.rock + b] += earth; at[a + DA.cold + b] += cold; at[a + DA.ice + b] += ice; at[a + DA.spark + b] += spark;
  if (bites && src >= 0 && (fire > 0 || earth > 0 || spark > 0)) n[s + D.src] = src + 1;
  return !bites;
}
const burst = (w: World, x: number, y: number, look: number, amount: number, ev?: number): void => { w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x, y, amount, look, ...(ev ? { ev } : {}) }); };
function light(w: World, k: number, src: number): void {
  const { n } = w.doors!, s = d0(k), d = doorNow(w, k)!;
  if (n[s + D.soak] || n[s + D.lit]) return;
  n[s + D.lit] = 1; n[s + D.next] = T(DOORS.spreads); n[s + D.src] = src + 1;
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: d.x, y: d.y, ev: EV.doorCatches });
  burst(w, d.x, d.y, EL.fire, 0.9);
}
/** Door k is lost; whoever carried it fights on without. */
function lose(w: World, k: number, ev: number, look: number): void {
  const { n } = w.doors!, s = d0(k), d = doorNow(w, k)!;
  clearBody(w, n[s + D.a] - 1, ARCH.door); clearBody(w, n[s + D.b] - 1, ARCH.door);
  n[s + D.a] = n[s + D.b] = n[s + D.who] = n[s + D.lit] = n[s + D.ice] = 0;
  n[s + D.is] = DOOR_IS.ash; n[s + D.t] = 0;
  if (ev) w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: d.x, y: d.y, ev });
  burst(w, d.x, d.y, look, 1.1);
}
/** All of formation f's doors come down at once. So many of those who carried them (`fights`) go on without; the rest fall with their doors. */
export function dropForm(w: World, f: number, fights: number): void {
  const { n } = w.doors!;
  for (let k = FIRST[f]; k < FIRST[f + 1]; k++) {
    const s = d0(k), who = n[s + D.who] - 1;
    if (!n[s + D.is]) continue;
    if (n[s + D.is] !== DOOR_IS.ash) lose(w, k, EV.doorFalls, EL.earth);
    if (who >= 0 && fights-- <= 0) w.bodies.hp[who] = 0;
  }
}

/** The doors a bolt has gone through this time, as bits. */
let struck = 0;
/** Lightning worth `runes` goes through soaked door k into whoever carries it, and on to the soaked doors beside it. */
function shock(w: World, k: number, runes: number, src: number): void {
  const { n } = w.doors!, b = w.bodies, f = formOfDoor(k), who = n[d0(k) + D.who] - 1, { x, y } = poseOf(w, k), amount = runes * DAMAGE.lightning * DOORS.shocks;
  struck |= 1 << k;
  if (who >= 0) {
    b.hp[who] -= amount; b.lastHit[who] = w.clock[0]; b.lastEl[who] = EL.lightning; b.lastMix[who] = 0;
    w.events.push({ tick: w.clock[0], kind: 'hit', who, src, x: b.x[who], y: b.y[who], amount, look: EL.lightning });
  }
  for (let j = FIRST[f]; j < FIRST[f + 1]; j++) {
    const s = d0(j);
    if (struck & (1 << j) || n[s + D.is] !== DOOR_IS.up || !n[s + D.soak]) continue;
    const { x: x2, y: y2 } = poseOf(w, j);
    if (len(x2 - x, y2 - y) >= DOORS.reach) continue;
    w.events.push({ tick: w.clock[0], kind: 'zap', who: -1, x, y, x2, y2, look: EL.lightning });
    shock(w, j, runes * DOORS.passes, src);
  }
}
const most2 = (at: Float64Array, k: number): number => Math.max(at[k], at[k + 1]);

function tickDoor(w: World, k: number): void {
  const { n, at } = w.doors!, b = w.bodies, s = d0(k), a = da0(k), is = n[s + D.is];
  // the wood takes a wide spell once, however much of it the spell met
  const fire = most2(at, a + DA.fire), water = most2(at, a + DA.water), rock = most2(at, a + DA.rock), cold = most2(at, a + DA.cold), ice = most2(at, a + DA.ice), spark = most2(at, a + DA.spark);
  at.fill(0, a + DA.fire, a + DA.frost);
  const who = n[s + D.who] - 1;
  if (who >= 0 && (b.kind[who] !== KIND.enemy || b.arch[who] !== ARCH.skeleton || b.hp[who] <= 0)) n[s + D.who] = 0;
  if (is === DOOR_IS.comes) { if (--n[s + D.t] <= 0) { n[s + D.is] = DOOR_IS.up; n[s + D.t] = n[s + D.next] = 0; } }
  else n[s + D.t]++;
  if (n[s + D.soak]) n[s + D.soak]--;
  if (n[s + D.ice]) n[s + D.ice]--;
  const fades = 1 / T(DOORS.fades);
  if (is === DOOR_IS.up && n[s + D.ice]) {
    // frozen: Fire thaws it, and a rock or Ice breaks it; nothing else does anything to it
    at[a + DA.crack] = Math.max(0, at[a + DA.crack] + rock + ice - fades);
    if (at[a + DA.crack] >= DOORS.breaks) { lose(w, k, EV.doorFalls, EL.cold); return; }
    if (fire > 0 && (at[a + DA.heat] += fire) >= DOORS.catches / 2) { n[s + D.ice] = 0; at[a + DA.heat] = 0; }
  } else if (is === DOOR_IS.up) {
    if (n[s + D.soak]) {
      if (spark > 0) { struck = 0; shock(w, k, spark, n[s + D.src] - 1); }
      at[a + DA.frost] = Math.max(0, at[a + DA.frost] + cold + ice - fades);
      if (at[a + DA.frost] >= DOORS.freezes) {
        const { x, y } = poseOf(w, k);
        at[a + DA.frost] = at[a + DA.crack] = 0; n[s + D.soak] = 0; n[s + D.ice] = T(DOORS.frozen);
        burst(w, x, y, EL.cold, 0.9);
        return;
      }
    }
    if (water >= 1e-6) {
      if ((at[a + DA.heat] -= water * 2) < 0) at[a + DA.heat] = 0;
      if (n[s + D.lit] || water >= DOORS.soaks) n[s + D.soak] = T(DOORS.soaked);
      else n[s + D.soak] = Math.min(T(DOORS.soaked), n[s + D.soak] + Math.ceil((water / DOORS.soaks) * T(DOORS.soaked)));
      n[s + D.lit] = 0;
    }
    at[a + DA.heat] = n[s + D.soak] ? 0 : Math.max(0, at[a + DA.heat] + fire - fades); at[a + DA.earth] = Math.max(0, at[a + DA.earth] + rock - fades);
    if (at[a + DA.heat] >= DOORS.catches) { at[a + DA.heat] = 0; light(w, k, n[s + D.src] - 1); }
    if (at[a + DA.earth] >= DOORS.falls) {
      const d = doorNow(w, k)!;
      at[a + DA.earth] = 0; n[s + D.is] = DOOR_IS.flat; n[s + D.t] = 0; n[s + D.lit] = 0;
      clearBody(w, n[s + D.a] - 1, ARCH.door); clearBody(w, n[s + D.b] - 1, ARCH.door); n[s + D.a] = n[s + D.b] = 0;
      w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: d.x, y: d.y, ev: EV.doorFalls });
      burst(w, d.x, d.y, EL.earth, 1);
    } else if (n[s + D.lit]) {
      if (++n[s + D.lit] >= T(DOORS.burns)) { lose(w, k, EV.doorAsh, EL.fire); return; }
      if (--n[s + D.next] <= 0) { n[s + D.next] = T(DOORS.spreads); spread(w, k, n[s + D.src] - 1); }
    }
  } else if (is === DOOR_IS.flat) {
    if (!n[s + D.who]) lose(w, k, 0, EL.earth);
    else if (n[s + D.t] >= T(DOORS.flat)) { n[s + D.is] = DOOR_IS.up; n[s + D.t] = 0; }
  }
  // a door whose carrier is gone falls for good
  if (n[s + D.is] === DOOR_IS.up && !n[s + D.who]) lose(w, k, EV.doorFalls, EL.earth);
}
/** The nearest door that isn't lit catches from door k. */
function spread(w: World, k: number, src: number): void {
  const { n } = w.doors!, me = doorNow(w, k)!, f = formOfDoor(k);
  let best = -1, bd: number = DOORS.reach;
  for (let j = FIRST[f]; j < FIRST[f + 1]; j++) {
    const s = d0(j);
    if (j === k || n[s + D.is] !== DOOR_IS.up || n[s + D.lit] || n[s + D.soak]) continue;
    const o = doorNow(w, j)!, d = len(o.x - me.x, o.y - me.y);
    if (d < bd - 1e-9) { bd = d; best = j; }
  }
  if (best >= 0) light(w, best, src);
}

/** Bodies and carriers go where the pose has them. */
function carry(w: World, k: number): void {
  const { n } = w.doors!, b = w.bodies, s = d0(k), is = n[s + D.is];
  if (!is || is === DOOR_IS.ash) return;
  const d = poseOf(w, k);
  const c = cosTurns(d.face), si = sinTurns(d.face), who = n[s + D.who] - 1;
  if (who >= 0) {
    const back = is === DOOR_IS.comes ? 0 : DOORS.behind;
    b.x[who] = d.x - c * back; b.y[who] = d.y - si * back; b.face[who] = d.face; b.vx[who] = b.vy[who] = b.kx[who] = b.ky[who] = 0;
  }
  if (is !== DOOR_IS.up) return;
  for (let h = 0; h < 2; h++) {
    const slot = s + (h ? D.b : D.a), off = h ? DOORS.half : -DOORS.half, x = d.x - si * off, y = d.y + c * off;
    let i = n[slot] - 1;
    if (i < 0) { i = spawnEnemy(w, ARCH.door, x, y); n[slot] = i + 1; if (i < 0) continue; }
    b.x[i] = x; b.y[i] = y; b.face[i] = d.face; b.hp[i] = b.maxHp[i]; b.kx[i] = b.ky[i] = 0; b.stun[i] = b.frozen[i] = b.burn[i] = b.down[i] = 0;
  }
}

// ---- its forks, and what it is pushed against ----

function tickForks(w: World, f: number, still: boolean): void {
  const { n, at } = w.doors!, b = w.bodies, s = f0(f), a = fa0(f), o = DOORS.forks;
  if (n[s + F.rest] > 0) n[s + F.rest]--;
  const front = n[s + F.front], count = n[s + F.doors];
  if (still || !sideUp(w, f, front, true)) { n[s + F.fork] = 0; return; }
  const face = at[a + FA.a] + front * 0.25, c = cosTurns(face), si = sinTurns(face), [hx, hy] = f === FORM.row ? [0, (count * DOORS.wide) / 2] : squareHalf(count), out = front % 2 ? hy : hx, wide = front % 2 ? hx : hy;
  const reached: number[] = [];
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i] || b.kind[i] !== KIND.wizard || b.downed[i]) continue;
    const dx = b.x[i] - at[a + FA.x], dy = b.y[i] - at[a + FA.y], u = dx * c + dy * si - out, v = -dx * si + dy * c;
    if (u > 0 && u < o.reach + b.r[i] && Math.abs(v) < wide + 0.3) reached.push(i);
  }
  if (!n[s + F.fork]) { if (reached.length && !n[s + F.rest]) n[s + F.fork] = 1; return; }
  if (++n[s + F.fork] < T(o.draws)) return;
  n[s + F.fork] = 0; n[s + F.rest] = T(o.rest);
  w.events.push({ tick: w.clock[0], kind: 'note', who: -1, x: at[a + FA.x] + c * out, y: at[a + FA.y] + si * out, ev: EV.forks });
  let by = -1;
  for (let k = FIRST[f]; k < FIRST[f + 1] && by < 0; k++) if (n[d0(k) + D.is] === DOOR_IS.up) by = n[d0(k) + D.who] - 1;
  if (by < 0) return;
  for (const i of reached) { strike(w, by, i, o.hurts, 0, c, si); addKnock(w, i, c, si, o.throws); }
}

/** Once a tick, before anything moves. `still`: that formation's forks are at rest now. */
export function tickDoors(w: World, still: (f: number) => boolean): void {
  const q = w.doors!;
  workAdd('doors', MAX_DOORS);
  for (let s = 0; s < MAX_SEATS; s++) if (q.sear[s]) q.sear[s]--;
  for (let k = 0; k < MAX_DOORS; k++) if (q.n[d0(k) + D.is]) tickDoor(w, k);
  for (let f = 0; f < MAX_FORMS; f++) {
    if (!q.n[f0(f) + F.doors]) continue;
    if (q.n[f0(f) + F.strides]) q.n[f0(f) + F.strides]--;
    tickForks(w, f, still(f));
  }
  for (let k = 0; k < MAX_DOORS; k++) carry(w, k);
}

/** The doors that stand, as doorsPush works them out once a tick: which, where, and the cosine and sine of the way each looks. */
const UP = { n: 0, k: new Int32Array(MAX_DOORS), x: new Float64Array(MAX_DOORS), y: new Float64Array(MAX_DOORS), c: new Float64Array(MAX_DOORS), s: new Float64Array(MAX_DOORS) };
/** At the end of a tick: nobody stands in the wood, nor (while it is `whole`) inside a square; and a burning door burns who touches it. */
export function doorsPush(w: World, whole: boolean): void {
  const q = w.doors!, b = w.bodies, most = DOORS.puts / 60, a = fa0(FORM.square), square = whole ? q.n[f0(FORM.square) + F.doors] : 0;
  UP.n = 0;
  for (let k = 0; k < MAX_DOORS; k++) if (q.n[d0(k) + D.is] === DOOR_IS.up) { const p = poseOf(w, k), j = UP.n++; UP.k[j] = k; UP.x[j] = p.x; UP.y[j] = p.y; UP.c[j] = cosTurns(p.face); UP.s[j] = sinTurns(p.face); }
  if (!UP.n && !square) return;
  const ca = cosTurns(q.at[a + FA.a]), sa = sinTurns(q.at[a + FA.a]), hx = square ? squareHalf(square)[0] : 0, hy = square ? squareHalf(square)[1] : 0;
  for (let i = 0; i < MAX_BODIES; i++) {
    const wizard = i < MAX_SEATS && w.seats.active[i] !== 0 && b.kind[i] === KIND.wizard, loose = i >= MAX_SEATS && b.kind[i] === KIND.enemy && b.arch[i] === ARCH.skeleton && alive(w, i) && carriesDoor(w, i) < 0;
    if (!wizard && !loose) continue;
    const r = b.r[i];
    if (square) {
      const dx = b.x[i] - q.at[a + FA.x], dy = b.y[i] - q.at[a + FA.y], u = dx * ca + dy * sa, v = -dx * sa + dy * ca, ou = hx + r - Math.abs(u), ov = hy + r - Math.abs(v);
      if (ou > 0 && ov > 0) {
        const d = Math.min(most, Math.min(ou, ov)), pu = ou <= ov ? (u >= 0 ? d : -d) : 0, pv = ou <= ov ? 0 : v >= 0 ? d : -d;
        b.x[i] += ca * pu - sa * pv; b.y[i] += sa * pu + ca * pv;
      }
    }
    for (let j = 0; j < UP.n; j++) {
      const s = d0(UP.k[j]), c = UP.c[j], si = UP.s[j], dx = b.x[i] - UP.x[j], dy = b.y[i] - UP.y[j], u = dx * c + dy * si, over = Math.max(0, Math.abs(-dx * si + dy * c) - DOORS.wide / 2);
      if (over > DOORS.hot) continue;
      if (UP.k[j] < FIRST[FORM.square] && over < r) { const in_ = 0.15 + r - Math.abs(u); if (in_ > 0) { const p = Math.min(most, in_) * (u >= 0 ? 1 : -1); b.x[i] += c * p; b.y[i] += si * p; } }
      if (wizard && q.n[s + D.lit] && !q.sear[i] && !b.downed[i] && len(Math.max(0, Math.abs(u) - r), Math.max(0, over - r)) < DOORS.hot - r / 2) { q.sear[i] = T(DOORS.again); ignite(w, i, DOORS.sears, q.n[s + D.src] - 1); }
    }
  }
}

/** A mode with doors in it. `behind`: may carrier i be hurt though its door stands (somebody is at its back)? */
export function withDoors(m: Mode, behind: (w: World, i: number, k: number) => boolean): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); w.doors = newDoors(); },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.doors ? [w.doors] : [])],
    passes: (w, i) => carriesDoor(w, i) >= 0 || (m.passes?.(w, i) ?? false),
    unhurt: (w, i) => { const k = carriesDoor(w, i); return (k >= 0 && w.doors!.n[d0(k) + D.is] !== DOOR_IS.flat && !behind(w, i, k)) || (m.unhurt?.(w, i) ?? false); },
    enemies: { ...m.enemies, restAt: (w, i) => (carriesDoor(w, i) >= 0 ? [w.bodies.x[i], w.bodies.y[i]] : m.enemies?.restAt?.(w, i)) },
    onSpawn: (w, i) => {
      if (w.doors) for (let k = 0; k < MAX_DOORS; k++) for (const at of [D.a, D.b, D.who]) if (w.doors.n[d0(k) + at] === i + 1) w.doors.n[d0(k) + at] = 0;
      m.onSpawn?.(w, i);
    },
  };
}
