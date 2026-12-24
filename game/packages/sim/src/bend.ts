/**
 * The bend above the opening's quarry, and the lamps on the road from there to the court.
 *
 *   Nobody is there until the quarry's hammer has stopped.
 *   WAIT  a brute stands under a trough that leaks on him, archers on the ramp behind him, until somebody has come up the cut.
 *   ON    they fight. He is soaked already, so Cold freezes him, and Earth breaks what is frozen, as the hammer did.
 *   WON   nobody is left. Along the west road the lamps go out one after another ahead of whoever comes, towards the court.
 *
 * The leak is only water on the floor, by the floor's own rules (surfaces.ts): it soaks whoever stands in it. Everything is
 * counted from the marker quarry-bend. why: design/2026-12-24-the-wagons-and-the-bend
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { EL } from './elements';
import { beforeFreePlay } from './flame';
import { len } from './geom';
import type { Mode } from './mode';
import { markerOf, type RoomDef } from './room';
import { QUARRY_PHASE, hammerDone, hammerStopped, quarryPhase } from './quarry';
import { spawnEnemy } from './spawn';
import { floorDisc } from './surfaces';
import { EV, KIND, MAX_BODIES, MAX_SEATS, type Bend, type World } from './world';
import { wagonsDone } from './wagons';

type At = readonly [number, number];
export const BEND = {
  /** Where the brute stands under the leak, and where the archers do, in the order they come: two, and one more for each wizard past the first. */
  brute: [-1.6, -1.4] as At, archers: [[9, -1.2], [11, 1.6], [13.5, -0.4], [15.5, 1.8], [17.5, -1.4]] as readonly At[],
  /** He has been at the hammer before you: his health as a share of a brute's, more of it with each wizard past the first, and how much of that is left. One rune of Cold then freezes him while he is wet, and two blows of Earth break him. */
  worn: 0.45, hardy: 0.6, left: 0.75,
  /** The leak: its middle, u across it, and s between two of its splashes. */
  leak: [-1.8, -1.6] as At, puddle: 2, drips: 0.5,
  /** u from a wizard to the bend within which they are laid; how near the brute one comes before he turns on them. */
  lays: 34, wakes: 11,
  /** Where the party is up again after everybody was down, and where a start at the bend puts them: down the cut. */
  foot: [-1.6, 24] as At,
  /** How near a wizard is to a lamp for it to go out, u, and the least s between two. */
  lamp: 15, every: 0.5,
  /** How near the west gate the road counts as walked to its end, u. */
  gate: 8,
} as const;

export const BEND_PHASE = { wait: 0, on: 1, won: 2 } as const;
/** w.bend.state slots: laid, the phase, ticks in it, lamps out, ticks since the last one went or came back, and whether they are coming back. */
export const BS_BEND = { laid: 0, phase: 1, t: 2, out: 3, since: 4, back: 5 } as const;
/** w.bend.tag: 1 the brute, 2 and on the archers by their place. */

export const newBend = (): Bend => ({ state: new Int32Array(6), tag: new Uint8Array(MAX_BODIES) });
export const hasBend = (def: RoomDef): boolean => !!markerOf(def, 'quarry-bend');
export const bendPhase = (w: World): number => (w.bend ? w.bend.state[BS_BEND.phase] : BEND_PHASE.won);
/** The west road's lamps in the order they go out: the map's markers west-lamp-0 and on. */
export function westLamps(def: RoomDef): readonly At[] {
  const l: At[] = [];
  for (let m; (m = markerOf(def, `west-lamp-${l.length}`)); ) l.push([m.x, m.y]);
  return l;
}
/** s since lamp k of the west road went out, or -1 while it burns. */
export function lampOut(w: World, k: number): number {
  const st = w.bend?.state;
  // (only the newest one's moment is kept: the one before it is out for good)
  return !st || k >= st[BS_BEND.out] ? -1 : k === st[BS_BEND.out] - 1 && !st[BS_BEND.back] ? st[BS_BEND.since] / 60 : 60;
}

const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
const party = (w: World): number => { let n = 0; for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) n++; return Math.max(1, n); };
export function byBend(w: World, [x, y]: At): [number, number] { const o = markerOf(w.def, 'quarry-bend')!; return [o.x + x, o.y + y]; }
/** u from a point to the nearest wizard on their feet. */
function nearest(w: World, [x, y]: readonly [number, number]): number {
  let d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s) && !w.bodies.downed[s]) d = Math.min(d, len(w.bodies.x[s] - x, w.bodies.y[s] - y));
  return d;
}
const ours = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bend!.tag[i] > 0 && w.bodies.hp[i] > 0;

function lay(w: World): void {
  const st = w.bend!.state, n = party(w);
  st[BS_BEND.laid] = 1; st[BS_BEND.phase] = BEND_PHASE.wait; st[BS_BEND.t] = 0;
  const put = (arch: number, at: At, tag: number, face: number, hpMult = 1): number => { const i = spawnEnemy(w, arch, ...byBend(w, at), { face, hpMult }); if (i >= 0) w.bend!.tag[i] = tag; return i; };
  const i = put(ARCH.brute, BEND.brute, 1, 0.25, BEND.worn * (1 + BEND.hardy * (n - 1)));
  if (i >= 0) w.bodies.hp[i] *= BEND.left;
  for (let k = 0; k < Math.min(BEND.archers.length, n + 1); k++) put(ARCH.caster, BEND.archers[k], 2 + k, 0.5);
}

/** Everybody was down and is up again (battery-waves.ts): from the cut's foot, with all of them at their places. */
function again(w: World, toFoot: boolean): void {
  const b = w.bodies;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) b.kind[i] = KIND.none;
  if (toFoot) putAtFoot(w);
  lay(w);
}
function putAtFoot(w: World): void {
  const b = w.bodies, [x, y] = byBend(w, BEND.foot);
  for (let s = 0; s < MAX_SEATS; s++) if (isWizard(w, s)) { b.x[s] = x - 0.7 + (s & 1) * 1.4; b.y[s] = y + (s >> 1) * 1.4; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; }
}

function tickBend(w: World): void {
  const st = w.bend!.state, b = w.bodies;
  const d = nearest(w, byBend(w, [0, 0])), won = st[BS_BEND.phase] === BEND_PHASE.won;
  if (st[BS_BEND.phase] === BEND_PHASE.on && (w.events.some((e) => e.ev === EV.wiped) || quarryPhase(w) === QUARRY_PHASE.met)) { again(w, quarryPhase(w) !== QUARRY_PHASE.met); return; }   // (or the quarry's fight, still on below, has started over and put them at its own start)
  if (!won && !st[BS_BEND.laid]) { if (d > BEND.lays || !hammerStopped(w)) return; lay(w); }
  // (nobody near: no splashes, but the last archer may be brought down far along the road)
  if (d <= BEND.lays && st[BS_BEND.t]++ % T(BEND.drips) === 0) floorDisc(w, ...byBend(w, BEND.leak), BEND.puddle, EL.water);
  if (won) { tickLamps(w); return; }
  let left = 0, hurt = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) { left++; if (b.lastHit[i] > 0) hurt = true; }
  if (!left) { st[BS_BEND.phase] = BEND_PHASE.won; return; }
  if (st[BS_BEND.phase] === BEND_PHASE.wait && (hurt || nearest(w, byBend(w, BEND.brute)) < BEND.wakes)) st[BS_BEND.phase] = BEND_PHASE.on;
}

/** From now on the lamps come back, one after another from the court outward (for the opening's end). */
export function relightWestRoad(w: World): void { if (w.bend && !w.bend.state[BS_BEND.back]) { w.bend.state[BS_BEND.back] = 1; w.bend.state[BS_BEND.since] = 0; } }

function tickLamps(w: World): void {
  const st = w.bend!.state;
  if (st[BS_BEND.since] < T(60)) st[BS_BEND.since]++;
  if (st[BS_BEND.back]) { if (st[BS_BEND.out] && st[BS_BEND.since] >= T(BEND.every)) { st[BS_BEND.out]--; st[BS_BEND.since] = 0; } return; }
  if (st[BS_BEND.out] && st[BS_BEND.since] < T(BEND.every)) return;
  const next = markerOf(w.def, `west-lamp-${st[BS_BEND.out]}`);
  if (!next || nearest(w, [next.x, next.y]) > BEND.lamp) return;
  st[BS_BEND.out]++; st[BS_BEND.since] = 0;
}

/** Has wizard i walked the west road to its gate? */
export function atWestGate(w: World, i: number): boolean {
  const g = markerOf(w.def, 'west-gate');
  return !!g && bendPhase(w) === BEND_PHASE.won && len(w.bodies.x[i] - g.x, w.bodies.y[i] - g.y) < BEND.gate;
}

/** A world with the bend and the west road's lamps, over that world's own rules. */
export function withBend(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasBend(w.def)) w.bend = newBend(); },
    director: (w) => { m.director(w); if (w.bend) tickBend(w); },
    enemies: { ...m.enemies, restAt: (w, i) => {
      const n = w.bend?.tag[i] ?? 0;
      return n && bendPhase(w) === BEND_PHASE.wait ? byBend(w, n === 1 ? BEND.brute : BEND.archers[n - 2]) : m.enemies?.restAt?.(w, i);
    } },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.bend ? [w.bend] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.bend) w.bend.tag[i] = 0; },
    checkpoints: beforeFreePlay(m.checkpoints ?? [], { id: 'bend', name: 'The bend above the quarry: the hammer has stopped', apply: (w) => {
      m.checkpoints?.find((c) => c.id === 'quarry')?.apply(w);
      if (!w.bend) return;
      if (w.wagons) wagonsDone(w);
      hammerDone(w);
      putAtFoot(w);
    } }),
  };
}
