/** The merchant by the road (merchant.ts): one ware a click for the party's coin, only beside him, and never past what the pack holds. */
import { describe, expect, it } from 'vitest';
import { buy, byMerchant, hashWorld, MERCHANT_CLICK, MERCHANT_NEAR, MAX_SEATS, NO_INPUT, packHas, packSet, quantize, step, WARES, wareStop, type World } from '../src';
import { at, room } from './trip-walk';

/** Two wizards on a road, the merchant where the first stands. */
function shop(coin = 20): World {
  const w = room(2, undefined, 3, 'trip4'), [x, y] = at(w, 'way-0');
  w.def = { ...w.def, markers: [...w.def.markers.filter((m) => m.id !== 'merchant'), { ...w.def.markers[0], id: 'merchant', x, y }] };
  w.bodies.x[0] = x + 1; w.bodies.y[0] = y; w.bodies.x[1] = x + 2; w.bodies.y[1] = y + 1;
  packSet(w, 'coin', coin);
  return w;
}
const click = (w: World, ...wares: number[]): void => step(w, Array.from({ length: MAX_SEATS }, (_, s) => (wares[s] === undefined ? NO_INPUT : quantize({ ...NO_INPUT, press0: MERCHANT_CLICK, press1: wares[s] + 1 }))));

describe('the merchant', () => {
  it('sells one of a ware for its price, on a click in the input, and queues no rune', () => {
    const w = shop();
    click(w, 1);
    expect([packHas(w, 'coin'), packHas(w, 'bell'), w.seats.queueLen[0]]).toEqual([16, 3, 0]);
  });

  it('sells to nobody away from him, down, or where there is no merchant', () => {
    const w = shop();
    w.bodies.downed[1] = 1;
    expect([byMerchant(w, 1), buy(w, 1, 0)]).toEqual([false, false]);
    w.bodies.x[0] += MERCHANT_NEAR + 1;
    expect([byMerchant(w, 0), buy(w, 0, 0)]).toEqual([false, false]);
    expect(byMerchant(room(1, undefined, 3, 'trip4'), 0)).toBe(false);
    expect([packHas(w, 'coin'), packHas(w, 'provisions')]).toEqual([20, 2]);
  });

  it('takes no coin for what does not fit, can not be paid for, or is no ware', () => {
    const w = shop();
    packSet(w, 'bell', 3);
    expect([wareStop(w, 1), buy(w, 0, 1)]).toEqual(['full', false]);
    packSet(w, 'coin', WARES[2].price - 1);
    expect([wareStop(w, 2), buy(w, 0, 2)]).toEqual(['coin', false]);
    expect([wareStop(w, 9), buy(w, 0, 9), buy(w, 0, -1)]).toEqual(['none', false, false]);
    expect([packHas(w, 'coin'), packHas(w, 'snare')]).toEqual([5, 1]);
  });

  it('serves two who click on the same tick one after the other: the last coins buy one thing', () => {
    const w = shop(WARES[2].price), twin = shop(WARES[2].price);
    click(w, 2, 1); click(twin, 2, 1);
    expect([packHas(w, 'coin'), packHas(w, 'snare'), packHas(w, 'bell')]).toEqual([0, 2, 2]);
    expect(hashWorld(w)).toBe(hashWorld(twin));
  });
});
