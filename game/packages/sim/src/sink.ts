/**
 * Going down and being healed back up, in the battery's fight (battery-waves.ts) and the flame room (flame.ts): a
 * wizard out of health lies at negative health and sinks deeper. Any healing brings them back toward zero, where they
 * stand up; at the floor they are out until the fight gets them up. Survive keeps its own rule (rally.ts).
 * why: design/2026-12-22-healed-back-from-below-zero, code/2026-12-22-negative-health
 */
import { SINK, T } from './config';
import { EL } from './elements';
import { len } from './geom';
import { addKnock } from './hit';
import { getUp } from './rally';
import { EV, KIND, MAX_SEATS, alive, sinkOf, type World } from './world';
import { helped, risesWith } from './worn';

/** Nothing has come from seat s for a while: no button, no aim, as a seat whose player left plays (net rollback.ts). */
const away = (w: World, s: number): boolean => sinkOf(w)!.idle[s] >= T(SINK.awayAfter);
/** Seats with somebody at them. */
export const here = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !away(w, s);

/** Will seat d get up by itself: playing alone, on its first fall, and not out yet? */
export function risesAlone(w: World, d: number): boolean {
  const k = sinkOf(w);
  if (!k || !w.bodies.downed[d] || k.falls[d] > 1 || k.out[d]) return false;
  for (let s = 0; s < MAX_SEATS; s++) if (s !== d && here(w, s)) return false;
  return true;
}

/** Is somebody down, and nobody left to go on: none standing with a player at them, and none about to rise? */
export function allDown(w: World): boolean {
  const b = w.bodies;
  let down = false;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!w.seats.active[s] || b.kind[s] !== KIND.wizard) continue;
    if (b.downed[s]) { down = true; if (risesAlone(w, s)) return false; }
    else if (!away(w, s)) return false;
  }
  return down;
}

/** A step starts over, or is won: everyone's next fall is their first again. */
export function forgetFalls(w: World): void { sinkOf(w)!.falls.fill(0); }
/** The same for one seat. */
export function forgetFall(w: World, s: number): void { sinkOf(w)!.falls[s] = 0; }

/** Seat d stands up with `share` of its health. */
function rise(w: World, d: number, share: number): void {
  const b = w.bodies, k = sinkOf(w)!;
  k.lain[d] = k.depth[d] = 0; // a blow later this tick is a new fall
  getUp(w, d, share);
  w.events.push({ tick: w.clock[0], kind: 'burst', who: d, x: b.x[d], y: b.y[d], amount: 1.2, look: EL.life, ev: EV.rally });
}

/** Alone, you get back up once, and the enemies round you are thrown back. */
function riseAlone(w: World, d: number, share: number = SINK.aloneHp): void {
  const b = w.bodies;
  rise(w, d, risesWith(w, d, share, true));
  for (let i = MAX_SEATS; i < b.kind.length; i++) {
    if (!alive(w, i) || b.team[i] === b.team[d]) continue;
    const dx = b.x[i] - b.x[d], dy = b.y[i] - b.y[d], dist = len(dx, dy);
    if (dist - b.r[i] > SINK.shoveRange) continue;
    addKnock(w, i, dist > 1e-6 ? dx / dist : 1, dist > 1e-6 ? dy / dist : 0, SINK.shove);
  }
}

/** Seat `by` gets seat `d` up at once, with `share` of its health or more: a friend, or itself. */
export function standsUp(w: World, d: number, by: number, share: number): void {
  if (!sinkOf(w)) return;
  if (d === by) riseAlone(w, d, share); else { helped(w, d, by); rise(w, d, risesWith(w, d, share)); }
}

/** Once a tick, before anything moves: the fall, the healing since the last tick, the sinking. */
export function tickSink(w: World): void {
  const k = sinkOf(w), b = w.bodies, s = w.seats;
  if (!k) return;
  for (let d = 0; d < MAX_SEATS; d++) {
    k.idle[d] = s.prevButtons[d] || s.aimX[d] || s.aimY[d] ? 0 : k.idle[d] + 1;
    if (b.kind[d] !== KIND.wizard || !b.downed[d]) { k.lain[d] = k.out[d] = k.depth[d] = 0; continue; }
    const max = b.maxHp[d], floor = -SINK.floor * max;
    if (!k.lain[d]++) {
      k.depth[d] = Math.max(floor, -(SINK.start + SINK.deeper * k.falls[d]) * max);
      k.falls[d]++;
      helped(w, d, -1);
      k.calm[d] = T(SINK.held);
    } else if (!k.out[d] && b.hp[d] > k.depth[d]) { k.depth[d] = b.hp[d]; k.calm[d] = 0; } // (harm since is not kept: hp under the depth goes back to it)
    if (k.out[d]) { b.hp[d] = floor; continue; }
    if (k.depth[d] >= 0) { rise(w, d, risesWith(w, d, SINK.upHp)); continue; }
    if (risesAlone(w, d)) {
      if (k.lain[d] >= T(SINK.aloneAfter)) { riseAlone(w, d); continue; }
    } else if (k.calm[d] < T(SINK.held)) k.calm[d]++;
    else k.depth[d] -= (SINK.rate * max) / 60;
    if (k.depth[d] <= floor) {
      k.depth[d] = floor; k.out[d] = 1;
      w.events.push({ tick: w.clock[0], kind: 'fizzle', who: d, x: b.x[d], y: b.y[d], ev: EV.rallyBroken, text: 'out' });
    }
    b.hp[d] = k.depth[d];
  }
}
