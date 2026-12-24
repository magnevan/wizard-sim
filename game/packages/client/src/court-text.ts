/** The court's words on the screen (sim court-ring.ts): Arcane's keys once it has come, and again if a portal is left with nobody at it; the way back afterwards is shown by its lamps (homecoming.ts). What moves the ring is left to be found. */
import { MAX_SEATS, RING_PHASE, RS, T, courtFought, riftWaits, ringPhase, type World } from '@wizard-sim/sim';
import { downPrompt, type BatteryPrompt } from './battery-text';

const ARCANE: BatteryPrompt = { head: 'You\'ve learned to call arcane', keys: [{ key: 'arcane' }, 'then', { key: 'rmb', hold: true }] };
/** s after Arcane comes that its keys are shown: it has landed in everybody; and s a portal hangs open with nobody of theirs left before they are shown again. */
const LANDED = 3.4, WAITS = 8;

export function courtPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.ring || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  if (courtFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (ringPhase(w) !== RING_PHASE.mended) return undefined;
  const st = w.ring.state;
  if (st[RS.over]) return undefined;
  if (!st[RS.cast]) return st[RS.t] >= T(LANDED) ? ARCANE : undefined;
  if (riftWaits(w) > WAITS) return ARCANE;
  return undefined;
}
