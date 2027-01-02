/**
 * The loading screen's wait for shaders (view3d/fx/shader-wait.ts): it never stops the page for a program while others
 * are still finishing, and it always ends.
 */
import { describe, expect, it } from 'vitest';
import { STALL_FX_MS, STALL_LIT_MS, programsReady, type Prog } from '../src/view3d/fx/shader-wait';

/** Programs done at `doneAt` (ms; Infinity: never says so), on a clock that only the wait moves. */
function setup() {
  let t = 0;
  const stops: { name: string; at: number; ms: number }[] = [], notes: string[] = [], said: string[] = [];
  // (three keeps the answer, so only the first ask is one)
  const met = new Set<string>();
  const prog = (name: string, type: string, doneAt: number, reports = true): Prog & { name: string } => ({
    name, type, isReady: () => reports && t >= doneAt,
    getUniforms: () => {
      if (met.has(name)) return; met.add(name);
      if (reports && t >= doneAt) return;
      const ms = Math.max(0, doneAt - t); stops.push({ name, at: t, ms }); t += ms;
    },
  });
  const run = (all: (Prog & { name: string })[], current = () => true) => programsReady(all, {
    told: { count: (_d, _n, _u, text) => { if (text) said.push(text); }, note: (_s, text) => { notes.push(text); } },
    names: new Map(all.map((p) => [p, p.name])), current,
  }, { shown: () => t, now: () => t, sleep: async (ms) => { t += ms; }, painted: async () => { t += 16; }, nextTask: async () => {} });
  return { prog, run, met, stops, notes, said, time: () => t };
}
const LIT = 'MeshStandardMaterial', FX = 'ShaderMaterial';

describe('waiting for shaders', () => {
  it('asks every program for its inputs before it ends, so that no first draw in play has to', async () => {
    const s = setup();
    await s.run(Array.from({ length: 40 }, (_, i) => s.prog(`p ${i}`, i % 2 ? LIT : FX, i * 100)));
    expect(s.met.size).toBe(40); expect(s.stops).toEqual([]);
  });

  it('never stops the page while programs keep finishing, however slow the first eight are', async () => {
    const s = setup();
    const slow = Array.from({ length: 8 }, (_, i) => s.prog(`floor ${i}`, LIT, 30_000)), rest = Array.from({ length: 32 }, (_, i) => s.prog(`wall ${i}`, LIT, 800 * i));
    await s.run([...slow, ...rest, s.prog('steam', FX, 29_000)]);
    expect(s.stops).toEqual([]);
    expect(s.time()).toBeLessThan(31_000);
    expect(s.notes).toEqual(['41 programs, 0 waited for']);
  });
  it('sees effects that never report through quickly, once the lit programs are done', async () => {
    const s = setup();
    await s.run([...Array.from({ length: 20 }, (_, i) => s.prog(`fx ${i}`, FX, 0, false)), s.prog('floor', LIT, 9000)]);
    expect(s.stops.map((x) => x.name)).toEqual(Array.from({ length: 20 }, (_, i) => `fx ${i}`));
    expect(s.stops[0].at).toBeGreaterThanOrEqual(9000 + STALL_FX_MS);
    expect(s.time()).toBeLessThan(9000 + STALL_FX_MS + 1000);
  });
  it('is patient again after a wait that was slow, and names each one it stops for', async () => {
    const s = setup();
    await s.run([s.prog('a', LIT, 20_000, false), s.prog('b', LIT, 0, false)]);
    expect(s.stops.map((x) => x.name)).toEqual(['a', 'b']);
    expect(s.stops[1].at - 20_000).toBeGreaterThanOrEqual(STALL_LIT_MS);
    expect(s.said).toHaveLength(2);
    expect(s.said[0]).toContain('waiting for a;');
  });
  it('does not rest between questions while the answers are yes', async () => {
    const s = setup();
    await s.run(Array.from({ length: 300 }, (_, i) => s.prog(`cached ${i}`, i % 3 ? FX : LIT, 0)));
    expect(s.time()).toBe(0);
    expect(s.notes).toEqual(['300 programs, 0 waited for']);
  });
  it('stops when a later warm-up takes over, and skips a program three has deleted', async () => {
    const s = setup();
    await s.run([s.prog('old', LIT, Infinity)], () => s.time() < 1000);
    expect(s.stops).toEqual([]);
    expect(s.notes).toEqual([]);
    const d = setup();
    await d.run([{ ...d.prog('gone', LIT, Infinity), program: undefined }]);
    expect(d.stops).toEqual([]);
  });
});
