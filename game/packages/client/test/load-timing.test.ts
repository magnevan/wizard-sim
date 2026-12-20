import { describe, expect, it } from 'vitest';
import { LoadTiming, loadRows } from '../src/load-timing';

describe('load timing', () => {
  it('counts a boot from the page start and a room switch from its own', () => {
    let t = 500;
    const timing = new LoadTiming(() => t);
    timing.boot(500, 200);
    t = 600;
    timing.begin('court');
    timing.add('fetch', 300);
    t = 2000;
    const boot = timing.finish()!;
    expect(boot.total).toBe(2000);
    expect(boot.stages).toEqual({ js: 500, setup: 100, fetch: 300 });
    expect(loadRows(boot).slice(-2).map((r) => r[1])).toEqual(['1100 ms', '2000 ms']);

    t = 9000;
    timing.begin('practice');
    t = 9400;
    const next = timing.finish()!;
    expect([next.boot, next.total, next.stages]).toEqual([false, 400, {}]);
  });

  it('drops reports with no load open', () => {
    const timing = new LoadTiming(() => 0);
    timing.add('shaders', 100);
    expect(timing.finish()).toBeNull();
    expect(timing.loads).toEqual([]);
  });
});
