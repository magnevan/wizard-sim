/** The burning yard's words on the screen (sim yard-fire.ts): only that the opening ends, once the old soldier stands at the main gate and points on. */
import { T, YF, fireBram, type World } from '@wizard-sim/sim';
import { THE_END, type BatteryPrompt } from './battery-text';

/** s he has pointed before it says so, and how near him (u) it is told. */
const POINTED = 2, NEAR = 26;

export function yardFirePrompt(w: World, i: number): BatteryPrompt | undefined {
  const b = w.bodies, him = fireBram(w);
  return i >= 0 && him >= 0 && w.yardFire!.state[YF.stood] > T(POINTED) && Math.hypot(b.x[i] - b.x[him], b.y[i] - b.y[him]) < NEAR ? THE_END : undefined;
}
