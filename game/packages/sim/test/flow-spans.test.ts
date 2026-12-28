import { describe, expect, it } from 'vitest';
import { currentOf } from '../src/flow';

/** A river 12 u wide down a room of 60 x 60 u, with a bridge of 8 u over it, laid at `a`. */
const room = (a: number) => {
  const [ux, uy, long, wide] = [Math.cos(a), Math.sin(a), 9, 4];
  const on = (x: number, y: number) => Math.abs(x * ux + y * uy) <= long && Math.abs(y * ux - x * uy) <= wide;
  const terrain = Array.from({ length: 120 }, (_, j) => Array.from({ length: 120 }, (_, i) => { const x = (i + 0.5) / 2 - 30, y = (j + 0.5) / 2 - 30; return Math.abs(x) < 6 && !on(x, y) ? '~' : '.'; }).join(''));
  return { propRock: [], terrain, spans: [[0, 0, ux, uy, long, wide]] };
};

describe('a river under a bridge at an angle', () => {
  it.each([0, 0.35, -0.6])('runs on from one side to the other (%s rad)', (a) => {
    const c = currentOf(room(a)), at = (x: number, y: number) => Math.floor(y + 30) * c.nx + Math.floor(x + 30);
    for (const x of [-3, 0, 3]) expect(c.under[at(x, 0)]).toBe(1);
    expect(c.under[at(-8, 0)]).toBe(0);
    for (const x of [-3, 0, 3]) expect(Math.sign(c.y[at(x, 0)])).toBe(Math.sign(c.y[at(x, 20)]));
    expect(Math.abs(c.y[at(0, 0)])).toBeGreaterThan(0.3);
  });
});
