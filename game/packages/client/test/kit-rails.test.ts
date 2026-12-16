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

describe('rail-end', () => {
  test('fires for a rail ending within 1 u of another rail without a pier they share', () => {
    const wall = (x: number, y: number, x2: number, y2: number, src: string) => ({ p: 'edge.parapet.straight', x, y, x2, y2, h: 0, low: -3, rot: Math.atan2(y2 - y, x2 - x), src });
    const d = { G: 1, instances: [wall(0, 0, 10, 0, 'a'), { p: 'joint.newel', x: 10, y: 0, h: 0, rot: 0, src: 'a' }, wall(10.5, -5, 10.5, 5, 'b')] } as unknown as KitData;
    const f = sceneFindings(d).filter((x) => x.code === 'rail-end');
    expect(f.length).toBe(1);
    expect(f[0].at).toEqual([10, 0]);
    expect(f[0].refs).toEqual(['a', 'b']);
  });
  test('stays quiet when the rails meet at their shared pier', () => {
    const wall = (x: number, y: number, x2: number, y2: number, src: string) => ({ p: 'edge.parapet.straight', x, y, x2, y2, h: 0, low: -3, rot: Math.atan2(y2 - y, x2 - x), src });
    const d = { G: 1, instances: [wall(0, 0, 10, 0, 'a'), { p: 'joint.newel', x: 10, y: 0, h: 0, rot: 0, src: 'a' }, wall(10, 0, 10, 5, 'b')] } as unknown as KitData;
    expect(sceneFindings(d).filter((x) => x.code === 'rail-end')).toEqual([]);
  });
});
