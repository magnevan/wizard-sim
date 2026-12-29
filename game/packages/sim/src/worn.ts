/**
 * Items a wizard wears, two at a time: a trial, put on only from the Tools panel (cheats.ts 'wear'). What each seat wears,
 * and which of the crown's jewels are dark, are bits of that seat's cheat flags, so they cross to the next room and to
 * every peer with the other cheats. why: code/2026-12-29-trial-items-are-cheat-flags
 */
import { EL, N_EL } from './elements';
import type { World } from './world';

/** How many a wizard wears at once. */
export const WEAR_SLOTS = 2;
/** The items, in the order a cheat's `arg` counts them. `bit`: worn, in Cheats.flags (CHEAT has the two below them). */
export const WEARS = [
  { id: 'stone', name: 'Life stone', short: '+1 Life rune', says: 'One more Life rune', bit: 4 },
  { id: 'boots', name: 'Blink boots', short: 'Blink costs 10 less', says: 'Blink costs 10 less Concentration', bit: 8 },
  { id: 'crown', name: 'Crown', short: '+1 Fire, Cold and Lightning, until spent', says: 'One more Fire, Cold and Lightning rune, each until you spend the last rune of its element; back after a night at camp', bit: 16 },
] as const;
export type WearId = (typeof WEARS)[number]['id'];
/** The crown's jewels, and the bit that says each has gone dark. */
export const JEWELS = [{ el: EL.fire, dark: 32 }, { el: EL.cold, dark: 64 }, { el: EL.lightning, dark: 128 }] as const;
/** What the boots take off a Blink (Concentration). */
export const BOOTS_OFF = 10;
/** Added to a cheat's `arg`: take the item off. */
export const WEAR_OFF = 16;

const WORN = WEARS.reduce((n, x) => n | x.bit, 0), DARK = JEWELS.reduce((n, x) => n | x.dark, 0);
const bitOf = (id: WearId): number => WEARS.find((x) => x.id === id)!.bit;
const STONE = bitOf('stone'), BOOTS = bitOf('boots'), CROWN = bitOf('crown');

/** Does seat `i` wear it? */
export const wears = (w: World, i: number, id: WearId): boolean => (w.cheats.flags[i] & bitOf(id)) !== 0;
/** How many seat `i` wears. */
export const wornBy = (w: World, i: number): number => WEARS.reduce((n, x) => n + (w.cheats.flags[i] & x.bit ? 1 : 0), 0);
/** The crown's jewel of element `id` on seat `i`: lit, dark, or none there. */
export function jewelOf(w: World, i: number, id: number): 'lit' | 'dark' | null {
  const f = w.cheats.flags[i];
  if (!(f & CROWN)) return null;
  for (const j of JEWELS) if (j.el === id) return f & j.dark ? 'dark' : 'lit';
  return null;
}
/** Runes of element `id` that seat `i`'s items add. */
export const itemRunes = (w: World, i: number, id: number): number =>
  (w.cheats.flags[i] & WORN ? (id === EL.life && w.cheats.flags[i] & STONE ? 1 : 0) + (jewelOf(w, i, id) === 'lit' ? 1 : 0) : 0);
/** What seat `i`'s items take off a Blink (Concentration). */
export const blinkOff = (w: World, i: number): number => (w.cheats.flags[i] & BOOTS ? BOOTS_OFF : 0);

/** Seat `i` puts item `k` of WEARS on (a crown with every jewel lit), or takes it off. False: both slots are taken. */
export function wear(w: World, i: number, k: number, on: boolean): boolean {
  const f = w.cheats.flags, x = WEARS[k];
  if (!x || (on && !(f[i] & x.bit) && wornBy(w, i) >= WEAR_SLOTS)) return false;
  f[i] = on ? f[i] | x.bit : f[i] & ~x.bit;
  if (x.bit === CROWN) relight(w, i);
  return true;
}
/** Every jewel of seat `i`'s crown is lit again: it slept. */
export const relight = (w: World, i: number): void => { w.cheats.flags[i] &= ~DARK; w.cheats.runes[owing(i)] = 0; };
/** Where Cheats.runes keeps which of seat `i`'s jewels a cast now under way has spent (a bit each, in JEWELS' order): Ice's place, which has no runes to give or take. */
const owing = (i: number): number => i * N_EL + EL.ice - 1;
/** The cast under way has spent (or given back) the last rune of element `id`: its jewel goes dark when the cast is over. */
export function dimming(w: World, i: number, id: number, on: boolean): void {
  const r = w.cheats.runes, k = owing(i);
  JEWELS.forEach((j, q) => { if (j.el === id) r[k] = on ? r[k] | (1 << q) : r[k] & ~(1 << q); });
}
/** Seat `i`'s cast is over: the jewels it spent go dark. */
export function dimmed(w: World, i: number): void {
  const k = owing(i), now = w.cheats.runes[k];
  if (!now) return;
  JEWELS.forEach((j, q) => { if (now & (1 << q)) w.cheats.flags[i] |= j.dark; });
  w.cheats.runes[k] = 0;
}
