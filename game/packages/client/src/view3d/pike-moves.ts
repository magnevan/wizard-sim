/** The lake's pike as it is drawn (sim pike.ts moves it): deep beside the road as it swims, just under the surface before a leap, in an arc across the road, and thrashing on it. */
import { PIKE, PIKE_DOES, SIM_HZ, isPike, pikeNow, type World } from '@wizard-sim/sim';
import { liveMeta } from '../art/model-pose';
import type { BodyFx } from './fx/infusion';

export const PIKE_MODEL = 'pike';
/** u over the lake's floor that it swims, that it waits before a leap, and the top of its leap over that. */
const DEEP = 1.7, WAITS = 2.6, OVER = 1.5;
const long = (m: string): number => liveMeta(PIKE_MODEL)?.clips[m]?.duration ?? 1;

export function pikeBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  if (!isPike(w, i)) return null;
  const now = pikeNow(w);
  if (!now || now.body !== i) return null;
  const t = now.t + alpha / SIM_HZ, fx = (lift: number, move: string, at: number, loop: boolean): BodyFx => ({ lift, lean: 0, away: [1, 0], flash: 0, move, t: at, loop });
  switch (now.does) {
    case PIKE_DOES.coils: { const k = Math.min(1, t / PIKE.coils); return fx(DEEP + (WAITS - DEEP) * k * k, 'swim', (t * (1 + 2 * k)) % long('swim'), true); }
    case PIKE_DOES.leaps: { const k = Math.min(1, t / PIKE.leaps); return fx(WAITS + 4 * OVER * k * (1 - k), 'leap', k * long('leap') * 0.999, false); }
    case PIKE_DOES.thrashes: return fx(Math.max(0, 0.35 * (1 - t * 3)), 'slap', t % long('slap'), true);
    case PIKE_DOES.crawls: return fx(0, 'slap', (t * 1.4) % long('slap'), true);
    default: return fx(t < 0.7 && now.t < 0.7 ? WAITS + (DEEP - WAITS) * (t / 0.7) : DEEP, 'swim', (w.clock[0] + alpha) / SIM_HZ % long('swim'), true);
  }
}
