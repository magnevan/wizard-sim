/**
 * The last second of a freeze: the ice on a body cracks, lets the body's own colours back through piece by piece, and
 * shakes with whoever is about to get out. Nothing is thrown off it, so it can't be taken for Earth shattering the ice
 * (view3d/fx/ice-bodies.ts). why: design/2026-12-25-ice-warns-before-it-breaks
 */

/**
 * s before the thaw that the ice starts to give. Not above 1: the bay's cold store and the quarry's hammer hold their
 * frozen at 1 s left for as long as they need them (sim ice.ts, quarry.ts), and that ice has to look whole:
 * thawOf starts a tick later still, since the step that holds them also counts a tick off.
 */
export const THAW_WARN = 1;
/** The most of a freeze the warning takes, so that a short one (a wizard's, a tired one) still looks frozen first. */
const THAW_SHARE = 0.4;

/** How far the ice has given, 0 (whole) .. 1 (about to break), with `left` ticks to go of a freeze of `length`. */
export function thawOf(left: number, length: number): number {
  const warn = Math.min(THAW_WARN * 60 - 1, length * THAW_SHARE);
  return left > 0 && warn > 0 ? Math.max(0, Math.min(1, 1 - left / warn)) : 0;
}

/** The shakes: when each begins and ends (thaw 0..1) and how hard it is. The last runs into the break. */
const SHAKES: readonly [number, number, number][] = [[0.02, 0.24, 0.55], [0.36, 0.6, 0.8], [0.7, 1.05, 1]];

/** Swings a second in a shake. */
const SHAKE_HZ = 13;

/** The body's shake at `thaw` and time `t` (s), -1..1 of its full swing: three tugs, each harder than the last, still between them. */
export function shiverOf(thaw: number, t: number): number {
  for (const [a, b, hard] of SHAKES) if (thaw > a && thaw < b) return hard * Math.sqrt(Math.sin((Math.PI * (thaw - a)) / (b - a))) * Math.sin(t * Math.PI * 2 * SHAKE_HZ);
  return 0;
}
