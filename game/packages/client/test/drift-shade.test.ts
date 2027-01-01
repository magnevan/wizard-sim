import { describe, expect, it } from 'vitest';
import { CLOUD_U } from '../src/world/kit-ground';
import { contactRows, noContact, useContact, withDrift } from '../src/world/lamp-bake';
import { NOISE_CELLS, noiseTable } from '../src/world/drift-shade';
import { MOOD_U } from '../src/world/mood';

describe('the drift shade, baked below the contact map', () => {
  it('finds the contact map\'s rows again from the whole picture\'s height, odd or even', () => {
    const bad: number[] = [];
    for (let h = 4; h <= 2048; h++) if (contactRows(withDrift(h)) !== h) bad.push(h);
    expect(bad).toEqual([]);
  });
  it('tells the shaders where the contact map ends and half a row', () => {
    useContact({ texture: null, height: 150 + 256 } as never, [10, 20, 200, 100]);
    expect(CLOUD_U.clHtK).toBe(MOOD_U.mdHtK);
    expect(MOOD_U.mdHtK.value.toArray()).toEqual([100 / 406, 0.5 / 406, 150 / 406, 150]);
    expect(MOOD_U.mdHBox.value.toArray()).toEqual([10, 20, 1 / 200, 1 / 100]);
  });
  it('goes back to the noise table alone without a contact map', () => {
    noContact();
    expect(MOOD_U.mdHeight.value).toBe(noiseTable());
    expect(MOOD_U.mdHtK.value.w).toBe(0);
  });
  it('holds the four corners of each cell, shared with the cells beside it and round its edges, evenly spread', () => {
    const px = noiseTable().image.data as Uint8Array, at = (x: number, y: number, k: number) => px[(((y + NOISE_CELLS) % NOISE_CELLS) * NOISE_CELLS + ((x + NOISE_CELLS) % NOISE_CELLS)) * 4 + k];
    let bad = 0, sum = 0;
    for (let y = 0; y < NOISE_CELLS; y++) for (let x = 0; x < NOISE_CELLS; x++) {
      if (at(x, y, 1) !== at(x + 1, y, 0) || at(x, y, 2) !== at(x, y + 1, 0) || at(x, y, 3) !== at(x + 1, y + 1, 0)) bad++;
      sum += at(x, y, 0);
    }
    expect(bad).toBe(0);
    expect(sum / NOISE_CELLS ** 2 / 255).toBeCloseTo(0.5, 1);
  });
});
