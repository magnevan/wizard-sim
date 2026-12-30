/** Lists whose numbers are written by hand: two branches that each take the next free one merge without a conflict, and a sound or a view then answers the wrong thing. */
import { describe, expect, it } from 'vitest';
import { ARCH, EV, MAX_SEATS, MOMENTS, ONCE_LENT, POCKET, WEARS, newMoment, pocketBit, seenAt } from '../src/index';
import { WORN_AT } from '../src/worn';

/** The names that share a number with another. */
const twice = (all: readonly (readonly [string, number])[]): string[] => all.filter(([, n], i) => all.some(([, m], j) => j !== i && m === n)).map(([k, n]) => `${k} ${n}`);
describe('every number in a list written by hand', () => {
  it('belongs to one note, one kind of body, one held moment', () => {
    expect(twice(Object.entries(EV))).toEqual([]);
    expect(twice(Object.entries(ARCH))).toEqual([]);
    expect(twice(Object.entries(MOMENTS).map(([k, m]) => [k, m.id] as const))).toEqual([]);
  });
  it('leaves room for every held moment, past the 32 bits of one number too', () => {
    const at = (id: number): string => seenAt(id).join(' ');
    expect(new Set(Array.from({ length: 100 }, (_, id) => at(id))).size).toBe(100);
    const n = newMoment(MAX_SEATS).n;
    for (const { id } of Object.values(MOMENTS)) expect(seenAt(id)[0]).toBeLessThan(n.length);
  });
  it('fits where a player\'s items are kept: two bits each below what is worn, and a bit each for what is used once', () => {
    // (one item more needs a second word, sent and kept: worn.ts ownsWord, client items-store.ts)
    expect(WEARS.length * 2).toBeLessThanOrEqual(WORN_AT);
    for (const k of Object.values(POCKET)) expect(pocketBit(k)).toBeLessThan(1 << ONCE_LENT);
  });
});
