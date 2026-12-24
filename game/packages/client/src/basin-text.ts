/** The dry basin's prompts (sim basin.ts): only what the place can't show, which key does it. */
import { BA, BASIN, BASIN_PHASE, MAX_SEATS, T, atBasinWell, basinPhase, basinSite, basinTicks, basinWellClear, type World } from '@wizard-sim/sim';
import { downPrompt, type BatteryPrompt } from './battery-text';
import { gained } from './gained';

const HANDS: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const WATER: BatteryPrompt = { head: 'You\'ve learned to call Water', keys: [{ key: 'water' }, 'then', { key: 'rmb', hold: true }] };

export function basinPrompt(w: World, i: number): BatteryPrompt | undefined {
  const p = basinPhase(w);
  if (p === BASIN_PHASE.dormant || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const [wx, wy] = basinSite(w.def)!.well, x = w.bodies.x[i] - wx, y = w.bodies.y[i] - wy;
  if (Math.hypot(x - BASIN.mid[0], y - BASIN.mid[1]) < 45) { const down = downPrompt(w, i); if (down) return down; }
  if (p === BASIN_PHASE.well) return atBasinWell(w, i) && basinWellClear(w) ? HANDS : undefined;
  return p < BASIN_PHASE.done ? gained(WATER, p > BASIN_PHASE.calm ? Infinity : basinTicks(w) / T(1), !!(w.basin!.state[BA.cast] & (1 << i))) : undefined;
}
