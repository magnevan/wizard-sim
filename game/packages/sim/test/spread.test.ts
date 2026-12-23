/** Enemies stand clear of each other at the width they are drawn (body-ticks.ts spread), not only at their hit radius. */
import { describe, expect, it } from 'vitest';
import { flame } from './flame-play';
import { AI, ARCH, ARCHETYPES, CART, FLAME, FTAG, MAX_SEATS, NO_INPUT, createWorld, devSpawnEnemy, step, type World } from '../src';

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

  it('two sent to one spot on the burning cart both stamp it', () => {
    const w = flame(1), b = w.bodies, f = w.flame!, x = (CART[0] + CART[1]) / 2 + 2.9, y = FLAME.lineY - 0.3;
    const ids = [-0.3, 0.3].map((dx) => { const i = devSpawnEnemy(w, ARCH.swarmer, x + dx, y - 3); f.tag[i] = FTAG.stamper; f.spotX[i] = x; f.spotY[i] = y; return i; });
    const blows = [0, 0];
    for (let t = 0; t < 900; t++) { step(w, idle); if (t > 300) ids.forEach((i, k) => { if (b.ai[i] === AI.cooldown && b.aiT[i] === 0) blows[k]++; }); }
    expect(Math.min(...blows)).toBeGreaterThan(3);
  });
});
