import { describe, expect, it, vi } from 'vitest';
import { CAMP_PRESS, CAMP_SAY, POCKET, POCKET_WORD, createWorld } from '@wizard-sim/sim';
import { room } from '../../sim/test/trip-walk';
import { Belt, numberKey } from '../src/belt';
import { KeyboardMouse } from '../src/input';

const store = (at: string | null = null) => ({ at, getItem() { return this.at; }, setItem(_: string, v: string) { this.at = v; } });

describe('the number keys for things to use once', () => {
  it('are 1 for the flask and 2 for the salts until somebody changes them, and that is kept', () => {
    const s = store(), b = new Belt(s);
    expect([b.at(1), b.at(2), b.at(3), b.at(0)]).toEqual([POCKET.flask, POCKET.salts, POCKET.chalk, 0]);
    b.bind(POCKET.flask, 5); expect([b.at(1), b.at(5)]).toEqual([0, POCKET.flask]);
    b.bind(POCKET.flask, 2); expect([b.at(2), b.at(5)]).toEqual([POCKET.flask, POCKET.salts]);
    const again = new Belt(s); expect([again.keyOf(POCKET.flask), again.keyOf(POCKET.salts)]).toEqual([2, 5]);
  });
  it('are the usual ones with nothing sensible kept', () => { for (const at of ['{', 'null', '{"flask":9}', '[]']) expect(new Belt(store(at)).at(1)).toBe(POCKET.flask); });
  it('are 1 to 5, on the number block too', () => expect(['Digit1', 'Numpad5', 'Digit6', 'KeyV'].map(numberKey)).toEqual([1, 5, 0, 0]));
});

describe('a number key in play', () => {
  const page = () => {
    const on: Record<string, (e: unknown) => void> = {};
    vi.stubGlobal('addEventListener', (t: string, f: (e: unknown) => void) => { on[t] = f; });
    const km = new KeyboardMouse({ addEventListener: () => {} } as unknown as HTMLElement, { screenToWorld: () => ({ x: 5, y: 0 }), bodyUnder: () => -1, offBody: () => 9 } as never);
    vi.unstubAllGlobals();
    return { km, key: (code: string, more = {}) => on.keydown({ code, ...more }) };
  };
  const road = () => { const w = room(1, undefined, 3, 'trip4'); w.items!.once[0] = POCKET.flask; return w; };
  it('says the thing on it, once, by who carries it', () => {
    const { km, key } = page(), w = road(); key('Digit1');
    expect(km.sample(w, 0)).toMatchObject({ press0: CAMP_PRESS, press1: CAMP_SAY.wear, aimX: POCKET_WORD + POCKET.flask });
    expect(km.sample(w, 0).press0).toBe(0);
    key('Digit2'); expect(km.sample(w, 0).press0).toBe(0);
  });
  it('says nothing where there are no items, in a panel\'s box, or while it gives a thing its key', () => {
    const { km, key } = page(), bare = createWorld(3, 1, { room: 'sanctum' });
    key('Digit1'); const inp = km.sample(bare, 0); expect([inp.press0, inp.aimX]).not.toContain(POCKET_WORD + POCKET.flask); expect(inp.press0).toBe(0);
    key('Digit1', { target: { matches: () => true } }); expect(km.sample(road(), 0).press0).toBe(0);
    km.number = () => true; key('Digit1'); expect(km.sample(road(), 0).press0).toBe(0);
  });
});
