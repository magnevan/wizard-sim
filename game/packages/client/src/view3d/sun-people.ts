/** The high priest and his people as "The spare sun" has them move (sim sun.ts). A clip a model hasn't got is left out, and it stands as it would. */
import { ARCH, HOLDS, SUN_PHASE, hoodless, isSunPriest, moment, sunNow, type World } from '@wizard-sim/sim';
import type { BodyFx } from './fx/infusion';

export const SUN_MODELS = { priest: 'cult-priest', size: 1.3 } as const;
/** Who is under the hoods: ordinary people. */
const UNDER = ['farmhand', 'miller', 'smith', 'innkeeper'] as const;
/** The model of a cultist who has thrown off his hood. */
export const underHood = (w: World, i: number): string | null => (hoodless(w, i) ? UNDER[i % UNDER.length] : null);
/** u: the platform's height. */
export const DAIS = 0.4;
const still = { lift: 0, lean: 0, away: [1, 0] as [number, number], flash: 0 };

export function sunBodyFx(w: World, i: number, more: number): BodyFx | null {
  if (!w.sun || w.bodies.arch[i] !== ARCH.sunpriest || !isSunPriest(w, i) || moment(w)?.by === i) return null;
  const q = sunNow(w)!, lift = q.phase === SUN_PHASE.waits || q.phase === SUN_PHASE.light ? DAIS : 0;
  // arms out in the light; bent over his empty hands when it is taken from him
  if (q.holds === HOLDS.blind) return { ...still, lift, stoop: 0.5 + 0.06 * Math.sin((w.clock[0] + more) / 9), reach: [0.9, 0.9, 0.2, 0.3] };
  if (q.lit || q.holds === HOLDS.warns) return { ...still, lift, stoop: -0.12, reach: [1, 1, -0.55, 0.9] };
  return lift ? { ...still, lift } : null;
}
