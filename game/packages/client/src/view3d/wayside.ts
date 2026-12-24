/**
 * The hurt on the road up (sim wayside.ts), posed from w.inf alone. One sits along the ledge's bench, bent over his
 * bandaged leg (tools/sprites-3d/bench_moves.py), and stands up from it once mended; at the ramp's foot she holds him up, his arm over her shoulders and one
 * foot off the ground (tools/sprites-3d/pair_moves.py), till both are
 * well. As they say where they are off to, she raises an arm up the road (the models have no point of their own). Whoever couldn't walk tries the leg with two hops, and then their own run takes them down the road.
 */
import { T, WAY, WAYSIDE, pointLeft, pointing, setOff, wayfarerOf, wellSince, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

/** Times (s) in the `standup` clip: getting up from low, on their feet, its still end. */
const UP = { low: 5, feet: 6.1, still: 6.6, end: 8.2 };
/** u of the bench's seat over the paving, s to get up, u forward on the way, and the lengths (s) of his own clip and of the pair's. */
/** s the arm takes to come up, and how high it points (radians over level). */
const ARM_S = 0.4, ARM_UP = 0.3;
const SEAT_UP = 0.1, RISE_S = 1.6, FORWARD = 0.8, LEG_S = 3, PAIR_S = 3;

const smooth = (u: number): number => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
/** Back and forth between a and b, once every `s` seconds. */
const sway = (a: number, b: number, s: number, t: number): number => a + (b - a) * (0.5 - 0.5 * Math.cos((t / s) * Math.PI * 2));

/** s one hop takes, and how high it goes (u). */
const HOP_S = 0.38, HOP = 0.32;
/** u off the ground, `t` s into `n` hops one after another. */
export const hops = (t: number, n: number): number => (t > 0 && t < HOP_S * n ? HOP * Math.abs(Math.sin((t / HOP_S) * Math.PI)) : 0);
/** s after they are well that the one who couldn't walk tries the leg. */
const TRIES_AT = 1.8;

/** How far wayfarer k has got up, 0 to 1. */
const risen = (w: World, k: number, alpha: number): number => { const t = wellSince(w, k); return t ? smooth((t + alpha) / 60 / RISE_S) : 0; };

/** The way from where body i stands to the bench seat it is drawn on (sim u), or null: he gets up forwards, round the bench's arm. */
export function wayfarerSeat(w: World, i: number, alpha = 0): readonly [number, number] | null {
  const k = wayfarerOf(w, i), seat = k >= 0 ? WAYSIDE[k].seat : undefined;
  if (!seat) return null;
  const up = risen(w, k, alpha), side = 1 - smooth(up * 2 - 1);
  return up < 1 ? [seat[0] * side, seat[1] * side + FORWARD * Math.sin(up * Math.PI)] : null;
}

/** A wayfarer's pose, as the body's own clip and its time (bodies.ts fx); null for anybody else. `alpha` is the way to the next step. */
export function wayfarerBodyFx(w: World, i: number, alpha = 0): BodyFx | null {
  const k = wayfarerOf(w, i);
  if (k < 0) return null;
  const p = WAYSIDE[k], up = risen(w, k, alpha), now = (w.clock[0] + alpha) / 60 + k * 1.3;
  const tries = p.holds !== 'holds' && wellSince(w, k) ? hops((wellSince(w, k) + alpha) / 60 - TRIES_AT, 2) : 0;
  const pose: BodyFx = { lift: tries, lean: 0, away: [1, 0], flash: 0, move: 'standup', t: sway(UP.still, UP.end, 2.2, now), walk: setOff(w, k) ? 'whole' : undefined, props: [] };
  // (one clock for both, as each has hold of the other)
  const say = pointing(w, k);
  if (p.holds === 'holds' && say >= 0) {
    // her right arm out up the road, the rest of her turned with it
    // (the arm comes up, and down again before she runs; she turns the short way round)
    const raise = smooth(Math.min(say + alpha, pointLeft(w, k) - alpha) / T(ARM_S)), turns = WAY.up - w.bodies.face[i];
    return { ...pose, reach: [0, raise, ARM_UP, 0.2], turn: (turns - Math.round(turns)) * Math.PI * 2 * raise };
  }
  if (p.holds) return up > 0 ? pose : { ...pose, move: p.holds, t: ((w.clock[0] + alpha) / 60) % PAIR_S };
  const off = wayfarerSeat(w, i, alpha);
  if (!off) return pose;
  return up > 0 ? { ...pose, off, lift: SEAT_UP * (1 - up), t: UP.low + (UP.feet - UP.low) * up } : { ...pose, off, lift: SEAT_UP, move: 'leg', t: now % LEG_S };
}
