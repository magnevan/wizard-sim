import { describe, expect, it } from 'vitest';
import { WaitMeter } from '../src/wait-ring';

describe('the ring round the cursor', () => {
  it('fills evenly from nothing to full over the wait', () => {
    const m = new WaitMeter(), at = [0, 1, 2, 3, 4].map((t) => m.update(2, 4 - t, t));
    expect(at).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
  it('steps back, not to nothing, when another rune is queued', () => {
    const m = new WaitMeter();
    m.update(2, 2, 0);
    expect(m.update(2, 1, 1)).toBe(0.5);
    expect(m.update(2, 3, 1)).toBe(0.25);
  });
  it('starts over for the runes that only add strength, and leaves out a wait too short to see', () => {
    const m = new WaitMeter();
    m.update(2, 1, 0);
    expect(m.update(1, 2, 1)).toBe(0);
    expect(m.update(0, 0, 3)).toBe(-1);
    expect(m.update(2, 0.05, 4)).toBe(-1);
    expect([m.update(2, 1, 4), m.update(2, 0.5, 4.5)]).toEqual([0, 0.5]); // unless a rune queued after makes it longer
  });
});
