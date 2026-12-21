/**
 * The order the Bindings' rings are laid out in. The sim lists held things first, then cooling ones soonest-first, then
 * free ones; drawn like that, a ring that finishes cooling jumps from the left of the cooling group to the right end.
 * Here the cooling ones run slowest-first, so the one closest to ready sits next to the free rings and becomes free
 * where it stands: held on the left, then cooling (slowest to soonest), then free on the right.
 * why: code/2026-12-21-hud-delta-cues
 */
import { BIND } from '@wizard-sim/sim';

/** `[kind (BIND), ticks left while cooling]`, as bindingSlots gives them. */
export type SlotInfo = [number, number];

/** Held first (sim order), then cooling by time left, longest first, then free. A new array. */
export function orderSlots(list: readonly SlotInfo[]): SlotInfo[] {
  const held = list.filter(([k]) => k !== BIND.cooling && k !== BIND.free);
  const cool = list.filter(([k]) => k === BIND.cooling).sort((a, b) => b[1] - a[1]);
  const free = list.filter(([k]) => k === BIND.free);
  return [...held, ...cool, ...free];
}
