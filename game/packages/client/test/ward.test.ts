import { test, expect } from 'vitest';
import { EL, MAX_SEATS, N_EL, WARD, createWorld } from '@wizard-sim/sim';
import { WardFx } from '../src/view3d/fx/ward';
import { arcOf, dyes, flow, growthOf, skinOf } from '../src/view3d/fx/ward-arc';

test('a ward flashes on contact and a stronger imbue changes colour independently', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), fx = new WardFx();
  const s = w.seats, b = w.bodies;
  s.ward[0] = WARD.ward;
  s.wardHp[0] = 60;
  b.blessT[0] = 1;
  b.bless[1] = 0.5;
  fx.afterStep(w);
  w.clock[0] += 5;
  b.bless[2] = 1;
  b.lastHit[0] = w.clock[0] - 1;
  fx.afterStep(w);
  const hit = fx['log'].get(0)!.at(-1)!;
  expect(hit.hit).toBe(w.clock[0]);
  expect(fx['log'].get(1)!.at(-1)?.dye).toBe(2);
  fx.rewind(0);
  expect(fx['log'].get(1)!.at(-1)?.dye).toBe(1);
  fx.dispose();
});

test('an elemental ward shows its colours over the head, Life shows as size', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), s = w.seats;
  const wear = (...els: number[]) => { s.wardEls.fill(0); for (const e of els) s.wardEls[e - 1]++; return arcOf(w, 0); };
  expect(wear(EL.fire)).toEqual([]);   // no ward up
  s.ward[0] = WARD.ward;
  expect(wear()).toEqual([]);
  expect(wear(EL.life)).toEqual([]);
  expect(wear(EL.fire)).toEqual([1]);
  expect(wear(EL.life, EL.life, EL.lightning, EL.arcane, EL.arcane)).toEqual([6, 4]);
  expect(growthOf(w, 0)).toBe(1);
  s.lifeHp[0] = 50;
  w.bodies.maxHp[0] += 50;
  const one = growthOf(w, 0);
  expect(one).toBeGreaterThan(1.05);
  s.lifeHp[0] = 500;
  w.bodies.maxHp[0] += 450;
  expect(growthOf(w, 0)).toBeGreaterThan(one);
  expect(growthOf(w, 0)).toBeLessThan(1.2);
});

test("a mixed ward's colours flow into each other without a jump, round and round", () => {
  expect(flow([1], 0.7)).toEqual(dyes[1]);
  expect(flow([1, 6], 0)).toEqual(dyes[1]);
  flow([3, 6], -0.4).forEach((c, k) => expect(c).toBeCloseTo(flow([3, 6], 0.6)[k]));
  for (let p = 0; p < 1; p += 0.01) flow([1, 4, 6], p).forEach((c, k) => expect(Math.abs(c - flow([1, 4, 6], p + 0.01)[k])).toBeLessThan(0.15));
});

test('a ward of Life alone wears no glass skin, any other does', () => {
  const w = createWorld(7, 2, { room: 'sanctum', dummies: false }), s = w.seats, fx = new WardFx();
  const put = (k: number, ...els: number[]) => { s.ward[k] = WARD.ward; s.wardHp[k] = 60; s.wardEls.fill(0, k * N_EL, (k + 1) * N_EL); for (const e of els) s.wardEls[k * N_EL + e - 1]++; };
  put(0, EL.shield, EL.life);
  s.lifeHp[0] = 50; w.bodies.maxHp[0] += 50;
  expect(skinOf(w, 0).ks).toEqual([]);
  fx.afterStep(w);
  expect(fx['log'].has(0)).toBe(false);
  put(0, EL.shield, EL.life, EL.fire);
  expect(skinOf(w, 0).ks).toEqual([0]);
  put(0, EL.shield);
  expect(skinOf(w, 0).ks).toEqual([0]);
  // a friend's plain ward beside your own of Life
  put(0, EL.shield, EL.life); put(MAX_SEATS, EL.shield);
  expect(skinOf(w, 0)).toMatchObject({ ks: [MAX_SEATS], hp: 60 });
  fx.afterStep(w);
  expect(fx['log'].get(0)!.at(-1)!.count).toBe(1);
  // your own of Life going and coming beside it breaks nothing
  put(0, EL.shield); s.ward[MAX_SEATS] = WARD.none; w.clock[0]++; fx.afterStep(w); // (the later ones move up: sim wards.ts endWard)
  put(MAX_SEATS, EL.shield, EL.life); w.clock[0]++; fx.afterStep(w);
  expect(fx['log'].get(0)!.length).toBe(1);
  expect(fx['ends']).toEqual([]);
  fx.dispose();
});
