import { DEVICE, KEYED_EL, N_EL, STRUCT, poolCost, MAX_DEVICES, MAX_SEATS, RHYTHM, T, compile, queueFromCounts, type SimEvent, type World } from '@wizard-sim/sim';

/** Height of the floating diamond above the floor, shared by every nozzle. */
export function socketHeight(x: number, y: number, t: number): number {
  // Position offsets the rhythm of neighbouring devices and is also available on zap events.
  const phase = 3.25 * t + x * 1.7 + y * 2.3;
  return 1.76 + 0.17 * Math.sin(phase) + 0.035 * Math.sin(2 * phase - 0.7);
}
export const FIRST_TURRET = 2 * MAX_SEATS;

/** As structures.ts deviceSpell: the device owns the payload, even if its
 * caster is currently channelling something else. */
export const turretSpell = (w: World, k: number) => compile(queueFromCounts(w.devices.els, k), 'force');

/** Read-only counterpart of structures.payShot, including compound rune costs. */
export function turretDry(w: World, k: number): boolean {
  const v = w.devices, base = v.owner[k] * N_EL;
  for (let id = 1; id <= KEYED_EL; id++) {
    if (w.seats.runes[base + id - 1] < poolCost(v.els, k, id) * STRUCT.turretShotCost) return true;
  }
  return false;
}

export function* turretChannels(w: World) {
  const v = w.devices;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (v.type[k] !== DEVICE.turret || !v.chan[k]) continue;
    const age = (T(RHYTHM.naturalChannel) - v.chan[k]) / 60;
    if (age <= 0) continue; // no channelTick yet
    yield { slot: FIRST_TURRET + k, owner: v.owner[k], spec: turretSpell(w, k), age,
      x: v.x[k], y: v.y[k], ex: v.x2[k], ey: v.y2[k] };
  }
}

/** structures.ts emits a short firing cue for every shot. A real arc has
 * a separate zap starting at the device, with the target as its endpoint. */
export function turretZap(w: World, e: SimEvent) {
  const v = w.devices;
  for (let k = 0; k < MAX_DEVICES; k++) {
    if (v.type[k] !== DEVICE.turret || v.owner[k] !== e.who || v.x[k] !== e.x) continue;
    if (e.y === v.y[k] - .5 && e.x2 === e.x && e.y2 === v.y[k]) return 'cue';
    if (v.chan[k] && e.y === v.y[k]) {
      const spec = turretSpell(w, k);
      if (spec.shape === 'arc') return spec;
    }
  }
}
