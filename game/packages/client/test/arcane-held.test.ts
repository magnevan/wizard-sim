/** An Arcane nova held past full (view3d/fx/arcane-nova.ts) keeps moving: the sim's `chargeT` stops at full, the look can't. */
import { expect, test } from 'vitest';
import * as THREE from 'three';
import { BTN, EL, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, chargeTicks, chargingSpec, createWorld, devRefillRunes, restore, snapshot, step } from '@wizard-sim/sim';
import { ArcaneNovas } from '../src/view3d/fx/arcane-nova';

test('a full charge goes on moving for as long as it is held, and through a rewind', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), cam = new THREE.PerspectiveCamera(), novas = new ArcaneNovas();
  w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
  devRefillRunes(w, 0);
  const age = (): number => {
    novas.update(w.clock[0] / 60, cam, null, 0);
    let a = -1;
    novas.group.traverse((o) => { if (o.name === 'arcnova.parts' && o.visible) a = ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uAge.value; });
    return a;
  };
  const run = (n: number): void => {
    for (let k = 0; k < n; k++) {
      const press0 = w.clock[0] === 6 ? EL.arcane : 0, buttons = w.clock[0] >= 16 ? BTN.weapon : 0;
      step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? { ...NO_INPUT, press0, buttons } : NO_INPUT)));
      novas.afterStep(w);
    }
  };
  run(30);
  const early = age(), snap = snapshot(w);
  run(60);
  const full = w.seats.chargeT[0], held = age();
  expect(full).toBeGreaterThan(0);
  run(60);
  expect(w.seats.chargeT[0]).toBe(full);
  expect(age() - held).toBeCloseTo(1, 5);
  // a second rune while it's held: more to fill, but what's in the air doesn't start over
  const before = age();
  step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? { ...NO_INPUT, press0: EL.arcane, buttons: BTN.weapon } : NO_INPUT)));
  novas.afterStep(w);
  run(3);
  expect(chargeTicks(chargingSpec(w, 0)!)).toBeGreaterThan(full);
  expect(age() - before).toBeCloseTo(4 / 60, 5);
  restore(w, snap);
  novas.afterStep(w);
  expect(age()).toBeCloseTo(early, 5);
});
