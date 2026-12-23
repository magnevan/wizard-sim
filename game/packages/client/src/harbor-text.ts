/** Where the opening ends for now: at the foot of the harbor stair, once the main gate is open. */
import { MAIN_PHASE, mainPhase, markerOf, type World } from '@wizard-sim/sim';
import { THE_END, type BatteryPrompt } from './battery-text';

/** How near (u) the stair's foot it is told. */
const NEAR = 10;

export function harborPrompt(w: World, i: number): BatteryPrompt | undefined {
  const foot = i >= 0 && w.mainGate && mainPhase(w) === MAIN_PHASE.wide ? markerOf(w.def, 'quay-stair-foot') : undefined;
  return foot && Math.hypot(w.bodies.x[i] - foot.x, w.bodies.y[i] - foot.y) < NEAR ? THE_END : undefined;
}
