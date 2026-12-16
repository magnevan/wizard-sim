import { describe, expect, test } from 'vitest';
import * as fs from 'fs';
import { RAMP_RAILS, sceneFindings, type KitData } from '../src/lab/kit-render';

const scenes = fs.readdirSync(new URL('../src/lab/', import.meta.url)).filter((f) => /^kit-.*\.json$/.test(f))
  .map((f) => ({ f, d: JSON.parse(fs.readFileSync(new URL(`../src/lab/${f}`, import.meta.url), 'utf8')) as KitData }))
  .filter(({ d }) => Array.isArray(d.instances));

describe('rails', () => {
  test('no scene leaves a rail ending beside another rail without a pier they share', () => {
    const bad = scenes.flatMap(({ f, d }) => sceneFindings(d).filter((x) => x.code === 'rail-end').map((x) => `${f}: ${x.msg}`));
    expect(bad).toEqual([]);
  });
  test('each opening ramp riding a wall, or coming off one, runs its rail on from that wall\'s pier at its head', () => {
    const d = scenes.find((s) => s.f === 'kit-opening.json')!.d;
    sceneFindings(d);
    const heads = [...RAMP_RAILS.values()].flatMap((rails) => rails.filter((r) => r)).map((r) => r!.from);
    expect(heads.length).toBe(4);
    for (const t of heads) expect(t).toBeCloseTo(-1);
  });
});
