/** Lists whose numbers are written by hand: two branches that each take the next free one merge without a conflict, and a sound or a view then answers the wrong thing. */
import { describe, expect, it } from 'vitest';
import { ARCH, EV, MOMENTS } from '../src/index';

/** The names that share a number with another. */
const twice = (all: readonly (readonly [string, number])[]): string[] => all.filter(([, n], i) => all.some(([, m], j) => j !== i && m === n)).map(([k, n]) => `${k} ${n}`);
describe('every number in a list written by hand', () => {
  it('belongs to one note, one kind of body, one held moment', () => {
    expect(twice(Object.entries(EV))).toEqual([]);
    expect(twice(Object.entries(ARCH))).toEqual([]);
    expect(twice(Object.entries(MOMENTS).map(([k, m]) => [k, m.id] as const))).toEqual([]);
  });
});
