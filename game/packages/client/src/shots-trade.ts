/** One enemy who casts by his trade (shots.ts `trade`, sim trades.ts), with some of his own about him, played until it comes to it and `ticks` on. Nobody is hurt, and the wizard walks to the left from Fire's. */
import { ARCH, CASTERS, EL, KIND, MAX_SEATS, NO_INPUT, castTime, cloudOf, devSpawnEnemy, giveElement, paneOf, step, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export const TRADES = ['fire', 'cold', 'life', 'shield', 'bones'] as const;
export type TradeShot = `${(typeof TRADES)[number]}` | `${(typeof TRADES)[number]}-priest`;

let ours = false;
/** The knob as it was, for any other shot after one of these in the same page. */
export function endTrades(): void { if (ours) CASTERS.trades = 0; ours = false; }

export function stageTrade(w: World, view: View3D, what: TradeShot, ticks: number): () => void {
  const b = w.bodies, x = b.x[0], y = b.y[0], [job, priest] = what.split('-'), walks = job === 'fire';
  ours = CASTERS.trades === 0 || ours; CASTERS.trades = 1;
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = 0;
  w.enc.state[2] = 1; // (the fight is on)
  const put = (arch: number, dx: number, dy: number): number => devSpawnEnemy(w, arch, x + dx, y + dy);
  const c = put(job === 'bones' ? ARCH.necromancer : priest ? ARCH.cultPriest : ARCH.shaman, -1, job === 'shield' ? -10 : -8);
  if (job !== 'bones') giveElement(w, c, { fire: EL.fire, cold: EL.cold, life: EL.life, shield: EL.shield }[job]!, 0.2);
  const friends = job === 'life' ? [put(priest ? ARCH.cultBruiser : ARCH.brute, -7, -7)] : job === 'shield' ? [-4, 0, 4].map((dx) => put(ARCH.caster, dx, -9)) : job === 'bones' ? [put(ARCH.skeleton, -2, -5), put(ARCH.skeleton, 5, -4)] : [];
  let n = 0;
  const next = (): void => {
    for (const i of friends) if (b.hp[i] > 0) { b.stun[i] = 2; if (job === 'life') b.hp[i] = Math.min(b.hp[i], b.maxHp[i] * 0.5); }
    if (job === 'bones' && n === 5) for (const i of friends) b.hp[i] = 0;
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s === 0 && walks ? { ...NO_INPUT, moveX: -127 } : NO_INPUT))); view.afterStep(w); n++;
    b.hp[0] = b.maxHp[0]; if (!walks) { b.x[0] = x; b.y[0] = y; }
  };
  const come = (): boolean => (job === 'cold' ? !!cloudOf(w, c) : job === 'shield' ? paneOf(w, c) >= 0 : job === 'bones' ? w.trades!.of[c] > 0 : (castTime(w, c) ?? 0) > 0);
  for (let k = 0; k < 900 && !come(); k++) next();
  for (let k = 0; k < ticks; k++) next();
  return next;
}
