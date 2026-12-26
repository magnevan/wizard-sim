import { EventEmitter } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CompileWorker, type Compiled } from '../map-editor/compile-worker';
import type { Scene } from '../map-editor/ops';
import { mapEditor } from '../map-editor/plugin';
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

  it('the stone layer hands over the whole compile: roundels, ribbons and pieces shape the paving too', () => {
    const p = python(), sent: string[] = [];
    p.stdin.write = ((line: string) => { sent.push(line); return true; }) as never;
    spawn.mockImplementation(() => p);
    const whole = { floors: [{}], instances: [{ p: 'setpiece.well' }], roundels: [{ src: 'r' }], ribbons: [{ src: 'b' }] };
    new StoneLayer('kit', () => undefined).compiled('t', whole as unknown as Compiled);
    vi.runAllTimers();
    expect(sent.map((l) => JSON.parse(l))).toEqual([{ id: 1, name: 't', compiled: whole }]);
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

  it('a new scene is laid once, listing scenes lays nothing', async () => {
    vi.useRealTimers();
    const root = mkdtempSync(join(tmpdir(), 'map-new-')), scenes = join(root, 'tools/kit/scenes'), laid: string[] = [];
    mkdirSync(scenes, { recursive: true });
    writeFileSync(join(scenes, 'old.scene.json'), JSON.stringify({ schema: 1, name: 'old', G: 2, terraces: [], corners: [], objects: [] }));
    spawn.mockImplementation((_py: string, args: string[]) => {
      const p = python();
      p.stdin.write = ((line: string) => {
        const { id, name } = JSON.parse(line) as { id: number; name?: string };
        if (args[1].includes('stones_worker')) laid.push(name!);
        const result = { G: 2, size: [0, 0], floors: [{}], instances: [], pieces: {}, errors: [], warnings: [], findings: [] };
        queueMicrotask(() => p.stdout.emit('data', `${JSON.stringify({ id, result, path: 'x', laid: 1, kept: 0, ms: 1 })}\n`));
        return true;
      }) as never;
      return p;
    });
    let handle!: (req: unknown, res: unknown) => void;
    const httpServer = new EventEmitter(), ws = Object.assign(new EventEmitter(), { send: vi.fn(), clients: new Set() });
    const configure = mapEditor(root).configureServer as unknown as (s: ViteDevServer) => void;
    configure({ httpServer, ws, middlewares: { use: (_p: string, h: typeof handle) => { handle = h; } } } as unknown as ViteDevServer);
    const call = (method: string, url: string, body?: unknown) => new Promise<number>((ok) => {
      const req = Object.assign(new EventEmitter(), { method, url }), res = { statusCode: 0, setHeader: () => undefined, end: () => ok(res.statusCode) };
      handle(req, res);
      if (body) { req.emit('data', JSON.stringify(body)); req.emit('end'); }
    });
    try {
      expect(await call('GET', '/scenes')).toBe(200);
      expect(await call('POST', '/new', { name: 'fresh' })).toBe(200);
      await vi.waitFor(() => expect(laid).toEqual(['fresh']), { timeout: 3000 });
    } finally { httpServer.emit('close'); rmSync(root, { recursive: true, force: true }); }
  });

  it('a closed server no longer follows the scene files', async () => {
    vi.useRealTimers();
    const root = mkdtempSync(join(tmpdir(), 'map-close-')), scenes = join(root, 'tools/kit/scenes'), file = join(scenes, 't.scene.json');
    const text = (notes: string) => JSON.stringify({ schema: 1, name: 't', G: 2, notes, terraces: [], corners: [], objects: [] });
    mkdirSync(scenes, { recursive: true }); writeFileSync(file, text('a'));
    // a Python that answers every compile, counting them
    let compiles = 0;
    spawn.mockImplementation(() => {
      const p = python();
      p.stdin.write = ((line: string) => {
        compiles++;
        const result = { G: 2, size: [0, 0], floors: [], instances: [], pieces: {}, errors: [], warnings: [], findings: [] };
        queueMicrotask(() => p.stdout.emit('data', `${JSON.stringify({ id: JSON.parse(line).id, result })}\n`));
        return true;
      }) as never;
      return p;
    });
    const httpServer = new EventEmitter(), ws = Object.assign(new EventEmitter(), { send: vi.fn(), clients: new Set() });
    const configure = mapEditor(root).configureServer as unknown as (s: ViteDevServer) => void;
    configure({ httpServer, ws, middlewares: { use: () => undefined } } as unknown as ViteDevServer);
    try {
      ws.emit('map:hello', { name: 't' }, {});
      await vi.waitFor(() => expect(compiles).toBe(1));
      writeFileSync(file, text('b'));
      await vi.waitFor(() => expect(compiles).toBe(2), { timeout: 4000 });
      await vi.waitFor(() => expect(ws.send).toHaveBeenCalledTimes(2));
      httpServer.emit('close');
      expect(spawn.mock.results[0].value.kill).toHaveBeenCalledOnce();
      writeFileSync(file, text('c'));
      await new Promise((r) => setTimeout(r, 600));
      expect(spawn).toHaveBeenCalledTimes(1);
      expect(ws.send).toHaveBeenCalledTimes(2);
    } finally { httpServer.emit('close'); rmSync(root, { recursive: true, force: true }); }
  });
});
