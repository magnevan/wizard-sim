/**
 * A hall with water in it, and the dead who rise from that water (rated fights with `water`, challenge.ts): walkways over chest-deep water, which is waded, and
 * frozen over with Cold, by the rules of the generated lands (wade.ts). Whoever calls the dead keeps to a place of their own until a wizard comes near. As long
 * as one of them stands more rise, from the water near the wizards. With the first beaten a gate opens, where the wizards came in, and the next comes through it;
 * with the last of them the dead fall too, and the fight is won.
 *
 * The water follows from the fight alone, so it is no state (terrain.ts). The gate is a wall slot, and everything else is in challenge.ts's own state.
 * why: design/2027-01-02-a-flooded-cistern
 */
import { ARCH } from './archetypes';
import { PLACES, type Challenge, type Foes, type Spot } from './challenges';
import { WALL } from './compile';
import { CELL } from './config';
import { EL, N_EL } from './elements';
import { len } from './geom';
import type { RoomDef } from './room';
import type { Terrain } from './terrain';
import { EV, KIND, MAX_SEATS, MAX_WALLS, TERRAIN, type World } from './world';

export const CISTERN = {
  /** u from a walkway at which its water is at its deepest. */
  deep: 1.5,
  /** u from a wizard, at the least, that the dead rise; s it takes them; u between two who rise at one spot. */
  apart: 3.5, climbs: 1.3, beside: 1.1,
  /** u at which one who calls leaves his place for a wizard. */
  minds: 9,
} as const;

// (worlds share one, as they do a room's: terrain.ts)
let last: { base: Terrain; f: Challenge; wet: Terrain } | null = null;
/** The land's rock with this fight's water on it, and no other. */
export function floodedGround(def: RoomDef, base: Terrain, f: Challenge): Terrain {
  if (last && last.base === base && last.f === f) return last.wet;
  const gw = Math.round(def.w / CELL), gh = Math.round(def.h / CELL), water = new Uint8Array(gw * gh), depth = new Uint8Array(gw * gh), [px, py] = PLACES[f.place], { in: [x0, y0, x1, y1], dry } = f.water!;
  const col = (x: number): number => Math.round((px + x + def.w / 2) / CELL), row = (y: number): number => Math.round((py + y + def.h / 2) / CELL);
  for (let j = row(y0); j < row(y1); j++) for (let i = col(x0); i < col(x1); i++) {
    const x = (i + 0.5) * CELL - def.w / 2 - px, y = (j + 0.5) * CELL - def.h / 2 - py;
    let d = Infinity;
    for (const [a, b, c, e] of dry) d = Math.min(d, len(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - e)));
    if (d > 0) { water[j * gw + i] = 1; depth[j * gw + i] = Math.max(1, Math.round(255 * Math.min(1, d / CISTERN.deep))); }
  }
  last = { base, f, wet: { ...base, water, depth, churn: new Uint8Array(gw * gh), current: null,
    // (its own scratch for queries: two that counted their marks apart over the same stamps would skip walls)
    out: new Int32Array(base.out.length), stamp: new Uint32Array(base.stamp.length), mark: 0 } };
  return last.wet;
}

/** Shuts the gate. `slot`: the first wall slot free, from the last down. */
export function shutGate(w: World, f: Challenge, slot: number): void {
  const [px, py] = PLACES[f.place], [x1, y1, x2, y2] = f.water!.gate, wl = w.walls;
  wl.type[slot] = WALL.rock; wl.owner[slot] = TERRAIN; wl.born[slot] = w.clock[0]; wl.hp[slot] = wl.maxHp[slot] = 1;
  wl.x1[slot] = px + x1; wl.y1[slot] = py + y1; wl.x2[slot] = px + x2; wl.y2[slot] = py + y2; wl.els.fill(0, slot * N_EL, (slot + 1) * N_EL);
}
/** The gate's wall slot while it is shut, or -1. */
export function gateSlot(w: World, f: Challenge): number {
  const k = MAX_WALLS - 1 - (f.rocks?.length ?? 0), wl = w.walls;
  return f.water && wl.type[k] === WALL.rock && wl.owner[k] === TERRAIN ? k : -1;
}
export function openGate(w: World, f: Challenge): void {
  const k = gateSlot(w, f);
  if (k < 0) return;
  const wl = w.walls;
  wl.type[k] = WALL.none;
  w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: (wl.x1[k] + wl.x2[k]) / 2, y: (wl.y1[k] + wl.y2[k]) / 2, amount: 0.8, look: EL.earth, ev: EV.wallBreak });
}

/** Where a group rises: each at one of the fight's spots, the nearest to the wizards that none of them stands at first, two or more spots to a group. In the fight's own u. */
export function risesAt(w: World, f: Challenge, who: readonly Foes[], turn: number): Foes[] {
  const b = w.bodies, [px, py] = PLACES[f.place], far = ([x, y]: Spot): number => {
    let d = Infinity;
    for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && b.kind[s] === KIND.wizard && !b.downed[s]) d = Math.min(d, len(px + x - b.x[s], py + y - b.y[s]));
    return d < CISTERN.apart ? 1e3 - d : d;
  };
  const near = f.water!.rises.map((at, k) => ({ at, k, d: far(at) })).sort((p, q) => p.d - q.d || p.k - q.k).slice(0, 3);
  // (the two nearest, and the third for every other group, so that it isn't always the same side)
  return who.map(([kind, , , el], n): Foes => {
    const { at: [x, y] } = near[(n + turn) % near.length], more = Math.floor(n / near.length) * CISTERN.beside;
    return el ? [kind, x + more, y, el] : [kind, x + more, y];
  });
}

/** Where one who calls the dead keeps to: his own place, until a wizard is near or has hurt him. Undefined: he fights. */
export function callerKeeps(w: World, f: Challenge, i: number, next: boolean): [number, number] | undefined {
  const b = w.bodies;
  if (b.arch[i] !== ARCH.necromancer || b.hp[i] < b.maxHp[i]) return undefined;
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !b.downed[s] && b.kind[s] === KIND.wizard && len(b.x[s] - b.x[i], b.y[s] - b.y[i]) < CISTERN.minds) return undefined;
  const [px, py] = PLACES[f.place], [x, y] = f.water!.posts[next ? 1 : 0];
  return [px + x, py + y];
}
