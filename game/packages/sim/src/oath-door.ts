/**
 * King Sverre with the stone door of his own barrow, the third round of his fight (oath-king.ts).
 *
 * - The door covers everything before him: nothing gets through it, of any element. His back is bare.
 * - He goes to where he wants to be and hammers there with it, at Yrsa and her line or at the small barrows, and doesn't look round.
 * - Hurt enough from behind, or with somebody at his back for a while, he swings round with the door held wide. Whoever is out of its reach
 *   he runs at, straight, with the door before him; stepping aside leaves him past you with his back bare. Then he follows them behind
 *   it for a moment, and goes back to what he was doing. Whoever is with you has his back meanwhile.
 * - A cast wall before him takes his blows until it is gone (`wall`). Cold makes all of this slower, and frozen or stunned he does nothing.
 *
 * why: design/2026-12-29-nobody-comes-out
 */
import { BODY, T } from './config';
import { heaveOver } from './doors';
import { EL } from './elements';
import { strike } from './enemies';
import { angleDiff, len } from './geom';
import { chillSlowOf } from './hit';
import { blow, wallBetween, type Move } from './oath-sword';
import { atan2Turns, cosTurns, sinTurns } from './trig';
import { AI, KIND, MAX_SEATS, TERRAIN, type World } from './world';

export const SLAB = {
  /** Down on whoever is before him, and all the way round at whoever is behind. */
  hammer: { winds: 0.95, after: 0.75, reach: 4, half: 0.12, hurts: 30, throws: 9 },
  swing: { winds: 0.8, after: 0.6, reach: 4.6, half: 0.3, hurts: 28, throws: 11 },
  /** The run: only at whoever is further off than `past`; for how long, u/s, u to either side that it meets somebody, damage, and u/s that they are thrown. */
  rush: { past: 3.4, takes: 0.7, pace: 9, half: 1.5, hurts: 24, throws: 12 },
  /** Turns to either side of the way he looks that the door covers. */
  covers: 0.24,
  /** Health he loses from behind (× OATH.party) until he turns, u to his back and s there that also do it, and s after going back before anything does. */
  smarts: 36, close: 2.4, stays: 0.8, calm: 1.6,
  /** s he follows whoever it was, u/s, turns a second meanwhile, turns a second as he swings, and u from his work that he goes no further than. */
  watches: 2.6, follows: 2.4, turns: 0.3, swings: 0.85, leash: 7,
  /** Blows that a cast wall takes. */
  wall: 2,
} as const satisfies Record<string, unknown>;
export const SLAB_MOVE = { none: 0, hammer: 1, swing: 2 } as const;
const MOVES: readonly (Move | null)[] = [null, SLAB.hammer, SLAB.swing];

const D = { on: 0, move: 1, watch: 2, who: 3, behind: 4, wall: 5, struck: 6, blows: 7, rest: 8, rush: 9, met: 10, size: 11 } as const, DA = { face: 0, t: 1, hurt: 2, hp: 3, calm: 4, size: 5 } as const;
export interface Slab { slab: Int32Array; slabAt: Float64Array }
export const newSlab = (): Slab => ({ slab: new Int32Array(D.size), slabAt: new Float64Array(DA.size) });

export interface SlabNow { move: number; /** s into it. */ t: number; how: Move | null; struck: boolean; /** He runs at somebody. */ rushes: boolean; /** He has turned on somebody: that seat, or -1. */ who: number; blows: number }
/** What he does with the door, or null while he hasn't got it. */
export function slabNow(w: World): SlabNow | null {
  const q = w.oath;
  if (!q?.slab[D.on]) return null;
  const n = q.slab;
  return { move: n[D.move], t: q.slabAt[DA.t] / 60, how: MOVES[n[D.move]], struck: n[D.struck] > 0, rushes: n[D.rush] > 0, who: n[D.watch] || n[D.move] === SLAB_MOVE.swing ? n[D.who] : -1, blows: n[D.blows] };
}
export function slabOn(w: World, king: number): void { const { slab: n, slabAt: at } = w.oath!; n.fill(0); at.fill(0); n[D.on] = 1; at[DA.face] = w.bodies.face[king]; at[DA.hp] = w.oath!.at[0]; }
export function slabOff(w: World): void { w.oath!.slab.fill(0); w.oath!.slabAt.fill(0); }
/** Does the door stand between him and what comes from (dx, dy) off him? */
export function slabCovers(w: World, dx: number, dy: number): boolean { const q = w.oath!; return q.slab[D.on] > 0 && len(dx, dy) > 1e-6 && Math.abs(angleDiff(atan2Turns(dy, dx), q.slabAt[DA.face])) < SLAB.covers; }

const stands = (w: World, s: number): boolean => w.seats.active[s] === 1 && w.bodies.kind[s] === KIND.wizard && !w.bodies.downed[s];
function begin(w: World, king: number, move: number): void { const { slab: n, slabAt: at } = w.oath!; n[D.move] = move; n[D.rush] = 0; at[DA.t] = 0; w.bodies.ai[king] = move ? AI.windup : AI.approach; w.bodies.aiT[king] = 0; }
/** The wizard nearest to him, of those the door doesn't cover if there are any (`bare`). */
function nearest(w: World, king: number, bare: boolean): number {
  const b = w.bodies;
  let best = -1, bd = Infinity;
  for (let s = 0; s < MAX_SEATS; s++) {
    if (!stands(w, s)) continue;
    const dx = b.x[s] - b.x[king], dy = b.y[s] - b.y[king], d = len(dx, dy) + (bare && slabCovers(w, dx, dy) ? 100 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}
function turnTo(at: Float64Array, to: number, most: number): boolean {
  const d = angleDiff(to, at[DA.face]);
  at[DA.face] += Math.max(-most, Math.min(most, d)); at[DA.face] -= Math.floor(at[DA.face]);
  return Math.abs(d) <= most;
}

export interface Work { /** Where he wants to stand, and the way he looks there. */ x: number; y: number; face: number; /** u/s. */ pace: number; /** He hammers there. */ hammers: boolean; /** × `smarts`. */ party: number }
/** Once a tick. True on the tick that a blow of his falls on what he came for, with no wall before it. */
export function tickSlab(w: World, king: number, o: Work): boolean {
  const { slab: n, slabAt: at } = w.oath!, b = w.bodies, hp = w.oath!.at[0], quick = 1 - chillSlowOf(b.chill[king]);
  n[D.struck] = 0;
  const drop = Math.max(0, at[DA.hp] - hp); at[DA.hp] = hp;
  if (n[D.rest]) n[D.rest]--;
  if (b.frozen[king] || b.stun[king] || b.down[king]) { if (n[D.move]) begin(w, king, SLAB_MOVE.none); n[D.behind] = 0; return false; }
  const busy = n[D.watch] > 0 || n[D.move] === SLAB_MOVE.swing;
  let close = -1;
  for (let s = 0; s < MAX_SEATS; s++) if (stands(w, s)) { const dx = b.x[s] - b.x[king], dy = b.y[s] - b.y[king]; if (len(dx, dy) - b.r[s] - b.r[king] < SLAB.close - 1 && !slabCovers(w, dx, dy)) close = s; }
  n[D.behind] = close >= 0 && !busy ? n[D.behind] + 1 : 0;
  if (at[DA.calm] > 0) { at[DA.calm]--; at[DA.hurt] = 0; } else if (!busy) at[DA.hurt] += drop;
  if (!busy && (at[DA.hurt] >= SLAB.smarts * o.party || n[D.behind] > T(SLAB.stays)) && !(n[D.move] === SLAB_MOVE.hammer && at[DA.t] > T(SLAB.hammer.winds - 0.25) && at[DA.t] < T(SLAB.hammer.winds + 0.2))) {
    const s = close >= 0 ? close : nearest(w, king, true);
    at[DA.hurt] = 0; n[D.behind] = 0;
    if (s >= 0) { n[D.who] = s; begin(w, king, SLAB_MOVE.swing); }
  }
  const move = n[D.move], how = MOVES[move];
  let landed = false;
  if (how && n[D.rush]) rushes(w, king);
  else if (how) {
    const was = at[DA.t], hits = T(how.winds);
    at[DA.t] += quick; b.aiT[king]++;
    if (move === SLAB_MOVE.swing && at[DA.t] < hits - T(0.2) && stands(w, n[D.who])) turnTo(at, atan2Turns(b.y[n[D.who]] - b.y[king], b.x[n[D.who]] - b.x[king]), ((SLAB.swings * BODY.pace) / 60) * quick);
    if (was < hits && at[DA.t] >= hits) {
      n[D.struck] = 1; b.ai[king] = AI.cooldown;
      if (move === SLAB_MOVE.hammer && !n[D.watch]) landed = hammers(w, king); else {
        blow(w, king, how, at[DA.face]);
        const s = n[D.who];
        if (move === SLAB_MOVE.swing && stands(w, s) && len(b.x[s] - b.x[king], b.y[s] - b.y[king]) - b.r[s] > SLAB.rush.past) { n[D.rush] = T(SLAB.rush.takes / BODY.pace); n[D.met] = 0; }
      }
    }
    if (at[DA.t] >= T(how.winds + how.after)) { if (move === SLAB_MOVE.swing) n[D.watch] = T(SLAB.watches); begin(w, king, SLAB_MOVE.none); }
  } else if (n[D.watch]) {
    // he follows whoever it was behind his door, and brings it down on them if they stay before him
    const s = stands(w, n[D.who]) ? n[D.who] : nearest(w, king, false);
    if (--n[D.watch] <= 0 || s < 0) { n[D.watch] = 0; at[DA.calm] = T(SLAB.calm); }
    else {
      const dx = b.x[s] - b.x[king], dy = b.y[s] - b.y[king], d = len(dx, dy) || 1;
      turnTo(at, atan2Turns(dy, dx), ((SLAB.turns * BODY.pace) / 60) * quick);
      if (d < SLAB.hammer.reach - 0.6 && slabCovers(w, dx, dy)) { if (!n[D.rest]) { begin(w, king, SLAB_MOVE.hammer); n[D.rest] = T(3); } }
      else steps(w, king, dx, dy, Math.max(0, d - 2.6), SLAB.follows * quick, o);
    }
  } else {
    const dx = o.x - b.x[king], dy = o.y - b.y[king], d = len(dx, dy);
    if (d > 0.12) {
      turnTo(at, atan2Turns(dy, dx), ((0.7 * BODY.pace) / 60) * quick);
      const k = wallBetween(w, b.x[king], b.y[king], b.x[king] + (dx / d) * 2.4, b.y[king] + (dy / d) * 2.4);
      if (k >= 0) begin(w, king, SLAB_MOVE.hammer); else steps(w, king, dx, dy, d, o.pace * quick);
    } else if (turnTo(at, o.face, ((0.7 * BODY.pace) / 60) * quick) && o.hammers) begin(w, king, SLAB_MOVE.hammer);
  }
  b.face[king] = at[DA.face];
  return landed;
}
/** Straight on behind the door: whoever it meets is thrown, once each, and a cast wall stops him and is gone. */
function rushes(w: World, king: number): void {
  const { slab: n, slabAt: at } = w.oath!, b = w.bodies, c = cosTurns(at[DA.face]), s = sinTurns(at[DA.face]), { pace, half, hurts, throws } = SLAB.rush;
  const k = wallBetween(w, b.x[king], b.y[king], b.x[king] + c * 2, b.y[king] + s * 2), x = b.x[king], y = b.y[king];
  if (k >= 0) { heaveOver(w, k); n[D.rush] = 0; return; }
  steps(w, king, c, s, 1, pace);
  if (--n[D.rush] > 0 && len(b.x[king] - x, b.y[king] - y) < 1e-6) n[D.rush] = 0;
  for (let i = 0; i < MAX_SEATS; i++) {
    const dx = b.x[i] - b.x[king], dy = b.y[i] - b.y[king], u = dx * c + dy * s, off = dy * c - dx * s;
    if (!stands(w, i) || n[D.met] & (1 << i) || u < 0 || u > b.r[king] + 0.9 + b.r[i] || Math.abs(off) > half + b.r[i]) continue;
    n[D.met] |= 1 << i;
    const side = off >= 0 ? 1 : -1;
    strike(w, king, i, hurts, throws, c * 0.8 - s * 0.6 * side, s * 0.8 + c * 0.6 * side);
  }
}
function steps(w: World, king: number, dx: number, dy: number, left: number, pace: number, leash?: Work): void {
  const b = w.bodies, d = len(dx, dy), u = Math.min(left, (pace * BODY.pace) / 60);
  if (d < 1e-6 || u <= 0) return;
  const x = b.x[king] + (dx / d) * u, y = b.y[king] + (dy / d) * u;
  if (leash && len(x - leash.x, y - leash.y) > Math.max(SLAB.leash, len(b.x[king] - leash.x, b.y[king] - leash.y))) return;
  b.x[king] = x; b.y[king] = y;
}
/** The door comes down before him: on a wall, if there is one, and on whoever stands there. True if nothing took it for them he came for. */
function hammers(w: World, king: number): boolean {
  const { slab: n, slabAt: at } = w.oath!, b = w.bodies, c = cosTurns(at[DA.face]), s = sinTurns(at[DA.face]), far = SLAB.hammer.reach;
  const k = wallBetween(w, b.x[king], b.y[king], b.x[king] + c * far, b.y[king] + s * far);
  if (k >= 0) {
    w.events.push({ tick: w.clock[0], kind: 'burst', who: TERRAIN, x: b.x[king] + c * 2, y: b.y[king] + s * 2, amount: 1.2, look: EL.earth });
    if (++n[D.wall] >= SLAB.wall) { n[D.wall] = 0; heaveOver(w, k); }
    return false;
  }
  n[D.wall] = 0; n[D.blows]++;
  blow(w, king, SLAB.hammer, at[DA.face]);
  return true;
}
