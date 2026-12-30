/**
 * The Landlord as he moves (sim landlord.ts moves him and says what he is at): his clips by that, by the ground he covers where he wades or
 * runs, and where he is drawn as he climbs out of the lake and drops back into it.
 */
import { CLIMBS, LANDLORD, LORD, SIM_HZ, isLandlord, lakeX, lakeY, landlordNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';
import { liveMeta } from '../art/model-pose';

export const LANDLORD_MODEL = 'landlord';
/** u he covers in one round of each gait, at the size he is drawn (his file's metres × his height in u over that in metres). */
const STRIDE = { walk: 2.4 * 1.93, runs: 1.7 * 1.93 };
/** Rounds a second that his legs do at most: he crosses the lake between two rounds faster than anybody runs. */
const QUICKEST = 2.6;
/** The moves that go round and round. */
const LOOPS = new Set(['walk', 'runs', 'winded', 'sits', 'pounds']);
/** s his sweep takes: he is out of breath from then on (LANDLORD.winded counts from the blow). */
const SWEEPS = 0.35;

/** Where he was, and how far into a round of his steps he is, for his feet. The view's own: a rollback of a step or two doesn't show in it. */
const walked = { x: 0, y: 0, at: 0, round: 0 };

/** Where he is drawn as he climbs out or drops back in: up on the church's ground, with his bar over him. */
export function lordAt(w: World, i: number): [number, number] | undefined {
  const now = isLandlord(w, i) ? landlordNow(w)! : undefined;
  return now && (now.does === LORD.climbs || now.does === LORD.drops) ? [lakeX(w, CLIMBS[now.spot][0]), lakeY(w, CLIMBS[now.spot][1])] : undefined;
}

export function lordBodyFx(w: World, i: number, alpha: number, x: number, y: number): BodyFx | null {
  if (!isLandlord(w, i)) return null;
  const now = landlordNow(w)!, t = now.t + alpha / SIM_HZ, clips = liveMeta(LANDLORD_MODEL)?.clips ?? {}, long = (m: string): number => clips[m]?.duration ?? 1;
  const step = Math.hypot(x - walked.x, y - walked.y), at = w.clock[0] + alpha, passed = Math.max(0, at - walked.at) / SIM_HZ;
  walked.x = x; walked.y = y; walked.at = at;
  const once = (move: string, at = t): [string, number] => [move, Math.min(at, long(move) - 1e-3)], round = (move: string): [string, number] => [move, t % long(move)];
  const goes = (move: 'walk' | 'runs'): [string, number] => { if (step < 3) walked.round = (walked.round + Math.min(step / STRIDE[move], passed * QUICKEST)) % 1; return [move, walked.round * long(move)]; };
  let m: [string, number], off: [number, number] | undefined;
  switch (now.does) {
    case LORD.bell: m = once('bell'); break;
    case LORD.piles: m = once('push'); break;
    case LORD.wave: m = once('push', 9); break;
    case LORD.caught: m = t < LANDLORD.caught ? once('caught') : goes('walk'); break;
    case LORD.comes: m = goes(now.armed ? 'walk' : 'runs'); break;
    case LORD.grips: m = once(now.round === 0 ? 'tears' : 'slips', 9); break;
    case LORD.climbs: m = once('climb'); break;
    case LORD.draws: m = once('draw'); break;
    case LORD.winded: m = t < SWEEPS ? once('sweep') : ['winded', (t - SWEEPS) % long('winded')]; break;
    case LORD.drops: m = once('drop'); break;
    case LORD.sits: m = round('sits'); break;
    case LORD.runs: m = step > 1e-4 ? goes('runs') : round('pounds'); break;
    case LORD.charges: m = goes('runs'); break;
    case LORD.spent: m = round('winded'); break;
    case LORD.beaten: m = now.sat ? once('beaten', 9) : t < LANDLORD.staggers ? once('caught') : once('beaten', t - LANDLORD.staggers); break;
    default: m = goes('walk');
  }
  // (both moves have him over the edge by themselves, from the lake's floor to the ground above it: he is drawn where he stands up there)
  const up = lordAt(w, i); if (up) off = [up[0] - x, up[1] - y];
  return { lift: 0, lean: 0, away: [1, 0], flash: 0, move: m[0], t: m[1], loop: LOOPS.has(m[0]), ...(off && { off }) };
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
