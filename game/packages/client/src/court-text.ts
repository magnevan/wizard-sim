/** The court's words on the screen (sim court-ring.ts): Arcane's keys once it has come, and again if a portal is left with nobody at it, or nobody has tried it on one for a while; the way back afterwards is shown by its lamps (homecoming.ts). What moves the ring is left to be found. */
import { MAX_SEATS, RING_PHASE, RS, T, courtFought, riftIdle, riftWaits, ringPhase, type World } from '@wizard-sim/sim';
import { downPrompt, type BatteryPrompt } from './battery-text';
import { gained } from './gained';

const ARCANE: BatteryPrompt = { head: 'You\'ve learned to call Arcane', keys: [{ key: 'arcane' }, 'then', { key: 'rmb', hold: true }] };
/** s a portal hangs open with nobody of theirs left before they are shown again. */
const WAITS = 8;
/** s without a touch of Arcane on a portal, its casters dead or not. */
const IDLE = 20;

export function courtPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.ring || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  if (courtFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (ringPhase(w) !== RING_PHASE.mended) return undefined;
  const st = w.ring.state;
  if (st[RS.over]) return undefined;
  return gained(ARCANE, st[RS.t] / T(1), !!st[RS.cast]) ?? (riftWaits(w) > WAITS || riftIdle(w) > IDLE ? ARCANE : undefined);
}
