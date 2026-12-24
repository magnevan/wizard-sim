/**
 * The box for a new power. Its name comes with the light, at once, and stays NAMED s whatever the wizard does; what to press
 * comes under it once the light has landed in everybody, and goes as soon as it has been cast. why: design/2026-12-24-a-power-is-named-at-once
 */
import type { BatteryPrompt } from './battery-text';

/** s the name stays at least; s from the light's setting out until it has landed. */
export const NAMED = 2.5, LANDED = 3.4;

/** What `power`'s box shows `s` s after it came (negative: it hasn't). */
export function gained(power: BatteryPrompt, s: number, cast: boolean): BatteryPrompt | undefined {
  if (s < 0 || (cast && s >= NAMED)) return undefined;
  return s < LANDED ? { head: power.head, keys: [] } : power;
}
