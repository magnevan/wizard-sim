// Everything a browser keeps, in a file, and back.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeptRoad } from '@wizard-sim/sim';
import { addItems, itemsKept } from '../src/items-store';
import { journeys, keepJourney, type Journey } from '../src/journeys';
import { fileOf, fromFile } from '../src/save-file';
import { zipped } from '../src/zip';

const lands = vi.hoisted(() => new Map<string, unknown>());
vi.mock('../src/land-copies', () => ({ landCopy: async (id: string) => lands.get(id) ?? null, copyLand: async (id: string, l: unknown) => { lands.set(id, l); return true; } }));
const disk = new Map<string, string>();
beforeEach(() => { disk.clear(); lands.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); } }); });
afterEach(() => vi.unstubAllGlobals());
const L = 'landb1000001', land = { room: { id: L, markers: [] }, kit: {} };
const j = (id: string, at: string): Journey => ({ v: 1, id, at, land: L, me: 0, road: { seats: [], pack: {}, hour: 0 } as KeptRoad });

describe('a save in a file', () => {
  it('brings all of it to another browser, and takes nothing away there', async () => {
    addItems({ own: Object.fromEntries((await import('@wizard-sim/sim')).WEARS.slice(0, 2).map((x) => [x.id, 1])) });
    keepJourney(j('a', '2026-12-30T10:00:00Z')); lands.set(L, land);
    const file = await fileOf(), items = itemsKept();
    disk.clear(); lands.clear(); keepJourney(j('b', '2026-12-30T11:00:00Z'));
    expect(await fromFile(file)).toBe('Loaded 1 journey and 2 items.');
    expect([journeys().map((x) => x.id), itemsKept().own, lands.get(L)]).toEqual([['b', 'a'], items.own, land]);
    expect(await fromFile(file)).toBe('Nothing in that file is newer than what you have.');
  });
  it('that isn\'t one, or is nonsense inside, changes nothing', async () => {
    expect([await fromFile(new Uint8Array([1, 2, 3])), await fromFile(await zipped({ a: 1 })), await fromFile(await zipped(null))]).toEqual([null, null, null]);
    await fromFile(await zipped({ wizardSim: 1, items: { own: { toString: 1, x: 'y' }, worn: 7, once: 'a' }, journeys: [{ v: 1 }], opening: { v: 1, scenario: 'nowhere' }, lands: { [L]: 4 } }));
    expect([journeys(), itemsKept().own, lands.size]).toEqual([[], {}, 0]);
  });
});
