/** The light in the necromancer's lantern while the fight stands still (view3d/grave-magic.ts). */
import { describe, expect, it } from 'vitest';
import { MOMENTS } from '@wizard-sim/sim';
import { afterwards, lampPower } from '../src/view3d/grave-magic';

describe("the necromancer's lantern", () => {
  it('fills with the souls it draws in, and has given them away as the moment ends', () => {
    expect(lampPower(false, 0)).toBe(0);
    expect(lampPower(false, 2.4)).toBeGreaterThan(3 * lampPower(false, 0.8));
    expect(lampPower(false, MOMENTS.knights.s)).toBeLessThan(0.5 * lampPower(false, 2.6));
  });
  it('sends out its wave also when the call is cut short', () => {
    expect(afterwards(false, 0.4)).toBe(afterwards(false, 1.9));
    expect(afterwards(false, 0.4)).toBeGreaterThan(2.5);
    expect(afterwards(false, 3.2)).toBe(3.2);
    expect(afterwards(true, 1)).toBe(1);
  });
  it('all but goes out when nobody comes, and burns up again before the end', () => {
    expect(lampPower(true, 2.05)).toBeLessThan(0.1);
    expect(lampPower(true, 2.45)).toBeGreaterThan(0.5);
    expect(lampPower(true, MOMENTS.alone.s)).toBeGreaterThan(0.1);
  });
});
