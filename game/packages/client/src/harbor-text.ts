/** The harbor's words on the screen (sim harbor.ts, lighthouse.ts): the crystal's doors' key, Cold's, the dark well's and Lightning's. */
import { ICE_PHASE, IS, LAMP_PHASE, LS, MAX_SEATS, T, atLamp, atDoors, harborFought, harborPhase, inQuarry, isHarbor, lampPhase, type World } from '@wizard-sim/sim';
import { downPrompt, type BatteryPrompt } from './battery-text';
import { NAMED, gained } from './gained';

const HAUL: BatteryPrompt = { head: 'Shut the doors', keys: [{ key: 'x', hold: true }] };
const COLD: BatteryPrompt = { head: 'You\'ve learned to call Cold', keys: [{ key: 'cold' }, 'then', { key: 'rmb', hold: true }] };

const MEND: BatteryPrompt = { head: 'Mend the well', keys: [{ key: 'x', hold: true }] };
const LIGHTNING: BatteryPrompt = { head: 'You\'ve learned to call Lightning', keys: [{ key: 'lightning' }, 'then', { key: 'rmb', hold: true }] };

export function harborPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!isHarbor(w) || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const p = harborPhase(w), st = w.ice!.state;
  if (harborFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (p === ICE_PHASE.quay) return st[IS.woke] && atDoors(w, i) ? HAUL : undefined;
  // (the well can be doused and mended as soon as the store is calm, also while friends still fight)
  const lamp = p >= ICE_PHASE.store ? lampPhase(w) : LAMP_PHASE.wild, bolt = lamp === LAMP_PHASE.mended ? w.lamp!.state[LS.t] / T(1) : -1, cold = st[IS.cold] ? st[IS.cold] / T(1) : -1;
  if (lamp === LAMP_PHASE.dark && atLamp(w, i)) return MEND;
  if (bolt < NAMED || !inQuarry(w, i)) { const l = gained(LIGHTNING, bolt, !!w.lamp!.state[LS.cast]); if (l) return l; }
  return cold < NAMED || p === ICE_PHASE.store || p === ICE_PHASE.crack ? gained(COLD, cold, !!st[IS.cast]) : undefined;
}
