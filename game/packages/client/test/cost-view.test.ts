import { describe, expect, it } from 'vitest';
import { bars, batchState, dearestFirst, scaleOf, type Batch } from '../src/cost-view';
import { RUNS, type CostResult } from '../src/cost-measure';

const cost = (cpu: number, gpu: number | null, pm = 0.1): CostResult => ({ cpu: { mean: cpu, pm }, gpu: gpu === null ? null : { mean: gpu, pm }, calls: 1, tris: 1, frames: 200 });
const batch = (b: Partial<Batch>): Batch => ({ total: 10, done: 0, failed: 0, runs: 0, label: 'foliage', secs: 0, ended: null, ...b });

describe('F7 census: how far the measuring has come', () => {
  it('says which one, how many and about how long', () => {
    expect(batchState(batch({})).text).toBe('Measuring 1 of 10: foliage. About 1 min left. Stand still.');
    expect(batchState(batch({ done: 5, secs: 60 }))).toEqual({ part: 0.5, text: 'Measuring 6 of 10: foliage. About 1 min left. Stand still.' });
    expect(batchState(batch({ total: 1, runs: RUNS / 2, secs: 10 })).text).toBe('Measuring foliage. About 10 s left. Stand still.');
  });
  it('says when it is done, and when it was stopped', () => {
    expect(batchState(batch({ done: 10, ended: 'done' }))).toEqual({ part: 1, text: 'Done: all 10 are measured, dearest first.' });
    expect(batchState(batch({ done: 10, failed: 1, ended: 'done' })).text).toContain('9 of 10 measured');
    expect(batchState(batch({ done: 3, ended: 'stopped' })).text).toBe('Stopped: 3 of 10 were measured.');
  });
});

describe('F7 census: the costs', () => {
  it('come dearest first, what isn\'t sure or measured last', () => {
    const r: Record<string, CostResult | null> = { a: cost(0.5, 1), b: null, c: cost(3, 0.2), d: cost(5, null, 9) };
    expect(dearestFirst(Object.keys(r), (k) => r[k])).toEqual(['c', 'a', 'd', 'b']);
  });
  it('share one scale, and don\'t give a number to what can\'t be told from nothing', () => {
    expect(scaleOf([cost(0.5, 1), cost(3, null)])).toBeCloseTo(3.1);
    expect(scaleOf([cost(0.01, 0.02, 0.01)])).toBe(1); expect(scaleOf([cost(2, null), cost(0.5, null, 15)])).toBeCloseTo(2.1);
    expect(bars(cost(-3, null), 4)).toContain('saves 3.0');
    expect(bars(cost(2, 0.05), 4)).toContain('width:47.5%'); expect(bars(cost(2, 0.05), 4)).toContain('about 0');
    expect(bars(cost(2, null), 4)).toContain('no clock');
    expect(bars(cost(0.05, 0.02), 4)).toBe('<div class="cost-none">about 0</div>');
  });
});
