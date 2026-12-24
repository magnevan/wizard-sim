/** The quarry's words on the screen (sim quarry.ts): the well's key, Earth's, and that the opening ends at the cut up to the bend. */
import { MAX_SEATS, QS, T, atEarthWell, beating, hammerStopped, markerOf, quarryFought, type World } from '@wizard-sim/sim';
import { THE_END, downPrompt, type BatteryPrompt } from './battery-text';

const MEND: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const EARTH: BatteryPrompt = { head: 'You\'ve learned to call earth', keys: [{ key: 'earth' }, 'then', { key: 'rmb', hold: true }] };

/** s after the hammer stops that Earth's keys are shown: it has landed in everybody. And u from the cut's marker where the opening ends. */
const LANDED = 4.7, CUT = 9;

export function quarryPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.quarry || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const st = w.quarry.state, b = w.bodies;
  if (quarryFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (beating(w)) return st[QS.blows] && !b.downed[i] && atEarthWell(w, i) ? MEND : undefined;
  if (!hammerStopped(w) || st[QS.mend] < T(LANDED)) return undefined;
  const well = markerOf(w.def, 'earth-well')!, cut = markerOf(w.def, 'quarry-cut')!;
  if (!st[QS.cast]) return Math.hypot(b.x[i] - well.x, b.y[i] - well.y) < 45 ? EARTH : undefined;
  return Math.hypot(b.x[i] - cut.x, b.y[i] - cut.y) < CUT ? THE_END : undefined;
}
