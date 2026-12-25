// Which leafy arm by the infirmary's well a blow meets (view3d/vine-arms.ts).
import { describe, expect, it } from 'vitest';
import { limbMet } from '../src/view3d/vine-arms';

type Limbs = Parameters<typeof limbMet>[0];
const limb = (x: number, z: number, y = 1): Limbs[number] => ({ x, y, z }) as Limbs[number];
const all = (): boolean => true;

describe('the arm a blow meets', () => {
  const near = limb(1.5, 0), far = limb(2.2, 0.2), back = limb(-1, 0), high = limb(1, 0, 5);
  it('is the nearest one before the wizard within reach', () => {
    expect(limbMet([far, near, back, high], all, 0, 0, 0, 1, 0, 2.5, false)).toBe(near);
    expect(limbMet([limb(4, 0)], all, 0, 0, 0, 1, 0, 2.5, false)).toBeUndefined();
  });
  it('is behind them only for a blow that goes all the way round', () => {
    expect(limbMet([back], all, 0, 0, 0, 1, 0, 2.5, false)).toBeUndefined();
    expect(limbMet([back], all, 0, 0, 0, 1, 0, 2.5, true)).toBe(back);
  });
  it('is never one that has withered already', () => {
    expect(limbMet([near, far], (l) => l !== near, 0, 0, 0, 1, 0, 2.5, false)).toBe(far);
  });
});
