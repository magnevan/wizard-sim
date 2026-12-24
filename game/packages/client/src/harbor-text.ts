/** The harbor's words on the screen (sim harbor.ts, lighthouse.ts): the crystal's shutters' key, Cold's, the dark well's, Lightning's, and that the opening ends on the cliff road for now. */
import { BAY, FLOE_PHASE, ICE_PHASE, IS, LAMP_PHASE, LS, MAX_SEATS, T, atLamp, atShutters, byStore, floePhase, harborFought, harborPhase, inBox, isHarbor, lampPhase, type World } from '@wizard-sim/sim';
import { THE_END, downPrompt, type BatteryPrompt } from './battery-text';

const HAUL: BatteryPrompt = { keys: [{ key: 'x', hold: true }] };
const COLD: BatteryPrompt = { head: 'You\'ve learned to call cold', keys: [{ key: 'cold' }, 'then', { key: 'rmb', hold: true }] };

const MEND: BatteryPrompt = { keys: [{ key: 'x' }] };
const LIGHTNING: BatteryPrompt = { head: 'You\'ve learned to call lightning', keys: [{ key: 'lightning' }, 'then', { key: 'rmb', hold: true }] };

/** s after Cold or Lightning comes that its keys are shown: it has landed in everybody. */
const LANDED = 3.4;

export function harborPrompt(w: World, i: number): BatteryPrompt | undefined {
  if (!isHarbor(w) || i < 0 || i >= MAX_SEATS || !w.seats.active[i]) return undefined;
  const p = harborPhase(w), st = w.ice!.state, [ox, oy] = byStore(w, [0, 0]);
  if (harborFought(w)) { const down = downPrompt(w, i); if (down) return down; }
  if (p === ICE_PHASE.quay) return st[IS.woke] && atShutters(w, i) ? HAUL : undefined;
  // (the well can be doused and mended as soon as the store is calm, also while friends still fight)
  const lamp = p >= ICE_PHASE.store ? lampPhase(w) : LAMP_PHASE.wild, came = lamp === LAMP_PHASE.mended && w.lamp!.state[LS.t] >= T(LANDED);
  if (lamp === LAMP_PHASE.dark && atLamp(w, i)) return MEND;
  if (came && !w.lamp!.state[LS.cast]) return LIGHTNING;
  if (p === ICE_PHASE.store || p === ICE_PHASE.crack) return !st[IS.cast] && (p === ICE_PHASE.crack || st[IS.since] >= T(BAY.cold + LANDED)) ? COLD : undefined;
  return floePhase(w) === FLOE_PHASE.won && inBox(BAY.on, w.bodies.x[i] - ox, w.bodies.y[i] - oy) ? THE_END : undefined;
}
