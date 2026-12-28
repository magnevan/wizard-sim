import { describe, expect, it } from 'vitest';
import { animal, clearOf, live } from '../src/view3d/animals';

const LENGTHS = { stand: 4, peck: 3, walk: 0.8, run: 0.47, flutter: 0.8, scratch: 2.5, bathe: 5, graze: 4, chew: 3, trot: 0.6, hop: 0.9, crow: 2.2 };
const dice = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
/** A pen 6 u square round (0, 0). */
const pen = (x: number, y: number): boolean => Math.abs(x) < 3 && Math.abs(y) < 3;

describe('the animals of a yard', () => {
  it('walk about and do several things, and never leave the pen', () => {
    for (const kind of ['white-hen', 'cock', 'goat']) {
      const a = animal(kind, 0, 0, 0), rnd = dice(7), did = new Set<string>(); let far = 0;
      for (let i = 0; i < 60 * 120; i++) { live(a, 1 / 60, [], pen, LENGTHS, 2, rnd); did.add(a.move); far = Math.max(far, Math.hypot(a.x, a.y)); expect(pen(a.x, a.y)).toBe(true); }
      expect(did.has('walk')).toBe(true); expect(did.size).toBeGreaterThan(3); expect(far).toBeGreaterThan(1);
    }
  });
  it('run from a wizard who comes close, and settle again when they stand away', () => {
    const a = animal('brown-hen', 0, 0, 0), rnd = dice(3), wizard: [number, number] = [1.2, 0];
    for (let i = 0; i < 90; i++) live(a, 1 / 60, [wizard], pen, LENGTHS, 2, rnd);
    expect(Math.hypot(a.x - wizard[0], a.y)).toBeGreaterThan(1.8); expect(pen(a.x, a.y)).toBe(true);
    for (let i = 0; i < 180; i++) live(a, 1 / 60, [], pen, LENGTHS, 2, rnd);
    expect(['run', 'flutter']).not.toContain(a.move);
  });
  it('never stand in one another, also when a wizard drives them into a corner', () => {
    const all = [animal('white-hen', 0, 0, 0), animal('brown-hen', 0.8, 0, 0), animal('cock', 0, 0.8, 0)], rnd = dice(11); let least = 9;
    for (let i = 0; i < 600; i++) {
      for (const a of all) { const clear = clearOf(a, all, 0.4); live(a, 1 / 60, [[Math.max(-2, 2 - i / 60), 0.4]], (x, y) => clear(x, y) && pen(x, y), LENGTHS, 1.3, rnd); }
      for (const a of all) for (const b of all) if (a !== b) least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y));
    }
    expect(least).toBeGreaterThan(0.39);
  });
  it('stay put in a corner with no way out', () => {
    const a = animal('goat', 0, 0, 0), rnd = dice(5);
    for (let i = 0; i < 300; i++) live(a, 1 / 60, [[1, 0]], (x, y) => Math.hypot(x, y) < 0.2, LENGTHS, 2, rnd);
    expect(Math.hypot(a.x, a.y)).toBeLessThan(0.2);
  });
});
