/** An Arcane burst carrying an element shows the same blast as an arc and as a full circle. why: code/2026-12-29-arc-and-ring-carry-the-same-blast */
import { expect, test } from 'vitest';
import { compile, N_EL, type Element, type SpellSpec } from '@wizard-sim/sim';
import { isArcaneBurst, isArcaneNova, isColdBurst, isColdNova, isFireBurst, isFireNova, isSteamBurst, isSteamNova, isWaterBurst, isWaterNova } from '../src/view3d/fx/from-sim';

const mask = (s: SpellSpec): number => { let m = 0; for (let e = 1; e <= N_EL; e++) if (s.counts[e - 1]) m |= 1 << e; return m; };
const mixes: Element[][] = [['arcane'], ['arcane', 'fire'], ['arcane', 'cold'], ['arcane', 'water'], ['arcane', 'lightning'], ['arcane', 'steam'],
  ['arcane', 'arcane', 'fire'], ['lightning', 'arcane', 'fire'], ['cold', 'lightning', 'arcane'], ['lightning', 'arcane', 'steam'], ['lightning', 'arcane', 'arcane', 'fire']];

test.each(mixes.map((m) => [m.join(' + '), m] as const))('%s: the arc draws the blast its ring draws', (_name, m) => {
  const ring = compile(m, 'area'), arc = compile(m, 'conjure'), e = { text: 'imbue', els: mask(arc) };
  expect(arc.shape).toBe('imbue');
  expect({ fire: isFireBurst(e), cold: isColdBurst(e), water: isWaterBurst(e), steam: isSteamBurst(e), arcane: isArcaneBurst(e) })
    .toEqual({ fire: isFireNova(ring), cold: isColdNova(ring), water: isWaterNova(ring), steam: isSteamNova(ring), arcane: isArcaneNova(ring) });
});

test('Lightning alone with Fire keeps its fork', () => {
  expect(isFireBurst({ text: 'imbue', els: mask(compile(['lightning', 'fire'], 'conjure')) })).toBe(false);
});
