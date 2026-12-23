/** Enemies stand clear of each other at the width they are drawn (body-ticks.ts spread), not only at their hit radius. */
import { describe, expect, it } from 'vitest';
import { flame, phase, play } from './flame-play';
import { ARCH, ARCHETYPES, FLAME_PHASE, FTAG, KIND, MAX_SEATS, NO_INPUT, createWorld, devSpawnEnemy, step, type World } from '../src';

const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const wide = ARCHETYPES[ARCH.swarmer].space! * 2;
const gap = (w: World, i: number, j: number) => Math.hypot(w.bodies.x[i] - w.bodies.x[j], w.bodies.y[i] - w.bodies.y[j]);
const sanctum = () => { const w = createWorld(7, 1, { room: 'sanctum', dummies: false }); w.bodies.x[0] = 0; w.bodies.y[0] = 0; return w; };

describe('enemies keep elbow room', () => {
  it('a pack round one wizard stands mostly clear of itself, and still attacks', () => {
    const w = sanctum(), b = w.bodies;
    const ids = Array.from({ length: 12 }, (_, k) => devSpawnEnemy(w, ARCH.swarmer, -8 + (k % 4) * 0.7, -4 + Math.floor(k / 4) * 0.7));
    const near: number[] = [];
    let hurt = 0;
    for (let t = 0; t < 600; t++) {
      step(w, idle);
      hurt += b.maxHp[0] - b.hp[0]; b.hp[0] = b.maxHp[0];
      if (t > 240) for (const i of ids) near.push(Math.min(...ids.filter((j) => j !== i).map((j) => gap(w, i, j))));
    }
    near.sort((p, q) => p - q);
    expect(near[near.length >> 1]).toBeGreaterThan(wide * 0.75);
    expect(hurt).toBeGreaterThan(0);
  });

  it('two on the very same spot part', () => {
    const w = sanctum();
    const i = devSpawnEnemy(w, ARCH.swarmer, 6, 6), j = devSpawnEnemy(w, ARCH.swarmer, 6, 6);
    for (let t = 0; t < 60; t++) step(w, idle);
    expect(gap(w, i, j)).toBeGreaterThan(wide * 0.8);
  });

  it('leaves a frozen one where it is', () => {
    const w = sanctum(), b = w.bodies;
    const i = devSpawnEnemy(w, ARCH.swarmer, 6, 6), j = devSpawnEnemy(w, ARCH.swarmer, 6.7, 6);
    b.frozen[i] = 60; b.frozen[j] = 60;
    for (let t = 0; t < 20; t++) step(w, idle);
    expect(gap(w, i, j)).toBeCloseTo(0.7, 6);
  });

  it('a goblin sent to the burning cart gets a spot of its own, while one of the seven is free', () => {
    const w = flame(4), f = w.flame!, hands = Array.from({ length: 4 }, () => ({ t: 0 })), shared: number[] = [];
    let most = 0, were = new Set<number>(), held = new Set<number>();
    play(w, 60 * 100, hands, (x) => {
      const on = [...x.bodies.kind.keys()].filter((i) => x.bodies.kind[i] === KIND.enemy && (f.tag[i] === FTAG.stamper || f.tag[i] === FTAG.angry));
      most = Math.max(most, on.length);
      // who came this tick, onto a spot another already had, with fewer than seven taken (as it was sent: one may have died since)
      for (const i of on) if (!were.has(i)) {
        const others = new Set(on.filter((j) => j !== i).map((j) => f.spotX[j]));
        if (others.has(f.spotX[i]) && new Set([...others, ...held]).size < 7) shared.push(x.clock[0]);
      }
      were = new Set(on); held = new Set(on.map((j) => f.spotX[j]));
      return phase(x) === FLAME_PHASE.done;
    });
    expect(most).toBeGreaterThan(1);
    expect(shared).toEqual([]);
  });
});
