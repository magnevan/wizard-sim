/**
 * The Landlord as he moves (sim landlord.ts moves him and says what he is at): his clips by that, by the ground he covers where he wades or
 * runs, and how high he is as he climbs out of the lake and drops back into it.
 */
import { LAKE, LANDLORD, LORD, SIM_HZ, isLandlord, landlordNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { liveMeta } from '../art/model-pose';

export const LANDLORD_MODEL = 'landlord';
/** u he covers in one round of each gait, at the size he is drawn (his file's metres × his height in u over that in metres). */
const STRIDE = { wade: 1.57 * 1.93, runs: 4.03 * 1.93 };
/** s his sweep takes: he is out of breath from then on (LANDLORD.winded counts from the blow). */
const SWEEPS = 0.35;
/** u he is thrown up over the edge. */
const HOP = 1.1;

/** How far he has come, for his feet. The view's own: a rollback of a step or two doesn't show in it. */
const walked = { x: 0, y: 0, all: 0 };

export function lordBodyFx(w: World, i: number, alpha: number, ground: (x: number, y: number) => { y: number }, x: number, y: number): BodyFx | null {
  if (!isLandlord(w, i)) return null;
  const now = landlordNow(w)!, t = now.t + alpha / SIM_HZ, clips = liveMeta(LANDLORD_MODEL)?.clips ?? {}, long = (m: string): number => clips[m]?.duration ?? 1;
  const step = Math.hypot(x - walked.x, y - walked.y);
  walked.x = x; walked.y = y; if (step < 3) walked.all += step;
  const once = (move: string, at = t): [string, number] => [move, Math.min(at, long(move) - 1e-3)], round = (move: string): [string, number] => [move, t % long(move)];
  const goes = (move: 'wade' | 'runs'): [string, number] => [move, ((walked.all / STRIDE[move]) % 1) * long(move)];
  let m: [string, number], lift = 0;
  switch (now.does) {
    case LORD.bell: m = once('bell'); break;
    case LORD.piles: m = once('push'); break;
    case LORD.wave: m = once('push', 9); break;
    case LORD.caught: m = t < LANDLORD.caught ? once('caught') : goes('wade'); break;
    case LORD.comes: m = goes(now.armed ? 'wade' : 'runs'); break;
    case LORD.grips: m = once(now.round === 0 ? 'tears' : 'slips', 9); break;
    case LORD.climbs: m = once('climb'); break;
    case LORD.draws: m = once('draw'); break;
    case LORD.winded: m = t < SWEEPS ? once('sweep') : round('winded'); break;
    case LORD.drops: m = once('drop'); break;
    case LORD.sits: m = clips.sits?.source === 'sits' ? round('sits') : once('sits'); break;
    case LORD.runs: m = step > 1e-4 ? goes('runs') : round('pounds'); break;
    case LORD.charges: m = goes('runs'); break;
    case LORD.spent: m = round('winded'); break;
    case LORD.beaten: m = once('beaten'); break;
    default: m = goes('wade');
  }
  if (now.does === LORD.climbs || now.does === LORD.drops) {
    // over the edge in an arc, whatever the ground under him does
    const k = Math.min(1, t / (now.does === LORD.climbs ? LANDLORD.climbs : LANDLORD.drops)), up = now.does === LORD.climbs ? k : 1 - k, low = ground(LAKE.square.x, LAKE.square.y + 6).y, high = ground(LAKE.high[0][0] + 12, LAKE.high[0][3] - 3).y;
    lift = low + (high - low) * Math.min(1, up * 1.6) + HOP * 4 * k * (1 - k) - ground(x, y).y;
  }
  return { lift, lean: 0, away: [1, 0], flash: 0, move: m[0], t: m[1] };
}

/** The view while he is fought: further out, and leant towards him and what he sends. */
export class LakeLook {
  private k = 0;
  private readonly to = { x: 0, y: 0 };
  frame(w: World, cx: number, cy: number, dt: number): { x: number; y: number; pull: number } {
    const now = landlordNow(w), on = !!now && now.body >= 0 && now.does !== LORD.beaten && now.does !== LORD.quiet, e = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 1.6);
    this.k += ((on ? 1 : 0) - this.k) * e;
    if (!now || this.k < 1e-3) { this.k = 0; return { x: 0, y: 0, pull: 1 }; }
    const b = w.bodies, dx = b.x[now.body] - cx, dy = b.y[now.body] - cy, d = Math.hypot(dx, dy) || 1, far = Math.min(d, LEANS.most) * LEANS.share;
    if (on) { this.to.x += ((dx / d) * far - this.to.x) * e; this.to.y += ((dy / d) * far - this.to.y) * e; }
    return { x: this.to.x * this.k, y: this.to.y * this.k, pull: 1 + (PULLS - 1) * this.k };
  }
}
/** The share of the way to him that the view leans, of at most so many u; how far out it pulls. */
const LEANS = { share: 0.35, most: 26 }, PULLS = 1.3;
