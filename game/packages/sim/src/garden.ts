/**
 * The goblin with the lantern (docs/campaign/canon.md): on the way from the start court to the main gate, just past the round
 * tower, one of the goblins that got in runs across ahead of you with the tower's lantern on its back. It all but goes down
 * under it, a piece of its brass comes off and stays on the road, and it is gone into the bushes by the guardhouse.
 *
 *   WAIT  until a wizard is past the tower with its way in the picture, and any friend close behind has it there too.
 *   RUN   GARDEN.for s, by the clock alone: it runs its line, round whoever stands in it.
 *   OVER  the brass lies there. A start past it, or a fight at the main gate that is done, begins here.
 *
 * It is an ally body of archetype `actor`, which is `apart`: nothing hurts, moves or marks it, and nobody can catch it.
 * why: code/2026-12-23-goblins-in-the-garden
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { GATE_PHASE, gatePhase } from './gate-fight';
import { len } from './geom';
import { LEAD_GUARD, leadRoutes, routeAt, routePoint } from './guide';
import type { Checkpoint, Mode } from './mode';
import type { RoomDef } from './room';
import { spawnAlly } from './spawn';
import { framed } from './talk';
import { atan2Turns } from './trig';
import { KIND, MAX_SEATS, type Garden, type World } from './world';

export const GARDEN = {
  /** The marker its line is measured from: under the tower's bare hook. */
  marker: 'garden-hook',
  /** Its line: s into the run, and where it is then (u from the marker). It slows as it stumbles, and ends in the bushes. */
  line: [[0, -3.2, 0], [0.35, 0, 0.7], [0.8, 4, 1.7], [1.1, 6.1, 2.2], [1.85, 9.2, 2.3], [2.4, 13.6, 2], [2.7, 16.9, 2]] as readonly (readonly [number, number, number])[],
  /** s it catches its foot and the brass comes off, throws itself at the bushes, and is gone (the clip's own times: tools/sprites-3d/garden_moves.py). */
  trip: 1.1, dive: 2.4, for: 2.7,
  /** The stretch of the guard's route a wizard sets it off from: u past the point of it nearest the marker, and u off it at most. */
  past: [-6.5, 22], off: 10,
  /** u behind that stretch a friend is waited for, until the first is `wait` u into it. */
  friend: 26, wait: 6,
  /** u it keeps from a wizard in its way, how far ahead it looks for one, how far to a side it can go, and how fast (u/s). */
  clear: 1.7, ahead: 4.5, side: 3.4, dodge: 9,
  /** u from it that what it left is drawn. */
  near: 45,
  /** s it counts on once it is gone, while the bushes settle behind it. */
  settle: 1,
} as const;

export const GARDEN_PHASE = { wait: 0, run: 1, over: 2 } as const;
/** w.garden.state: its body slot + 1, the phase, the ticks in it (no further than GARDEN.settle once it is over), how far it is to the side of its line, and the same where the brass came off (thousandths of a u). */
const GS = { body: 0, phase: 1, t: 2, side: 3, dropped: 4 } as const;

export const newGarden = (): Garden => ({ state: new Int32Array(5) });
/** The hook of the room asked about last: it is asked for every tick. */
let last: { def: RoomDef; hook: RoomDef['markers'][number] | undefined } | null = null;
function hookOf(def: RoomDef): RoomDef['markers'][number] | undefined {
  if (last?.def !== def) last = { def, hook: def.markers.find((m) => m.id === GARDEN.marker) };
  return last.hook;
}
export const hasGarden = (def: RoomDef): boolean => !!hookOf(def);
export const gardenPhase = (w: World): number => (w.garden ? w.garden.state[GS.phase] : GARDEN_PHASE.over);
/** Ticks into its run, or -1. */
export const gardenTicks = (w: World): number => (gardenPhase(w) === GARDEN_PHASE.run ? w.garden!.state[GS.t] : -1);
/** Its body, or -1 while it isn't there. */
export function gardenBody(w: World): number {
  const i = w.garden ? w.garden.state[GS.body] - 1 : -1;
  return i >= 0 && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.actor ? i : -1;
}

/** Where it is t s into its run, `side` u down the screen from its line (which runs east), and which way that part of the line goes (a unit). */
export function gardenAt(def: RoomDef, t: number, side = 0): { x: number; y: number; dx: number; dy: number } {
  const m = hookOf(def)!, line = GARDEN.line;
  let k = 1;
  while (k < line.length - 1 && line[k][0] < t) k++;
  const [t0, x0, y0] = line[k - 1], [t1, x1, y1] = line[k], u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), l = len(x1 - x0, y1 - y0), dx = (x1 - x0) / l, dy = (y1 - y0) / l;
  return { x: m.x + x0 + (x1 - x0) * u, y: m.y + y0 + (y1 - y0) * u + side, dx, dy };
}
/** Where the brass came off it, once it has: else undefined. */
export function gardenBrass(w: World): [number, number] | undefined {
  if (!w.garden || !(gardenPhase(w) === GARDEN_PHASE.over || gardenTicks(w) >= T(GARDEN.trip))) return undefined;
  const { x, y } = gardenAt(w.def, GARDEN.trip, w.garden.state[GS.dropped] / 1000);
  return [x, y];
}
/** Is there anything of it to draw: is any wizard near, and has it set off? */
export function gardenHere(w: World): boolean {
  if (!w.garden || gardenPhase(w) === GARDEN_PHASE.wait) return false;
  return near(w, GARDEN.near);
}
/** Ticks since the brass came off, or long since. */
export const gardenSince = (w: World): number => (gardenPhase(w) === GARDEN_PHASE.over ? Infinity : gardenTicks(w) - T(GARDEN.trip));

/** Ticks since it threw itself at the bushes, or -1 before that and once they are still again. */
export function gardenDived(w: World): number {
  const t = w.garden ? w.garden.state[GS.t] : 0;
  if (gardenPhase(w) === GARDEN_PHASE.over) return t < T(GARDEN.settle) ? T(GARDEN.for) - T(GARDEN.dive) + t : -1;
  return Math.max(-1, gardenTicks(w) - T(GARDEN.dive));
}

const seated = (w: World, s: number): boolean => w.seats.active[s] !== 0 && w.bodies.kind[s] === KIND.wizard;
/** Is any wizard within `far` u of where it stumbles? */
function near(w: World, far: number): boolean {
  const p = gardenAt(w.def, GARDEN.trip);
  for (let s = 0; s < MAX_SEATS; s++) if (seated(w, s) && len(w.bodies.x[s] - p.x, w.bodies.y[s] - p.y) < far) return true;
  return false;
}

/** Is it time: is somebody past the tower with its whole way in the picture, and any friend close behind them too? */
function due(w: World): boolean {
  if (!near(w, GARDEN.friend + GARDEN.near)) return false;
  const r = leadRoutes(w.def)[LEAD_GUARD];
  if (!r) return false;
  const m = gardenAt(w.def, GARDEN.line[1][0]), from = routeAt(r, m.x, m.y) + GARDEN.past[0], to = from + GARDEN.past[1] - GARDEN.past[0];
  const ways = [GARDEN.line[1][0], GARDEN.trip, GARDEN.dive].map((t) => { const p = gardenAt(w.def, t); return [p.x, p.y] as const; });
  let first = -Infinity, behind = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!seated(w, s)) continue;
    const x = w.bodies.x[s], y = w.bodies.y[s], at = routeAt(r, x, y), [px, py] = routePoint(r, at);
    if (len(x - px, y - py) > GARDEN.off || at > to || at < from - GARDEN.friend) continue;
    if (ways.every((p) => framed(w, s, p))) { if (at >= from) first = Math.max(first, at); } else if (at < from) behind = true;
  }
  return first > -Infinity && (!behind || first > from + GARDEN.wait);
}

/** How far to the side it goes for whoever is in its way (u down the screen from its line). */
function dodge(w: World, t: number, side: number): number {
  const p = gardenAt(w.def, t), end = gardenAt(w.def, GARDEN.for), most = Math.min(GARDEN.side, len(end.x - p.x, end.y - p.y) * 0.8);
  /** Each wizard ahead of it: how far down the screen from where the line is now. */
  const them: number[] = [];
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!seated(w, s)) continue;
    const x = w.bodies.x[s] - p.x, y = w.bodies.y[s] - p.y;
    if (x > -GARDEN.clear && x < GARDEN.ahead) them.push(y - x * (p.dy / p.dx));
  }
  // the clear place nearest where it is; hemmed in on every side, it keeps to its line and squeezes through
  const free = (c: number) => Math.abs(c) <= most && them.every((q) => Math.abs(q - c) > GARDEN.clear - 1e-6);
  let best = 0, d = Infinity;
  for (const c of [0, ...them.flatMap((q) => [q - GARDEN.clear, q + GARDEN.clear])]) if (free(c)) { const far = Math.abs(c - side) + Math.abs(c) * 0.5; if (far < d) { d = far; best = c; } }
  return best;
}

/** Over from here on: just now, or (`since` ticks) long since. */
function finish(w: World, since = T(GARDEN.settle)): void {
  const st = w.garden!.state, i = gardenBody(w);
  if (i >= 0) w.bodies.kind[i] = KIND.none;
  st[GS.body] = 0; st[GS.phase] = GARDEN_PHASE.over; st[GS.t] = since;
}

export function tickGarden(w: World): void {
  const st = w.garden!.state, b = w.bodies;
  if (st[GS.phase] === GARDEN_PHASE.over) { if (st[GS.t] < T(GARDEN.settle)) st[GS.t]++; return; }
  if (st[GS.phase] === GARDEN_PHASE.wait) {
    if (gatePhase(w) >= GATE_PHASE.home) { finish(w); return; }
    if (!due(w)) return;
    const p = gardenAt(w.def, 0), i = spawnAlly(w, ARCH.actor, p.x, p.y, { face: atan2Turns(p.dy, p.dx) });
    if (i < 0) return;   // no room: tried again next tick
    st[GS.body] = i + 1; st[GS.phase] = GARDEN_PHASE.run; st[GS.t] = 0;
    return;
  }
  const i = gardenBody(w);
  if (i < 0) { finish(w); return; }
  if (++st[GS.t] > T(GARDEN.for)) { finish(w, 1); return; }
  const t = st[GS.t] / 60, side = st[GS.side] / 1000, step = GARDEN.dodge / 60, by = dodge(w, t, side) - side;
  const now = side + Math.max(-step, Math.min(step, by)), p = gardenAt(w.def, t, now);
  st[GS.side] = Math.round(now * 1000);
  if (st[GS.t] === T(GARDEN.trip)) st[GS.dropped] = st[GS.side];
  b.face[i] = atan2Turns(p.y - b.y[i], p.x - b.x[i]);
  b.x[i] = p.x; b.y[i] = p.y;
}

/** The starts it is still ahead of. */
const before = (c: Checkpoint): boolean => c.id === 'start' || c.id === 'courtyard';

/** A world with the goblin and its lantern on the way to the main gate. */
export function withGarden(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (hasGarden(w.def)) w.garden = newGarden(); },
    director: (w) => { m.director(w); if (w.garden) tickGarden(w); },
    struck: (w, src, t, o) => (t >= 0 && gardenBody(w) === t ? 'skip' : m.struck?.(w, src, t, o)),
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.garden ? [w.garden] : [])],
    checkpoints: (m.checkpoints ?? []).map((c): Checkpoint => (before(c) ? c : { ...c, apply: (w) => { c.apply(w); if (w.garden) finish(w); } })),
  };
}
