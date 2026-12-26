/** The party's pack (pack.ts): caps, all-or-nothing taking, and that it is part of the state that rolls back and is hashed. */
import { describe, expect, it } from 'vitest';
import { createWorld, hashWorld, ITEMS, packGive, packHas, packSet, packTake, restore, snapshot } from '../src';
import { room } from './trip-walk';

describe('the pack', () => {
  it('sets out with what ITEMS says, on a road', () => {
    const w = room(2, undefined, 3, 'trip4');
    expect(ITEMS.map((t) => packHas(w, t.id))).toEqual(ITEMS.map((t) => t.start));
  });

  it('gives up to the cap and says how many fitted', () => {
    const w = room(1, undefined, 3, 'trip4');
    for (const { id, cap, start } of ITEMS) {
      expect(packGive(w, id, cap + 5)).toBe(cap - start);
      expect(packGive(w, id, 1)).toBe(0);
      expect(packHas(w, id)).toBe(cap);
    }
  });

  it('takes all or nothing', () => {
    const w = room(1, undefined, 3, 'trip4');
    packSet(w, 'bell', 2);
    expect(packTake(w, 'bell', 3)).toBe(false);
    expect(packHas(w, 'bell')).toBe(2);
    expect(packTake(w, 'bell', 2)).toBe(true);
    expect(packTake(w, 'bell')).toBe(false);
    packGive(w, 'bell', -1);
    expect(packTake(w, 'bell', -1)).toBe(false);
    expect(packHas(w, 'bell')).toBe(0);
  });

  it('leaves the count alone for what is no whole number', () => {
    const w = room(1, undefined, 3, 'trip');
    for (const n of [NaN, 0.5, 1.5, Infinity]) {
      packSet(w, 'bell', n);
      expect([packGive(w, 'bell', n), packTake(w, 'bell', n), packHas(w, 'bell')]).toEqual([0, false, 2]);
    }
  });

  it('is rolled back and hashed with the rest', () => {
    const w = room(1, undefined, 3, 'trip4'), was = snapshot(w), hash = hashWorld(w);
    packGive(w, 'coin', 7);
    expect(hashWorld(w)).not.toBe(hash);
    restore(w, was);
    expect(packHas(w, 'coin')).toBe(ITEMS[0].start);
    expect(hashWorld(w)).toBe(hash);
  });

  it('is nothing where a mode has none', () => {
    const w = createWorld(1, 1, { room: 'practice' });
    expect([packHas(w, 'coin'), packGive(w, 'coin', 3), packTake(w, 'coin', 0)]).toEqual([0, 0, false]);
  });
});
