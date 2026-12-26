/**
 * What the party carries: one pack for everybody, a count of each item, each with a cap. A mode that has one puts newPack() on
 * w.pack in its `state` and in its `pools`; elsewhere w.pack is null, and nothing can be put in or taken out.
 * why: design/2026-12-26-one-pack-for-the-party
 */
import type { Pack, World } from './world';

/** Every item there is, in the order of w.pack.n. Add new ones at the end. `cap` is the most a party carries, `start` what it sets out with. */
export const ITEMS = [
  { id: 'coin', cap: 99, start: 20 },
  { id: 'provisions', cap: 4, start: 2 },
  { id: 'bell', cap: 3, start: 2 },
  { id: 'snare', cap: 3, start: 1 },
] as const;
/** Coins a beaten fight leaves for the party. */
export const FIGHT_COINS = 3;
export type ItemId = (typeof ITEMS)[number]['id'];

const slotOf = (item: ItemId): number => ITEMS.findIndex((t) => t.id === item);

export const newPack = (): Pack => ({ n: Uint16Array.from(ITEMS, (t) => t.start) });

/** How many of an item the party has. */
export const packHas = (w: World, item: ItemId): number => w.pack?.n[slotOf(item)] ?? 0;

/** Makes it exactly `n` (whole), or as near as the cap allows. */
export function packSet(w: World, item: ItemId, n: number): void {
  const k = slotOf(item);
  if (w.pack && Number.isInteger(n)) w.pack.n[k] = Math.max(0, Math.min(ITEMS[k].cap, n));
}

/** Is this a number of things? */
const count = (n: number): boolean => Number.isInteger(n) && n >= 0;

/** Puts up to `n` (whole) in. Returns how many fitted. */
export function packGive(w: World, item: ItemId, n: number): number {
  const had = packHas(w, item);
  if (count(n)) packSet(w, item, had + n);
  return packHas(w, item) - had;
}

/** Takes `n` (whole) out, or nothing if there aren't that many. Returns whether it did. */
export function packTake(w: World, item: ItemId, n = 1): boolean {
  const had = packHas(w, item);
  if (!w.pack || !count(n) || had < n) return false;
  packSet(w, item, had - n);
  return true;
}
