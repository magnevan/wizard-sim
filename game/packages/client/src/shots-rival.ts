/** An enemy wizard (shots.ts `rival`, with &at= the id of a fight that has one), as far into it as he needs to come to a play of the kind asked for, and `ticks` on. Nobody is hurt, and you throw Fire at him now and then. */
import { BTN, EL, MAX_SEATS, NO_INPUT, isRival, quantize, rivalPlay, step, wardsOn, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export const RIVAL_SHOTS = ['queues', 'casts', 'warded', 'turret', 'glass'] as const;
export type RivalShot = (typeof RIVAL_SHOTS)[number];

export function stageRival(w: World, view: View3D, what: RivalShot, ticks: number): () => void {
  const b = w.bodies, s = w.seats, r = Array.from({ length: MAX_SEATS }, (_, i) => i).filter((i) => isRival(w, i)).pop() ?? 1;
  let n = 0;
  const next = (): void => {
    const k = n++ % 150, at = { aimX: (b.x[r] - b.x[0]) * 32, aimY: (b.y[r] - b.y[0]) * 32 };
    view.beforeStep(w); step(w, [quantize({ ...NO_INPUT, ...at, press0: k === 20 ? EL.fire : 0, buttons: k > 25 && k < 90 ? BTN.force : 0 })]); view.afterStep(w);
    b.hp[0] = b.maxHp[0]; b.hp[r] = Math.max(b.hp[r], b.maxHp[r] * 0.6);
  };
  const is = (): string | undefined => rivalPlay(w, r)?.is;
  const come = (): boolean => what === 'queues' ? s.queueLen[r] >= 2 && is() === 'harm' : what === 'warded' ? wardsOn(w, r).length > 0 && s.phase[r] === 0 : what === 'casts' ? s.phase[r] === 3 && s.castLen[r] >= 2 && s.chanTicks[r] > 30 : s.phase[r] > 0 && is() === what;
  for (let k = 0; k < 3600 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
