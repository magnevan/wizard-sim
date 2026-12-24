/** The quarry's words on the screen (sim quarry.ts): the well's key and Earth's. */
import { MAX_SEATS, QS, QUARRY, T, atEarthWell, beating, hammerStopped, markerOf, quarryFought, type World } from '@wizard-sim/sim';
import { downPrompt, type BatteryPrompt } from './battery-text';
import { NAMED, gained } from './gained';

const MEND: BatteryPrompt = { head: 'Steady the well', keys: [{ key: 'x', hold: true }] };
const EARTH: BatteryPrompt = { head: 'You\'ve learned to call earth', keys: [{ key: 'earth' }, 'then', { key: 'rmb', hold: true }] };

export function quarryPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.quarry || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const st = w.quarry.state, b = w.bodies;
  if (quarryFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (beating(w)) return st[QS.blows] && !b.downed[i] && atEarthWell(w, i) ? MEND : undefined;
  if (!hammerStopped(w)) return undefined;
  const well = markerOf(w.def, 'earth-well')!, s = (st[QS.mend] - T(QUARRY.earth)) / T(1);
  // (its name to everybody, wherever they are, its keys to whoever is near)
  return s < NAMED || Math.hypot(b.x[i] - well.x, b.y[i] - well.y) < 45 ? gained(EARTH, s, !!st[QS.cast]) : undefined;
}
