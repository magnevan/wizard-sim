import { describe, expect, it } from 'vitest';
import { POCKET } from '@wizard-sim/sim';
import { Belt, numberKey } from '../src/belt';

const store = (at: string | null = null) => ({ at, getItem() { return this.at; }, setItem(_: string, v: string) { this.at = v; } });

describe('the number keys for things to use once', () => {
  it('are 1 for the flask and 2 for the salts until somebody changes them, and that is kept', () => {
    const s = store(), b = new Belt(s);
    expect([b.at(1), b.at(2), b.at(3), b.at(0)]).toEqual([POCKET.flask, POCKET.salts, 0, 0]);
    b.bind(POCKET.flask, 4); expect([b.at(1), b.at(4)]).toEqual([0, POCKET.flask]);
    b.bind(POCKET.flask, 2); expect([b.at(2), b.at(4)]).toEqual([POCKET.flask, POCKET.salts]);
    const again = new Belt(s); expect([again.keyOf(POCKET.flask), again.keyOf(POCKET.salts)]).toEqual([2, 4]);
  });
  it('are the usual ones with nothing sensible kept', () => { for (const at of ['{', 'null', '{"flask":9}', '[]']) expect(new Belt(store(at)).at(1)).toBe(POCKET.flask); });
  it('are 1 to 5, on the number block too', () => expect(['Digit1', 'Numpad5', 'Digit6', 'KeyV'].map(numberKey)).toEqual([1, 5, 0, 0]));
});
