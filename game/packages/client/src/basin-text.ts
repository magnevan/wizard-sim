/** The dry basin's prompts (sim basin.ts): only what the place can't show, which key does it. */
import { BA, BASIN, BASIN_PHASE, MAX_SEATS, T, atBasinWell, basinPhase, basinSite, basinTicks, basinWellClear, type World } from '@wizard-sim/sim';
import { THE_END, downPrompt, type BatteryPrompt } from './battery-text';

const HANDS: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const WATER: BatteryPrompt = { head: 'You\'ve learned to call water', keys: [{ key: 'water' }, 'then', { key: 'rmb', hold: true }] };

/** s after the well is steady that Water's keys are shown: it has landed in everybody. */
const LANDED = 3.4;
/** Where the end is told, counted from the well: down the road to the guards' yard and all round the basin. */
const ENDS = { west: -110, east: 20, north: -25, south: 85 };

export function basinPrompt(w: World, i: number): BatteryPrompt | undefined {
  const p = basinPhase(w);
  if (p === BASIN_PHASE.dormant || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const [wx, wy] = basinSite(w.def)!.well, x = w.bodies.x[i] - wx, y = w.bodies.y[i] - wy;
  if (Math.hypot(x - BASIN.mid[0], y - BASIN.mid[1]) < 45) { const down = downPrompt(w, i); if (down) return down; }
  if (p === BASIN_PHASE.well) return atBasinWell(w, i) && basinWellClear(w) ? HANDS : undefined;
  if (p < BASIN_PHASE.done && (p > BASIN_PHASE.calm || basinTicks(w) >= T(LANDED)) && !(w.basin!.state[BA.cast] & (1 << i))) return WATER;
  return p === BASIN_PHASE.done && x > ENDS.west && x < ENDS.east && y > ENDS.north && y < ENDS.south ? THE_END : undefined;
}
