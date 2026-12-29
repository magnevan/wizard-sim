/** Placed Arcane's rune stones (view3d/fx/zone-sigil.ts) count the fuse down and are thrown by the blast. why: design/2026-12-29-placed-arcane-rune-stones */
import { expect, test } from 'vitest';
import * as THREE from 'three';
import { BTN, EL, KEYED_EL, MAX_SEATS, NO_INPUT, QUEUE_MAX, SHAPES, T, createWorld, devRefillRunes, restore, snapshot, step } from '@wizard-sim/sim';
import { ZoneSigils } from '../src/view3d/fx/zone-sigil';
import { isArcaneBlast } from '../src/view3d/fx/from-sim';

test('the stones come up one after another over the fuse, are thrown, and are gone; a rewind draws the same', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), fx = new ZoneSigils(() => 0);
  w.mode = { ...w.mode, runeMax: (_w, _i, id) => (id > KEYED_EL ? 0 : QUEUE_MAX) };
  devRefillRunes(w, 0);
  const tick = (o = {}): void => { step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p === 0 ? { ...NO_INPUT, ...o } : NO_INPUT))); fx.afterStep(w); };
  const stones = (): number => {
    fx.update(w, w.clock[0] / 60, () => 0, null);
    let n = 0;
    fx.meshes.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh && m.castShadow) n += m.count; });
    return n;
  };
  const fused = (): boolean => w.zones.type.some((_, k) => isArcaneBlast(w, k));
  for (let k = 0; k < 6; k++) tick();
  tick({ press0: EL.arcane });
  for (let k = 0; k < 10; k++) tick();
  expect(stones()).toBe(0);
  for (let k = 0; k < 30 && !fused(); k++) tick({ buttons: k < 2 ? BTN.area : 0, aimX: 300 });
  expect(fused()).toBe(true);
  const counts: number[] = [];
  let snap = snapshot(w);
  for (let k = 0; fused() && k < 120; k++) { counts.push(stones()); if (k === 15) snap = snapshot(w); tick(); }
  const went = w.clock[0];
  expect(counts.length).toBeGreaterThanOrEqual(T(SHAPES.delayedBlast) - 1);
  expect([...counts].sort((a, b) => a - b)).toEqual(counts);
  expect(new Set(counts).size).toBeGreaterThan(5);
  const all = counts.at(-1)!;
  for (let k = 0; k < 3; k++) tick();
  expect(stones()).toBe(all);   // in the air
  for (let k = 0; k < 30; k++) tick();
  expect(stones()).toBe(0);
  expect(fx.stonesUp).toBe(false);
  restore(w, snap); fx.rewind(w.clock[0]); fx.afterStep(w);
  expect(stones()).toBe(counts[15]);
  // replayed through the blast: thrown again, once; forgotten on a new match
  while (w.clock[0] < went + 3) tick();
  expect(stones()).toBe(all);
  fx.reset();
  expect(stones()).toBe(0);
  fx.dispose();
});
