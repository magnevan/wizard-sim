import { describe, expect, it } from 'vitest';
import * as T from 'three';
import type { siteOf } from '@wizard-sim/sim';
import { shieldLine, stretchesOf } from '../src/view3d/shield-line';

// the opening's ground along the shield, roughly: the ward's lawn, a wall down to the west bank, the gorge, the east bank, the battery's terrace
const land = (x: number) => (x < 134.6 ? 6.7 : x < 155 ? 0 : x < 172.7 ? -18 : x < 192.6 ? 0 : 10);

describe('the shield line', () => {
  it('stops at a gorge and at walls, and nowhere else', () => {
    const s = stretchesOf(118, 274, 0, land);
    expect(s.map((q) => q.g)).toEqual([6.7, 0, 0, 10]);
    expect(s.map((q) => [q.endA, q.endB])).toEqual([[true, false], [false, true], [true, false], [false, true]]);
    for (const [i, x] of [[0, 134.6], [1, 134.6], [2, 192.6], [3, 192.6]] as const) expect(Math.min(Math.abs(s[i].a - x), Math.abs(s[i].b - x))).toBeLessThan(0.15);
    expect(s[1].b).toBeLessThan(154); expect(s[2].a).toBeGreaterThan(173.7);
    expect(stretchesOf(0, 10, 0, () => NaN)).toEqual([]);
  });

  const site = { gate: [195, 273], wallY: 0, jam: [127.3, 0] } as unknown as ReturnType<typeof siteOf>;
  const built = () => shieldLine(site, (x) => new T.Vector3(x + 373, 80, 80), (x) => (x > 155 && x < 172.7 ? NaN : land(x)));
  const sound = (l: ReturnType<typeof built>) => [...l.group.children, ...l.fires.children].every((m) => ['position', 'normal', 'color'].every((k) => ((m as T.Mesh).geometry.getAttribute(k).array as Float32Array).every(Number.isFinite)));
  /** The top of what moves in the battery's metal, and its brightest light. */
  const look = (l: ReturnType<typeof built>) => {
    const metal = l.group.children.filter((m) => m.name === 'metal').at(-1) as T.Mesh, light = l.fires.children.filter((m) => m.name === 'burn').at(-1) as T.Mesh, top = (metal.geometry.getAttribute('position').array as Float32Array).filter((_, i) => i % 3 === 1).reduce((a, b) => Math.max(a, b), -Infinity);
    const c = light.geometry.getAttribute('color'); let lit = 0;
    for (let i = 0; i < c.count; i++) if (light.visible && c.getX(i) > 1) lit++;
    return { top: top - 10, lit };
  };

  it('lies flat with no shield, stands with it, and wakes from the east as it passes', () => {
    const l = built();
    l.update(Infinity, false, 0);
    expect(sound(l)).toBe(true);
    const flat = look(l);
    expect(flat.top).toBeLessThan(1.4);
    expect(l.group.children.filter((m) => m.name === 'metal').length).toBe(4);
    expect(l.fires.children.some((m) => m.visible)).toBe(false);
    l.update(195, false, 10);
    expect(sound(l)).toBe(true);
    const up = look(l);
    expect(up.top).toBeGreaterThan(3.8); expect(up.top).toBeLessThan(5);
    expect(up.lit).toBeGreaterThan(flat.lit);
    // only the battery's stretch burns, and nothing in the effects' scene writes depth
    expect(l.fires.children.map((m) => m.visible)).toEqual([false, false, false, false, false, false, true, true]);
    expect(l.fires.children.every((m) => !((m as T.Mesh).material as T.Material).depthWrite)).toBe(true);
    // the glass stands at the jam, sputtering
    for (let t = 10; t < 12; t += 1 / 60) l.update(127.3, true, t);
    expect(sound(l)).toBe(true);
    // and gone again, the arms fall over a second
    l.update(Infinity, false, 12); l.update(Infinity, false, 12.1);
    expect(look(l).top).toBeGreaterThan(3);
    for (let t = 12.1; t < 14; t += 1 / 60) l.update(Infinity, false, t);
    expect(look(l).top).toBeCloseTo(flat.top, 3);
  });

  it('leaves both scenes when it is disposed', () => {
    const l = built(), world = new T.Group(), effects = new T.Group();
    world.add(l.group); effects.add(l.fires);
    l.dispose();
    expect([world.children.length, effects.children.length]).toEqual([0, 0]);
  });
});
