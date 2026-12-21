import { describe, expect, it } from 'vitest';
import { rampAt, rampHugs, rampOpen } from '../src/world/kit-ramp';

// The opening's switchback (kit-opening.json): the upper ramp runs +x down from 0 to -4.25 m across y 242..246; the
// wall along y = 247 (top -4.25, foot -8.5) lies a unit beyond its end side, its lower floor away from the ramp.
const upper = { x: 577, y: 242, x2: 577, y2: 246, dx: 1, dy: 0, len: 35.4, h: 0, low: -4.25 };
// the lower ramp runs -x down from -4.25 to -8.5 across y 248..252, the same wall a unit beyond its start side, its lower floor toward it
const lower = { x: 615, y: 248, x2: 615, y2: 252, dx: -1, dy: 0, len: 35.4, h: -4.25, low: -8.5 };
const wall = Array.from({ length: 19 }, (_, i) => ({ p: 'edge.parapet.straight', x: 576 + 2 * i, y: 247, x2: 578 + 2 * i, y2: 247, h: -4.25, low: -8.5 }));

describe('ramps against walls (kit-ramp.ts)', () => {
  it('rides on the wall beyond its end side', () => {
    const [a, b] = rampHugs(upper, wall);
    expect(a).toBeNull();
    expect(b?.kind).toBe('drop');
    expect(b?.d).toBeCloseTo(1);
    expect(b?.floor).toBe(-4.25);
    expect(b!.secs.length).toBeGreaterThan(10);
  });
  it('runs down along the wall beside its start side', () => {
    const [a, b] = rampHugs(lower, wall);
    expect(b).toBeNull();
    expect(a?.kind).toBe('rise');
    expect(a?.floor).toBe(-8.5);
  });
  it('finds a side with nothing along it open', () => {
    expect(rampOpen(upper, wall, [{ pts: [[577, 242], [612, 242]] }])).toEqual([false, false]);
    expect(rampOpen(lower, wall, [])).toEqual([false, true]);
  });
  it('slopes from its head to its foot', () => {
    expect(rampAt(upper, 0)).toBe(0);
    expect(rampAt(upper, 35.4)).toBeCloseTo(-4.25);
    expect(rampAt(upper, 100)).toBeCloseTo(-4.25);
  });
});
