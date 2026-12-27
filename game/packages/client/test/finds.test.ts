import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
// @ts-expect-error (a plain script of the land maker)
import { strewFinds } from '../../../../tools/wilds/finds.mjs';

const REPO = join(__dirname, '../../../..');
const PIECES = JSON.parse(readFileSync(join(REPO, 'tools/kit/kit.json'), 'utf8')).pieces as Record<string, { atlas?: string; walked?: boolean; footprint: number[] }>;

it('has a model for every find', () => {
  const finds = Object.entries(PIECES).filter(([, p]) => p.atlas === 'finds').map(([n]) => n.slice(6));
  expect(finds.length).toBeGreaterThan(60);
  expect(finds.filter((n) => !existsSync(join(REPO, `game/content/generated/meshy/kit/${n}.glb`)))).toEqual([]);
});

const FIGHT = [60, 180, 14], HOUSE = { x: 120, y: 60, hw: 4, hd: 3 }, TENT = [180, 180], FIELD = [180, 60];
/** A meadow 240 u across, with a road over it, a house, a goblin tent, a field and a fight; what lies on it. */
function meadow(land: string | null = null) {
  const G = 1.5, taken: number[][] = [[120, 60, 5], [...TENT, 2.4], [...FIELD, 6]], road = Array.from({ length: 120 }, (_, i) => [i * 2, 120]), objects: { kind?: string; building?: string; piece?: string; at?: number[] }[] = [
    { kind: 'building', building: 'village-cottage', at: [HOUSE.x / G, HOUSE.y / G] }, { piece: 'dress.goblin-tent', at: TENT.map((v) => v / G) }, { piece: 'dress.cabbage-bed', at: FIELD.map((v) => v / G) }], given = objects.length;
  const far = (x: number, y: number) => Math.min(...road.map((p) => Math.hypot(p[0] - x, p[1] - y)));
  strewFinds({ objects, seed: 'a test', G, x0: 0, y0: 0, W: 160, H: 160, near: () => taken, take: (t: number[]) => taken.push(t), even: () => true, hides: () => false, fight: (x: number, y: number) => Math.hypot(x - FIGHT[0], y - FIGHT[1]) < FIGHT[2], kindAt: () => 'G', wet: () => false,
    roadNear: far, trackNear: () => 99, roads: [road], halfOf: () => [HOUSE.hw, HOUSE.hd], plan: () => [[120, 60, 5]], land });
  return { finds: objects.slice(given).map((o) => ({ p: PIECES[o.piece!], x: o.at![0] * G, y: o.at![1] * G, piece: o.piece! })), far, taken };
}

it('lays them off the road and off each other, the same every time', () => {
  const { finds, far } = meadow(), r = (f: (typeof finds)[0]) => Math.min(...f.p.footprint) / 2;
  expect(finds.length).toBeGreaterThan(10);
  for (const f of finds) expect(far(f.x, f.y)).toBeGreaterThan(r(f) + 1.5);
  finds.forEach((a, i) => finds.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(r(a) + r(b))));
  expect(meadow().finds).toEqual(finds);
});

it('lays them by the house, the tent and the field, not into them, and nothing solid where people fight', () => {
  const { finds } = meadow(), by = (x: number, y: number, r: number) => finds.filter((f) => Math.hypot(f.x - x, f.y - y) < r);
  for (const [x, y, r] of [[HOUSE.x, HOUSE.y, 12], [TENT[0], TENT[1], 10], [FIELD[0], FIELD[1], 14]]) expect(by(x, y, r).length).toBeGreaterThan(0);
  for (const f of finds) expect(Math.abs(f.x - HOUSE.x) > HOUSE.hw || Math.abs(f.y - HOUSE.y) > HOUSE.hd).toBe(true);
  expect(by(TENT[0], TENT[1], 2.4)).toEqual([]);
  expect(by(FIGHT[0], FIGHT[1], FIGHT[2]).filter((f) => !f.p.walked)).toEqual([]);
});

it('gives a land its own', () => {
  expect(meadow('pass').finds.some((f) => f.piece === 'dress.flag-cairn')).toBe(true);
  expect(meadow().finds.some((f) => f.piece === 'dress.flag-cairn')).toBe(false);
});
