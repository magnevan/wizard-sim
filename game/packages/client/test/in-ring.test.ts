import { expect, it } from 'vitest';
import { inRing } from '../src/world/kit-render';

/** Every edge of the ring, one after another. */
const plain = (x: number, y: number, ring: number[][]): boolean => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

it('says whether a point is in a ring as a look at every edge does, on the rows, at corners and outside too', () => {
  const star = Array.from({ length: 90 }, (_, k) => { const a = (k / 90) * 2 * Math.PI, r = 85 + 15 * Math.sin(a * 7); return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; });
  const wrong: string[] = [];
  let within = 0;
  for (const ring of [star, [[0, 0], [8, 0], [8, 4], [4, 4], [4, 8], [0, 8]]]) for (let x = -5; x < 205; x += 1.7) for (const y of [...Array.from({ length: 60 }, (_, k) => k * 3.5 - 4), ...ring.map((p) => p[1])]) {
    const is = plain(x, y, ring); if (is) within++;
    if (inRing(x, y, ring) !== is) wrong.push(`${x}, ${y}`);
  }
  expect(within).toBeGreaterThan(1000);
  expect(wrong).toEqual([]);
});
