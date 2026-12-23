import { describe, expect, test } from 'vitest';
import * as fs from 'fs';
import { bridgeTails, RAMP_RAILS, rampSlab, sceneFindings, TAIL_MAX, type KitData } from '../src/world/kit-render';

const scenes = fs.readdirSync(new URL('../src/world/', import.meta.url)).filter((f) => /^kit-.*\.json$/.test(f))
  .map((f) => ({ f, d: JSON.parse(fs.readFileSync(new URL(`../src/world/${f}`, import.meta.url), 'utf8')) as KitData }))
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
    expect(heads.length).toBe(6);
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

describe('rail-stub', () => {
  test('no scene leaves a short piece of rail standing by itself', () => {
    const bad = scenes.flatMap(({ f, d }) => sceneFindings(d).filter((x) => x.code === 'rail-stub').map((x) => `${f}: ${x.msg}`));
    expect(bad).toEqual([]);
  });
  test('fires for a short piece that meets no other rail, not for one at a corner between two', () => {
    const wall = (x: number, y: number, x2: number, y2: number) => ({ p: 'edge.parapet.chamfer', x, y, x2, y2, h: 0, low: -3, rot: 0, src: 'w' });
    const stubs = (...w: ReturnType<typeof wall>[]) => sceneFindings({ G: 1, instances: w } as unknown as KitData).filter((x) => x.code === 'rail-stub').map((x) => x.at);
    expect(stubs(wall(0, 0, 1, 1))).toEqual([[0.5, 0.5]]);
    expect(stubs(wall(-8, 0, 0, 0), wall(0, 0, 1, 1), wall(1, 1, 1, 9))).toEqual([]);
    const rock = { p: 'cliff.face', x: 1, y: -9, x2: 1, y2: 9, pts: [[1, -9], [1, 9]] } as unknown as ReturnType<typeof wall>;
    expect(stubs(wall(0, 0, 1, 1), rock)).toEqual([]);   // closes the gap up to a cliff
  });
});

describe('coping-end', () => {
  test("no scene leaves a wall's end standing on a ramp's paving", () => {
    const bad = scenes.flatMap(({ f, d }) => sceneFindings(d).filter((x) => x.code === 'coping-end').map((x) => `${f}: ${x.msg}`));
    expect(bad).toEqual([]);
  });
  test("fires for a wall ending on a ramp's paving, away from its head", () => {
    const ramp = { p: 'connector.flight', style: 'ramp', x: 0, y: 0, x2: 8, y2: 0, dx: 0, dy: 1, len: 20, h: 4, low: 0, rot: 0, src: 'r' };
    const wall = { p: 'edge.retain.straight', x: -6, y: 5, x2: 4, y2: 5, h: 2, low: 0, rot: 0, src: 'w' };
    const d = { G: 1, instances: [ramp, wall] } as unknown as KitData;
    const f = sceneFindings(d).filter((x) => x.code === 'coping-end');
    expect(f.map((x) => x.at)).toEqual([[4, 5]]);
    expect(f[0].refs).toEqual(['w', 'r']);
  });
});

describe('ramp head', () => {
  test("the ramp's slab is placed so its top meets the landing at the head and the floor at the foot", () => {
    const L = 30, drop = 7, thick = 0.6, at = rampSlab(L, drop, thick), tilt = Math.atan2(drop, L), h = thick / 2;
    // the top's two ends, from the slab's centre (at.z along, at.y + mid height up), turned by the tilt
    const end = (s: number) => [at.z + h * Math.sin(tilt) + s * Math.cos(tilt), at.y + h * Math.cos(tilt) - s * Math.sin(tilt)];
    const half = Math.hypot(L, drop) / 2;
    const [z0, y0] = end(-half), [z1, y1] = end(half);
    expect(z0).toBeCloseTo(0, 6); expect(y0).toBeCloseTo(drop / 2, 6);
    expect(z1).toBeCloseTo(L, 6); expect(y1).toBeCloseTo(-drop / 2, 6);
  });
});

describe('bridge tails', () => {
  const sec = (x: number, y: number, x2: number, y2: number, v?: string) => ({ p: 'edge.parapet.straight', x, y, x2, y2, h: 0, low: -11, rot: 0, len: Math.hypot(x2 - x, y2 - y), v });
  test("a short plain stretch from a bridge's face to its run's open end is drawn as the bridge", () => {
    const tail = { ...sec(4, 0, 5, 1), p: 'edge.parapet.chamfer' };
    expect([...bridgeTails([sec(0, 0, 2, 0, 'bridge'), sec(2, 0, 4, 0, 'bridge'), tail] as never)]).toEqual([tail]);
  });
  test('a wall running on from a bridge along its bank stays a wall', () => {
    const run = [sec(4, 0, 6, 0), sec(6, 0, 8, 0)];
    expect(TAIL_MAX).toBeLessThan(4);
    expect(bridgeTails([sec(0, 0, 4, 0, 'bridge'), ...run] as never).size).toBe(0);
  });
});
