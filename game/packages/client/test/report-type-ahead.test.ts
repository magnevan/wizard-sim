/** The report box's type-ahead: the text kept from the keys pressed while the box still loads (lazy-panels.ts). */
import { expect, test } from 'vitest';
import { typeAhead } from '../src/lazy-panels';

type Key = Parameters<typeof typeAhead>[1];
const key = (k: string, mods: { ctrl?: boolean; meta?: boolean; shift?: boolean; altGr?: boolean; composing?: boolean } = {}): Key => ({
  key: k, ctrlKey: !!mods.ctrl, metaKey: !!mods.meta, shiftKey: !!mods.shift, isComposing: !!mods.composing,
  getModifierState: (m: string) => m === 'AltGraph' && !!mods.altGr,
});
const typed = (keys: Key[]) => keys.reduce((text, k) => typeAhead(text, k) ?? text, '');

test('characters, digits and spaces are kept in order', () => {
  expect(typed([...'Maul 2 x'].map((c) => key(c)))).toBe('Maul 2 x');
});

test('Backspace removes one character, a whole emoji too, and nothing from an empty box', () => {
  expect(typed([key('a'), key('😀'), key('Backspace')])).toBe('a');
  expect(typed([key('Backspace'), key('b')])).toBe('b');
});

test('Shift+Enter starts a line; a plain Enter is taken and changes nothing', () => {
  expect(typed([key('a'), key('Enter', { shift: true }), key('b')])).toBe('a\nb');
  expect(typeAhead('a', key('Enter'))).toBe('a');
});

test('keys the field would not take are left alone', () => {
  for (const k of [key('F5'), key('Tab'), key('ArrowLeft'), key('Shift'), key('Dead'), key('r', { ctrl: true }), key('v', { meta: true }), key('a', { composing: true })]) {
    expect(typeAhead('x', k), k.key).toBeNull();
  }
});

test('AltGr characters arrive with Ctrl held and are kept', () => {
  expect(typeAhead('a', key('@', { ctrl: true, altGr: true }))).toBe('a@');
});
