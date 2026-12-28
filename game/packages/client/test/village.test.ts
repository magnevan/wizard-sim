/** How a wide land's village is laid out (tools/wilds/village.mjs) and what stands in its yards (yards.mjs). */
import { describe, expect, it } from 'vitest';
import kit from '../../../../tools/kit/kit.json';
// @ts-expect-error -- a plain script without types
import * as village from '../../../../tools/wilds/village.mjs';
// @ts-expect-error -- a plain script without types
import * as yards from '../../../../tools/wilds/yards.mjs';

type Pt = [number, number];
type Thing = [string, number, number, number?, number?];
const YARDS = yards.YARDS as Record<string, { wide: number; things: Thing[] }>, DEEP = yards.DEEP as number;
const PIECES = (kit as { pieces: Record<string, { footprint?: number[] }> }).pieces;

/** A village on open ground with one road through it, and a lake to the south if `lake`. */
function lay(lake: boolean, room = 200) {
  const taken: [number, number, number][] = [], road = (sx: number): Pt[] => Array.from({ length: 34 }, (_, i) => [sx * i * 2, 0]);
  const wet = (_x: number, y: number) => lake && y > 70, near = (x: number, y: number) => (Math.abs(x) > 66 ? Math.hypot(Math.abs(x) - 66, y) : Math.abs(y));
  const free = (x: number, y: number, r: number) => Math.hypot(x, y) < room && !wet(x, y + r) && near(x, y) > r + 3.4 && taken.every(([a, b, q]) => Math.hypot(a - x, b - y) > q + r);
  const objects: { kind: string; piece?: string; at: Pt }[] = [], ways: string[] = [];
  let n = 0;
  const got = village.layVillage({
    hub: { id: 'village', x: 0, y: 0, r: 58, i: 0 }, arms: [road(1), road(-1)], kinds: ['inn', 'farmhouse', 'croft', 'smithy', 'farmhouse', 'corner', 'hut', 'farmhouse', 'croft', 'shed'], rnd: () => (n = (n * 7 + 3) % 11) / 11, builders: {},
    halfOf: () => [5, 4], put: (piece: string, x: number, y: number, r: number) => { taken.push([x, y, r]); objects.push({ kind: 'put', piece, at: [x, y] }); return true; },
    shut: (x: number, y: number, r: number) => taken.push([x, y, r]), free, wet, roadNear: near, trackNear: () => 1e9, trodden: (_: Pt[], _w: number, what: string) => ways.push(what), fence: () => {}, objects, at: (x: number, y: number) => [x, y] as Pt,
  });
  return { got, objects, ways };
}

describe('a village of a wide land', () => {
  it('has houses with yards, one field in strips, graves and lanes, wherever there is room', () => {
    const { got, objects, ways } = lay(false);
    expect(got.short).toEqual([]);
    expect(got.plots).toBeGreaterThanOrEqual(8);
    expect(got.yards).toBeGreaterThanOrEqual(6);
    expect(got.strips).toBeGreaterThanOrEqual(4);
    expect(got.graves).toBeGreaterThan(0);
    expect(ways).toContain('the lane to the field');
    // every strip lies against another
    const strips = objects.filter((o) => o.piece?.startsWith('setpiece.field-'));
    for (const a of strips) expect(Math.min(...strips.filter((b) => b !== a).map((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1])))).toBeLessThan(15.5);
  });
  it('has a way down to water that is near, with a boat', () => {
    const { got, objects, ways } = lay(true);
    expect(got.water).toBe(true);
    expect(ways).toContain('the way down to the water');
    expect(objects.some((o) => o.piece === 'dress.old-boat')).toBe(true);
  });
  it('says what there was no room for', () => {
    expect(lay(false, 14).got.short.length).toBeGreaterThan(0);
  });
});

describe("the yards behind a village's houses", () => {
  for (const [name, yard] of Object.entries(YARDS)) it(`${name}: pieces of the kit, inside the fence and clear of the way in`, () => {
    for (const [piece, s, t] of yard.things) {
      const size = PIECES[piece]?.footprint;
      expect(size, piece).toBeDefined();
      const r = Math.min(...size!) / 2;
      expect(Math.abs(s) + r, piece).toBeLessThanOrEqual(yard.wide / 2 + 0.1);
      expect(t - r, piece).toBeGreaterThan(0);
      expect(t + r, piece).toBeLessThanOrEqual(DEEP + 0.1);
      expect(s + r > yard.wide / 2 - 2.6 && t - r < 3.4, `${piece} stands in the way in`).toBe(false);
    }
  });
});
