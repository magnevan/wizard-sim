/** A land that has settled (tools/wilds/settle.mjs, world/settled.ts): the file reads back, it fits the scene it was made for, and each place weathers its own way. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readSettled } from '../src/world/settled';
// @ts-expect-error a plain script
import { pack, settle } from '../../../../tools/wilds/settle.mjs';

const at = (p: string): string => join(__dirname, '..', p);
const box = (x0: number, y0: number, x1: number, y1: number): number[][] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** A meadow with two houses of a look either side of a road, a tree between them. */
const village = (look: string): unknown => ({
  floors: [{ h: 0, mat: 'grass', polys: [[box(0, 0, 90, 70)]] }],
  bake: { heights: { step: 0.25, nx: 361, ny: 281, hs: [0], runs: [1, 361 * 281] } },
  buildings: ['a', 'b'].map((src, i) => ({ src, volumes: [{ top: 3, poly: box(20 + i * 30, 15, 30 + i * 30, 23) }] })),
  instances: [
    ...['a', 'b'].map((src, i) => ({ p: 'building.village-hut', src, look, x: 25 + i * 30, y: 19, rot: Math.PI / 2 })),
    { p: 'setpiece.tree-oak', x: 40, y: 50, rot: 0 }, { p: 'ground.wear', src: 'road-1', x: 0, y: 0, rot: 0, pts: Array.from({ length: 31 }, (_, i) => [i * 3, 35]) },
  ],
});
const sum = (a: Uint8Array): number => a.reduce((n, v) => n + v, 0);

describe('settled land', () => {
  it('reads back what the script wrote, the same every time', async () => {
    const s = settle(village('old-wood'), 'v'), file = pack(s) as Buffer, back = await readSettled(new Uint8Array(file).buffer);
    expect([back.nx, back.ny, back.x0, back.y0]).toEqual([s.nx, s.ny, -2, -2]);
    expect(Buffer.from(back.damp).equals(Buffer.from(s.planes[6]))).toBe(true);
    expect(pack(settle(village('old-wood'), 'v')).equals(file)).toBe(true);
  });
  it('wears a path from a door, leaves the far corner alone, and keeps a house\'s floor bare', () => {
    const s = settle(village('old-wood'), 'v'), worn = (x: number, y: number): number => s.planes[0][Math.floor((y + 2) * 2) * s.nx + Math.floor((x + 2) * 2)];
    expect(worn(25, 24)).toBeGreaterThan(120);
    expect(worn(25, 19)).toBe(255);
    expect(worn(85, 66)).toBeLessThan(40);
  });
  it('wears no way through a fence, nor another beside a path that was laid', () => {
    // a well between the houses and the road's far side, a fence before the first house's door with its way out to the left
    const fence = { p: 'fence.run', src: 'fence-1', x: 0, y: 0, rot: 0, spans: [[18, 28, 0, 44, 28, 0]] }, laid = { p: 'ground.wear', src: 'worn-1', w: 2, x: 0, y: 0, rot: 0, pts: [[55, 24], [62, 28], [55, 35]] };
    const with_ = (...more: unknown[]): ((x: number, y: number) => number) => { const v = village('road-village') as { instances: unknown[] }; v.instances.push(...more); const s = settle(v, 'v'); return (x, y) => s.planes[0][Math.floor((y + 2) * 2) * s.nx + Math.floor((x + 2) * 2)]; };
    const across = (worn: (x: number, y: number) => number): number => Math.max(...Array.from({ length: 48 }, (_, i) => worn(19 + i / 2, 28)));
    expect(across(with_())).toBeGreaterThan(120);
    expect(across(with_(fence))).toBeLessThan(80);
    const kept = with_(laid);
    expect(kept(61, 28)).toBeGreaterThan(120);
    expect(kept(55, 29)).toBeLessThan(120);
  });
  it('still wears a path to the road from a house that stands well back from it', () => {
    const v = village('road-village') as { buildings: unknown[]; instances: { src?: string; pts?: number[][] }[] };
    v.buildings.splice(1); v.instances = v.instances.filter((i) => i.src !== 'b'); v.instances.find((i) => i.src === 'road-1')!.pts = Array.from({ length: 31 }, (_, i) => [i * 3, 46]);
    const s = settle(v, 'v'), most = Math.max(...Array.from({ length: 80 }, (_, i) => s.planes[0][Math.floor((34 + 2) * 2) * s.nx + Math.floor((5 + i / 2 + 2) * 2)]));
    expect(most).toBeGreaterThan(120);
  });
  it('weathers a dark town wetter, more open and less trodden than a village on a road', () => {
    const dark = settle(village('dark-town'), 'v'), road = settle(village('road-village'), 'v');
    expect(sum(dark.planes[6])).toBeGreaterThan(sum(road.planes[6]) * 1.3);
    const trodden = (s: typeof dark): number => s.planes[0].filter((v) => v > 200).length, open = (s: typeof dark): number => s.planes[0].filter((v) => v > 120).length;
    expect(trodden(dark)).toBeLessThan(trodden(road));
    expect(open(dark)).toBeGreaterThan(open(road));
  });
  it('was made for the road as it is now', async () => {
    const file = readFileSync(at('public/settled/trip.bin')), s = await readSettled(new Uint8Array(file).buffer), kit = JSON.parse(readFileSync(at('src/world/kit-trip.json'), 'utf8')) as { floors: { polys: number[][][][] }[] };
    const pts = kit.floors.flatMap((f) => f.polys.flatMap((p) => p[0])), x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), min = (a: number[]): number => a.reduce((m, v) => Math.min(m, v), Infinity), max = (a: number[]): number => a.reduce((m, v) => Math.max(m, v), -Infinity);
    expect([s.x0, s.y0]).toEqual([min(x) - 2, min(y) - 2]);
    expect([s.nx, s.ny]).toEqual([Math.ceil((max(x) - min(x) + 4) * 2), Math.ceil((max(y) - min(y) + 4) * 2)]);
  });
});
