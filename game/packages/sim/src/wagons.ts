/**
 * The runaway wagons on the opening's haul road (quarry.ts): two, loaded, that goblins let go at whoever comes up it, one
 * after the other.
 *
 *   STAND  it stands across the road's slope with its pushers behind it, until a wizard has all of that in the picture.
 *   HEAVE  they put their backs into it. Whoever stops the last of them stops the wagon.
 *   ROLL   it runs down the road along its own side of it, and over whoever is in the way: wizards and goblins alike, once each.
 *   WRECK  it has hit the stack of cut blocks at the road's foot, in the corner that nobody has to walk through; or a wall or glass somebody raised, and is thrown
 *          aside against the rock.
 *
 * Standing or wrecked it is solid; rolling, it hits. Its lane leaves a wizard room on either side. Everything is counted from
 * the marker quarry-mouth, x down the road. why: design/2026-12-24-the-wagons-and-the-bend
 */
import { bulldozes } from './auras';
import { ARCH } from './archetypes';
import { T } from './config';
import { canAct } from './cast';
import { EL } from './elements';
import { roadShut } from './harbor';
import { addKnock, slabBlock, softenBlow } from './hit';
import { len } from './geom';
import type { Mode } from './mode';
import { markerOf, type RoomDef } from './room';
import { spawnEnemy } from './spawn';
import { framed } from './talk';
import { TERRAIN_HIT, damageWall, segLen, segT, wallAt } from './walls';
import { EV, KIND, MAX_BODIES, MAX_SEATS, TEAM, alive, hopSafe, type Wagons, type World } from './world';

export const WAGON = {
  /** Each one's middle as it stands: u down the road from its head, and across it. */
  at: [[17, -1.6], [7, 1.5]] as readonly (readonly [number, number])[],
  /** Half its length and half its width, u. */
  long: 2.4, wide: 1.35,
  /** Its pushers stand this far behind its middle, u, and these far across it; two of them, and one more with three wizards or more. */
  behind: 3.1, abreast: [-0.75, 0.75, 0] as readonly number[],
  /** The first goes once a wizard is this near the road's middle line, u, with all of it in the picture; either goes at one nearer than `close`. */
  line: 9.5, close: 7,
  /** s of heaving; s after the first has stopped before the second is let go. */
  heave: 1.1, next: 0.9,
  /** How it gathers speed, u/s², and its most, u/s. */
  gathers: 5, most: 11,
  /** What it does to whoever it runs over: damage before any ward, u/s thrown aside, s on the ground. Slower than `slow`, u/s, it only shoves. */
  dmg: 45, throws: 13, floors: 0.9, slow: 2,
  /** What it does to a wall or glass. */
  batters: 70,
  /** Thrown aside off a wall: s it takes, and how far across the road from its middle it ends, against the cliff. */
  aside: 0.6, rock: -3.3,
  /** How fast it squeezes out along the road whoever it pins against the cliff, u/s. */
  squeeze: 12,
  /** u from the road's head within which the pushers are laid, and a wizard this near one of them, u, is fought instead. */
  lays: 60, minds: 4,
  /** How high across the road the ground still is the road's, u, for finding a wizard on it. */
  road: 5.5,
} as const;

export const WAGON_PHASE = { stand: 0, heave: 1, roll: 2, wreck: 3 } as const;
/** w.wagons.state slots: laid, then for each wagon its phase, ticks in it, and what stopped it (1: the blocks, 2: something raised). */
const WS = { laid: 0, each: 1, phase: 0, t: 1, by: 2, size: 3 } as const;
/** w.wagons.at slots, for each wagon: x and y from the marker, u/s, u rolled, and the y it was stopped at. */
const WA = { x: 0, y: 1, v: 2, run: 3, from: 4, size: 5 } as const;
const COUNT = WAGON.at.length;

export function newWagons(): Wagons {
  const at = new Float64Array(COUNT * WA.size);
  WAGON.at.forEach(([x, y], k) => { at[k * WA.size + WA.x] = x; at[k * WA.size + WA.y] = y; });
  return { state: new Int32Array(WS.each + COUNT * WS.size), at, tag: new Uint8Array(MAX_BODIES), hit: new Uint8Array(MAX_BODIES) };
}
export const hasWagons = (def: RoomDef): boolean => !!markerOf(def, 'quarry-mouth');

export interface Wagon { phase: number; /** Ticks in it. */ t: number; x: number; y: number; /** u it has rolled. */ run: number; speed: number; /** It was stopped by something raised, not by the blocks. */ thrown: boolean }
/** Wagon k as it is now, in the world. */
export function wagonOf(w: World, k: number): Wagon {
  const o = markerOf(w.def, 'quarry-mouth')!, { state, at } = w.wagons!, s = WS.each + k * WS.size, a = k * WA.size;
  return { phase: state[s + WS.phase], t: state[s + WS.t], x: o.x + at[a + WA.x], y: o.y + at[a + WA.y], run: at[a + WA.run], speed: at[a + WA.v], thrown: state[s + WS.by] === 2 };
}
/** The wagon that body i is heaving at now, or -1. */
export const heaving = (w: World, i: number): number => { const k = w.wagons ? w.wagons.tag[i] - 1 : -1; return k >= 0 && canAct(w, i) && w.wagons!.state[WS.each + k * WS.size] === WAGON_PHASE.heave ? k : -1; };

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return n; };
const pusher = (w: World, i: number, k: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.wagons!.tag[i] === k + 1;

/** Where pusher i of a standing wagon keeps to. */
function rest(w: World, i: number): [number, number] | undefined {
  const k = w.wagons!.tag[i] - 1;
  if (k < 0) return undefined;
  let n = 0;
  for (let j = MAX_SEATS; j < i; j++) if (pusher(w, j, k)) n++;
  const g = wagonOf(w, k);
  return [g.x - WAGON.behind, g.y + WAGON.abreast[n % WAGON.abreast.length]];
}

function lay(w: World): void {
  const n = party(w) > 2 ? 3 : 2;
  w.wagons!.state[WS.laid] = 1;
  for (let k = 0; k < COUNT; k++) {
    if (w.wagons!.state[WS.each + k * WS.size] !== WAGON_PHASE.stand) continue;
    const g = wagonOf(w, k);
    for (let j = 0; j < n; j++) { const i = spawnEnemy(w, ARCH.swarmer, g.x - WAGON.behind, g.y + WAGON.abreast[j]); if (i >= 0) w.wagons!.tag[i] = k + 1; }
  }
}

/** Has a wizard on the road wagon k and its pushers in the picture, or come close to it? */
function met(w: World, k: number): boolean {
  const b = w.bodies, g = wagonOf(w, k), o = markerOf(w.def, 'quarry-mouth')!;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s) || b.downed[s] || b.x[s] < g.x) continue;
    const off = Math.abs(b.y[s] - o.y);
    if (len(b.x[s] - g.x, b.y[s] - g.y) < WAGON.close && off < WAGON.road) return true;
    if (off < WAGON.line && framed(w, s, [g.x - WAGON.behind - 0.5, g.y])) return true;
  }
  return false;
}

/** Runs over body i, thrown to the side of the lane it is on. */
function runOver(w: World, i: number, laneY: number): void {
  const b = w.bodies, d = softenBlow(w, i, slabBlock(w, i, WAGON.dmg));
  if (d > 0) { b.hp[i] -= d; b.lastHit[i] = w.clock[0]; }
  w.events.push({ tick: w.clock[0], kind: 'hit', who: i, src: -1, x: b.x[i], y: b.y[i], amount: d });
  w.events.push({ tick: w.clock[0], kind: 'note', ev: EV.knock, who: i, src: -1, x: b.x[i], y: b.y[i] });
  // (0.6, 0.8): forward with it, and more aside
  addKnock(w, i, 0.6, b.y[i] < laneY ? -0.8 : 0.8, WAGON.throws);
  if (!bulldozes(w, i)) b.down[i] = Math.max(b.down[i], T(WAGON.floors));
}

/** What its front meets: the rock, a wall or glass of anybody's (its slot), or -1. */
function meets(w: World, x: number, y: number): number {
  let rock = -1;
  for (const o of [0, -0.7, 0.7]) {
    const k = wallAt(w, x + WAGON.long, y + o * WAGON.wide, 0.1, TEAM.enemies);
    if (k === TERRAIN_HIT) rock = k; else if (k >= 0) return k;
  }
  return rock;
}

function stop(w: World, k: number, by: number): void {
  const { state, at } = w.wagons!, s = WS.each + k * WS.size, a = k * WA.size, g = wagonOf(w, k);
  state[s + WS.phase] = WAGON_PHASE.wreck; state[s + WS.t] = 0; state[s + WS.by] = by;
  at[a + WA.v] = 0; at[a + WA.from] = at[a + WA.y];
  w.events.push({ tick: w.clock[0], kind: 'burst', who: -1, x: g.x + WAGON.long, y: g.y, amount: 1, look: EL.earth });
}

function roll(w: World, k: number): void {
  const { at, hit } = w.wagons!, a = k * WA.size, b = w.bodies, v = Math.min(WAGON.most, at[a + WA.v] + WAGON.gathers / 60);
  at[a + WA.v] = v; at[a + WA.x] += v / 60; at[a + WA.run] += v / 60;
  const g = wagonOf(w, k);
  for (let i = 0; i < b.kind.length; i++) {
    if (hit[i] & (1 << k) || !alive(w, i) || (i < MAX_SEATS && b.downed[i]) || hopSafe(w, i) || w.mode.unhurt?.(w, i)) continue;
    if (Math.abs(b.x[i] - g.x) > WAGON.long + b.r[i] || Math.abs(b.y[i] - g.y) > WAGON.wide + b.r[i]) continue;
    if (v < WAGON.slow) continue;
    hit[i] |= 1 << k;
    runOver(w, i, g.y);
  }
  const by = meets(w, g.x, g.y);
  if (by === -1) {
    // the one before it, lying in its way
    for (let j = 0; j < COUNT; j++) { const o = wagonOf(w, j); if (j !== k && o.phase === WAGON_PHASE.wreck && o.x > g.x && o.x - g.x < 2 * WAGON.long && Math.abs(o.y - g.y) < 1.6 * WAGON.wide) { stop(w, k, 1); return; } }
    return;
  }
  if (by !== TERRAIN_HIT) damageWall(w, by, WAGON.batters, 0, g.x + WAGON.long, g.y);
  stop(w, k, by === TERRAIN_HIT ? 1 : 2);
}

function tickWagon(w: World, k: number): void {
  const { state, at, tag } = w.wagons!, s = WS.each + k * WS.size, a = k * WA.size, b = w.bodies;
  const phase = state[s + WS.phase], t = state[s + WS.t];
  if (phase === WAGON_PHASE.wreck) {
    if (t < T(60)) state[s + WS.t]++;
    if (state[s + WS.by] === 2 && t <= T(WAGON.aside)) { const u = t / T(WAGON.aside); at[a + WA.y] = at[a + WA.from] + (WAGON.rock - at[a + WA.from]) * u * (2 - u); }
    return;
  }
  if (phase === WAGON_PHASE.roll) { state[s + WS.t]++; roll(w, k); return; }
  let hands = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!pusher(w, i, k)) continue;
    // one who is hurt, or has a wizard upon it, has other things to do; but not with the wagon about to go
    let near = b.lastHit[i] > 0;
    if (phase === WAGON_PHASE.stand) for (let p = 0; p < MAX_SEATS; p++) if (isWizard(w, p) && !b.downed[p] && len(b.x[p] - b.x[i], b.y[p] - b.y[i]) < WAGON.minds) near = true;
    if (near) tag[i] = 0; else if (canAct(w, i)) hands++;
  }
  if (phase === WAGON_PHASE.stand) {
    const before = k ? WS.each + (k - 1) * WS.size : -1;
    const turn = before < 0 || (state[before + WS.phase] === WAGON_PHASE.wreck ? state[before + WS.t] >= T(WAGON.next) : !left(w, k - 1));
    if (hands && turn && met(w, k)) { state[s + WS.phase] = WAGON_PHASE.heave; state[s + WS.t] = 0; }
    return;
  }
  if (!hands) { if (!left(w, k)) { state[s + WS.phase] = WAGON_PHASE.stand; state[s + WS.t] = 0; } return; }
  if (++state[s + WS.t] < T(WAGON.heave)) return;
  state[s + WS.phase] = WAGON_PHASE.roll; state[s + WS.t] = 0;
  for (let i = 0; i < MAX_BODIES; i++) if (tag[i] === k + 1) { tag[i] = 0; w.wagons!.hit[i] |= 1 << k; } // (their own runs over none of them)
}
/** Has wagon k any pushers left? */
function left(w: World, k: number): boolean { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (pusher(w, i, k)) return true; return false; }

/** Is anybody by the haul road? */
function someone(w: World): boolean {
  const o = markerOf(w.def, 'quarry-mouth')!, b = w.bodies;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && len(b.x[s] - o.x, b.y[s] - o.y) < WAGON.lays) return true;
  return false;
}
function tickWagons(w: World): void {
  if (!someone(w) || roadShut(w)) return;
  if (!w.wagons!.state[WS.laid]) lay(w);
  for (let k = 0; k < COUNT; k++) tickWagon(w, k);
}

/** Is there rock on the way from (x, y) to (x2, y2) for a body of radius r? */
function rockBetween(w: World, x: number, y: number, x2: number, y2: number, r: number): boolean {
  const n = Math.ceil(len(x2 - x, y2 - y) / 0.2);
  for (let q = 1; q <= n; q++) if (wallAt(w, x + ((x2 - x) * q) / n, y + ((y2 - y) * q) / n, r) === TERRAIN_HIT) return true;
  return false;
}
/** One that isn't rolling is as solid as rock, its ends rounded so that whoever walks into it goes round. Whoever it has pinned against the cliff is squeezed out past its nearer end, never into the rock. */
function holdOff(w: World): void {
  const b = w.bodies;
  for (let k = 0; k < COUNT; k++) {
    const g = wagonOf(w, k), half = WAGON.long - WAGON.wide;
    if (g.phase === WAGON_PHASE.roll) continue;
    for (let i = 0; i < b.kind.length; i++) {
      const min = WAGON.wide + b.r[i];
      if (b.kind[i] === KIND.none || Math.abs(b.x[i] - g.x) > WAGON.long + b.r[i] || Math.abs(b.y[i] - g.y) > min) continue;
      const d = segLen(b.x[i], b.y[i], g.x - half, g.y, g.x + half, g.y);
      if (d >= min) continue;
      const cx = g.x - half + 2 * half * segT(b.x[i], b.y[i], g.x - half, g.y, g.x + half, g.y), nx = d > 1e-6 ? (b.x[i] - cx) / d : 0, ny = d > 1e-6 ? (b.y[i] - g.y) / d : 1;
      if (!rockBetween(w, b.x[i], b.y[i], cx + nx * min, g.y + ny * min, b.r[i] * 0.5)) { b.x[i] = cx + nx * min; b.y[i] = g.y + ny * min; continue; }
      const out = WAGON.squeeze / 60 * (b.x[i] < g.x ? -1 : 1), to = b.x[i] + out;
      b.x[i] = rockBetween(w, b.x[i], b.y[i], to, b.y[i], b.r[i] * 0.2) ? b.x[i] - out : to;
    }
  }
}

/** Both of them long since at the road's foot and nobody by them, for starting past them. */
export function wagonsDone(w: World): void {
  const { state, at } = w.wagons!;
  state[WS.laid] = 1;
  for (let k = 0; k < COUNT; k++) { state[WS.each + k * WS.size] = WAGON_PHASE.wreck; state[WS.each + k * WS.size + WS.t] = T(60); state[WS.each + k * WS.size + WS.by] = 1; at[k * WA.size + WA.x] = WAGON_END; at[k * WA.size + WA.run] = WAGON_END - WAGON.at[k][0]; }
}
/** u down the road that a wagon's middle ends at, against the blocks. */
export const WAGON_END = 35.8;

/** A world with the haul road's wagons, over that world's own rules. */
export function withWagons(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasWagons(w.def)) w.wagons = newWagons(); },
    director: (w) => { m.director(w); if (w.wagons) tickWagons(w); },
    late: (w) => { m.late?.(w); if (w.wagons && someone(w)) holdOff(w); },
    enemies: { ...m.enemies, restAt: (w, i) => (w.wagons ? rest(w, i) : undefined) ?? m.enemies?.restAt?.(w, i) },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.wagons ? [w.wagons] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.wagons) w.wagons.tag[i] = w.wagons.hit[i] = 0; },
  };
}
