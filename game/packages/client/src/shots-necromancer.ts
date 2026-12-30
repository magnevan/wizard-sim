/**
 * The necromancer at the stones, played for a still (shots.ts `necromancer`) until he casts what is asked for, then `ticks` on: he mends a
 * hurt knight, or stands alone and casts Fire or Cold. The wizards stand to the south of him and are kept well.
 */
import { ARCH, EL, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, elementOf, lastStand, markerOf, step, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export type NecromancerMoment = 'mends' | 'fire' | 'cold';

export function stageNecromancer(w: World, view: View3D, to: NecromancerMoment, ticks: number): () => void {
  const b = w.bodies, m = markerOf(w.def, 'barrow')!, el = to === 'mends' ? EL.life : to === 'fire' ? EL.fire : EL.cold;
  const all = (): number[] => { const o: number[] = []; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.hp[i] > 0 && Math.hypot(b.x[i] - m.x, b.y[i] - m.y) < 40) o.push(i); return o; };
  const him = (): number => all().find((i) => b.arch[i] === ARCH.necromancer) ?? -1;
  let far = 40;
  const next = (): void => {
    const i = him(), [x, y] = i >= 0 && lastStand(w, i) ? [Math.max(m.x - 6, Math.min(m.x + 6, b.x[i])), Math.max(m.y + 1, Math.min(m.y + 7, b.y[i] + (to === 'cold' ? 5 : 7)))] : to === 'mends' ? [m.x + 7, m.y - 1] : [m.x + 1, m.y + 5]; // (to the side of the slab: it stops his beam)
    for (let s = 0; s < MAX_SEATS; s++) {
      if (b.kind[s] !== KIND.wizard) continue;
      if (far || i < 0 || !w.magic!.cast[i]) { b.x[s] = x + s * 2.4 - far; b.y[s] = y + (s >> 1); }
      b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; b.hp[s] = b.maxHp[s]; b.stun[s] = b.down[s] = 0; b.face[s] = 0.75;
    }
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w);
  };
  next(); next(); far = 0;
  const come = (): boolean => { const i = him(); return i >= 0 && elementOf(w, i) === el && w.magic!.cast[i] > 0 && (to === 'mends' || lastStand(w, i)); };
  for (let k = 0; k < 9000 && !come(); k++) {
    const dead = all().filter((i) => b.arch[i] !== ARCH.necromancer), knights = dead.filter((i) => b.arch[i] === ARCH.deadKnight);
    if (to === 'mends' && knights.length === dead.length) { if (knights.length) b.hp[knights[0]] = b.maxHp[knights[0]] * 0.4; } else for (const i of dead) b.hp[i] = 0;
    next();
  }
  for (let k = 0; k < ticks; k++) next();
  return next;
}
