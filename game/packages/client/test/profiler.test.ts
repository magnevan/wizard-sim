import { describe, expect, it } from 'vitest';
import { ARCH, MAX_SEATS, NO_INPUT, createWorld, devSpawnEnemy, hashWorld, quantize, step, type PlayerInput } from '@wizard-sim/sim';
import { Profiler } from '../src/profiler';
import { selfTimes, summarize } from '../src/profile-stats';
import { BenchRecorder, benchDriver, checkHash, type BenchFile } from '../src/bench';

/** Busy-wait `ms` (the profiler reads performance.now). */
const spin = (ms: number) => { const t = performance.now(); while (performance.now() - t < ms) { /* wait */ } };

describe('profiler', () => {
  it('nests scopes, keeps self time apart from children, and does nothing when off', () => {
    const p = new Profiler();
    p.frameStart(0, 0); p.begin('a'); p.end(); p.frameEnd();
    expect(p.frames.length).toBe(0);
    p.on = true;
    for (let f = 0; f < 3; f++) {
      p.frameStart(performance.now(), f);
      p.begin('draw'); spin(1); p.begin('render'); spin(2); p.end(); p.end();
      p.count('enemies', 5);
      p.frameEnd();
    }
    const d = p.dump();
    expect(d.scopes.map((s) => s.path)).toEqual(['draw', 'draw/render']);
    const self = selfTimes(d);
    for (let f = 0; f < 3; f++) {
      expect(d.frames.ms[1][f]).toBeGreaterThanOrEqual(2);
      expect(self[0][f]).toBeGreaterThanOrEqual(0.9);
      expect(self[0][f]).toBeLessThan(d.frames.ms[0][f]);
    }
    expect(d.frames.n[0]).toEqual([5, 5, 5]);
  });

  it('times work done inside a scope as a sibling with aside, the scope reopening after', () => {
    const p = new Profiler(); p.on = true;
    p.frameStart(0, 0);
    p.begin('world'); p.begin('colour pass');
    const r = p.aside('shadow map', () => { expect(p.scopes.at(-1)!.path).toBe('world/shadow map'); return 7; });
    p.end(); p.end();
    p.frameEnd();
    expect(r).toBe(7);
    expect(p.scopes.map((s) => s.path)).toEqual(['world', 'world/colour pass', 'world/shadow map']);
    // off, it only runs the work
    const q = new Profiler();
    expect(q.aside('x', () => 3)).toBe(3);
    expect(q.scopes).toHaveLength(0);
  });

  it('keeps only the last `keep` frames', () => {
    const p = new Profiler();
    p.on = true; p.keep = 4;
    for (let f = 0; f < 10; f++) { p.frameStart(f * 16, f); p.frameEnd(f * 16 + 1); }
    expect(p.frames.map((f) => f.tick)).toEqual([6, 7, 8, 9]);
  });

  it('finds a spike, names the part that grew and the shaders compiled in it', () => {
    const p = new Profiler();
    p.on = true;
    for (let f = 0; f < 40; f++) {
      const t = f * 100;
      p.frameStart(t, f);
      p.begin('effects'); p.end(t + (f === 30 ? 40 : 1));
      p.count('programs', f >= 30 ? 12 : 10);
      p.frameEnd(t + (f === 30 ? 41 : 2));
    }
    const s = summarize(p.dump());
    expect(s.spikes.length).toBe(1);
    expect(s.spikes[0].tick).toBe(30);
    expect(s.spikes[0].over[0].path).toBe('effects');
    expect(s.spikes[0].hints.join(' ')).toContain('2 shader program(s) compiled');
  });
});

describe('bench', () => {
  const move = (k: number): PlayerInput[] => {
    const out: PlayerInput[] = [];
    for (let p = 0; p < MAX_SEATS; p++) out.push(p === 0 ? quantize({ ...NO_INPUT, moveX: Math.round(Math.sin(k / 20) * 127), moveY: 60, aimX: 20, aimY: 0 }) : NO_INPUT);
    return out;
  };

  it('replays a recording, a cheat mid-way kept as a keyframe, and notices a replay that plays differently', () => {
    const w = createWorld(7, 1, { room: 'practice' });
    const rec = new BenchRecorder(w, { name: 't', room: 'practice', players: 1, runes: false, build: 'test' });
    for (let k = 0; k < 240; k++) {
      if (k === 100) devSpawnEnemy(w, ARCH.swarmer, w.bodies.x[0] + 4, w.bodies.y[0]);   // a cheat: not an input
      const inputs = move(k);
      rec.beforeStep(w, inputs);
      step(w, inputs);
      rec.afterStep(w);
    }
    const f: BenchFile = JSON.parse(JSON.stringify(rec.finish()));
    expect(f.ticks).toBe(240);
    expect(f.keyframes!.map((k) => k.tick)).toEqual([100]);
    expect(f.hashes!.length).toBe(4);

    const play = (file: BenchFile) => {
      const r = createWorld(7, 1, { room: 'practice' }), drive = benchDriver(r, file);
      let diverged: number | null = null;
      for (let k = 0; k < file.ticks; k++) { step(r, drive(k)); diverged ??= checkHash(file, r, k + 1); }
      return { diverged, hash: hashWorld(r) };
    };
    const a = play(f);
    expect(a.diverged).toBeNull();
    expect(a.hash).toBe(hashWorld(w));
    // without its keyframe the replay misses the spawned goblin, and says so at the next hash after tick 100
    expect(play({ ...f, keyframes: [] }).diverged).toBe(120);
  });

  it('plays a scripted bench the same way twice', () => {
    const f: BenchFile = {
      kind: 'wizard-sim-bench', v: 1, name: 's', room: 'practice', players: 2, ticks: 180,
      setup: ['place 0 23 25.5', 'hold', 'spawn swarmer 6 27 19 5'], each: ['god', 'keep swarmer 6 27 19 5'], casts: ['fire+fire+fire/force@27,19'],
    };
    const run = () => {
      const r = createWorld(7, 2, { room: 'practice' }), drive = benchDriver(r, f);
      for (let k = 0; k < f.ticks; k++) step(r, drive(k));
      return hashWorld(r);
    };
    expect(run()).toBe(run());
  });
});
