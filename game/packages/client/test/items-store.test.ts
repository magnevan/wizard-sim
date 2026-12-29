import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OWNS, WEARS, wearNo, type World } from '@wizard-sim/sim';
import { lend, own, tellOwns } from '../../sim/src/worn';
import { room } from '../../sim/test/trip-walk';
import { ItemsStore } from '../src/items-store';

const disk = new Map<string, string>();
beforeEach(() => { disk.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); } }); });
afterEach(() => vi.unstubAllGlobals());
const road = (): World => room(2, undefined, 3, 'trip4');
const has = (w: World, s: number, id: 'stone' | 'boots'): number => w.items!.own[s * WEARS.length + wearNo(id)];

describe('the items a player owns', () => {
  it('are kept once they have stood for a while, and told to the next world', () => {
    const told: number[] = [], store = new ItemsStore((x) => told.push(x)), w = road();
    store.frame(w, 0, 0); own(w, 0, wearNo('stone'), OWNS.perfect);
    store.frame(w, 0, 100); store.frame(w, 0, 500);
    expect(disk.size).toBe(0);
    store.frame(w, 0, 3000);
    expect(disk.size).toBe(1);
    const next = road(), again = new ItemsStore((x) => told.push(x));
    told.length = 0;
    again.frame(next, 1, 0); again.frame(next, 1, 16);
    expect(told).toHaveLength(1);
    tellOwns(next, 1, told[0]);
    expect([has(next, 1, 'stone'), has(next, 0, 'stone'), next.items!.worn[2]]).toEqual([OWNS.perfect, 0, wearNo('stone') + 1]);
    again.frame(next, 1, 32);
    expect(told).toHaveLength(1);
  });
  it('leave out what a step taken back gave, and what the Tools panel lent', () => {
    const store = new ItemsStore(() => {}), w = road();
    store.frame(w, 0, 0); own(w, 0, wearNo('stone'), OWNS.plain); store.frame(w, 0, 100);
    w.items!.own.fill(0); w.items!.worn.fill(0); store.frame(w, 0, 200);
    lend(w, 0, wearNo('boots'), OWNS.perfect); store.frame(w, 0, 300); store.frame(w, 0, 9000);
    expect([...disk.values()].join()).not.toMatch(/stone":|boots":/);
  });
  it('are asked of nobody in a room without items, or with none kept', () => {
    const told: number[] = [], store = new ItemsStore((x) => told.push(x));
    const bare = road(); bare.items = null;
    store.frame(bare, 0, 0); store.frame(road(), 0, 0); store.frame(road(), -1, 0);
    expect(told).toEqual([]);
  });
});
