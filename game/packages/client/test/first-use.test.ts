/** Looks compiled in play (view3d/fx/first-use.ts): one at a time, what is wanted first, and simpler glass until then. */
import { describe, expect, test } from 'vitest';
import { Mesh, type Material } from 'three';
import { FirstUse } from '../src/view3d/fx/first-use';

describe('first use', () => {
  const three = () => { const u = new FirstUse(), ms = [new Mesh(), new Mesh(), new Mesh()]; for (const m of ms) u.later(m); return { u, ms }; };

  test('hands over one at a time, the one wanted now next', () => {
    const { u, ms } = three(), made: Mesh[] = [], ready = new Set<Material>();
    u.hold = true;
    const step = () => u.step((m) => made.push(m), (m) => ({ isReady: () => ready.has(m) }));
    step(); step();
    expect(made).toEqual([ms[0]]);
    expect(u.ready(ms[2])).toBe(false);
    ready.add(ms[0].material as Material); step();
    expect(made).toEqual([ms[0], ms[2]]);
    expect([u.ready(ms[0]), u.ready(ms[2])]).toEqual([true, false]);
    ready.add(ms[2].material as Material); step();
    expect(u.ready(ms[2])).toBe(true);
    expect(made[2]).toBe(ms[1]);
  });

  test('one that never says it is ready does not hold up the rest', () => {
    const { u, ms } = three(), made: Mesh[] = [];
    u.hold = true;
    for (let k = 0; k < 1000; k++) u.step((m) => made.push(m), () => ({ isReady: () => false }));
    expect(made).toEqual(ms);
    expect(u.ready(ms[0])).toBe(true);
  });

  test('a lab or a still never waits', () => {
    const { u, ms } = three();
    expect(ms.map((m) => u.ready(m))).toEqual([true, true, true]);
    expect(ms.every((m) => !m.visible && m.userData.later)).toBe(true);
  });
});
