import { describe, expect, it } from 'vitest';
import { CLOUD_U } from '../src/world/kit-ground';
import { contactRows, useContact, withDrift } from '../src/world/lamp-bake';
import { MOOD_U } from '../src/world/mood';

describe('the drift shade, baked below the contact map', () => {
  it('finds the contact map\'s rows again from the whole picture\'s height, odd or even', () => {
    const bad: number[] = [];
    for (let h = 4; h <= 2048; h++) if (contactRows(withDrift(h)) !== h) bad.push(h);
    expect(bad).toEqual([]);
  });
  it('tells the shaders where the contact map ends and half a row', () => {
    useContact({ texture: null, height: 150 } as never, [10, 20, 200, 100]);
    expect(CLOUD_U.clHtK).toBe(MOOD_U.mdHtK);
    expect(MOOD_U.mdHtK.value.toArray()).toEqual([100 / 150, 0.5 / 150]);
    expect(MOOD_U.mdHBox.value.toArray()).toEqual([10, 20, 1 / 200, 1 / 100]);
  });
});
