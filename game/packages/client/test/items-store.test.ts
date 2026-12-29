import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OWNS, POCKET, WEARS, ownsWord, wearNo, type Kept, type World } from '@wizard-sim/sim';
import { lend, own, tellCarries, tellOwns } from '../../sim/src/worn';
import { room } from '../../sim/test/trip-walk';
import { ItemsStore } from '../src/items-store';

const disk = new Map<string, string>();
beforeEach(() => { disk.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => { disk.set(k, v); } }); });
afterEach(() => vi.unstubAllGlobals());
const road = (): World => room(2, undefined, 3, 'trip4');
const has = (w: World, s: number, id: 'stone' | 'boots'): number => w.items!.own[s * WEARS.length + wearNo(id)];

/** A page with its player in `seat`: its word reaches the world at the next step, as an input does. */
function page(): { store: ItemsStore; said: Kept[]; frame: (w: World, seat: number, now: number, online?: boolean) => void } {
  const said: Kept[] = [], store = new ItemsStore((x) => said.push(x));
  let heard = 0;
  return { store, said, frame: (w, seat, now, online = false) => { store.frame(w, seat, online, now); while (heard < said.length) { const k = said[heard++]; tellCarries(w, seat, k.once ?? 0); tellOwns(w, seat, ownsWord(k)); } } };
}
const kept = (): Record<string, number> => (JSON.parse([...disk.values()][0] ?? '{"own":{}}') as { own: Record<string, number> }).own;

describe('the items a player owns', () => {
  it('are kept once they have stood for a while, and told to the next world', () => {
    const p = page(), w = road();
    p.frame(w, 0, 0); p.frame(w, 0, 16); own(w, 0, wearNo('stone'), OWNS.perfect);
    p.frame(w, 0, 100); p.frame(w, 0, 500);
    expect(disk.size).toBe(0);
    p.frame(w, 0, 3000);
    expect(kept()).toEqual({ stone: OWNS.perfect });
    const next = road(), q = page();
    for (let t = 0; t < 4; t++) q.frame(next, 1, t * 16);
    expect(q.said).toHaveLength(1);
    expect([has(next, 1, 'stone'), has(next, 0, 'stone'), next.items!.worn[2]]).toEqual([OWNS.perfect, 0, wearNo('stone') + 1]);
  });
  it('are nobody else\'s: whoever takes a seat somebody left has their own there, and keeps nothing of the other\'s', () => {
    disk.set('wizard-sim-items-v1', JSON.stringify({ own: { crown: 1 }, worn: ['crown'], rod: 0 }));
    const w = road(), p = page();
    tellOwns(w, 1, 2); // (the one before: a perfect stone)
    p.frame(road(), 0, 0); p.frame(road(), 0, 16); // their own game, before they join
    for (const t of [100, 116, 200, 5000, 9000]) p.frame(w, 1, t, true);
    expect([has(w, 1, 'stone'), kept()]).toEqual([0, { crown: 1 }]);
  });
  it('leave out what a step taken back gave, and what the Tools panel lent', () => {
    const p = page(), w = road();
    p.frame(w, 0, 0); p.frame(w, 0, 16); own(w, 0, wearNo('stone'), OWNS.plain); p.frame(w, 0, 100);
    w.items!.own.fill(0); w.items!.worn.fill(0); p.frame(w, 0, 200);
    lend(w, 0, wearNo('boots'), OWNS.perfect); p.frame(w, 0, 300); p.frame(w, 0, 9000);
    expect(kept()).toEqual({});
  });
  it('of two tabs are all kept', () => {
    const a = page(), b = page(), [v, w] = [road(), road()];
    for (const [p, x] of [[a, v], [b, w]] as const) { p.frame(x, 0, 0); p.frame(x, 0, 16); }
    own(v, 0, wearNo('stone'), OWNS.perfect); a.frame(v, 0, 100); a.frame(v, 0, 3000);
    own(w, 0, wearNo('boots'), OWNS.plain); b.frame(w, 0, 100); b.frame(w, 0, 3000);
    expect(kept()).toEqual({ stone: OWNS.perfect, boots: OWNS.plain });
  });
  it('and what they carry to use once is kept as it is now, also once it is used', () => {
    const p = page(), w = road(), once = (): unknown => (JSON.parse([...disk.values()][0]) as { once: unknown }).once;
    p.frame(w, 0, 0); p.frame(w, 0, 16); own(w, 0, wearNo('stone'), OWNS.plain); w.items!.once[0] = POCKET.flask | POCKET.salts;
    p.frame(w, 0, 100); p.frame(w, 0, 3000); expect(once()).toEqual(['flask', 'salts']);
    w.items!.once[0] = POCKET.salts; p.frame(w, 0, 3100); p.frame(w, 0, 6000); expect(once()).toEqual(['salts']);
    const next = road(), q = page(); for (let t = 0; t < 4; t++) q.frame(next, 1, t * 16);
    expect(next.items!.once[1]).toBe(POCKET.salts);
  });
  it('are told in no room without items, and from no seat', () => {
    const p = page(), bare = road(); bare.items = null;
    p.frame(bare, 0, 0); p.frame(road(), -1, 0);
    expect(p.said).toEqual([]);
  });
});
