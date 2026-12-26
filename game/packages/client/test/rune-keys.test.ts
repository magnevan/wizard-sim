import { describe, expect, it } from 'vitest';
import { rules } from '@wizard-sim/rules';
import { KEYS, RuneKeys, defaultLayout, type KeyStore } from '../src/rune-keys';

const memory = (): KeyStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe('rune keys', () => {
  it('starts as the rules lay the keys out', () => {
    const k = new RuneKeys(memory());
    for (const el of rules.BASE) { expect(k.elementAt(rules.ELEMENTS[el].key)).toBe(el); expect(k.keyOf(el)).toBe(rules.ELEMENTS[el].key); }
    expect(k.isDefault()).toBe(true);
  });

  it('swaps two runes and keeps every key one rune', () => {
    const k = new RuneKeys(memory());
    k.swap('R', 'F');
    expect(k.elementAt('R')).toBe('fire');
    expect(k.elementAt('F')).toBe('cold');
    expect(k.keyOf('fire')).toBe('R');
    expect(new Set(KEYS.map((x) => k.elementAt(x)).filter(Boolean)).size).toBe(9);
    expect(k.isDefault()).toBe(false);
    k.swap('R', 'R'); k.swap('R', 'Z'); // nothing to do
    expect(k.elementAt('R')).toBe('fire');
  });

  it('moves a rune to T, leaving its old key empty, and keeps that', () => {
    const s = memory();
    const k = new RuneKeys(s);
    expect(k.elementAt('T')).toBeUndefined();
    k.swap('G', 'T');
    expect(k.elementAt('T')).toBe('earth');
    expect(k.elementAt('G')).toBeUndefined();
    const again = new RuneKeys(s);
    expect(again.keyOf('earth')).toBe('T');
    expect(again.elementAt('G')).toBeUndefined();
    expect(again.isDefault()).toBe(false);
    again.swap('T', 'G');
    expect(again.isDefault()).toBe(true);
  });

  it('reads a layout saved before there was a T', () => {
    const s = memory();
    s.setItem('wizard-sim.rune-keys.v1', JSON.stringify({ ...defaultLayout(), Q: 'earth', G: 'water' }));
    const k = new RuneKeys(s);
    expect(k.elementAt('Q')).toBe('earth');
    expect(k.elementAt('T')).toBeUndefined();
  });

  it('persists a swap and reads it back', () => {
    const s = memory();
    new RuneKeys(s).swap('Q', 'G');
    const again = new RuneKeys(s);
    expect(again.elementAt('Q')).toBe('earth');
    expect(again.elementAt('G')).toBe('water');
  });

  it('resets to the default and forgets the save', () => {
    const s = memory();
    const k = new RuneKeys(s);
    k.swap('A', 'D');
    k.reset();
    expect(k.isDefault()).toBe(true);
    expect(s.data.size).toBe(0);
    expect(new RuneKeys(s).isDefault()).toBe(true);
  });

  it('drops a damaged or impossible save', () => {
    for (const bad of ['not json', '{}', JSON.stringify({ ...defaultLayout(), Q: 'fire' })]) {
      const s = memory();
      s.setItem('wizard-sim.rune-keys.v1', bad);
      expect(new RuneKeys(s).isDefault()).toBe(true);
    }
  });

  it('counts changes, for views that redraw only on one', () => {
    const k = new RuneKeys(memory());
    const v = k.version;
    k.swap('Q', 'W');
    expect(k.version).toBe(v + 1);
  });
});
