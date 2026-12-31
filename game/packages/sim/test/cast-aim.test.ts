import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { AIM_UNIT, BTN, KIND, NO_INPUT, PHASE, STRUCT, WALL, burstShape, compile, createWorld, heldSplash, specOf, step, type PlayerInput, type World } from '../src';
import { EL } from '../src/elements';
import { wardsOn } from '../src/wards';

// A cast goes where it was aimed when its button was let go (design/2026-12-31-a-cast-keeps-the-aim-of-its-click).

const room = (): World => { const w = createWorld(1, 1, { dummies: false }); w.bodies.x[0] = 0; w.bodies.y[0] = 0; return w; };
const put = (w: World, i: number, x: number, y: number): void => { const b = w.bodies; b.kind[i] = KIND.dummy; b.team[i] = 2; b.x[i] = x; b.y[i] = y; b.r[i] = 0.5; b.hp[i] = b.maxHp[i] = 4000; };
const go = (w: World, x: number, y: number, more: Partial<PlayerInput> = {}): void => step(w, [{ ...NO_INPUT, aimX: Math.round(x / AIM_UNIT), aimY: Math.round(y / AIM_UNIT), ...more }]);
const load = (w: World, x: number, y: number, ...q: Element[]): void => { for (const e of q) { go(w, x, y, { press0: EL[e] }); go(w, x, y); } };

describe('a cast keeps the aim of its click', () => {
  it('a burst goes the way and as far as it was aimed, though you turn at once', () => {
    const w = room();
    load(w, 9, 0, 'fire');
    for (let k = 0; k < 5; k++) go(w, 9, 0, { buttons: BTN.weapon });
    const drawn = burstShape(w, 0, compile(['fire'], 'conjure')).reach;
    go(w, 9, 0);
    let ev;
    for (let k = 0; k < 20 && !ev; k++) { go(w, -3, 0); ev = w.events.find((e) => e.kind === 'move' && e.text === 'imbue'); }
    expect(ev!.x2! - ev!.x).toBeCloseTo(drawn, 1);
    expect(ev!.y2! - ev!.y).toBeCloseTo(0, 1);
  });

  it('a tapped rock flies where it was tapped, and you face that way until it is off', () => {
    const w = room(), m = w.missiles;
    load(w, 8, 0, 'earth');
    go(w, 8, 0, { buttons: BTN.force });
    go(w, 8, 0);
    let faced = 0;
    for (let k = 0; k < 20 && !m.alive.some((a) => a); k++) { go(w, 0, 8); if (w.seats.phase[0] === PHASE.windup) { faced++; expect(w.bodies.face[0]).toBeCloseTo(0); } }
    const j = m.alive.findIndex((a) => a > 0);
    expect(faced).toBeGreaterThan(0);
    expect(m.vx[j]).toBeGreaterThan(20);
    expect(m.vy[j]).toBeCloseTo(0, 1);
  });

  it('a placed spell lands on the marked spot, also when you walk on or turn away', () => {
    for (const [moveX, ax, ay] of [[127, 8, 0], [0, 0, -5], [-127, -5, 3]] as const) {
      const w = room(), z = w.zones;
      load(w, 8, 0, 'arcane');
      go(w, 8, 0, { buttons: BTN.area });
      const at = w.bodies.x[0] + 8;
      go(w, 8, 0);
      for (let k = 0; k < 20 && !z.life.some((l) => l > 0); k++) go(w, ax, ay, { moveX });
      const j = z.life.findIndex((l) => l > 0);
      expect(z.x[j]).toBeCloseTo(at, 1);
      expect(z.y[j]).toBeCloseTo(0, 1);
    }
  });

  it('one clicked during another cast keeps its own aim, and leaves the first one its own', () => {
    const w = room();
    load(w, 9, 0, 'fire');
    go(w, 9, 0, { buttons: BTN.weapon });
    go(w, 9, 0);                                        // the first, to the right
    go(w, 0, 9, { press0: EL.fire });
    go(w, 0, 9, { buttons: BTN.weapon });
    go(w, 0, 9);                                        // the second, downwards, while the first winds up
    const ways: [number, number][] = [];
    for (let k = 0; k < 60; k++) { go(w, -9, 0); for (const e of w.events) if (e.kind === 'move' && e.text === 'imbue') ways.push([Math.sign(Math.round(e.x2! - e.x)), Math.sign(Math.round(e.y2! - e.y))]); }
    expect(ways).toEqual([[1, 0], [0, 1]]);
  });

  it('a held beam still follows the cursor, through its wind-up too', () => {
    const w = room();
    load(w, 8, 0, 'fire', 'arcane');
    go(w, 8, 0, { buttons: BTN.force });
    for (let k = 0; k < 40; k++) go(w, 0, 8, { buttons: BTN.force });
    expect(w.seats.phase[0]).toBe(PHASE.channel);
    expect(w.seats.chanEndY[0]).toBeGreaterThan(4);
    expect(Math.abs(w.seats.chanEndX[0])).toBeLessThan(1);
  });

  it('a ring on yourself goes off round you though the cursor has left you', () => {
    const w = room();
    load(w, 0, 0, 'fire');
    go(w, 0, 0, { buttons: BTN.weapon });
    go(w, 0, 0);
    let ring = false, burst = false;
    for (let k = 0; k < 20; k++) { go(w, 9, 0, { moveX: 127 }); for (const e of w.events) { ring ||= e.kind === 'burst'; burst ||= e.text === 'imbue'; } }
    expect([ring, burst]).toEqual([true, false]);
  });
});

/** Seat 0 clicks a burst to the right, then `q` with `button` while that one is still going, the cursor at `at()`; `more`: how it walks. */
const behind = (w: World, at: () => [number, number], q: Element[], button: number, more: Partial<PlayerInput> = {}): void => {
  load(w, 9, 0, 'fire'); go(w, 9, 0, { buttons: BTN.weapon }); go(w, 9, 0);
  for (const e of q) { go(w, ...at(), { press0: EL[e], ...more }); go(w, ...at(), more); }
  go(w, ...at(), { buttons: button, ...more });
  for (let k = 0; k < 45; k++) go(w, ...at(), more);
};

it('a ward pressed on a friend behind another cast is theirs, though they walk on and you look away', () => {
  const w = createWorld(1, 2, { dummies: false }), b = w.bodies;
  b.x[0] = 0; b.y[0] = 0; b.x[1] = 5; b.y[1] = -3;
  let away = false;
  behind(w, () => { b.y[1] += 0.09; const at: [number, number] = away ? [-6, 0] : [b.x[1] - b.x[0], b.y[1] - b.y[0]]; if (w.seats.bufCast[0]) away = true; return at; }, ['shield'], BTN.self);
  expect(away).toBe(true);
  expect([wardsOn(w, 1).length, wardsOn(w, 0).length]).toEqual([1, 0]);
});

it('a curved wall behind another cast goes up the way it was aimed, though you have walked past the spot', () => {
  const w = room();
  behind(w, () => [2, 0], ['shield'], BTN.area, { moveX: 127 });
  const k = w.walls.type.findIndex((t) => t > 0);
  expect(k).toBeGreaterThanOrEqual(0);
  expect(w.walls.x1[k]).toBeGreaterThan(w.bodies.x[0] - 1.9);
  expect([...w.walls.type.keys()].filter((q) => w.walls.type[q]).reduce((a, q) => a + w.walls.x1[q], 0) / w.walls.type.filter((t) => t > 0).length).toBeGreaterThan(w.bodies.x[0] - 1);
});

it('a rock let go during its wind-up goes by the aim of that very tick', () => {
  const w = room(), m = w.missiles;
  load(w, 8, 0, 'earth');
  go(w, 8, 0, { buttons: BTN.force }); go(w, 0, 8);
  for (let k = 0; k < 20 && !m.alive.some((a) => a); k++) go(w, -8, 0);
  const j = m.alive.findIndex((a) => a > 0);
  expect(m.vy[j]).toBeGreaterThan(20);
});

it("a held rock's mark stops at a corner that the rock itself would catch", () => {
  const w = room(), wl = w.walls;
  put(w, 10, 10, 0);
  // a wall whose end lies just off the line: further than the wall is thick, nearer than the rock is wide too
  wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.hp[0] = wl.maxHp[0] = 500;
  wl.x1[0] = wl.x2[0] = 5; wl.y1[0] = STRUCT.wallThickness + 0.15; wl.y2[0] = 4;
  load(w, 10, 0, 'earth', 'fire');
  for (let k = 0; k < 100; k++) go(w, 10, 0, { buttons: BTN.force });
  const m = heldSplash(w, 0, specOf(w, 0), 1)!;
  let end: { x: number } | undefined;
  for (let k = 0; k < 60 && !end; k++) { go(w, 10, 0); end = w.events.find((e) => e.kind === 'fizzle'); }
  expect(end!.x).toBeLessThan(6);
  expect(Math.abs(m.x - end!.x)).toBeLessThan(0.6);
});
