/**
 * Enemies about to strike, for a still or a film (shots.ts `warn-<what>`): each comes at seat 0, who stands still and is never hurt. What warns of a
 * blow is drawn in view3d/fx/warnings.ts and twists.ts. A keg goes off and arrows come down only in a fight with that rule: &at=powder-runners, &at=volleys.
 */
import { ARCH, KIND, MAX_SEATS, NO_INPUT, devSpawnEnemy, newTwist, step, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export const WARN_KINDS = ['keg', 'brute', 'pot', 'knight', 'cart', 'horn', 'grab', 'fork', 'volley'] as const;
export type WarnKind = (typeof WARN_KINDS)[number];
/** Who comes, and from where: u from seat 0. */
const WHO: Record<WarnKind, readonly (readonly [arch: number, x: number, y: number])[]> = {
  keg: [[ARCH.swarmer, 9, -2.5], [ARCH.swarmer, -10.5, -3.5]], brute: [[ARCH.brute, 3.4, -2.2]], pot: [[ARCH.firepot, 6.5, -2.5], [ARCH.firepot, -5.5, -4]], knight: [[ARCH.deadKnight, -7, -1.5]],
  fork: [[ARCH.oathSpear, 5.5, -2]], cart: [[ARCH.boltcart, 8, -3]], horn: [[ARCH.hornblower, 5, -3.5]], grab: [[ARCH.grabber, 5, -2]], volley: [[ARCH.caster, 9, -6], [ARCH.caster, 11, -5], [ARCH.caster, 7, -7]],
};

export function stageWarn(w: World, view: View3D, what: WarnKind, ticks: number): () => void {
  const b = w.bodies, home = [b.x[0], b.y[0]];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = 0;
  w.enc.state[2] = 1; // (the fight is on)
  const foes = WHO[what].map(([arch, x, y]) => devSpawnEnemy(w, arch, home[0] + x, home[1] + y));
  const q = what === 'keg' ? (w.twist ??= newTwist()) : null;
  if (q && what === 'keg') for (const i of foes) q.has[i] = 1;
  if (what === 'knight') b.aiT[foes[0]] = 600; // (rested: he charges at once)
  const next = (): void => {
    b.hp[0] = b.maxHp[0]; b.x[0] = home[0]; b.y[0] = home[1];
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w);
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && !foes.includes(i)) b.kind[i] = 0; // (nobody of the fight's own)
  };
  for (let k = 0; k < ticks; k++) next();
  return next;
}
