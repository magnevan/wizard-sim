/** What the sound of the battery's crystal follows: how far it is failing, and how long ago it was lit again. */
import type { World } from '@wizard-sim/sim';
import { clamp } from './util';

/** Seconds since Fire lit the crystal again, or 0 if it hasn't. */
export const repairTime = (w: World): number => (w.battery ? w.battery.wellT[2] / 60 : 0);

/**
 * How overloaded the crystal sounds, 0 to 1, before it bursts: how far its flow has fallen. From most defences it is out
 * of sight, so it has to be heard where you are.
 */
export const overload = (w: World): number => (!w.battery || w.battery.wellT[1] > 0 || w.battery.wellT[2] > 0 ? 0 : clamp(1 - w.battery.flow[0], 0, 1));
