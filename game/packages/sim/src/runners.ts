/**
 * Three goblins who show the way from the end of the west road to the armillary's court, by running there ahead of the party.
 *
 *   IDLES  they stand at the head of the west gate's stair, until somebody comes along the road from the bend, or one of them is hit or killed.
 *   RUNS   they start at the sight and run for the machine, as fast as they can and never stopping on the way from one waiting place
 *          to the next. There they wait, behind a bench or a tree of the arcade or else a long way off, until the last wizard has
 *          come up or the first is close by; when one of them is hit or killed there, they run on at once. They hit nobody on the way.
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
  /** Each one's place on the terrace and on the run: u along the way behind the first and u to the right of its middle. */
  places: [[0, 0], [1.5, 1.3], [2.6, -1]] as readonly At[],
  /** How far along the way the first stands, u; how near a wizard comes for them to be there at all, and to be seen by them. */
  stands: 4, lays: 48, sees: 11,
  /** s they stare before they run. */
  start: 0.3,
  /**
   * Where they wait: how far along the way that is, u; how near to it along the way the last wizard comes before they run on, u; and each one's
   * place, u from the middle. Along the arcade those are behind its furniture for whoever comes down the way; over the open court there is none, and they keep far off.
   */
  waits: [
    { s: 42, till: 9, at: [[-123.6, -49], [-121.6, -51.5], [-122.1, -49.5]] },
    { s: 58, till: 9, at: [[-112.1, -38.4], [-111.6, -39.4], [-110.6, -38.4]] },
    { s: 79, till: 9, at: [[-97.6, -23.3], [-96.6, -23.8], [-95.6, -23.8]] },
    { s: 101, till: 9, at: [[-82.5, -8.3], [-79.5, -8.3], [-82, -9.3]] },
    { s: 124, till: 15, at: [[-64.8, 0], [-66.2, 1.8], [-67.4, -1.6]] },
    { s: 145, till: 15, at: [[-43.8, 0], [-45.2, 1.8], [-46.4, -1.6]] },
    { s: 164, till: 0, at: [[-24.8, 0], [-26.2, 1.8], [-27.4, -1.6]] },
  ] as readonly { s: number; till: number; at: readonly At[] }[],
  /** They run on from the first wizard too, once that one is so near, wherever the last is; and u from its place at which one of them counts as there. */
  close: 8, there: 5,
  /** u/s they run. */
  fast: 6.6,
  /** u from the three beyond which a wizard is somewhere else, and nobody to wait for. */
  away: 75,
  /** Where each runs as they join, u from the middle: by the near portal. */
  joins: [[20.5, -1.5], [21, 1.5], [19, -4]] as readonly At[],
  /** On the way there they go round the machine by the north, so many u from its middle, a share of a turn at a time. */
  round: 17, turn: 0.05,
  /** Farther than this from the middle as the ring is first seen they are not the portal's yet, u, and with nobody within `unseen` u they are gone. */
  late: 60, unseen: 32,
} as const;

/** w.runners.state slots: whether they have been laid; ticks since they saw somebody (0: not yet); which of RUN.waits they make for; how many of them there were; and who of them was being hurt (a bit each). */
export const RN = { laid: 0, t: 1, wait: 2, left: 3, hit: 4 } as const;
/** w.runners.tag: a body's place among them + 1. */
export const newRunners = (): Runners => ({ state: new Int32Array(5), tag: new Uint8Array(MAX_BODIES) });

const LEGS = RUN.way.slice(1).map(([x, y], k) => { const [ax, ay] = RUN.way[k]; return { x: ax, y: ay, dx: x - ax, dy: y - ay, l: len(x - ax, y - ay) }; });
/** u along the whole way. */
export const RUN_LONG = LEGS.reduce((s, g) => s + g.l, 0);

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
  r.state[RN.laid] = 1; r.state[RN.left] = RUN.places.length;
  RUN.places.forEach(([back, side], k) => {
    const i = spawnEnemy(w, ARCH.swarmer, ...runAt(w, RUN.stands - back, side), { face: 0.25 });
    if (i >= 0) r.tag[i] = k + 1;
  });
}

/** Runner i's place where they wait next (sim). */
const waitAt = (w: World, i: number): [number, number] => byRing(w, RUN.waits[w.runners!.state[RN.wait]].at[w.runners!.tag[i] - 1]);

/** On to the next waiting place: the wizards have come up, or one of them was hit there, or killed. */
function lead(w: World, hurt: boolean): void {
  const st = w.runners!.state, b = w.bodies, to = RUN.waits[st[RN.wait]], [x, y] = runAt(w, to.s);
  if (st[RN.wait] >= RUN.waits.length - 1) return;
  let last = Infinity, first = -Infinity, there = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!isWizard(w, s) || len(b.x[s] - x, b.y[s] - y) > RUN.away) continue;
    const at = runAlong(w, b.x[s], b.y[s]);
    last = Math.min(last, at); first = Math.max(first, at);
  }
  // (hit on the run between two places, they only run on to the next)
  if (hurt) for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.runners!.tag[i] && (b.kind[i] === KIND.enemy)) { const [px, py] = waitAt(w, i); if (len(b.x[i] - px, b.y[i] - py) < RUN.there) there = true; }
  if (there || first > to.s - RUN.close || (last < Infinity && last > to.s - to.till)) st[RN.wait]++;
}

/** Where runner i makes for: a little on along the way, so that it keeps to the paving round the corners. */
function goal(w: World, i: number): [number, number] {
  const r = w.runners!, k = r.tag[i] - 1, [, side] = RUN.places[k];
  if (w.magic!.from[i]) {
    const [mx, my] = byRing(w, [0, 0]), [jx, jy] = RUN.joins[k], now = atan2Turns(w.bodies.y[i] - my, w.bodies.x[i] - mx), left = angleDiff(atan2Turns(jy, jx), now);
    // (from the west both ways round are as long: north of the west they always have the shorter one)
    if (Math.abs(left) <= RUN.turn * 1.5) return byRing(w, [jx, jy]);
    const a = now + (Math.abs(left) > 0.35 ? 1 : Math.sign(left)) * RUN.turn;
    return byRing(w, [cosTurns(a) * RUN.round, sinTurns(a) * RUN.round]);
  }
  const at = runAlong(w, w.bodies.x[i], w.bodies.y[i]), to = RUN.waits[r.state[RN.wait]].s;
  return at < to - 6 ? runAt(w, Math.min(to, at + 4), side) : waitAt(w, i);
}

function tickRunners(w: World): void {
  const r = w.runners!, st = r.state, b = w.bodies, look = w.ring!.state[RS.look];
  if (!st[RN.laid]) {
    if (look || ringPhase(w) !== RING_PHASE.hangs || bendPhase(w) !== BEND_PHASE.won || nearest(w, ...runAt(w, RUN.stands)).d > RUN.lays) return;
    lay(w);
  }
  let left = 0, seen = false, hit = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (ours(w, i)) { left++; if (b.lastHit[i] > 0 && w.clock[0] - b.lastHit[i] < 2) hit |= 1 << r.tag[i]; if (nearest(w, b.x[i], b.y[i]).d < RUN.sees) seen = true; }
  // (a burn hurts every tick: only its start counts, or one goblin on fire would send them past every place)
  const hurt = left < st[RN.left] || (hit & ~st[RN.hit]) !== 0;
  st[RN.left] = left; st[RN.hit] = hit;
  if (!left) return;
  if (!st[RN.t] && !seen && !hurt && !look) return;
  if (st[RN.t] < T(60)) st[RN.t]++;
  const [mx, my] = byRing(w, [0, 0]), over = look >= T(LOOSE.look);
  if (st[RN.t] > T(RUN.start)) lead(w, hurt);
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
    const [x, y] = goal(w, i);
    b.speedMult[i] = RUN.fast / ARCHETYPES[ARCH.swarmer].speed;
    // (there, or not off yet: it looks round at whoever is nearest)
    if (near.s >= 0 && !b.down[i] && !b.frozen[i] && (st[RN.t] <= T(RUN.start) || len(x - b.x[i], y - b.y[i]) <= 0.4)) b.face[i] = atan2Turns(b.y[near.s] - b.y[i], b.x[near.s] - b.x[i]);
  }
}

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
