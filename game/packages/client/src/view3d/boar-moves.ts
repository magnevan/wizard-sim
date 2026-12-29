/**
 * Which of its clips a hedge boar (sim boars.ts) plays: it stands and looks about, paws the ground for as long as its line shows and
 * goes from that straight into its run, and once it has crashed it throws its hindquarters up and reels until it has its wits back.
 */
import { AI, ARCH, EL, HIT_KIND, KIND, charging, windupOf, type World } from '@wizard-sim/sim';
import { liveMeta } from '../art/model-pose';
import type { RigState } from '../art/rig-state';

/** The model, and its size against a goblin's: it was made in metres. */
export const BOAR = { model: 'boar', size: 1.57, great: 2.55 } as const;
/** Clip s at which its hoof tears at the ground as it paws. */
export const PAWS = [0.25, 0.6] as const;
export const isBoar = (arch: number): boolean => arch === ARCH.boar || arch === ARCH.greatBoar;

const last = (move: string): number => liveMeta(BOAR.model)?.clips[move]?.duration ?? 1;
/** Where in its pawing boar i is, clip s: the clip lasts as long as the warning does. */
export const pawAt = (w: World, i: number, alpha: number): number => ((w.bodies.aiT[i] + alpha) / 60 / windupOf(w, i)) * last('paw');
/** S since boar i ran into something that stopped it; Infinity when it isn't reeling from that. */
export function crashedFor(w: World, i: number, alpha: number): number {
  const b = w.bodies;
  return b.kind[i] === KIND.enemy && b.stun[i] > 0 && b.lastEl[i] === EL.earth && b.lastKind[i] === HIT_KIND.melee ? (w.clock[0] + alpha - b.lastHit[i]) / 60 : Infinity;
}
/** Its move now, `t` s on the sim's clock; null as it walks or runs, which its legs do by the ground they cover. */
export function boarMove(w: World, i: number, t: number, s: RigState): RigState['own'] {
  const b = w.bodies, alpha = (t - w.clock[0] / 60) * 60;
  if (b.stun[i] > 0) { const at = crashedFor(w, i, alpha), over = last('crash'); return at < over ? { move: 'crash', t: at, loop: false } : { move: 'stagger', t: (at < 60 ? at - over : t + i * 0.7) % last('stagger'), loop: true }; }
  if (b.ai[i] === AI.dash) return null;
  if (b.ai[i] === AI.windup && charging(w, i)) return { move: 'paw', t: pawAt(w, i, alpha), loop: false };
  if (s.hurtT === s.hurtT && s.hurtT < last('flinch')) return { move: 'flinch', t: s.hurtT, loop: false };
  // up close it tosses its head: the end of the flinch's throw, back to front
  if (b.ai[i] === AI.windup) return { move: 'flinch', t: Math.min(1, (b.aiT[i] + alpha) / 60 / windupOf(w, i)) * 0.12, loop: false };
  if (b.ai[i] === AI.cooldown && b.aiT[i] < 18) return { move: 'crash', t: 0.05 + b.aiT[i] / 60, loop: false };
  return s.spd > 0 ? null : { move: 'stand', t: (t + i * 1.3) % last('stand'), loop: true };
}
