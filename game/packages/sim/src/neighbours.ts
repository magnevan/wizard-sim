/**
 * The village that has had enough (land-tales.ts `chief`). Every leader of the gang beaten, more of the villages' people have a pitchfork in their hands;
 * with all of those on the land beaten they come when the chief falls for the last time, or once he sits there beaten on foot beside the last of them, and stand round him in half a ring.
 * They don't fight: he looks at them, and sits down (chair.ts).
 *
 * They are bystanders of no stop, NEIGHBOUR + n their place. w.trip.stand has where they stand.
 * why: design/2026-12-29-the-village-stands-there
 */
import { ARCH, ARCHETYPES } from './archetypes';
import { BODY, T } from './config';
import { faceTo, FOLK_DOES, marker, nearest, taleOf } from './folk';
import { len } from './geom';
import { clearWay, wayNear } from './nav';
import { spawnAlly } from './spawn';
import { STOPS, STOP_PHASE, STOP_SLOTS } from './trip-stops';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { wallAt } from './walls';
import { KIND, MAX_BODIES, MAX_SEATS, type World } from './world';

export const NEIGHBOURS = {
  /** Who they are drawn as (client TRIP_FOLK), and u that they stand off him, and turns of a ring that they stand along. */
  who: [1, 5, 0, 7, 9, 2, 8], off: 5.4, along: 0.36,
  /** How fast they come, times a villager's walk; u apart on the way; and u from their place at which they are there; or u from him, if they can't get to it. */
  pace: 1.25, apart: 1.3, there: 0.7, near: 3.4,
  /** u from every wizard at which they are gone again; and people of each village with a pitchfork for each leader beaten. */
  gone: 46, forks: 2,
} as const;
/** The first of their places. */
const NEIGHBOUR = 240;
/** Slots of w.trip.stand: where he lies, and which way from him they stand, turns. */
const S = { x: 0, y: 1, way: 2 } as const;
export const STAND_SLOTS = 3;

/** The leaders the story turns on who are on this land (one without a river has nobody at a bridge). */
const leaders = (w: World): number[] => (taleOf(w)?.turns?.on ?? []).map((id) => STOPS.findIndex((s) => s.id === id)).filter((k) => !!marker(w, STOPS[k].at));
/** How many of them are beaten. */
export const leadersBeaten = (w: World): number => leaders(w).filter((k) => w.trip!.stops[k * STOP_SLOTS] === STOP_PHASE.won).length;
/** Would the village come now, with every leader beaten (`but`: or at that stop, which is as good as won)? */
export const villageComes = (w: World, but = -1): boolean => { const on = leaders(w); return on.length > 0 && !!marker(w, 'tale-chief') && on.every((k) => k === but || w.trip!.stops[k * STOP_SLOTS] === STOP_PHASE.won); };
/** Which of them body i is, or -1. */
export const neighbourAt = (w: World, i: number): number => (w.trip && i >= MAX_SEATS && !w.trip.stop[i] && w.bodies.kind[i] === KIND.ally && w.bodies.arch[i] === ARCH.bystander && w.trip.place[i] >= NEIGHBOUR && w.trip.place[i] < NEIGHBOUR + NEIGHBOURS.who.length ? w.trip.place[i] - NEIGHBOUR : -1);
function placeOf(w: World, n: number): [number, number] {
  const f = w.trip!.stand, a = f[S.way] + (n / (NEIGHBOURS.who.length - 1) - 0.5) * NEIGHBOURS.along;
  for (const r of [NEIGHBOURS.off, NEIGHBOURS.off + 1.4, NEIGHBOURS.off - 1.6]) { const x = f[S.x] + cosTurns(a) * r, y = f[S.y] + sinTurns(a) * r; if (wallAt(w, x, y, 0.5) < 0 && clearWay(w, x, y, f[S.x], f[S.y])) return [x, y]; }
  return [f[S.x] + cosTurns(a) * NEIGHBOURS.off, f[S.y] + sinTurns(a) * NEIGHBOURS.off];
}
/** Is number n, body i, where they stand: at their own place, or, with that shut off by a tent or a wall, near enough to him. */
const stands = (w: World, i: number, n: number): boolean => { const [x, y] = placeOf(w, n), b = w.bodies, f = w.trip!.stand; return len(x - b.x[i], y - b.y[i]) < NEIGHBOURS.there / 2 || len(f[S.x] - b.x[i], f[S.y] - b.y[i]) < NEIGHBOURS.near; };
/** They set out from (fx, fy), which nobody sees, to stand round whoever lies at (x, y). */
export function neighboursCome(w: World, x: number, y: number, fx: number, fy: number): void {
  const f = w.trip!.stand, d = len(fx - x, fy - y) || 1, ux = (fx - x) / d, uy = (fy - y) / d;
  f[S.x] = x; f[S.y] = y; f[S.way] = atan2Turns(uy, ux);
  NEIGHBOURS.who.forEach((_, n) => {
    const back = (n >> 1) * NEIGHBOURS.apart, side = n % 2 ? 0.6 : -0.6, sx = fx + ux * back - uy * side, sy = fy + uy * back + ux * side, free = wallAt(w, sx, sy, 0.5) < 0 && clearWay(w, fx, fy, sx, sy);
    const i = spawnAlly(w, ARCH.bystander, free ? sx : fx, free ? sy : fy, { face: atan2Turns(-uy, -ux) });
    if (i >= 0) w.trip!.place[i] = NEIGHBOUR + n;
  });
}
/** Which way from him they stand, turns, or -1 with none of them there. */
export const neighboursWay = (w: World): number => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (neighbourAt(w, i) >= 0) return ((w.trip!.stand[S.way] % 1) + 1) % 1; return -1; };
/** They stand there already, round whoever lies at (x, y). */
export function neighboursStand(w: World, x: number, y: number, way: number): void {
  const f = w.trip!.stand;
  neighboursGo(w); f[S.x] = x; f[S.y] = y; f[S.way] = way;
  NEIGHBOURS.who.forEach((_, n) => { const [px, py] = placeOf(w, n), i = spawnAlly(w, ARCH.bystander, px, py, { face: atan2Turns(y - py, x - px) }); if (i >= 0) w.trip!.place[i] = NEIGHBOUR + n; });
}
/** As if they had never been called. */
export function neighboursGo(w: World): void {
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (neighbourAt(w, i) >= 0) { w.bodies.kind[i] = KIND.none; w.trip!.place[i] = 0; }
  w.trip!.stand.fill(0);
}
/** How many of them stand there. */
export function neighboursThere(w: World): number {
  let some = 0;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) { const n = neighbourAt(w, i); if (n >= 0 && stands(w, i, n)) some++; }
  return some;
}
/** Once a tick: they walk to their places, look at him, and, once that is over (`stood`), are gone when nobody is near. */
export function tickNeighbours(w: World, stood: boolean): void {
  const b = w.bodies, f = w.trip!.stand;
  if (!f[S.x] && !f[S.y]) return;
  let some = false;
  for (let i = MAX_SEATS; i < MAX_BODIES; i++) {
    const n = neighbourAt(w, i);
    if (n < 0) continue;
    some = true;
    if (stood && nearest(w, b.x[i], b.y[i])[1] > NEIGHBOURS.gone) { b.kind[i] = KIND.none; w.trip!.place[i] = 0; continue; }
    if (stands(w, i, n)) { faceTo(w, i, f[S.x], f[S.y]); continue; }
    const [x, y] = placeOf(w, n);
    // (their own place may be hard by a tent: until they see it they go to him)
    const [tx, ty] = clearWay(w, b.x[i], b.y[i], x, y) ? [x, y] : wayNear(w, i, f[S.x], f[S.y]), e = len(tx - b.x[i], ty - b.y[i]) || 1, step = Math.min(e, (ARCHETYPES[ARCH.bystander].speed * NEIGHBOURS.pace * BODY.pace) / T(1));
    faceTo(w, i, tx, ty); b.x[i] += ((tx - b.x[i]) / e) * step; b.y[i] += ((ty - b.y[i]) / e) * step;
  }
  if (!some) f.fill(0);
}
/** What one of them does, as FOLK_DOES has it. */
export function neighbourDoes(w: World, i: number): { who: number; does: number; t: number; hurries: boolean; fork: boolean } | undefined {
  const n = neighbourAt(w, i);
  if (n < 0) return undefined;
  return { who: NEIGHBOURS.who[n], does: stands(w, i, n) ? FOLK_DOES.stands : FOLK_DOES.goes, t: w.clock[0], hurries: false, fork: true };
}
