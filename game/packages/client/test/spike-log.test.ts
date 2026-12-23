import { describe, expect, it } from 'vitest';
import { Profiler } from '../src/profiler';
import { SpikeLog, cause, fileName, type Held } from '../src/spike-log';

/** A log over a made-up clock: `frame(gap)` is one frame, then `gap` ms until the next. */
function rig() {
  const held: Held = { program: 4, textures: 10, geometries: 20 }, names = ['a', 'b', 'c', 'd', 'e'];
  const log = new SpikeLog({ held: () => ({ ...held }), shaders: (after) => names.slice(after + 1), spot: () => ({ room: 'opening', x: 3, y: 4 }) });
  const scopes = [{ id: 0, name: 'draw', path: 'draw', parent: -1, depth: 0 }, { id: 1, name: 'kit', path: 'draw/kit', parent: 0, depth: 1 }];
  let t = 1000, tick = 0;
  const frame = (wall: number, work = 8, kit = 2) => {
    log.start(t, tick++);
    log.end({ seq: 0, tick, t, wall: NaN, cpu: work, ms: new Float32Array([work, kit]), gpu: new Float32Array(0), n: new Float32Array(0) }, scopes);
    t += wall;
  };
  for (let i = 0; i < 60; i++) frame(16);
  return { log, held, names, frame, now: () => t };
}

describe('the spike log', () => {
  it('keeps no steady frames, and one that is far longer with the part that grew', () => {
    const { log, frame } = rig();
    expect(log.spikes).toHaveLength(0);
    frame(90, 85, 79); frame(16);
    expect(log.spikes).toHaveLength(1);
    const s = log.spikes[0];
    expect([s.ms, s.usual, s.room, s.x, s.y]).toEqual([90, 16, 'opening', 3, 4]);
    // the kit's own time, not the draw's it is part of
    expect(s.parts.map((p) => [p.path, Math.round(p.ms)])).toEqual([['draw/kit', 77]]);
    expect(cause(s)).toBe('draw/kit');
  });

  it('names the shaders made in the frame, once', () => {
    const { log, held, names, frame } = rig();
    held.program = 6; names.push('drum', 'straw');
    frame(120, 110, 2); frame(100, 90, 85); frame(16);
    expect(log.spikes.map((s) => s.shaders)).toEqual([['drum', 'straw'], []]);
    expect(cause(log.spikes[0])).toBe('2 shaders compiled');
  });

  it('names what was drawn before its shaders were ready', () => {
    const { log, held, frame } = rig();
    Object.assign(held, { compiling: 2, early: ['barrel after 3028 ms'] });
    frame(700, 690, 2); held.early = []; frame(16);
    expect(cause(log.spikes[0])).toBe('shown before its shaders were ready');
    expect(log.text()).toContain('2 still compiling; not ready: barrel after 3028 ms');
  });

  it('tells a wait between frames from the game\'s own work, with the files and scripts of that moment', () => {
    const { log, frame, now } = rig();
    log.file('https://x/assets/sergeant-BfT3_x9a.glb?v=1', now() - 200);
    log.file('https://x/assets/old.glb', now() - 5000);
    const at = now();
    frame(200); frame(16);
    expect(cause(log.spikes[0])).toBe('the graphics card or the browser, not the game\'s own work, as files arrived');
    log.ran(at + 10, 150, ['parse in main.js 140 ms']);
    expect(log.spikes[0].files).toEqual(['sergeant.glb']);
    expect(cause(log.spikes[0])).toBe('a script between frames, as files arrived');
    expect(log.text(['build x'])).toContain('ran: parse in main.js 140 ms');
  });

  it('leaves out a hidden tab or a load, and takes a machine that turned slow as the usual', () => {
    const { log, frame } = rig();
    frame(5000); log.skip(); frame(16);
    expect(log.spikes).toHaveLength(0);
    for (let i = 0; i < 100; i++) frame(60);
    expect(log.count).toBeLessThanOrEqual(31);
    const n = log.count; for (let i = 0; i < 100; i++) frame(60);
    expect(log.count).toBe(n);
  });

  it('reads a file name off a built address', () => { expect(fileName('/a/b/kit-water-Dk3_9-xZ.webp')).toBe('kit-water.webp'); });
});

describe('the profiler\'s light mode', () => {
  it('times the scopes of the running frame and keeps nothing', () => {
    const p = new Profiler();
    p.light = true;
    p.frameStart(performance.now(), 1);
    p.begin('draw'); p.begin('kit'); p.end(); p.end(); p.count('bodies', 3); p.gpuBegin('x'); p.gpuEnd();
    p.frameEnd();
    expect(p.scopes.map((s) => s.path)).toEqual(['draw', 'draw/kit']);
    expect(p.frames).toHaveLength(0);
    expect(p.counters).toHaveLength(0);
    expect(p.lastFrame!.cpu).toBeGreaterThanOrEqual(p.lastFrame!.ms[0]);
  });
});
