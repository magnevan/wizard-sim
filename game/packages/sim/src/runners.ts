/**
 * Three goblins who show the way from the end of the west road to the armillary's court, by running there ahead of the party.
 *
 *   IDLES  they stand at the head of the west gate's stair, until somebody comes along the road from the bend, or hits one.
 *   RUNS   they start at the sight, and run for the machine: always a little ahead of whoever is last, never faster than that one can
 *          follow, and at each corner they look back until that one can see them turn it. They hit nobody on the way.
 *   JOINS  as the party sees the hanging ring for the first time (court-ring.ts RS.look) they are the near portal's, as if they
 *          had come out of it: they count against its room, and run to it. Once the sight is over this file has no more to do with them.
 *
 * Whoever is killed on the way is simply gone. Every place is counted from the armillary's middle. why: design/2026-12-24-the-runners
 */
import { ARCHETYPES, ARCH } from './archetypes';
import { BEND_PHASE, bendPhase } from './bend';
import { T } from './config';
import { LOOSE, RING_PHASE, RS, byRing, ringPhase } from './court-ring';
import { angleDiff, len } from './geom';
import type { Mode } from './mode';
import { spawnEnemy } from './spawn';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { KIND, MAX_BODIES, MAX_SEATS, type Runners, type World } from './world';

type At = readonly [number, number];

export const RUN = {
  /** The way, u from the armillary's middle: the terrace at the head of the west gate's stair, its foot, the lawn road's end, the round steps. */
  way: [[-138, -83], [-138, -54], [-82, 0], [-24, 0]] as readonly At[],
  /** Each one's place: u along the way behind the first and u to the right of its middle. */
  places: [[0, 0], [1.5, 1.3], [2.6, -1]] as readonly At[],
  /** How far along the way the first stands, u; how near a wizard comes for them to be there at all, and to be seen by them. */
  stands: 4, lays: 48, sees: 9,
  /** s they stare before they run. */
  start: 0.5,
  /** u along the way they keep ahead of the last wizard, by stretch (down the screen the runes' panel hides whoever is further), and of the first one at the least. */
  ahead: [8.5, 10.5, 12], close: 8,
  /** They wait at a corner until the last wizard is within so many u of it. */
  corner: 7.5,
  /** u/s they run at least and at most, and 1/s of that for each u they are short of their place. */
  slow: 2.8, fast: 6.6, pull: 3,
  /** u from the three beyond which a wizard is somewhere else, and nobody to wait for. */
  away: 60,
  /** Where each runs as they join, u from the middle: by the near portal. */
  joins: [[20.5, -1.5], [21, 1.5], [19, -4]] as readonly At[],
  /** On the way there they go round the machine by the north, so many u from its middle, a share of a turn at a time. */
  round: 17, turn: 0.05,
  /** Farther than this from the middle as the ring is first seen they are not the portal's yet, u, and with nobody within `unseen` u they are gone. */
  late: 60, unseen: 32,
} as const;

/** w.runners.state slots: whether they have been laid, and ticks since they saw somebody (0: not yet). */
export const RN = { laid: 0, t: 1 } as const;
/** w.runners.tag: a body's place among them + 1. w.runners.at[0]: how far along the way the first of them is to be, u. */
export const newRunners = (): Runners => ({ state: new Int32Array(2), tag: new Uint8Array(MAX_BODIES), at: new Float64Array(1) });

const LEGS = RUN.way.slice(1).map(([x, y], k) => { const [ax, ay] = RUN.way[k]; return { x: ax, y: ay, dx: x - ax, dy: y - ay, l: len(x - ax, y - ay) }; });
/** u along the whole way, and to each of its corners. */
export const RUN_LONG = LEGS.reduce((s, g) => s + g.l, 0);
const CORNERS = LEGS.slice(0, -1).map((_, k) => LEGS.slice(0, k + 1).reduce((s, g) => s + g.l, 0));

/** How far along the way a sim point is, u. */
export function runAlong(w: World, px: number, py: number): number {
  const [mx, my] = byRing(w, [0, 0]);
  let s = 0, from = 0, off = Infinity;
  for (const g of LEGS) {
    const x = px - mx - g.x, y = py - my - g.y, u = Math.max(0, Math.min(1, (x * g.dx + y * g.dy) / (g.l * g.l))), d = len(x - g.dx * u, y - g.dy * u);
    if (d < off) { off = d; s = from + g.l * u; }
    from += g.l;
  }
  return s;
}
/** The sim point `s` u along the way and `side` u to the right of its middle. */
export function runAt(w: World, s: number, side = 0): [number, number] {
  let k = 0;
  while (k < LEGS.length - 1 && s > LEGS[k].l) s -= LEGS[k++].l;
  const g = LEGS[k], u = Math.max(0, Math.min(1, s / g.l));
  return byRing(w, [g.x + g.dx * u - (g.dy / g.l) * side, g.y + g.dy * u + (g.dx / g.l) * side]);
}

const ours = (w: World, i: number): boolean => w.runners!.tag[i] > 0 && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0;
const isWizard = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard;
/** The wizard nearest to a point, and how far, u; -1 with none. */
function nearest(w: World, x: number, y: number): { s: number; d: number } {
  let at = -1, d = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s)) continue;
    const r = len(w.bodies.x[s] - x, w.bodies.y[s] - y);
    if (r < d) { d = r; at = s; }
  }
  return { s: at, d };
}

function lay(w: World): void {
  const r = w.runners!;
  r.state[RN.laid] = 1; r.at[0] = RUN.stands;
  RUN.places.forEach(([back, side], k) => {
    const i = spawnEnemy(w, ARCH.swarmer, ...runAt(w, RUN.stands - back, side), { face: 0.25 });
    if (i >= 0) r.tag[i] = k + 1;
  });
}

/** How far along the first of them is to be now: a little ahead of the last wizard, and never back. */
function lead(w: World): void {
  const r = w.runners!, b = w.bodies, [x, y] = runAt(w, r.at[0]);
  let last = Infinity, first = -Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s) || len(b.x[s] - x, b.y[s] - y) > RUN.away) continue;
    const at = runAlong(w, b.x[s], b.y[s]);
    last = Math.min(last, at); first = Math.max(first, at);
  }
  if (first < 0) return;
  const leg = CORNERS.filter((c) => last >= c - RUN.corner).length;
  const to = Math.min(last + RUN.ahead[leg], CORNERS[leg] ?? RUN_LONG);
  r.at[0] = Math.min(RUN_LONG, Math.max(r.at[0], to, first + RUN.close));
}

/** Where runner i makes for: a little on along the way, so that it keeps to the paving round the corners. */
function goal(w: World, i: number): [number, number] {
  const r = w.runners!, k = r.tag[i] - 1, [back, side] = RUN.places[k];
  if (w.magic!.from[i]) {
    const [mx, my] = byRing(w, [0, 0]), [jx, jy] = RUN.joins[k], now = atan2Turns(w.bodies.y[i] - my, w.bodies.x[i] - mx), left = angleDiff(atan2Turns(jy, jx), now);
    // (from the west both ways round are as long: north of the west they always have the shorter one)
    if (Math.abs(left) <= RUN.turn * 1.5) return byRing(w, [jx, jy]);
    const a = now + (Math.abs(left) > 0.35 ? 1 : Math.sign(left)) * RUN.turn;
    return byRing(w, [cosTurns(a) * RUN.round, sinTurns(a) * RUN.round]);
  }
  return runAt(w, Math.min(r.at[0] - back, runAlong(w, w.bodies.x[i], w.bodies.y[i]) + 4), side);
}

function tickRunners(w: World): void {
  const r = w.runners!, st = r.state, b = w.bodies, look = w.ring!.state[RS.look];
  if (!st[RN.laid]) {
    if (look || ringPhase(w) !== RING_PHASE.hangs || bendPhase(w) !== BEND_PHASE.won || nearest(w, ...runAt(w, RUN.stands)).d > RUN.lays) return;
    lay(w);
  }
  let any = false, seen = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) { any = true; if (b.lastHit[i] > 0 || nearest(w, b.x[i], b.y[i]).d < RUN.sees) seen = true; }
  if (!any) return;
  if (!st[RN.t] && !seen && !look) return;
  if (st[RN.t] < T(60)) st[RN.t]++;
  const [mx, my] = byRing(w, [0, 0]), over = look >= T(LOOSE.look);
  if (st[RN.t] > T(RUN.start)) lead(w);
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    if (!ours(w, i)) continue;
    const near = nearest(w, b.x[i], b.y[i]);
    if (look && !w.magic!.from[i]) {
      const late = len(b.x[i] - mx, b.y[i] - my) > RUN.late;
      if (w.ring!.state[RS.over] || (late && near.d > RUN.unseen)) { b.kind[i] = KIND.none; continue; }
      // (one held up far back goes on ahead of whoever is with it, and is theirs once it gets there)
      if (!late) w.magic!.from[i] = 1;
    }
    if (over && w.magic!.from[i]) { r.tag[i] = 0; b.speedMult[i] = 1; continue; }
    const [x, y] = goal(w, i), short = w.magic!.from[i] ? RUN.fast : len(...sub(runAt(w, r.at[0] - RUN.places[r.tag[i] - 1][0], RUN.places[r.tag[i] - 1][1]), b.x[i], b.y[i]));
    b.speedMult[i] = Math.max(RUN.slow, Math.min(RUN.fast, short * RUN.pull)) / ARCHETYPES[ARCH.swarmer].speed;
    // (there, or not off yet: it looks round at whoever is nearest)
    if (near.s >= 0 && !b.down[i] && !b.frozen[i] && (st[RN.t] <= T(RUN.start) || len(x - b.x[i], y - b.y[i]) <= 0.4)) b.face[i] = atan2Turns(b.y[near.s] - b.y[i], b.x[near.s] - b.x[i]);
  }
}
const sub = ([x, y]: At, ox: number, oy: number): [number, number] => [x - ox, y - oy];

/** A world with the west road and the armillary's court, over that world's own rules (withBend, withCourtRing). */
export function withRunners(m: Mode): Mode {
  return {
    ...m,
    state: (w, opts) => { m.state?.(w, opts); if (w.ring && w.bend) w.runners = newRunners(); },
    director: (w) => { m.director(w); if (w.runners) tickRunners(w); },
    enemies: { ...m.enemies, restAt: (w, i) => {
      if (!w.runners?.tag[i]) return m.enemies?.restAt?.(w, i);
      return w.runners.state[RN.t] > T(RUN.start) ? goal(w, i) : [w.bodies.x[i], w.bodies.y[i]];
    } },
    pools: (w) => [...(m.pools?.(w) ?? []), ...(w.runners ? [w.runners] : [])],
    onSpawn: (w, i) => { m.onSpawn?.(w, i); if (w.runners) w.runners.tag[i] = 0; },
  };
}
