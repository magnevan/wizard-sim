/**
 * The dock worker's second part at the harbor: the one who said on the stair that the sea is frozen (harbor-folk.ts) comes
 * back down once the quay is won, and says why the next thing matters, three times, pointing at it:
 *
 *   LAMP   the store is shut and the quay won: they come to the nearest wizard and point at the lighthouse.
 *   LANDS  they wait at the causeway's near end; as the goblins come on the floes they wave both arms at whoever is still out on the bay.
 *   HIDES  the goblins land: up on the stair's foot, out of the way.
 *   ROAD   the rocks on the haul road go: they come to the nearest wizard again and point at the road.
 *
 * A line begins only while a wizard has them in the picture. It waits a while for that, and is then dropped. They are no part
 * of any fight (Archetype.apart), and walk here, not in enemies.ts. All of it lives in w.harbor. why: design/2026-12-24-the-dock-worker-says-why
 */
import { ARCH } from './archetypes';
import { T } from './config';
import { stride } from './battery-guard';
import { turnToward } from './enemies';
import { FL, floeAt, floePhase, floesComing, FLOE_PHASE } from './floes';
import { len } from './geom';
import { routeAt, routePoint, type LeadRoute } from './guide';
import { BAY, atHarbor, byStore, harborPhase, isHarbor, roadBreaks } from './harbor';
import { DOCK, HP, harborBody, harborWay } from './harbor-folk';
import { ICE_PHASE } from './ice';
import { lampAt, lampWild } from './lighthouse';
import type { LineKey } from './lines';
import type { Mode } from './mode';
import { onScreen } from './patients';
import { spawnAlly } from './spawn';
import { framed, lineBegun, lineDone, lineOver, say, speakingFor } from './talk';
import { atan2Turns } from './trig';
import { KIND, MAX_SEATS, type World } from './world';

type At = readonly [number, number];

export const DOCK_WORKER = {
  /** Their way along the quay, from the crystal: the causeway's near end, where it is dry of the waves; the stair's foot; up the middle; and the road's foot. */
  quay: [[-14, 56], [4, 50], [4, 9], [-8, 5]] as readonly At[],
  /** u/s. */
  pace: 6.5,
  /** u from a wizard that they stop. */
  stops: 4.5,
  /** u up their way from the bay (HARBOR_WAY) of the stair's foot, and of where they keep out of the fight. */
  foot: 6, hides: 10,
  /** s that the first line waits to be seen, from the quay's being won; and the third, from the ice's beginning to go. */
  waits: 30, roadWaits: 18,
  /** s into a line that they turn from you to what they mean; and s after it that they go on pointing. */
  turns: 0.9, after: 0.8,
  /** u to each side of a wizard within which they are surely on the screen. */
  shows: 14.5,
  /** u north of a wizard up to which a floe is surely on the screen. */
  far: 16,
  /** u from their way along the quay within which a wizard is spoken to before anybody further off it. */
  beside: 8,
  /** u west of the crystal past which a wizard is still out on the bay. */
  out: -17,
  /** The most they turn, turns/s. */
  turn: 1.6,
} as const;

const line = (at: readonly At[]): LeadRoute => {
  const r: LeadRoute = { x: [], y: [], s: [] };
  at.forEach(([x, y], k) => { r.s.push(k ? r.s[k - 1] + len(x - at[k - 1][0], y - at[k - 1][1]) : 0); r.x.push(x); r.y.push(y); });
  return r;
};
const QUAY = line(DOCK_WORKER.quay);
/** Where the stair's foot joins it. */
const JOINS = QUAY.s[1], FOOT: At = routePoint(harborWay, DOCK_WORKER.foot);

export const DOCK_BEAT = { none: 0, lamp: 1, lands: 2, hides: 3, road: 4 } as const;
/** What they are at: on their way, standing, pointing, waving with both arms. */
export const DOCK_DOES = { goes: 0, stands: 1, points: 2, waves: 3 } as const;
/** w.harbor.dock slots: the beat, ticks since it began, and what they do. */
const D = { beat: 0, t: 1, does: 2 } as const;

/** What the dock worker does now, once back; undefined: they are not back. */
export const dockDoes = (w: World): number | undefined => (w.harbor?.phase[DOCK] === HP.back ? w.harbor.dock[D.does] : undefined);

const spokenFor = (w: World, key: LineKey, waited: boolean): boolean => (lineBegun(w, key) ? lineOver(w, key, DOCK_WORKER.after) : waited);

/** The beat the harbor is at. */
function beatOf(w: World): number {
  if (!isHarbor(w) || harborPhase(w) !== ICE_PHASE.over) return DOCK_BEAT.none;
  if (floePhase(w) === FLOE_PHASE.won) return spokenFor(w, 'roadClear', roadBreaks(w) > DOCK_WORKER.roadWaits) ? DOCK_BEAT.none : DOCK_BEAT.road;
  if (floesComing(w)) return w.floes!.state[FL.in] ? DOCK_BEAT.hides : DOCK_BEAT.lands;
  const st = w.harbor!.dock, over = st[D.beat] === DOCK_BEAT.lands || (st[D.beat] === DOCK_BEAT.lamp && spokenFor(w, 'stoppedCold', st[D.t] > T(DOCK_WORKER.waits)));
  return lampWild(w) && !over ? DOCK_BEAT.lamp : DOCK_BEAT.lands;
}

/** The nearest wizard on their feet, those by the quay before the others, and how far; -1: none. */
function nearest(w: World, i: number): [number, number] {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]);
  let who = -1, d = Infinity, first = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s]) continue;
    const l = len(b.x[s] - b.x[i], b.y[s] - b.y[i]), x = b.x[s] - ox, y = b.y[s] - oy, [qx, qy] = routePoint(QUAY, routeAt(QUAY, x, y));
    const by = x < BAY.lee[0] && len(qx - x, qy - y) <= DOCK_WORKER.beside;
    if (by === first ? l < d : by) { d = l; who = s; first = by; }
  }
  return [who, d];
}

/** Into the world on the stair, or further up, where nobody sees it. */
function comeBack(w: World): void {
  const h = w.harbor!, far = harborWay.s[harborWay.s.length - 1];
  let s: number = DOCK_WORKER.hides;
  while (s < far && onScreen(w, ...routePoint(harborWay, s))) s += 2;
  const i = spawnAlly(w, ARCH.actor, ...routePoint(harborWay, s), { face: 0.25 });
  if (i < 0) return;
  h.slot[DOCK] = i; h.phase[DOCK] = HP.back; h.warm[DOCK] = 1;
}

/** A step towards the place `u` along the quay; undefined: to where they keep out of the fight. True: they are there. */
function walk(w: World, i: number, u: number | undefined): boolean {
  const b = w.bodies, [ox, oy] = byStore(w, [0, 0]), pace = DOCK_WORKER.pace, x = b.x[i] - ox, y = b.y[i] - oy;
  const go = (to: At): false => { stride(w, i, to[0], to[1], 0, pace); return false; };
  if (x > BAY.lee[0]) {
    const s = routeAt(harborWay, b.x[i], b.y[i]);
    if (u !== undefined) return go(s > DOCK_WORKER.foot + 0.3 ? routePoint(harborWay, s - 1.5) : byStore(w, DOCK_WORKER.quay[1]));
    if (Math.abs(b.x[i] - FOOT[0]) > 0.3) return go(FOOT);
    return Math.abs(s - DOCK_WORKER.hides) <= 0.3 || go(routePoint(harborWay, s + Math.max(-1.5, Math.min(1.5, DOCK_WORKER.hides - s))));
  }
  // (level with the stair's foot it is open ground all the way over)
  if (u === undefined && y > FOOT[1] - oy - 2) return go(FOOT);
  const s = routeAt(QUAY, x, y), to = u ?? JOINS, [px, py] = routePoint(QUAY, s + Math.max(-1.5, Math.min(1.5, to - s)));
  return (Math.abs(s - to) <= 0.3 && len(px - x, py - y) <= 0.4) || go(byStore(w, [px, py]));
}

/** To the nearest wizard, and says `key` to them, turning to `what` as they do. */
function tell(w: World, i: number, key: LineKey, what: At, ready: boolean): number {
  const b = w.bodies, [who, d] = nearest(w, i), begun = lineBegun(w, key), at = [b.x[i], b.y[i]] as const;
  if (begun && (!lineDone(w, key) || !lineOver(w, key, DOCK_WORKER.after))) {
    const turns = lineDone(w, key) || speakingFor(w, 'dockWorker') >= T(DOCK_WORKER.turns), to = turns || who < 0 ? what : [b.x[who], b.y[who]] as const;
    turnToward(w, i, atan2Turns(to[1] - at[1], to[0] - at[0]), DOCK_WORKER.turn);
    return turns ? DOCK_DOES.points : DOCK_DOES.stands;
  }
  if (who < 0) return DOCK_DOES.stands;
  const [ox, oy] = byStore(w, [0, 0]), seen = framed(w, who, at, DOCK_WORKER.shows) && b.x[i] - ox < BAY.lee[0];
  if (!(seen && d <= DOCK_WORKER.stops) && !walk(w, i, routeAt(QUAY, b.x[who] - ox, b.y[who] - oy))) return DOCK_DOES.goes;
  if (seen && ready) say(w, key, 1);
  turnToward(w, i, atan2Turns(b.y[who] - at[1], b.x[who] - at[0]), DOCK_WORKER.turn);
  return DOCK_DOES.stands;
}

/** At the causeway's near end: waves while the floes are off it, and calls to whoever is out on the bay and sees both. */
function call(w: World, i: number): number {
  if (!walk(w, i, 0)) return DOCK_DOES.goes;
  const b = w.bodies, [ox] = byStore(w, [0, 0]), [lx, ly] = lampAt(w), coming = floesComing(w), floe = coming ? floeAt(w, 0) : undefined;
  let to: At = [lx, ly];
  for (let s = 0, most = -Infinity; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard || b.downed[s] || b.x[s] - ox > DOCK_WORKER.out) continue;
    if (floe && framed(w, s, [b.x[i], b.y[i]], DOCK_WORKER.shows)) {
      const [fx, fy] = byStore(w, floe);
      if (Math.abs(fx - b.x[s]) <= DOCK_WORKER.shows && Math.abs(fy - b.y[s]) <= DOCK_WORKER.far) say(w, 'onTheIce', 1);
    }
    if (b.x[s] > most) { most = b.x[s]; to = [b.x[s], b.y[s]]; }
  }
  turnToward(w, i, atan2Turns(to[1] - b.y[i], to[0] - b.x[i]), DOCK_WORKER.turn);
  return coming ? DOCK_DOES.waves : DOCK_DOES.stands;
}

export function tickDockWorker(w: World): void {
  const h = w.harbor!, st = h.dock, beat = beatOf(w), here = atHarbor(w);
  if (beat !== st[D.beat]) { st[D.beat] = beat; st[D.t] = 0; }
  if (here && beat !== DOCK_BEAT.none) st[D.t]++;
  let i = h.phase[DOCK] === HP.back ? harborBody(w, DOCK) : -1;
  if (i < 0) {
    if (beat === DOCK_BEAT.none || !here || harborBody(w, DOCK) >= 0) return;
    comeBack(w);
    i = harborBody(w, DOCK);
    if (i < 0) return;
  }
  const b = w.bodies;
  if ((beat === DOCK_BEAT.none || !here) && !onScreen(w, b.x[i], b.y[i])) { b.kind[i] = KIND.none; h.slot[DOCK] = -1; h.phase[DOCK] = HP.gone; return; }
  switch (beat) {
    case DOCK_BEAT.lamp: st[D.does] = tell(w, i, 'stoppedCold', lampAt(w), true); break;
    case DOCK_BEAT.lands: st[D.does] = call(w, i); break;
    case DOCK_BEAT.road: st[D.does] = tell(w, i, 'roadClear', byStore(w, [(BAY.road[0] + BAY.road[2]) / 2, (BAY.road[1] + BAY.road[3]) / 2]), roadBreaks(w) >= BAY.melts); break;
    case DOCK_BEAT.hides: {
      const there = walk(w, i, undefined), [who] = nearest(w, i);
      if (there && who >= 0) turnToward(w, i, atan2Turns(b.y[who] - b.y[i], b.x[who] - b.x[i]), DOCK_WORKER.turn);
      st[D.does] = there ? DOCK_DOES.stands : DOCK_DOES.goes;
      break;
    }
    default: st[D.does] = DOCK_DOES.stands;
  }
}

/** A harbor whose dock worker comes back (over withHarbor). */
export function withDockWorker(m: Mode): Mode {
  return {
    ...m,
    director: (w) => { m.director(w); if (w.harbor && isHarbor(w)) tickDockWorker(w); },
    struck: (w, src, t, o) => (dockDoes(w) !== undefined && harborBody(w, DOCK) === t ? 'skip' : m.struck?.(w, src, t, o)),
  };
}
