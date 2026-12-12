import { expect, test } from 'vitest';
import * as THREE from 'three';
import { createWorld, EL, N_EL, WARD } from '@wizard-sim/sim';
import { Standins } from '../src/view3d/fx/standins';

test('stone plates crack, shed debris, then rewind to the same intact coat', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const fx = new Standins(), cam = new THREE.PerspectiveCamera();
  cam.position.set(2, 7, 10);
  const draw = (t: number) => {
    fx.draw(w, { t, alpha: 0, localSeat: -1, cam });
    const b = fx.batch;
    for (const buf of [b.stoneBuf, b.glowBuf, b.solidBuf]) {
      expect(buf.pos.subarray(0, buf.n * 3).every(Number.isFinite)).toBe(true);
      expect(buf.col.subarray(0, buf.n * 4).every(Number.isFinite)).toBe(true);
    }
    return b.counts;
  };
  const step = (tick: number, hp: number) => {
    w.clock[0] = tick;
    w.seats.ward[0] = hp ? WARD.stone : WARD.none;
    w.seats.wardHp[0] = hp;
    fx.afterStep(w);
  };
  w.seats.wardEls[EL.earth - 1] = 1;
  w.seats.wardEls[EL.fire - 1] = 1;
  step(60, 100);
  const whole = draw(1.5);
  expect(whole.solid).toBeGreaterThan(draw(1).solid);
  expect(whole.glow).toBeGreaterThan(0);
  step(100, 20);
  const falling = draw(1.8);
  const stone = fx.batch.stoneBuf;
  const airborne = stone.pos.slice(0, stone.n * 3);
  const worn = draw(2.15);
  expect(falling.solid).toBeGreaterThan(worn.solid);
  expect(worn.solid).toBeGreaterThan(0);
  expect(worn.solid).toBeLessThan(whole.solid / 2);
  step(130, 0);
  const burst = draw(2.3);
  expect(burst.solid).toBeGreaterThan(draw(3).solid);
  fx.rewind(90);
  step(91, 100);
  expect(draw(1.5)).toEqual(whole);
  step(100, 20);
  expect(draw(1.8)).toEqual(falling);
  expect(stone.pos.slice(0, stone.n * 3)).toEqual(airborne);
  step(130, 0);
  expect(draw(2.3)).toEqual(burst);
  fx.reset();
  expect(draw(2.3).solid).toBeLessThan(burst.solid);
  fx.dispose();
});

test('stone follows the warded ally and leaves glass wards to their own renderer', () => {
  const w = createWorld(7, 2, { room: 'sanctum', dummies: false });
  const fx = new Standins(), cam = new THREE.PerspectiveCamera();
  cam.position.set(2, 7, 10);
  w.seats.ward[0] = WARD.mirror;
  w.seats.ward[1] = WARD.stone;
  w.seats.wardBy[1] = 0;
  w.seats.wardHp[1] = 80;
  w.seats.wardEls[EL.earth - 1 + N_EL] = 1;
  fx.afterStep(w);
  const buf = fx.batch.stoneBuf;
  for (const x of [5, 7]) {
    fx.draw(w, { t: 1, alpha: 0, localSeat: -1, cam, bodyAt: i => [i ? x : -5, 0] });
    expect(buf.n).toBeGreaterThan(0);
    expect(buf.pos.subarray(0, buf.n * 3).every((v, k) => k % 3 !== 0 || Math.abs(v - x) < 1.8)).toBe(true);
  }
  fx.standin.shield = true;
  fx.draw(w, { t: 1, alpha: 0, localSeat: -1, cam });
  expect(buf.n).toBe(0);
  fx.dispose();
});
