import { expect, it } from 'vitest';
import { nearestIndices } from '../src/lab/plant-modes';

it('moves whole cards nearest first and keeps ties stable', () => {
  const quad = (i: number) => [i, i + 1, i + 2, i, i + 2, i + 3];
  const input = [...quad(8), ...quad(0), ...quad(4)];
  expect(nearestIndices(input, i => i === 8 ? 3 : 1)).toEqual([...quad(0), ...quad(4), ...quad(8)]);
});
