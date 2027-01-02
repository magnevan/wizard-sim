/** The flooded cistern (sim cistern.ts) at one of its moments: the dead coming up out of the water beside an arm of ice, or the gate open for whoever comes next. Nobody does anything, and nobody is hurt. */
import { EL, KIND, MAX_SEATS, NO_INPUT, PLACES, T, challengeNow, step, touchWater, cellAt, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export const CISTERN_SHOTS = ['rise', 'gate'] as const;
export type CisternShot = (typeof CISTERN_SHOTS)[number];

export function stageCistern(w: World, view: View3D, what: CisternShot, ticks: number): () => void {
  const b = w.bodies, [px, py] = PLACES[challengeNow(w)!.fight.place], from = what === 'rise' ? [[-7, 2], [3.6, 2.4]] : [[-9.5, 7.2], [-7.5, 6.2]];
  w.enc.state[2] = 1; // (the fight is on)
  const next = (): void => {
    for (let s = 0; s < 2; s++) { b.hp[s] = b.maxHp[s]; b.down[s] = 0; b.x[s] = px + from[s][0]; b.y[s] = py + from[s][1]; b.vx[s] = b.vy[s] = b.kx[s] = b.ky[s] = 0; }
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); view.afterStep(w);
  };
  if (what === 'gate') for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.hp[i] = 0;
  const long = what === 'rise' ? T(8.3) : 0;
  for (let k = 0; k < long + ticks; k++) {
    if (what === 'rise' && k === long - T(1)) for (let x = 0.5; x < 7.5; x += 0.25) for (let y = 1; y < 4.6; y += 0.25) {
      const c = cellAt(w, px + x, py + y);
      if (w.terrain.water[c] && Math.hypot((x - 4) / 3, (y - 1.4) / 2.6) < 1) touchWater(w, c, EL.cold, 3);
    }
    next();
  }
  return next;
}
