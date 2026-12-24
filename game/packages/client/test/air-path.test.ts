/** The height projectiles are drawn at (view3d/fx/air-path.ts): a smooth line over stairs, ditches and edges. */
import { describe, expect, test } from 'vitest';
import { createWorld } from '@wizard-sim/sim';
import { AirPath, AirPaths } from '../src/view3d/fx/air-path';

/** Read as the scene is read, on its 0.25 u grid. */
const grid = (h: (x: number) => number) => (x: number) => h(Math.round(x * 4) / 4);
/** The sea stair: level to x = 5, down 0.25 u a tread of 0.5 u to x = 21, level after. */
const stair = grid((x) => -0.25 * Math.max(0, Math.min(32, Math.ceil((x - 5) / 0.5))));
/** The line's heights every 0.1 u, and the most its slope changes between neighbours. */
function flown(ground: (x: number) => number, x0 = 0, far = 28): { y: number[]; bend: number; steepest: number } {
  const p = new AirPath(ground, x0, 0, 1, 0, far), y = Array.from({ length: far * 10 }, (_, i) => p.at(i / 10));
  const slope = y.slice(1).map((v, i) => (v - y[i]) * 10);
  return { y, bend: Math.max(...slope.slice(1).map((v, i) => Math.abs(v - slope[i]))), steepest: Math.max(...slope.map(Math.abs)) };
}

describe('a projectile\'s line over the ground', () => {
  test('is the ground itself on level ground', () => {
    expect(flown(() => 3).y.every((v) => Math.abs(v - 3) < 1e-9)).toBe(true);
  });

  test('runs down a stair as a slope, with no jump at a tread', () => {
    const f = flown(stair);
    expect(f.steepest).toBeLessThan(0.65);
    expect(f.bend).toBeLessThan(0.2);
    f.y.forEach((v, i) => expect(Math.abs(v - stair(i / 10))).toBeLessThan(0.5));
  });

  test('is the same going up, and from halfway up', () => {
    const up = flown((x) => stair(26 - x)), mid = flown(stair, 12.3);
    for (const f of [up, mid]) { expect(f.steepest).toBeLessThan(0.65); expect(f.bend).toBeLessThan(0.2); }
    expect(Math.abs(mid.y[0] - stair(12.3))).toBeLessThan(0.3);
  });

  test('goes straight over a ditch and a low wall', () => {
    expect(flown(grid((x) => (x > 8 && x < 14 ? -9 : 0))).y.every((v) => Math.abs(v) < 1e-9)).toBe(true);
    expect(flown(grid((x) => (x > 8 && x < 9 ? 3 : 0))).y.every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });

  test('comes down gradually past an edge, and never under the ground before it', () => {
    const f = flown(grid((x) => (x > 8 ? -5 : 0)));
    expect(f.steepest).toBeLessThan(0.65);
    expect(f.y[79]).toBeGreaterThan(-0.5);
    expect(f.y[279]).toBeCloseTo(-5, 1);
  });

  test('a missile in the sim follows it tick by tick, a turning one without a jump', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), m = w.missiles, air = new AirPaths(stair), ys: number[] = [];
    m.alive[0] = 1; m.life[0] = 80; m.x[0] = 1; m.y[0] = 0; m.vx[0] = 20; m.vy[0] = 0;
    for (let k = 0; k < 60; k++) {
      ys.push(air.slot(w, 0));
      const a = Math.max(0, Math.min(0.6, (k - 20) * 0.03));   // it turns as it flies
      m.vx[0] = 20 * Math.cos(a); m.vy[0] = 20 * Math.sin(a);
      m.x[0] += m.vx[0] / 60; m.y[0] += m.vy[0] / 60; m.life[0]--;
    }
    const steps = ys.slice(1).map((y, i) => y - ys[i]);
    expect(Math.max(...steps.map(Math.abs))).toBeLessThan(0.3);   // 0.333 u a tick at a slope of 0.5: 0.17
    expect(Math.max(...steps)).toBeLessThan(0.05);   // never back up
  });
});
