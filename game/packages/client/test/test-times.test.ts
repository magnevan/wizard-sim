// How the Check workflow's machines share the test files: each works out its own share, so together they must have every file once.
import { describe, expect, it } from 'vitest';
import { TIMES, deal } from '../../../scripts/test-times.mjs';

const names = [...Object.keys(TIMES.files), ...Array.from({ length: 300 }, (_, k) => `packages/sim/test/new-${k}.test.ts`)];

describe('dealing the test files by time', () => {
  it('gives every file to one machine, the same whatever order they come in', () => {
    for (const count of [1, 2, 3, 4, 7]) {
      const parts = deal(names, count);
      expect(parts.length).toBe(count);
      expect(parts.flat().sort()).toEqual([...names].sort());
      expect(deal([...names].reverse(), count)).toEqual(parts);
    }
  });
  it('gives each about as much to do', () => {
    const times = { other: 1, files: { a: 20, b: 15, c: 12, d: 7 } }, sums = deal(['d', 'x', 'a', 'y', 'c', 'b'], 2, times).map((p) => p.reduce((n, f) => n + ((times.files as Record<string, number>)[f] ?? 1), 0));
    expect(sums).toEqual([28, 28]);
  });
});
