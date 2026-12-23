/** The harbor's words on the screen (sim harbor.ts): the crystal's shutters' key, Cold's, and that the opening ends out on the causeway. */
import { HARBOR, ICE_PHASE, IS, MAX_SEATS, T, atShutters, byStore, harborFought, harborPhase, inBox, isHarbor, type World } from '@wizard-sim/sim';
import { THE_END, downPrompt, type BatteryPrompt } from './battery-text';

const HAUL: BatteryPrompt = { keys: [{ key: 'x', hold: true }] };
const COLD: BatteryPrompt = { head: 'You\'ve learned to call cold', keys: [{ key: 'cold' }, 'then', { key: 'rmb', hold: true }] };

/** s after Cold comes that its keys are shown: it has landed in everybody. */
const LANDED = 3.4;

export function harborPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!isHarbor(w) || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const p = harborPhase(w), st = w.ice!.state, [ox, oy] = byStore(w, [0, 0]);
  if (harborFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (p === ICE_PHASE.quay) return st[IS.woke] && atShutters(w, i) ? HAUL : undefined;
  if (p === ICE_PHASE.store || p === ICE_PHASE.crack) return !st[IS.cast] && (p === ICE_PHASE.crack || st[IS.since] >= T(HARBOR.cold + LANDED)) ? COLD : undefined;
  return p === ICE_PHASE.over && inBox(HARBOR.land[1], w.bodies.x[i] - ox, w.bodies.y[i] - oy) ? THE_END : undefined;
}
