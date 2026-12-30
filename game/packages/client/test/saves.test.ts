// The campaign save: forward only, only for campaign chapters, and a checkpoint (never a snapshot).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROUTE, createWorld, partyOf } from '@wizard-sim/sim';
import { SaveWatch, loadSave, progressOf, writeSave } from '../src/saves';
import { campaignPlace } from '../src/journeys';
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
  const opening = scenarioById('opening')!, practice = scenarioById('practice')!;

  it('records the furthest checkpoint passed, and replaying from the start never loses it', () => {
    expect(loadSave()).toBeNull();
    expect(writeSave(opening, 'start')).toBe(true);
    expect(writeSave(opening, 'infirmary-free')).toBe(true);
    expect(writeSave(opening, 'start')).toBe(false);
    expect(loadSave()?.checkpoint).toBe('infirmary-free');
    expect(progressOf('opening', 'infirmary-lit')).toBeGreaterThan(progressOf('opening', 'infirmary-free'));
  });

  it('a save from when the route gave more Sigil and Life continues with what it gives now', () => {
    writeSave(opening, 'battery', { v: 1, pools: { sigil: 3, life: 2, fire: 2 } });
    expect(loadSave()?.party?.pools).toEqual({ sigil: ROUTE.sigil, life: ROUTE.life, fire: 2 });
    store.clear();
    writeSave(opening, 'battery', { v: 1, pools: { sigil: 3, life: 4 }, free: true });
    expect(loadSave()?.party?.pools).toEqual({ sigil: 3, life: 4 });
  });

  it('saves campaign chapters only', () => {
    expect(writeSave(practice, 'start')).toBe(false);
    expect(loadSave()).toBeNull();
  });

  it('a watch writes what the world says it has passed, once per change', () => {
    const watch = new SaveWatch(() => opening);
    const w = createWorld(1, 1, { room: 'opening', checkpoint: 'infirmary-free' });
    watch.update(w.mode.reached?.(w), partyOf(w));
    expect(loadSave()?.checkpoint).toBe('infirmary-free');
    expect(loadSave()?.party).toEqual(partyOf(w)); // Continue starts with what the party had
    store.clear();
    watch.update(w.mode.reached?.(w)); // no change: no write
    expect(loadSave()).toBeNull();
  });

  it('whoever has come to the end and sets out again has a new save', () => {
    const watch = new SaveWatch(() => opening);
    watch.update('court'); watch.update('end'); watch.update('court'); // (a step back in the same game is none)
    expect(campaignPlace()?.at).toBe('end');
    watch.reset(); watch.update('end'); expect(campaignPlace()?.at).toBe('end');
    watch.reset(); watch.update('courtyard'); expect(campaignPlace()).toMatchObject({ scenario: 'opening', at: 'courtyard' });
    watch.update('battery'); watch.reset(); watch.update('courtyard'); expect(campaignPlace()?.at).toBe('battery');
  });

  it('no storage (a private window) means no save, not an error', () => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
    expect(() => writeSave(opening, 'infirmary-free')).not.toThrow();
    expect(loadSave()).toBeNull();
  });
});
