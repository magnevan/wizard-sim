/**
 * The hurt on the road up (sim wayside.ts), posed from w.inf alone. One sits on the ledge's bench and stands up from it
 * once mended; two lean on each other's shoulders at the ramp's foot and straighten up once both are
 * well. Then their own walk takes them down the road.
 */
import { WAYSIDE, setOff, wayfarerOf, wellSince, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

/** Times (s) in the `standup` clip: getting up from low, on their feet, its still end. */
const UP = { low: 5, feet: 6.1, still: 6.6, end: 8.2 };
/** u of the bench's seat over the paving, s to get up or straighten, u forward on the way, how far the two lean on each other (radians), and the `rest` clip's length (s). */
const SEAT_UP = 0.1, RISE_S = 1.6, FORWARD = 0.8, LEAN = 0.2, REST_S = 11.3;

const smooth = (u: number): number => { const c = Math.min(1, Math.max(0, u)); return c * c * (3 - 2 * c); };
/** Back and forth between a and b, once every `s` seconds. */
const sway = (a: number, b: number, s: number, t: number): number => a + (b - a) * (0.5 - 0.5 * Math.cos((t / s) * Math.PI * 2));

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
  const pose: BodyFx = { lift: 0, lean: 0, away: [1, 0], flash: 0, move: 'standup', t: sway(UP.still, UP.end, 2.2, now), walk: setOff(w, k) ? 'whole' : undefined, props: [] };
  if (p.lean) return { ...pose, lean: LEAN * (1 - up), away: [p.lean, 0] };
  const off = wayfarerSeat(w, i, alpha);
  if (!off) return pose;
  return up > 0 ? { ...pose, off, lift: SEAT_UP * (1 - up), t: UP.low + (UP.feet - UP.low) * up } : { ...pose, off, lift: SEAT_UP, move: 'rest', t: now % REST_S };
}
