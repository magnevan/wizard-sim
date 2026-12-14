import { expect, it } from 'vitest';
import { EL, compile } from '@wizard-sim/sim';
import { isColdFog, isFireBurst, isShockBurst, isWaterNova, isWaterRain } from '../src/view3d/fx/from-sim';

// Rain (Water's Place) is drawn by water.ts; its landing burst must not also draw the stand-in ring at its edge.
it('claims Rain for the Water effect, and only Rain', () => {
  expect(isWaterRain(compile(['water', 'water', 'water'], 'place'))).toBe(true);
  expect(isWaterRain(compile(['water'], 'place'))).toBe(true);
  expect(isWaterRain(compile(['water', 'water', 'water'], 'area'))).toBe(false);
  expect(isWaterNova(compile(['water', 'water', 'water'], 'area'))).toBe(true);
  expect(isWaterRain(compile(['water', 'fire'], 'place'))).toBe(false);
  expect(isWaterRain(compile(['cold', 'cold'], 'place'))).toBe(false);
  expect(isColdFog(compile(['cold', 'cold'], 'place'))).toBe(true);
});

// The Shock burst (Lightning's fork) is drawn by lightning.ts; its burst must not also draw the stand-in's wedge.
it('claims the Shock burst and the flame and frost forks for the Lightning effect', () => {
  const imbue = (...els: number[]) => ({ text: 'imbue', els: els.reduce((m, e) => m | (1 << e), 0) });
  expect(isShockBurst(imbue(EL.lightning))).toBe(true);
  expect(isShockBurst(imbue(EL.lightning, EL.arcane))).toBe(true);
  expect(isShockBurst(imbue(EL.lightning, EL.fire))).toBe(true);
  expect(isShockBurst(imbue(EL.cold, EL.lightning))).toBe(true);
  expect(isShockBurst(imbue(EL.lightning, EL.water))).toBe(false);
  expect(isShockBurst(imbue(EL.fire))).toBe(false);
  expect(isFireBurst(imbue(EL.lightning))).toBe(false);
});
