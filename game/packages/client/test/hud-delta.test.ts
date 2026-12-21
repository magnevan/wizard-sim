import { describe, expect, it } from 'vitest';
import { BIND } from '@wizard-sim/sim';
import { BarDelta, DELTA } from '../src/bar-delta';
import { orderSlots } from '../src/slot-order';

const run = (b: BarDelta, k: number, secs: number, hz: number): void => { for (let i = 0; i < secs * hz; i++) b.step(k, 1 / hz); };

describe('bar delta cues', () => {
  it('snaps on first sight', () => {
    const b = new BarDelta(); b.step(0.6, 0.016);
    expect([b.fill, b.chunk, b.lead]).toEqual([0.6, 0.6, 0.6]);
  });
  it('a loss leaves a chunk at the old value, holds it, then drains it to the fill', () => {
    const b = new BarDelta(); b.step(1, 0.016);
    b.step(0.5, 0.016);
    run(b, 0.5, 0.3, 60);
    expect(b.fill).toBeLessThan(0.55);
    expect(b.chunk).toBeGreaterThan(0.95); // still waiting
    run(b, 0.5, 1.5, 60);
    expect(b.chunk).toBe(b.fill);
    expect(b.fill).toBe(0.5);
    expect(b.moving).toBe(false);
  });
  it('a gain puts a lead at the new value and the fill catches up', () => {
    const b = new BarDelta(); b.step(0.2, 0.016);
    b.step(0.8, 0.016);
    expect(b.lead).toBe(0.8);
    expect(b.fill).toBeLessThan(0.8);
    run(b, 0.8, 2, 60);
    expect(b.fill).toBe(0.8); expect(b.lead).toBe(0.8);
  });
  it('flashes on a big change only, and the flash fades', () => {
    const b = new BarDelta(); b.step(1, 0.016);
    b.step(0.97, 0.016); expect(b.flash).toBe(0);
    b.step(0.5, 0.016); expect(b.flash).toBeGreaterThan(0.9); expect(b.flashSign).toBe(-1);
    run(b, 0.5, DELTA.flash + 0.1, 60); expect(b.flash).toBe(0);
  });
  it('lands in the same place at 30 and 144 frames a second', () => {
    const a = new BarDelta(), c = new BarDelta(); a.step(1, 0.01); c.step(1, 0.01);
    a.step(0.4, 1 / 30); c.step(0.4, 1 / 144);
    run(a, 0.4, 0.3, 30); run(c, 0.4, 0.3, 144);
    expect(Math.abs(a.fill - c.fill)).toBeLessThan(0.02);
    expect(Math.abs(a.chunk - c.chunk)).toBeLessThan(0.02);
  });
  it('a frame that stalls does not skip the animation, and forgetting snaps', () => {
    const b = new BarDelta(); b.step(1, 0.016); b.step(0.2, 5);
    expect(b.chunk).toBeGreaterThan(0.9);
    b.forget(); b.step(0.7, 0.016); expect(b.fill).toBe(0.7); expect(b.chunk).toBe(0.7);
  });
});

describe('binding order', () => {
  it('puts held first, cooling longest-first, then free, so a finishing ring becomes free where it stands', () => {
    const out = orderSlots([[BIND.cooling, 10], [BIND.free, 0], [BIND.turret, 0], [BIND.cooling, 90], [BIND.cooling, 40]]);
    expect(out.map(([k, t]) => `${k}:${t}`)).toEqual([`${BIND.turret}:0`, `${BIND.cooling}:90`, `${BIND.cooling}:40`, `${BIND.cooling}:10`, `${BIND.free}:0`]);
    const after = orderSlots([[BIND.free, 0], [BIND.turret, 0], [BIND.cooling, 90], [BIND.cooling, 40], [BIND.free, 0]]);
    expect(after.findIndex(([k]) => k === BIND.free)).toBe(3); // the ring that was 4th is still 4th
  });
});
