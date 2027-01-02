/** A highwayman with his crossbow (sim tenants.ts): brings it up and holds still for as long as his aim takes, looses, and hauls the string back while he waits for his next. */
import { AI, ARCH, KIND, SIM_HZ, alive, windupOf, type World } from '@wizard-sim/sim';
import { liveMeta } from '../art/model-pose';
import { CROSSBOW } from '../scene-times';
import type { BodyFx } from './fx/infusion';

export const HIGHWAYMAN_MODEL = 'highwayman';
const { looses: LOOSES, kicks: KICK } = CROSSBOW;

export function highwaymanBodyFx(w: World, i: number, alpha: number): BodyFx | null {
  const b = w.bodies;
  if ((b.arch[i] !== ARCH.highwayman && b.arch[i] !== ARCH.crossbow) || b.kind[i] !== KIND.enemy || !alive(w, i) || b.frozen[i] || b.stun[i] > 0) return null;
  const t = (b.aiT[i] + alpha) / SIM_HZ, reload = liveMeta(HIGHWAYMAN_MODEL)?.clips.reload?.duration ?? 1.6;
  const fx = (move: string, at: number): BodyFx => ({ lift: 0, lean: 0, away: [1, 0], flash: 0, move, t: at, loop: false });
  if (b.ai[i] === AI.windup) return fx('shoot', Math.min(1, t / windupOf(w, i)) * LOOSES);
  if (b.ai[i] !== AI.cooldown) return null;
  const kick = KICK - LOOSES;
  return t < kick ? fx('shoot', LOOSES + t) : t < kick + reload ? fx('reload', t - kick) : null;
}
