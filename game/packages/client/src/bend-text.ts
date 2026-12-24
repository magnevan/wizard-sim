/** The words on the screen past the quarry's bend (sim bend.ts): only that the opening ends at the west gate. */
import { MAX_SEATS, atWestGate, type World } from '@wizard-sim/sim';
import { THE_END, type BatteryPrompt } from './battery-text';

export const bendPrompt = (w: World, i: number): BatteryPrompt | undefined => (w.bend && i >= 0 && i < MAX_SEATS && w.seats.active[i] && atWestGate(w, i) ? THE_END : undefined);
