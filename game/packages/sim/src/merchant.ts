/**
 * A merchant by the road, where a room has the marker `merchant`: what he sells into the party's pack (pack.ts), for the party's coin.
 * A wizard standing by him buys with a MERCHANT_CLICK in their input, so every peer sees the same trade on the same tick.
 */
import { len } from './geom';
import { MERCHANT_CLICK, type PlayerInput } from './input';
import { ITEMS, packGive, packHas, packTake, type ItemId } from './pack';
import { markerOf } from './room';
import { alive, type World } from './world';

/** What he sells, in the order a click names it (add new ones at the end), and for how much coin each. */
export const WARES: readonly { item: ItemId; price: number }[] = [
  { item: 'provisions', price: 5 },
  { item: 'bell', price: 4 },
  { item: 'snare', price: 6 },
];
/** u from his marker that he serves you. */
export const MERCHANT_NEAR = 6;

/** Does wizard i stand where the merchant serves them? */
export function byMerchant(w: World, i: number): boolean {
  const m = w.pack && markerOf(w.def, 'merchant');
  return !!m && alive(w, i) && !w.bodies.downed[i] && len(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < MERCHANT_NEAR;
}

/** Why ware `k` can't be bought now, or '' if it can. */
export function wareStop(w: World, k: number): '' | 'none' | 'full' | 'coin' {
  const ware = WARES[k];
  if (!w.pack || !ware) return 'none';
  if (packHas(w, ware.item) >= ITEMS.find((t) => t.id === ware.item)!.cap) return 'full';
  return packHas(w, 'coin') < ware.price ? 'coin' : '';
}

/** Wizard i's click on ware `k`: one of it for its price, or nothing. Returns whether it was bought. */
export function buy(w: World, i: number, k: number): boolean {
  if (!byMerchant(w, i) || wareStop(w, k)) return false;
  return packTake(w, 'coin', WARES[k].price) && packGive(w, WARES[k].item, 1) === 1;
}

/** What wizard i's input buys this tick, if it is a click on a ware. */
export function tickBuying(w: World, i: number, inp: PlayerInput): void {
  if (inp.press0 === MERCHANT_CLICK) buy(w, i, inp.press1 - 1);
}
