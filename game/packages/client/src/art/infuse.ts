/**
 * What a conjured weapon or guard carries besides its lead (issue #4): the leading element sets the shape, and every
 * other element shows on it (inlay.ts draws them). Pure: no state.
 */

// element ids, as the sim's EL
const W = 1, COLD = 4, LIGHTNING = 5, FIRE = 8, EARTH = 9, ICE = 10;
export const ARCANE = 6, STEAM = 11;

/** The added elements that show, strongest first (the order leads are picked in), Water with Fire as Steam. `extras`: accent.ts extrasOf. */
const ORDER = [EARTH, ICE, ARCANE, LIGHTNING, STEAM, FIRE, W, COLD];
export function addedEls(lead: number, extras: readonly number[]): number[] {
  const steam = extras.includes(STEAM) || (extras.includes(W) || lead === W) && (extras.includes(FIRE) || lead === FIRE);
  return ORDER.filter((id) => id !== lead && (id === STEAM ? steam : extras.includes(id) && !(steam && (id === W || id === FIRE))));
}

/** The element a weapon blow's trail and burst show besides the lead's: one colour (steam as water, Arcane only when it is alone). */
export const blowEls = (lead: number, extras: readonly number[]): number[] => {
  const els = addedEls(lead, extras).filter((id) => id !== EARTH), first = els.find((id) => id !== ARCANE) ?? els[0];
  return first === undefined ? [] : [first === STEAM ? W : first];
};
