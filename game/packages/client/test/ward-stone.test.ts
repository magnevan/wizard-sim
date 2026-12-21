import { expect, test } from 'vitest';
import * as THREE from 'three';
import { AI, ARCH, createWorld, EL, KIND, MAX_SEATS, N_EL, STRUCT, WARD } from '@wizard-sim/sim';
import { Standins } from '../src/view3d/fx/standins';
import { StoneArmour } from '../src/view3d/fx/ward-stone';
import { Batch } from '../src/view3d/fx/standins-batch';

test('stone plates chip, blast apart, then rewind to the same intact coat', () => {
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
  const shattered = draw(1.8);
  const stone = fx.batch.stoneBuf;
  const airborne = stone.pos.slice(0, stone.n * 3);
  const worn = draw(2.15);
  expect(shattered.solid).toBeGreaterThan(worn.solid);
  expect(worn.solid).toBeGreaterThan(0);
  expect(worn.solid).toBeLessThan(whole.solid / 2);
  step(130, 0);
  const burst = draw(2.3);
  expect(stone.n).toBeGreaterThan(0);
  draw(130 / 60 + 0.5);
  expect(stone.n).toBe(0);
  expect(burst.solid).toBeGreaterThan(draw(3).solid);
  fx.rewind(90);
  step(91, 100);
  expect(draw(1.5)).toEqual(whole);
  step(100, 20);
  expect(draw(1.8)).toEqual(shattered);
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
  w.seats.ward[0] = WARD.ward;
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

test('one slab covers a clustered volley across the angle seam and count follows thirds of wardMax', () => {
  const w = createWorld(7, 2, { room: 'sanctum', dummies: false });
  const fx = new StoneArmour(), batch = new Batch(), cam = new THREE.PerspectiveCamera();
  const m = w.missiles, s = w.seats;
  s.ward[0] = WARD.stone;
  s.wardMax[0] = s.wardHp[0] = 80;
  for (let j = 0; j < 3; j++) {
    const a = Math.PI + (j - 1) * 0.25;
    m.alive[j] = 1; m.owner[j] = 1; m.lastHit[j] = -1; m.life[j] = 80;
    m.x[j] = w.bodies.x[0] + 4 * Math.cos(a); m.y[j] = w.bodies.y[0] + 4 * Math.sin(a);
    m.vx[j] = -5 * Math.cos(a); m.vy[j] = -5 * Math.sin(a);
    m.els[j * N_EL + EL.earth - 1] = 1;
  }
  const advance = (hp: number) => {
    s.wardHp[0] = hp;
    for (let k = 0; k < 32; k++) { w.clock[0]++; fx.afterStep(w); }
    batch.begin(cam);
    fx.draw(batch, w, w.clock[0] / 60, () => [0, 0]);
    return batch.stoneBuf.n;
  };
  const whole = advance(80), per = whole / STRUCT.slabs;
  // The west-facing tablet meets the volley; the others only keep their distance from it (flanking it at most),
  // and the third stays well round the ring.
  const positions = batch.stoneBuf.pos.subarray(0, whole * 3);
  const west = positions.filter((x, k) => k % 3 === 0 && x < 0);
  expect(west.length).toBeGreaterThan(per * 0.9);
  expect(west.length).toBeLessThan(per * 2.2);
  expect(advance(80 * 2 / 3)).toBe(2 * per);
  expect(advance(80 / 3)).toBe(per);
  batch.dispose();
});

test('a fire coat flares on melee contact and rewinds without flaring on a ranged block', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const fx = new StoneArmour(), batch = new Batch(), cam = new THREE.PerspectiveCamera();
  const s = w.seats, b = w.bodies, gob = MAX_SEATS;
  s.ward[0] = WARD.stone;
  s.wardMax[0] = s.wardHp[0] = 80;
  s.wardEls[EL.earth - 1] = s.wardEls[EL.fire - 1] = 1;
  b.kind[gob] = KIND.enemy; b.arch[gob] = ARCH.swarmer;
  b.hp[gob] = 30; b.target[gob] = 0;
  b.x[gob] = b.x[0] + 1.8; b.y[gob] = b.y[0];
  w.clock[0] = 1;
  fx.afterStep(w);
  const block = (melee: boolean) => {
    fx.rewind(1);
    s.wardHp[0] = 80;
    b.ai[gob] = melee ? AI.windup : AI.approach;
    b.aiT[gob] = 35;
    w.clock[0] = 36;
    fx.afterStep(w);
    b.ai[gob] = AI.cooldown; b.aiT[gob] = 0;
    s.wardHp[0] = 75;
    w.clock[0] = 37;
    fx.afterStep(w);
    batch.begin(cam);
    fx.draw(batch, w, 0.72, () => [0, 0]);
    return batch.glowBuf.n;
  };
  const flare = block(true);
  expect(block(false)).toBeLessThan(flare);
  expect(block(true)).toBe(flare);
  batch.dispose();
});
