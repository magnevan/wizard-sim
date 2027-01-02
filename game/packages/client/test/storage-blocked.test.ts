// A browser that blocks a page's storage (Chrome's "block all cookies", a sandboxed frame) throws at the mere mention of localStorage.
import { afterEach, expect, it, vi } from 'vitest';

const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
afterEach(() => { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete (globalThis as { localStorage?: Storage }).localStorage; });

it('the rune keys and the pins do without storage where it is blocked', async () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Access is denied for this document.', 'SecurityError'); } });
  vi.resetModules();
  const { runeKeys } = await import('../src/rune-keys'), { loadSpots, saveSpots } = await import('../src/spot-pins');
  expect(runeKeys.elementAt('Q')).toBeTruthy();
  saveSpots([]);
  expect(loadSpots()).toEqual([]);
});
