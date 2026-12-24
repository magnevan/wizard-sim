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

  test('follows a wide terrace and a wide court, which are no wall or ditch', () => {
    const terrace = flown(grid((x) => (x > 4 && x < 22 ? 3 : 0))), court = flown(grid((x) => (x > 4 && x < 26 ? -5 : 0)));
    expect(terrace.y[130]).toBeCloseTo(3, 5);
    expect(court.y[200]).toBeCloseTo(-5, 5);
  });
});

describe('a missile in the sim', () => {
  const ledge = grid((x) => (x > 5 ? -5 : 0)), ditch = grid((x) => (x > 5 && x < 13 ? -9 : 0));
  /** One 20 u/s missile in slot 0, its heading by tick, its height drawn each tick. */
  function flight(ground: (x: number) => number, heading: (k: number) => number, air = new AirPaths(ground), at = 1) {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), m = w.missiles, seen: { x: number; y: number }[] = [];
    m.alive[0] = 1;
    const go = (from: number, to: number): number[] => {
      const ys: number[] = [];
      for (let k = from; k < to; k++) {
        // where it is at tick k, from scratch, so a rewind is only another k
        let x = at, z = 0;
        for (let i = 0; i < k; i++) { x += Math.cos(heading(i)) / 3; z += Math.sin(heading(i)) / 3; }
        w.clock[0] = 100 + k; m.life[0] = 80 - k; m.x[0] = x; m.y[0] = z; m.vx[0] = 20 * Math.cos(heading(k)); m.vy[0] = 20 * Math.sin(heading(k));
        ys.push(air.slot(w, 0)); seen[k] = { x, y: ys[ys.length - 1] };
      }
      return ys;
    };
    return { go, seen, air, w };
  }
  const steepest = (ys: number[]): number => Math.max(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
  const TICK = 0.25;   // u: a third of a u flown at the steepest descent (0.6) is 0.2; the rest is a new heading finding the ledge a grid cell sooner or later
  const turnThenStraight = (k: number): number => Math.max(0, Math.min(0.4, (k - 3) * 0.05)), turning = (k: number): number => 0.01 * k;

  test('goes down a stair tick by tick while it turns, never back up', () => {
    const ys = flight(stair, turnThenStraight).go(0, 60);
    expect(steepest(ys)).toBeLessThan(TICK);
    expect(Math.max(...ys.slice(1).map((y, i) => y - ys[i]))).toBeLessThan(0.05);
  });

  test('comes down past a ledge with no jump, having turned or still turning', () => {
    for (const heading of [turnThenStraight, turning]) {
      const ys = flight(ledge, heading).go(0, 70);
      expect(steepest(ys)).toBeLessThan(TICK);
      expect(ys[69]).toBeCloseTo(-5, 1);
    }
  });

  test('a rollback puts it back where it was, and the replay draws the same', () => {
    for (const ground of [ledge, ditch]) for (const heading of [turnThenStraight, turning]) {
      const f = flight(ground, heading), first = f.go(0, 40);
      const again = f.go(28, 40);
      again.forEach((y, i) => expect(y).toBeCloseTo(first[28 + i], 6));
      expect(steepest([...first, ...f.go(40, 70)])).toBeLessThan(TICK);
    }
  });

  test('a pierce or a parry in the air, and a rollback across it, leave it on its line', () => {
    for (const parry of [false, true]) {
      const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), m = w.missiles, air = new AirPaths(ledge), ys: number[] = [];
      const at = (k: number): number => {
        const hit = k >= 15, back = parry && hit;
        w.clock[0] = 100 + k; m.life[0] = hit ? 300 - k : 80 - k; m.owner[0] = back ? 1 : 0;
        m.x[0] = 1 + (back ? 30 - k : k) / 3; m.vx[0] = back ? -20 : 20;
        return air.slot(w, 0);
      };
      for (let k = 0; k < 20; k++) ys.push(at(k));
      expect(steepest(ys)).toBeLessThan(TICK);
      for (let k = 13; k < 20; k++) expect(at(k)).toBeCloseTo(ys[k], 6);
    }
  });

  test('a rollback across a shard\'s speeding up leaves it on its line', () => {
    const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), m = w.missiles, air = new AirPaths(ledge);
    const at = (k: number): number => {
      w.clock[0] = 100 + k; m.life[0] = 80 - k; m.x[0] = 3 + Math.min(k, 10) / 4 + Math.max(0, k - 10) / 2; m.vx[0] = k < 10 ? 15 : 30;
      return air.slot(w, 0);
    };
    const ys = Array.from({ length: 22 }, (_, k) => at(k));
    for (let k = 9; k < 22; k++) expect(at(k)).toBeCloseTo(ys[k], 6);
  });

  test('a new missile in a used slot has its own line', () => {
    const air = new AirPaths(ditch);
    flight(ditch, () => 0, air).go(0, 40);
    const w = flight(ditch, () => 0.1, air), fresh = flight(ditch, () => 0.1);
    w.w.clock[0] = 0;
    const later = (f: typeof w): number[] => { const m = f.w.missiles; return Array.from({ length: 50 }, (_, k) => {
      f.w.clock[0] = 300 + k; m.life[0] = 80 - k; m.x[0] = 1 + (k * Math.cos(0.1)) / 3; m.y[0] = (k * Math.sin(0.1)) / 3; m.vx[0] = 20 * Math.cos(0.1); m.vy[0] = 20 * Math.sin(0.1);
      return f.air.slot(f.w, 0);
    }); };
    expect(later(w)).toEqual(later(fresh));
    expect(Math.min(...later(fresh))).toBeCloseTo(0, 6);   // over the ditch, not into it
  });
});
