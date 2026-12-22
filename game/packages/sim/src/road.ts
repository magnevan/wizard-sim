/**
 * The things on the way to cut (docs/explorations/2026-12-21-first-stage.md, "The road down"): straw goblins on their
 * stands by a tipped cart, one and then a pair (the place for a Strike and a Sweep), and three clumps of thorn vines across the road from the main gate to the infirmary, each
 * thicker than the last. The straw is harmless and gives nothing. A thorn knot falls to one blow of the plain blade, so
 * one Sweep clears a clump, and scratches whoever cuts it, lightly: nobody has Life yet. They are no part of the
 * infirmary's knots (infirmary.ts) or of any fight.
 *
 * Spots are the room's markers road-straw-<k> and road-thorns-<clump>-<k> (tools/kit/compose.py lays them). A group is
 * laid once a wizard comes within ROAD.near of its first marker. why: code/2026-12-22-road-dressing
 */
import { ARCH, ARCHETYPES } from './archetypes';
import type { Blow } from './blows';
import { T } from './config';
import { EL } from './elements';
import { len } from './geom';
import { hitEvent } from './payload';
import type { MarkerDef, RoomDef } from './room';
import { spawnEnemy } from './spawn';
import { KIND, MAX_BODIES, MAX_SEATS, type Road, type World } from './world';

export const ROAD = {
  /** u: a group is laid once a wizard is this near its first marker. */
  near: 45,
  /** What a blow into a clump costs whoever swung it, once however many knots it catches. */
  scratch: 2,
  /** s before the thorns can scratch the same wizard again: longer than a Sweep's spin, which lands over several ticks. */
  again: 0.8,
  /** u: only a wizard this near the knot is scratched, so a burn or a spell from afar costs nothing. */
  reach: 3.5,
  /** The clump that closes the way, on the ramp: who leads stops for it (guide.ts). The others have open road beside them. why: code/2026-12-22-cold-snags */
  shut: 'thorns-2',
} as const;

/** The straw, or one clump of thorns, and its markers. */
export interface RoadGroup {
  /** `straw`, or `thorns-<clump>`. */
  id: string;
  markers: MarkerDef[];
}

// the last room asked about: a room's markers never change, and this is asked every tick
let last: { def: RoomDef; groups: RoadGroup[] } | undefined;
/** The room's groups, in marker order. */
export function roadGroups(def: RoomDef): RoadGroup[] {
  if (last?.def === def) return last.groups;
  const out: RoadGroup[] = [];
  for (const m of def.markers) {
    const id = /^road-(straw|thorns-\d+)-\d+$/.exec(m.id)?.[1];
    if (!id) continue;
    let g = out.find((o) => o.id === id);
    if (!g) out.push((g = { id, markers: [] }));
    g.markers.push(m);
  }
  last = { def, groups: out };
  return out;
}
export const hasRoad = (def: RoomDef): boolean => roadGroups(def).length > 0;
export const newRoad = (): Road => ({ state: new Int32Array(1 + MAX_SEATS * 2) });
/** The blows a seat has landed on the straw by the cart, bits in w.road.state[1 + MAX_SEATS + seat]: the lesson's (client road-text.ts). */
export const STRAW_DID = { strike: 1, sweep: 2 } as const;
export const strawDid = (w: World, i: number): number => w.road?.state[1 + MAX_SEATS + i] ?? 0;

/** Notes a plain blade's blow on the straw, a Heavy counting as a Strike; the blow lands as usual (Mode.struck). */
export function roadStruck(w: World, src: number, t: number, o: Blow): undefined {
  if (!w.road || src >= MAX_SEATS || w.bodies.kind[t] !== KIND.enemy || w.bodies.arch[t] !== ARCH.loose) return undefined;
  if (o.move === 'sweep') w.road.state[1 + MAX_SEATS + src] |= STRAW_DID.sweep;
  else w.road.state[1 + MAX_SEATS + src] |= STRAW_DID.strike;
  return undefined;
}

/** Is group `group` laid (its bodies spawned)? */
export const roadLaid = (w: World, group: number): boolean => !!w.road && (w.road.state[0] & (1 << group)) !== 0;
/** Which way (turns) a group's j-th body faces as it is laid: the straw lies every which way. */
export const roadLie = (j: number): number => (j * 0.37) % 1;

/** How much of each of a clump's knots is left, 0 to 1, in marker order: whole until it is laid. */
export function roadKnots(w: World, group: number): number[] {
  const g = roadGroups(w.def)[group];
  if (!roadLaid(w, group)) return g.markers.map(() => 1);
  const b = w.bodies, out = g.markers.map(() => 0);
  // knots are rooted, so a standing one is exactly on its marker
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (b.kind[i] !== KIND.enemy || b.arch[i] !== ARCH.thorns) continue;
    const k = g.markers.findIndex((m) => Math.abs(b.x[i] - m.x) < 0.05 && Math.abs(b.y[i] - m.y) < 0.05);
    if (k >= 0) out[k] = Math.max(0, b.hp[i]) / ARCHETYPES[ARCH.thorns].hp;
  }
  return out;
}
/** How many of a clump's knots still stand. */
export const roadStanding = (w: World, group: number): number => roadKnots(w, group).filter((left) => left > 0).length;

/** Lay what a wizard has come near. */
export function tickRoad(w: World): void {
  const groups = roadGroups(w.def), st = w.road!.state, b = w.bodies;
  for (let k = 0; k < groups.length; k++) {
    if (st[0] & (1 << k)) continue;
    const first = groups[k].markers[0];
    let near = false;
    for (let s = 0; s < MAX_SEATS; s++) near ||= w.seats.active[s] !== 0 && len(b.x[s] - first.x, b.y[s] - first.y) < ROAD.near;
    if (!near) continue;
    const arch = groups[k].id === 'straw' ? ARCH.loose : ARCH.thorns, a = ARCHETYPES[arch];
    groups[k].markers.forEach((m, j) => spawnEnemy(w, arch, m.x, m.y, { hp: a.hp, r: a.radius, face: roadLie(j) }));
    st[0] |= 1 << k;
  }
}

/** Last in the step, so it sees every blow of the tick: the thorns' scratch. */
export function lateRoad(w: World): void {
  const b = w.bodies, st = w.road!.state, tick = w.clock[0];
  for (const e of w.events) {
    if (e.kind !== 'hit' || e.dot || e.src === undefined || e.src < 0 || e.src >= MAX_SEATS || e.who < MAX_SEATS || e.who >= MAX_BODIES) continue;
    if (b.arch[e.who] !== ARCH.thorns || b.kind[e.src] !== KIND.wizard || b.hp[e.src] <= 0 || tick < st[1 + e.src]) continue;
    if (len(b.x[e.src] - b.x[e.who], b.y[e.src] - b.y[e.who]) > ROAD.reach) continue;
    st[1 + e.src] = tick + T(ROAD.again);
    b.hp[e.src] = Math.max(1, b.hp[e.src] - ROAD.scratch);
    hitEvent(w, e.src, ROAD.scratch, EL.life, -1);
  }
}
