import { test, expect } from 'vitest';
import { WARD, createWorld } from '@wizard-sim/sim';
import { WardFx } from '../src/view3d/fx/ward';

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
