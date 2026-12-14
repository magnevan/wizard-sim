import { test, expect } from 'vitest';
import { ARCH, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, STRUCT, WARD, createWorld, devRefillRunes, devSpawnEnemy, step } from '@wizard-sim/sim';
import { demoInput, parseDemo } from '../src/demo';
import { WardFx } from '../src/view3d/fx/ward';

test('mirror charges flash on contact, including the last one, and replay restores the same break', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  w.bodies.x[0] = -4; w.bodies.y[0] = 0;
  w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
  devRefillRunes(w, 0);
  for (const [x, y, a] of [[2, 2, ARCH.caster], [-10, 3, ARCH.caster], [1, -6, ARCH.swarmer]]) devSpawnEnemy(w, a, x, y);
  const d = parseDemo('shield/self@1.5,0')!, f = new WardFx();
  let cast = false;
  for (let k = 0; k < 600 && !f['ends'].length; k++) {
    step(w, Array.from({ length: MAX_SEATS }, (_, p) => p === 0 && !cast ? demoInput(w, k, 0, d) : NO_INPUT));
    cast ||= !!w.seats.ward[0];
    f.afterStep(w);
    f.afterStep(w);
  }
  const history = f['log'].get(0)!;
  expect(history.filter((a, j) => j > 0 && a.hit === a.tick && a.shots < history[j - 1].shots).length).toBe(STRUCT.mirrorShots);
  expect(f['ends']).toHaveLength(1);
  const end = f['ends'][0];
  f.rewind(end.tick - 1);
  expect(f['ends']).toHaveLength(0);
  expect(history.at(-1)?.shots).toBe(1);
  f.afterStep(w);
  expect(f['ends']).toEqual([end]);
  f.dispose();
});

test('simultaneous reflections keep both directions and a stronger imbue changes colour independently', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), fx = new WardFx();
  const s = w.seats, m = w.missiles, b = w.bodies;
  s.ward[0] = WARD.mirror;
  s.wardHp[0] = STRUCT.mirrorShots;
  b.blessT[0] = 1;
  b.bless[1] = 0.5;
  fx.afterStep(w);
  w.clock[0]++;
  b.bless[2] = 1;
  s.wardHp[0] -= 2;
  for (const j of [0, 1]) {
    m.alive[j] = 1;
    m.owner[j] = m.lastHit[j] = 0;
    m.vx[j] = j ? 1 : -1;
  }
  fx.afterStep(w);
  const hit = fx['log'].get(0)!.at(-1)!;
  expect(hit.simultaneous?.[0].dx).toBe(-hit.dx);
  expect(fx['log'].get(1)!.at(-1)?.dye).toBe(2);
  fx.rewind(0);
  expect(fx['log'].get(1)!.at(-1)?.dye).toBe(1);
  expect(fx['log'].get(0)!.at(-1)?.shots).toBe(STRUCT.mirrorShots);
  fx.dispose();
});
