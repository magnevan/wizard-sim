import { describe, expect, it } from 'vitest';
import { createWorld, hashWorld, step } from '../src';
import { buffers } from '../src/world';

describe('buffers', () => {
  it('walks the fields by name, however the pool was built', () => {
    const w = createWorld(1, 1), pool = Object.keys(w.waves).sort((a, b) => (a < b ? -1 : 1));
    const all = buffers(w), from = all.indexOf(w.waves[pool[0] as keyof typeof w.waves]);
    expect(all.slice(from, from + pool.length)).toEqual(pool.map((k) => w.waves[k as keyof typeof w.waves]));
  });

  it('finds an array or a pool that was swapped after the first walk', () => {
    const w = createWorld(1, 1), old = w.bodies.hp, count = buffers(w).length;
    w.bodies.hp = old.slice();
    expect(buffers(w)).toContain(w.bodies.hp);
    expect(buffers(w)).not.toContain(old);
    w.waves = { ...w.waves, x: w.waves.x.slice() };
    expect(buffers(w)).toContain(w.waves.x);
    expect(buffers(w).length).toBe(count);
  });

  it('gives a world that was walked before the hash of one that was not', () => {
    const a = createWorld(3, 2), b = createWorld(3, 2);
    for (let t = 0; t < 60; t++) { step(a, []); hashWorld(a); step(b, []); }
    expect(hashWorld(a)).toBe(hashWorld(b));
  });
});
