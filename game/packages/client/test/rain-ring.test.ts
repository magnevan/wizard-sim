import { expect, it } from 'vitest';
import { compile } from '@wizard-sim/sim';
import { isColdFog, isWaterNova, isWaterRain } from '../src/view3d/fx/from-sim';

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
