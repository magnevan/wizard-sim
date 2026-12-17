import { describe, expect, it } from 'vitest';
import { CATEGORIES, type Census } from '../src/census';
import { cellText, compareRows, loadSpots, makeSpot, MAX_SPOTS, saveSpots, STORE_KEY, type Spot } from '../src/spot-pins';

const census = (foliage: number): Census => {
  const by = Object.fromEntries(CATEGORIES.map((c) => [c, { walked: 0, updated: 0 }])) as Census['by'];
  by.foliage = { walked: foliage, updated: foliage };
  by.walls = { walked: 100, updated: 120 };
  return { walked: foliage + 100, updated: foliage + 120, by };
};

const spot = (id: number, foliage: number, colour: number): Spot => makeSpot(id, {
  label: '', build: 'abc 1', room: 'opening', at: [10.04, 20.06], frames: 120,
  split: { frame: colour + 3, 'colour pass': colour, matrices: 0 }, gpu: { 'colour pass': colour / 2 },
  nodes: census(foliage), draws: null,
  costs: new Map([['cat:foliage', { cpu: { mean: 1.234, pm: 0.2 }, gpu: null, calls: 5, tris: 900, frames: 264 }], ['cat:props', 'stopped']]),
}, new Date('2026-12-17T00:00:00Z'));

describe('spot pins', () => {
  it('keeps the categories present, the costs measured and a default label', () => {
    const s = spot(3, 40, 5);
    expect(s.label).toBe('spot 3');
    expect(s.at).toEqual([10, 20.1]);
    expect(Object.keys(s.census).sort()).toEqual(['foliage', 'walls']);
    expect(s.costs).toEqual({ 'cat:foliage': { cpu: 1.23, cpuPm: 0.2, gpu: null, calls: 5, tris: 900 } });
  });

  it('compares pins row by row, leaving out rows empty everywhere', () => {
    const rows = compareRows([spot(1, 40, 5), spot(2, 340, 7)]);
    const find = (g: string, l: string) => rows.find((r) => r.group === g && r.label === l);
    expect(find('CPU ms', 'colour pass')?.values).toEqual([5, 7]);
    expect(find('CPU ms', 'matrices')).toBeUndefined();
    expect(find('nodes', 'foliage')?.values).toEqual([40, 340]);
    expect(find('cost CPU ms', 'foliage')?.values).toEqual([1.23, 1.23]);
    expect(find('cost GPU ms', 'foliage')).toBeUndefined();
  });

  it('shows differences from the baseline', () => {
    expect(cellText(340, 40, 'n', false)).toBe('+300');
    expect(cellText(40, 40, 'n', true)).toBe('40');
    expect(cellText(5, 7, 'ms', false)).toBe('−2.00');
    expect(cellText(7, 7, 'ms', false)).toBe('=');
    expect(cellText(null, 7, 'ms', false)).toBe('-');
    expect(cellText(25000, 0, 'n', false)).toBe('+25.0k');
  });

  it('saves the newest pins and loads only well-formed ones', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    saveSpots(Array.from({ length: MAX_SPOTS + 5 }, (_, i) => spot(i + 1, 1, 1)), store);
    const back = loadSpots(store);
    expect(back.length).toBe(MAX_SPOTS);
    expect(back[0].id).toBe(6);
    mem.set(STORE_KEY, '{not json');
    expect(loadSpots(store)).toEqual([]);
    mem.set(STORE_KEY, JSON.stringify([{ id: 1 }, spot(2, 1, 1)]));
    expect(loadSpots(store).map((s) => s.id)).toEqual([2]);
  });
});
