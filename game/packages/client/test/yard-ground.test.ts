/** The marks people leave on the ground where they live (world/yard-ground.ts). */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { buildGround, underfootAt } from '../src/world/kit-ground';
import { loadSettled } from '../src/world/settled';
import { STREET, streetByte, streetStone, townStreet, yardMarks } from '../src/world/yard-ground';

const g = { nx: 40, ny: 40, x0: 0, y0: 0, cell: 0.5 }, still = (): number => 0.6;
const thing = (p: string, x: number, y: number) => ({ p, x, y, r: 0.5, sd: (a: number, b: number) => Math.hypot(a - x, b - y) - 0.5 });
const at = (m: Float32Array, x: number, y: number): number => m[Math.floor(y * 2) * g.nx + Math.floor(x * 2)];

describe('a yard\'s ground', () => {
  it('is wet at a well, ashen at a fire, strewn under a dummy, and nothing goes far', () => {
    const m = yardMarks([thing('dress.draw-well', 5, 5), thing('dress.cauldron', 14, 5), thing('dress.training-dummy', 5, 14), thing('dress.barrel', 14, 14)], g, still);
    expect(at(m.wet, 6, 5)).toBeGreaterThan(0.5); expect(at(m.wet, 10, 5)).toBe(0);
    expect(at(m.ash, 14.8, 5)).toBeGreaterThan(0.5); expect(at(m.ash, 6, 5)).toBe(0);
    expect(at(m.straw, 5.8, 14)).toBeGreaterThan(0.3);
    expect(at(yardMarks([thing('dress.cart', 5, 5)], g, still).straw, 5.8, 5)).toBeGreaterThan(0.3);
    for (const k of [m.wet, m.ash, m.straw]) expect(at(k, 14.8, 14)).toBe(0);
  });
});

describe('a dark town\'s street', () => {
  const house = (look: string | undefined, x: number) => ({ p: 'building.house-a', look, x, y: 0 });
  it('is paved by the dark town\'s houses alone, and breaks up away from them', () => {
    expect(townStreet([house(undefined, 0), house('village', 9)], still)).toBeNull();
    const k = townStreet([house('dark-town', 0), house('village', 60)], still)!;
    expect(k.at(10, 0)).toBe(1); expect(k.at(STREET.from - 3, 0)).toBeGreaterThan(0); expect(k.at(STREET.from - 3, 0)).toBeLessThan(1); expect(k.at(60, 0)).toBe(0);
    expect(k.near(40, 0, 5)).toBe(false); expect(k.near(40, 0, 12)).toBe(true);
  });
  it('is asked about once for each stone, laid half a stone over in every other course', () => {
    expect(STREET.round / STREET.stone % 1).toBe(0);
    expect(streetStone(0.1, 0.1)).toEqual(streetStone(1.4, 0.8)); expect(streetStone(0.1, -0.1)[0]).toBeCloseTo(0); expect(streetStone(1.4, 1)[0]).toBeCloseTo(1.5);
  });
  it('tells how far along and across it is, coming round again unseen, and nothing where there is no stone', () => {
    const b = (along: number, across: number, k: number): number[] => { const to = new Uint8Array(3); streetByte(to, 0, along, across, k); return [...to]; };
    expect(b(5, 1, 1)).toEqual(b(5 + STREET.round, 1, 1)); expect(b(5, 1, 0).slice(0, 2)).toEqual([128, 128]);
    expect(b(0, 99, 1)[2]).toBe(255); expect(b(0, -99, 1)[2]).toBe(1); expect(b(0, 0, 1)[2]).toBe(128);
  });
  it('runs down the middle of the trip\'s town and not down its village or the open road', async () => {
    const file = (p: string): Buffer => readFileSync(fileURLToPath(new URL(`../${p}`, import.meta.url)));
    const kit = JSON.parse(file('src/world/kit-trip.json').toString()) as { floors: never[]; instances: { p: string; look?: string; x: number; y: number; lawn?: number; pts?: [number, number][] }[] };
    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(file('public/settled/trip.bin'))));
    await loadSettled('trip'); vi.unstubAllGlobals();
    buildGround(kit.floors, kit.instances as never, () => undefined);
    const town = kit.instances.filter((t) => t.p.startsWith('building.') && t.look === 'dark-town'), road = kit.instances.filter((t) => t.p === 'ground.rut' && t.lawn && t.pts).flatMap((t) => t.pts!);
    const to = ([x, y]: [number, number]): number => Math.min(...town.map((t) => Math.hypot(t.x - x, t.y - y)));
    const among = road.filter((p) => to(p) < 15), out = road.filter((p) => to(p) > STREET.from + 5), stone = (ps: [number, number][]): number => ps.filter(([x, y]) => underfootAt(x, y) === 'stone').length / ps.length;
    expect(among.length).toBeGreaterThan(5); expect(stone(among)).toBeGreaterThan(0.8);
    expect(out.length).toBeGreaterThan(20); expect(stone(out)).toBeLessThan(0.1);
  });
});
