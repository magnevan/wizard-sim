/**
 * The white stag at the old stones, played for a still (shots.ts `stag`, sim stag.ts) until `to` has come about, then `ticks` on: seat 0 has
 * the antlers, stands where the stag's run ends in a stone and is gone from there as it comes, and the others stand about in the middle.
 */
import { ARCH, BTN, DEER_DOES, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, STAG_PHASE, THING, deerNow, glowsNow, isStag, stagPhase, stagRound, step, stonesNow, thingOf, type World } from '@wizard-sim/sim';
import type { View3D } from './view3d/view3d';

export type StagMoment = 'waits' | 'runs' | 'paws' | 'charges' | 'lies' | 'wolves' | 'dark' | 'broken' | 'kneels' | 'home';
/** The stones it is led to, one after the other. */
const LED = [8, 3, 9, 2, 7];

export function stageStag(w: World, view: View3D, to: StagMoment, ticks: number): () => void {
  const b = w.bodies;
  let n = 0, uses = 0;
  const put = (s: number, x: number, y: number): void => { b.x[s] = x; b.y[s] = y; };
  const next = (use = false): void => {
    const g = deerNow(w, 0), stones = stonesNow(w), phase = stagPhase(w);
    while (stones[LED[n % LED.length]].broken && n < 20) n++;
    const m = stones[LED[n % LED.length]], at = Math.hypot(m.x, m.y);
    if (to !== 'waits' && (use || thingOf(w, THING.antlers)!.by < 0) && phase < STAG_PHASE.over) { const h = thingOf(w, THING.antlers)!; if (h.by < 0) put(0, h.x, h.y); else put(0, g.x + 3.6, g.y + 0.4); uses++; }
    else if (phase === STAG_PHASE.fight || phase === STAG_PHASE.quiet) {
      const far = Math.hypot(m.x - g.x, m.y - g.y) || 1, ux = (m.x - g.x) / far, uy = (m.y - g.y) / far;
      if (to === 'waits') { /* (at the way in) */ }
      else if (g.does === DEER_DOES.paws) put(0, m.x - ux * 2.6, m.y - uy * 2.6);
      else if (g.does === DEER_DOES.charges) put(0, m.x - ux * 2.6 - uy * 3.4, m.y - uy * 2.6 + ux * 3.4);
      else if (g.does === DEER_DOES.lies) put(0, g.x * 0.72, g.y * 0.72);
      else put(0, m.x * (1 - 2.6 / at), m.y * (1 - 2.6 / at));
    }
    b.vx[0] = b.vy[0] = b.kx[0] = b.ky[0] = 0;
    const was = g.does;
    view.beforeStep(w); step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s === 0 && uses % 2 ? { ...NO_INPUT, buttons: BTN.use } : NO_INPUT))); view.afterStep(w);
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s];
    if (was === DEER_DOES.lies && deerNow(w, 0).does !== DEER_DOES.lies) n++;
  };
  const fells = (): void => { for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && isStag(w, i) && deerNow(w, 0).t > 60) b.hp[i] = 1; };
  const wolves = (): number => { let k = 0; for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (b.kind[i] === KIND.enemy && b.arch[i] === ARCH.wolf) k++; return k; };
  const come = (): boolean => {
    const g = deerNow(w, 0), r = stagRound(w);
    switch (to) {
      case 'waits': return true;
      case 'runs': return stagPhase(w) === STAG_PHASE.fight;
      case 'paws': return g.does === DEER_DOES.paws;
      case 'charges': return g.does === DEER_DOES.charges;
      case 'lies': return g.does === DEER_DOES.lies;
      case 'dark': return r === 1 && glowsNow(w).some((l) => !l.lit);
      case 'wolves': return r === 1 && wolves() > 1;
      case 'broken': return stonesNow(w).filter((s) => s.broken).length > 1;
      case 'kneels': return stagPhase(w) === STAG_PHASE.kneels;
      case 'home': return stagPhase(w) === STAG_PHASE.over;
    }
  };
  for (let k = 0; k < 9000 && !come(); k++) {
    if (to !== 'lies' && !(to === 'broken' && stagRound(w) === 2)) fells();
    next(stagPhase(w) === STAG_PHASE.kneels);
  }
  for (let k = 0; k < ticks; k++) next();
  return () => next();
}
