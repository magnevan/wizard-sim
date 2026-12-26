import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompileWorker, type Compiled } from '../map-editor/compile-worker';
import type { Scene } from '../map-editor/ops';
import { StoneLayer } from '../map-editor/stones';

const spawn = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ spawn }));

/** A Python that never answers. */
function python() {
  const pipe = () => Object.assign(new EventEmitter(), { setEncoding: () => undefined, write: () => true });
  return Object.assign(new EventEmitter(), { stdin: pipe(), stdout: pipe(), stderr: pipe(), kill: vi.fn() });
}
const scene = {} as Scene, compiled = { floors: [{}] } as unknown as Compiled;

beforeEach(() => { vi.useFakeTimers(); spawn.mockReset(); spawn.mockImplementation(python); });
afterEach(() => { vi.useRealTimers(); });

describe("the map editor's Python workers", () => {
  it('start without a window', () => {
    void new CompileWorker('kit').compile(scene);
    new StoneLayer('kit', () => undefined).compiled('t', compiled);
    vi.runAllTimers();
    expect(spawn).toHaveBeenCalledTimes(2);
    for (const [, , opts] of spawn.mock.calls) expect(opts).toMatchObject({ windowsHide: true });
  });

  it('stay ended once stopped: no later work starts another', async () => {
    const w = new CompileWorker('kit'), s = new StoneLayer('kit', () => undefined);
    void w.compile(scene); s.compiled('t', compiled); vi.runAllTimers();
    w.stop(); s.stop();
    for (const r of spawn.mock.results) expect(r.value.kill).toHaveBeenCalledOnce();
    await expect(w.compile(scene)).rejects.toThrow('stopped');
    s.compiled('t', compiled); vi.runAllTimers();
    expect(spawn).toHaveBeenCalledTimes(2);
  });

  it('a stone layer stopped while laying starts nothing for what was waiting', async () => {
    const s = new StoneLayer('kit', () => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    s.compiled('a', compiled); vi.runAllTimers();
    s.compiled('b', compiled); vi.runAllTimers();   // waits behind a
    s.stop();
    spawn.mock.results[0].value.emit('exit');
    await vi.runAllTimersAsync();
    expect(spawn).toHaveBeenCalledTimes(1);
  });
});
