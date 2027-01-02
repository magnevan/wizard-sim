/**
 * The pike of the lake, as long as a cart, on the lake's land (lakeside.ts). It swims in the water beside the narrow stretch of the dry road, level
 * with whoever is nearest there, wizard or goblin, stops, and leaps across to the water on the other side through whatever is in its way. In the
 * water nothing reaches it. Something solid across its leap brings it down on the road, where it thrashes about until it has worked its way back
 * in: that is when it can be fought. With the lake gone it lies on its floor and does nothing else.
 * w.lake.pike has the state; x and y are the lake's own.
 * why: design/2026-12-30-a-pike-that-leaps-the-road
 */
import { ARCH } from './archetypes';
import { BODY, T } from './config';
import { strike } from './enemies';
import { len } from './geom';
import { airAt, lakeX, lakeY } from './lake';
import type { Mode } from './mode';
import { sinTurns } from './trig';
import { EV, KIND, MAX_BODIES, MAX_SEATS, alive, type World } from './world';
import { TERRAIN_HIT, clipRay } from './walls';

export const PIKE = {
  /** The stretch of road beside which it hunts, from the lake's middle, and u from the road's middle that it swims. */
  from: -45, to: -35.5, off: 6.6,
  /** u from that stretch that a wizard has to be for it to hunt at all. */
  seen: 13,
  /** u/s that it swims, idle and after somebody; s it swims at least between two leaps, and u it may be off them as it stops. */
  idles: 2.2, swims: 6.5, rest: 2.4, near: 0.5,
  /** s it lies still in the water before it leaps, with its line on the road; s the leap takes; u to either side of its line that it hits; and what with. */
  coils: 0.95, leaps: 0.7, wide: 1.25, damage: 30, knock: 13,
  /** s it thrashes on the road, s between two slaps of it, u they reach and what they do. */
  thrashes: 5, slaps: 0.8, reach: 2.3, slap: 9, shoves: 9,
  /** u/s that it works its way back to the water. */
  crawls: 3.5,
} as const;
/** What it does. */
export const PIKE_DOES = { gone: 0, swims: 1, coils: 2, leaps: 3, thrashes: 4, crawls: 5 } as const;
/** Slots of w.lake.pike: PIKE_DOES, ticks of it, where it is, which side of the road it is on or came from (-1 or 1), and its body (+ 1). w.lake.bitten has who this leap has hit. */
const S = { does: 0, t: 1, x: 2, y: 3, side: 4, body: 5, size: 6 } as const;
export const newPike = (): Float64Array => new Float64Array(S.size);

export interface PikeNow { readonly body: number; readonly does: number; readonly t: number; readonly x: number; readonly y: number; readonly side: number }
/** The pike as it is now, in the room's x and y, for the view; null where there is none. */
export function pikeNow(w: World): PikeNow | null {
  const q = w.lake?.pike;
  return q && q[S.does] ? { body: q[S.body] - 1, does: q[S.does], t: q[S.t] / 60, x: lakeX(w, q[S.x]), y: lakeY(w, q[S.y]), side: q[S.side] } : null;
}
export const isPike = (w: World, i: number): boolean => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.pike;
/** Is it where nothing can touch it? */
export const pikeSafe = (w: World, i: number): boolean => !!w.lake && isPike(w, i) && airAt(w, w.bodies.x[i], w.bodies.y[i]) < 0;

/** Is a wizard near enough to its stretch of the road for it to hunt? */
function seen(w: World): boolean {
  const b = w.bodies;
  for (let i = 0; i < MAX_SEATS; i++) if (alive(w, i)) { const x = b.x[i] - lakeX(w, 0); if (x > PIKE.from - PIKE.seen && x < PIKE.to + PIKE.seen && Math.abs(b.y[i] - lakeY(w, 0)) < PIKE.seen) return true; }
  return false;
}
/** Has everybody gone past it? Then its stop doesn't wait for it (trip.ts), though it swims there still. */
export const pikeLeft = (w: World, i: number): boolean => !!w.lake && isPike(w, i) && !seen(w);
/** Who it is after: the nearest on its stretch of the road; -1 for nobody. */
function meal(w: World, me: number): number {
  const b = w.bodies, q = w.lake!.pike;
  let best = -1, near = Infinity;
  // (it hunts goblins too, but only with a wizard near enough to see it)
  if (!seen(w)) return -1;
  for (let i = 0; i < MAX_BODIES; i++) {
    if (i === me || !alive(w, i) || b.kind[i] === KIND.dummy || (i < MAX_SEATS && b.downed[i])) continue;
    const x = b.x[i] - lakeX(w, 0), y = b.y[i] - lakeY(w, 0);
    if (x < PIKE.from - 1 || x > PIKE.to + 1 || Math.abs(y) > 4) continue;
    // (a wizard looks like more of a meal)
    const d = Math.abs(x - q[S.x]) + (i < MAX_SEATS ? 0 : 3);
    if (d < near) { near = d; best = i; }
  }
  return best;
}
const does = (w: World, what: number): void => { const q = w.lake!.pike; q[S.does] = what; q[S.t] = 0; };
const note = (w: World, ev: number, i: number): void => { const q = w.lake!.pike; w.events.push({ tick: w.clock[0], kind: 'note', ev, who: i, x: lakeX(w, q[S.x]), y: lakeY(w, q[S.y]), x2: lakeX(w, q[S.x]), y2: lakeY(w, -q[S.side] * PIKE.off) }); };
/** Everybody within `r` of a stretch of its line catches it, once a leap. */
function bites(w: World, me: number, y0: number, y1: number, r: number, dmg: number, knock: number, dir: number, once: boolean): void {
  const b = w.bodies, q = w.lake!.pike, x = lakeX(w, q[S.x]);
  for (let i = 0; i < MAX_BODIES; i++) {
    if (i === me || !alive(w, i) || b.kind[i] === KIND.dummy || (i < MAX_SEATS && b.downed[i])) continue;
    const dx = b.x[i] - x, ly = b.y[i] - lakeY(w, 0), dy = ly - Math.max(Math.min(y0, y1), Math.min(Math.max(y0, y1), ly)), d = len(dx, dy);
    if (d > r + b.r[i]) continue;
    if (once) { if (w.lake!.bitten[i]) continue; w.lake!.bitten[i] = 1; }
    if (dir) strike(w, me, i, dmg, knock, 0, dir); else strike(w, me, i, dmg, knock, d > 0.05 ? dx / d : 1, d > 0.05 ? dy / d : 0);
  }
}

export function tickPike(w: World): void {
  const q = w.lake!.pike, b = w.bodies;
  let i = q[S.body] - 1;
  if (i < 0 || !isPike(w, i) || !alive(w, i)) {
    i = -1;
    for (let k = MAX_SEATS; k < MAX_BODIES; k++) if (isPike(w, k) && alive(w, k)) i = k;
    if (i < 0) { q[S.does] = PIKE_DOES.gone; q[S.body] = 0; return; }
    q.fill(0); q[S.body] = i + 1; q[S.x] = (PIKE.from + PIKE.to) / 2; q[S.side] = -1; q[S.y] = -PIKE.off; does(w, PIKE_DOES.swims);
  }
  const dt = BODY.pace / 60;
  q[S.t]++;
  // (its water is gone)
  const dry = airAt(w, lakeX(w, q[S.x]), lakeY(w, q[S.side] * PIKE.off)) > 0 && airAt(w, lakeX(w, q[S.x]), lakeY(w, -q[S.side] * PIKE.off)) > 0;
  if (dry && q[S.does] !== PIKE_DOES.thrashes) does(w, PIKE_DOES.thrashes);
  switch (q[S.does]) {
    case PIKE_DOES.swims: {
      const m = meal(w, i), mid = (PIKE.from + PIKE.to) / 2, to = m >= 0 ? Math.min(PIKE.to, Math.max(PIKE.from, b.x[m] - lakeX(w, 0))) : mid + sinTurns(w.clock[0] / 520) * 4;
      const go = to - q[S.x], step = (m >= 0 ? PIKE.swims : PIKE.idles) * dt;
      q[S.x] += Math.max(-step, Math.min(step, go)); q[S.y] = q[S.side] * PIKE.off;
      if (m >= 0 && q[S.t] >= T(PIKE.rest) && Math.abs(go) <= PIKE.near) { does(w, PIKE_DOES.coils); note(w, EV.pikeCoils, i); }
      break;
    }
    case PIKE_DOES.coils:
      if (q[S.t] >= T(PIKE.coils)) { does(w, PIKE_DOES.leaps); w.lake!.bitten.fill(0); note(w, EV.pikeLeaps, i); }
      break;
    case PIKE_DOES.leaps: {
      const was = q[S.y], dir = -q[S.side], step = (2 * PIKE.off) / T(PIKE.leaps);
      const [free, wall] = clipRay(w, lakeX(w, q[S.x]), lakeY(w, was), 0, dir, step + b.r[i], b.team[i]);
      if (wall >= 0 && wall !== TERRAIN_HIT && Math.abs(was + dir * free) < 4.5) { q[S.y] = Math.max(-3, Math.min(3, was + dir * Math.max(0, free - b.r[i]))); does(w, PIKE_DOES.thrashes); note(w, EV.pikeLands, i); break; }
      q[S.y] = was + dir * step;
      bites(w, i, was, q[S.y], PIKE.wide, PIKE.damage, PIKE.knock, dir, true);
      if (q[S.t] >= T(PIKE.leaps)) { q[S.side] = dir; q[S.y] = dir * PIKE.off; does(w, PIKE_DOES.swims); }
      break;
    }
    case PIKE_DOES.thrashes:
      if (q[S.t] % T(PIKE.slaps) === 0) bites(w, i, q[S.y], q[S.y], PIKE.reach, PIKE.slap, PIKE.shoves, 0, false);
      if (!dry && q[S.t] >= T(PIKE.thrashes)) { q[S.side] = q[S.y] < 0 ? -1 : 1; does(w, PIKE_DOES.crawls); }
      break;
    case PIKE_DOES.crawls:
      q[S.y] += q[S.side] * PIKE.crawls * dt;
      if (Math.abs(q[S.y]) >= PIKE.off) { q[S.y] = q[S.side] * PIKE.off; does(w, PIKE_DOES.swims); }
      break;
  }
  b.x[i] = lakeX(w, q[S.x]); b.y[i] = lakeY(w, q[S.y]); b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; b.face[i] = q[S.does] === PIKE_DOES.swims ? b.face[i] : q[S.side] < 0 ? 0.25 : 0.75;
}

/** A lake's mode with the pike in it. */
export const withPike = (m: Mode): Mode => ({
  ...m,
  unhurt: (w, i) => pikeSafe(w, i) || (m.unhurt?.(w, i) ?? false),
});
