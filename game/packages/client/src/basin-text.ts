/** The dry basin's prompts (sim basin.ts): only what the place can't show, which key does it. */
import { BA, BASIN, BASIN_PHASE, MAX_SEATS, T, USED, atBasinWell, basinPhase, basinSite, basinTicks, basinWellClear, queueOf, selfWorks, type World } from '@wizard-sim/sim';
import { downPrompt, type BatteryPrompt } from './battery-text';
import { gained } from './gained';

const HANDS: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const WATER: BatteryPrompt = { head: 'You\'ve learned to call Water', keys: [{ key: 'water' }, 'then', { key: 'rmb', hold: true }] };

/** The keeper's stone shows which two runes; once they are loaded, all that's missing is the key. why: design/2026-12-25-a-cast-that-does-nothing-answers */
const WARD: BatteryPrompt = { head: 'Ward yourself', keys: [{ key: 'space' }] };
/** u from the keeper within which it shows. */
const KEEPER_NEAR = 16;

/** Has wizard i loaded what her stone says, Shield and Fire and nothing else, near her, with no ward cast yet, and could cast it now? */
function wardAsked(w: World, i: number, dx: number, dy: number): boolean {
  if (w.seats.used[i] & USED.ward || Math.hypot(dx - BASIN.keeper[0], dy - BASIN.keeper[1]) > KEEPER_NEAR) return false;
  const q = queueOf(w, i);
  return q.includes('shield') && q.includes('fire') && q.every((e) => e === 'shield' || e === 'fire') && selfWorks(w, i);
}

export function basinPrompt(w: World, i: number): BatteryPrompt | undefined {
  const p = basinPhase(w);
  if (p === BASIN_PHASE.dormant || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const [wx, wy] = basinSite(w.def)!.well, x = w.bodies.x[i] - wx, y = w.bodies.y[i] - wy;
  if (Math.hypot(x - BASIN.mid[0], y - BASIN.mid[1]) < 45) { const down = downPrompt(w, i); if (down) return down; }
  if (p === BASIN_PHASE.well && wardAsked(w, i, x, y)) return WARD;
  if (p === BASIN_PHASE.well) return atBasinWell(w, i) && basinWellClear(w) ? HANDS : undefined;
  return p < BASIN_PHASE.done ? gained(WATER, p > BASIN_PHASE.calm ? Infinity : basinTicks(w) / T(1), !!(w.basin!.state[BA.cast] & (1 << i))) : undefined;
}
