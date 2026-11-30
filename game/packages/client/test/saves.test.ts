// The campaign save: forward only, only for campaign chapters, and a checkpoint (never a snapshot).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createWorld, partyOf } from '@wizard-sim/sim';
import { SaveWatch, loadSave, progressOf, writeSave } from '../src/saves';
import { scenarioById } from '../src/scenarios';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
  };
});
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

describe('the campaign save', () => {
  const infirmary = scenarioById('infirmary')!, practice = scenarioById('practice')!;

  it('records the furthest checkpoint passed, and replaying from the start never loses it', () => {
    expect(loadSave()).toBeNull();
    expect(writeSave(infirmary, 'start')).toBe(true);
    expect(writeSave(infirmary, 'free')).toBe(true);
    expect(writeSave(infirmary, 'start')).toBe(false);
    expect(loadSave()?.checkpoint).toBe('free');
    expect(progressOf('infirmary', 'lit')).toBeGreaterThan(progressOf('infirmary', 'free'));
  });

  it('saves campaign chapters only', () => {
    expect(writeSave(practice, 'start')).toBe(false);
    expect(loadSave()).toBeNull();
  });

  it('a watch writes what the world says it has passed, once per change', () => {
    const watch = new SaveWatch(() => infirmary);
    const w = createWorld(1, 1, { room: 'infirmary', checkpoint: 'free' });
    watch.update(w.mode.reached?.(w), partyOf(w));
    expect(loadSave()?.checkpoint).toBe('free');
    expect(loadSave()?.party).toEqual(partyOf(w)); // Continue starts with what the party had
    store.clear();
    watch.update(w.mode.reached?.(w)); // no change: no write
    expect(loadSave()).toBeNull();
  });

  it('no storage (a private window) means no save, not an error', () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(() => writeSave(infirmary, 'free')).not.toThrow();
    expect(loadSave()).toBeNull();
  });
});
