/** The grey ice room's prompts (sim ice.ts): keys for Cold, and nothing else to read. */
import { EL, ICE_PHASE, IS, MAX_SEATS, N_EL, atStore, onIslet, type World } from '@wizard-sim/sim';
import type { BatteryPrompt } from './battery-text';

const TAKE: BatteryPrompt = { keys: [{ key: 'x' }] };
const HAUL: BatteryPrompt = { keys: [{ key: 'x', hold: true }] };
const PLACE: BatteryPrompt = { keys: [{ key: 'cold' }, 'then', { key: 'shift' }, 'plus', { key: 'lmb' }] };

export function icePrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!w.ice || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const st = w.ice.state, phase = st[IS.phase], has = w.party!.pools[EL.cold - 1] > 0, x = w.bodies.x[i];
  if (phase === ICE_PHASE.quay) return atStore(w, i) ? HAUL : undefined;
  if (phase === ICE_PHASE.store) return has ? PLACE : atStore(w, i) ? TAKE : undefined;
  if (phase !== ICE_PHASE.over) return undefined;
  if (st[IS.crossed]) return onIslet(w, i) ? TAKE : undefined;
  // by the gap, until the first of the ice is laid
  return x < 13 && x > -1 && w.seats.runes[i * N_EL + EL.cold - 1] >= 1 ? PLACE : undefined;
}
