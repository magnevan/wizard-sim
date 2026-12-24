import { describe, expect, it } from 'vitest';
import { groupsOf, pressAt, type Token } from '../src/key-caps';

const ROW: Token[] = [{ key: 'life' }, 'then', { key: 'shift' }, 'plus', { key: 'rmb', hold: true }];
describe("a prompt's keys (key-caps.ts)", () => {
  it('presses joined keys together and the rest in order, holds for longer, rests, and starts over', () => {
    expect(groupsOf(ROW)).toEqual([0, 1, 1]);
    expect(pressAt(ROW, 0.1).group).toBe(0);
    expect(pressAt(ROW, 0.5).group).toBe(1);
    expect(pressAt(ROW, 1.4)).toMatchObject({ group: 1 }); expect(pressAt(ROW, 1.4).k).toBeGreaterThan(0.8);
    expect(pressAt(ROW, 1.7).group).toBe(-1);
    expect(pressAt(ROW, 0.1 + 0.42 + 1.1 + 0.7).group).toBe(0);
  });
});
