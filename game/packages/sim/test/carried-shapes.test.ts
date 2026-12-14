import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { KIND, createWorld } from '../src';
import { compile } from '../src/compile';
import { channelTick } from '../src/effects';

// A beam carrying Lightning jumps on to the nearest other body (design/2026-12-10-beam-lightning-chains);
// rings and bursts carry no Chain or Burst, Ice's included (design/2026-12-10-no-chain-burst-on-rings, design/2026-12-10-ice-rings-no-spread).
function beam(q: Element[], ticks: number): { target: number; neighbour: number; zaps: number } {
  const w = createWorld(1, 1, { dummies: false });
  const b = w.bodies;
  b.x[0] = 0; b.y[0] = 0;
  const put = (i: number, x: number, y: number): void => { b.kind[i] = KIND.dummy; b.team[i] = 2; b.x[i] = x; b.y[i] = y; b.r[i] = 0.5; b.hp[i] = b.maxHp[i] = 400; };
  // the beam runs along +x into the target; the neighbour stands 2 u to its side, off the beam
  put(4, 5, 0); put(5, 5, 2);
  const spec = compile(q, 'force');
  expect(spec.shape).toBe('beam');
  for (let t = 0; t < ticks; t++) { w.seats.chanTicks[0] = t; channelTick(w, 0, spec, 0); }
  return { target: 400 - b.hp[4], neighbour: 400 - b.hp[5], zaps: w.events.filter((e) => e.kind === 'zap').length };
}

describe('a beam carrying Lightning', () => {
  it('jumps on to the nearest other body, once every beamModEvery', () => {
    const r = beam(['arcane', 'fire', 'fire', 'lightning'], 60);
    expect(compile(['arcane', 'fire', 'fire', 'lightning'], 'force').mod).toBe('chain');
    expect(r.target).toBeGreaterThan(0);
    expect(r.neighbour).toBeGreaterThan(0);
    expect(r.zaps).toBe(2); // at ticks 0 and 30
  });
  it('a plain Arcane beam leaves the neighbour alone', () => {
    const r = beam(['arcane', 'fire'], 60);
    expect(r.target).toBeGreaterThan(0);
    expect(r.neighbour).toBe(0);
    expect(r.zaps).toBe(0);
  });
});

describe('rings and bursts carry no Chain or Burst', () => {
  it('a ring or burst compiles no chain or burst mod', () => {
    const cases: [Element[], 'area' | 'conjure'][] = [
      [['arcane', 'cold', 'lightning'], 'area'], [['arcane', 'arcane', 'lightning'], 'area'], [['earth', 'arcane'], 'area'],
      [['fire', 'lightning'], 'area'], [['lightning', 'arcane'], 'area'], [['earth', 'ice', 'arcane'], 'conjure'],
      [['fire', 'arcane'], 'conjure'], [['cold', 'lightning'], 'conjure'],
    ];
    const bad = cases.filter(([q, c]) => { const m = compile(q, c).mod; return m === 'chain' || m === 'burst'; }).map(([q, c]) => `${q.join('+')}/${c}`);
    expect(bad).toEqual([]);
  });
  it("Ice's ring and burst have none either, and the other shape changes stay", () => {
    expect(compile(['ice', 'lightning'], 'area').mod).toBe(null);
    expect(compile(['ice', 'arcane'], 'area').mod).toBe(null);
    expect(compile(['ice', 'ice', 'arcane'], 'conjure').mod).toBe(null);
    expect(compile(['ice', 'water'], 'area').mod).toBe('push');
    expect(compile(['ice', 'cold'], 'area').mod).toBe('shatter');
    expect(compile(['earth', 'water'], 'area').mod).toBe('push');
  });
  it('missiles and beams still carry them', () => {
    expect(compile(['earth', 'lightning'], 'force').mod).toBe('chain');
    expect(compile(['earth', 'arcane'], 'force').mod).toBe('burst');
  });
});
