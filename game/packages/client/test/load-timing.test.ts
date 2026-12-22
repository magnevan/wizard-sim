import { describe, expect, it } from 'vitest';
import { LoadTiming, loadLines, loadRows, nowText } from '../src/load-timing';

describe('load timing', () => {
  it('counts a boot from the page start and a room switch from its own, the stages adding up to the total', () => {
    let t = 300;
    const timing = new LoadTiming(() => t);
    timing.page();
    t = 500;
    timing.boot(200);
    t = 600;
    timing.begin('court');
    t = 900;
    timing.enter('build');
    t = 2000;
    const boot = timing.finish()!;
    expect(boot).toMatchObject({ scene: 'court', boot: true, total: 2000, stages: { js: 500, setup: 100, fetch: 300, build: 1100 } });
    expect(loadRows(boot).find((r) => r[0] === 'total')![1]).toBe('2.0 s');

    t = 9000;
    timing.begin('practice');
    t = 9400;
    expect(timing.finish()).toMatchObject({ boot: false, total: 400, stages: { fetch: 400 } });
  });

  it('says what a stage is on, and forgets the count when only words are given', () => {
    const timing = new LoadTiming(() => 0);
    timing.begin('court');
    timing.count(3, 9, 'pieces', 'building.lodge');
    expect(nowText(timing.open!.now)).toBe('3 of 9 pieces · building.lodge');
    timing.detail('lawn edges');
    expect(nowText(timing.open!.now)).toBe('lawn edges');
  });

  it('puts a freeze down to what was named the longest during it, the last one after the load has ended', () => {
    let t = 1000;
    const timing = new LoadTiming(() => t);
    timing.begin('court');
    t = 1100; timing.enter('build', 'small');
    t = 1150; timing.count(1, 2, 'pieces', 'big');
    t = 4000; timing.enter('settle', 'frame 1');
    timing.freeze(1090, 2905);
    timing.freeze(3000, 100);
    const load = timing.finish()!;   // (ends at 4000, its last frame's freeze told afterwards)
    timing.freeze(3500, 480);
    expect(load.freezes).toMatchObject([{ at: 90, ms: 2905, stage: 'build', text: 'big' }, { ms: 480, stage: 'build' }]);
    expect(loadLines(load).join('\n')).toContain('longest freeze');
    timing.settle();
    timing.freeze(3500, 480);
    expect(load.freezes).toHaveLength(2);
  });

  it('counts the files of the open load only, and time in a hidden tab', () => {
    let t = 1000;
    const timing = new LoadTiming(() => t);
    timing.begin('court');
    timing.file(500, 10); timing.file(1200, 2000); timing.file(1300, 0);
    t = 3000;
    timing.hidden(2500);
    expect(timing.finish()).toMatchObject({ files: 2, cached: 1, bytes: 2000, hidden: 500 });
  });

  it('drops what a load overtaken by another still reports', () => {
    const timing = new LoadTiming(() => 0);
    timing.begin('court');
    const old = timing.mine();
    old.enter('build');
    timing.begin('practice');
    old.enter('ground', 'court'); old.count(1, 2, 'pieces');
    timing.mine().detail('its own');
    expect(timing.open!.now).toMatchObject({ stage: 'fetch', text: 'its own', total: 0 });
  });

  it('drops reports with no load open', () => {
    const timing = new LoadTiming(() => 0);
    timing.enter('shaders'); timing.count(1, 2, 'x'); timing.note('js', 'x'); timing.freeze(0, 900); timing.file(0, 1);
    expect(timing.finish()).toBeNull();
    expect(timing.loads).toEqual([]);
  });
});
