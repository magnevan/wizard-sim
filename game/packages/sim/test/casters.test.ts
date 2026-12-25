/** Goblin casters (casters.ts), each in its stage of the portals room, by real inputs. */
import { describe, expect, it } from 'vitest';
import {
  AIM_UNIT, ARCH, BTN, CASTER, EL, EV, KIND, MAX_SEATS, NO_INPUT, STATUS, SURF, T, castHeld, createWorld, devSpawnEnemy, paneOf, quantize, step, surfAt,
  type PlayerInput, type World,
} from '../src';

const room = (checkpoint: string, players = 1): World => createWorld(7, players, { room: 'portals', checkpoint });
const enemies = (w: World, arch: number): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0);
const put = (w: World, i: number, x: number, y: number): void => { const b = w.bodies; b.x[i] = x; b.y[i] = y; b.vx[i] = b.vy[i] = b.kx[i] = b.ky[i] = 0; };
const run = (w: World, n: number, p: Partial<PlayerInput> = {}, each?: () => void): number[] => {
  const seen: number[] = [];
  for (let t = 0; t < n; t++) { each?.(); step(w, [{ ...NO_INPUT, ...p }, NO_INPUT, NO_INPUT, NO_INPUT]); for (const e of w.events) if (e.ev) seen.push(e.ev); }
  return seen;
};
/** A caster's stage with its goblins gone, seat 0 at (0, y) and kept well. */
function alone(at: string, y: number): { w: World; c: number; stay: () => void } {
  const w = room(at), [c] = enemies(w, ARCH.shaman);
  for (const i of enemies(w, ARCH.swarmer)) w.bodies.kind[i] = KIND.none;
  const stay = () => { put(w, 0, 0, y); w.bodies.hp[0] = w.bodies.maxHp[0]; };
  stay();
  return { w, c, stay };
}
/** Runs until `done`, at most `s` seconds. */
const until = (w: World, s: number, done: () => boolean, each?: () => void): boolean => { for (let t = 0; t < T(s); t++) { if (done()) return true; run(w, 1, {}, each); } return done(); };
/** Seat 0 throws Arcane at (x, y). */
function arcane(w: World, x: number, y: number, stay: () => void): number[] {
  const b = w.bodies, aim = quantize({ ...NO_INPUT, aimX: (x - b.x[0]) / AIM_UNIT, aimY: (y - b.y[0]) / AIM_UNIT }), a = { aimX: aim.aimX, aimY: aim.aimY };
  return [...run(w, 1, { ...a, press0: EL.arcane }, stay), ...run(w, 1, a, stay), ...run(w, 20, { ...a, buttons: BTN.force }, stay), ...run(w, 3, a, stay)];
}

describe('a caster of Fire', () => {
  it('marks the ground under you, and a second later it burns', () => {
    const { w, c, stay } = alone('fire', 1);
    expect(until(w, 5, () => w.magic!.cast[c] > 0, stay)).toBe(true);
    expect([w.magic!.cx[c], w.magic!.cy[c]]).toEqual([0, 1]);
    expect(surfAt(w, 0, 1)).not.toBe(SURF.fire);
    run(w, T(CASTER.fire.warns) + 2, {}, stay);
    expect(surfAt(w, 0, 1)).toBe(SURF.fire);
    expect(w.bodies.burn[0]).toBeGreaterThan(0);
  });

  it('does nothing to a wizard who steps off the mark', () => {
    const { w, c, stay } = alone('fire', 1);
    until(w, 5, () => w.magic!.cast[c] > 0, stay);
    run(w, T(CASTER.fire.warns) + 30, {}, () => put(w, 0, 4, 1));
    expect(surfAt(w, 0, 1)).toBe(SURF.fire);
    expect(w.bodies.burn[0]).toBe(0);
  });

  it('walks a few steps between two casts', () => {
    const { w, c, stay } = alone('fire', 1), b = w.bodies;
    const spots: [number, number][] = [];
    for (let n = 0; n < 3; n++) { until(w, 9, () => w.magic!.cast[c] > 0, stay); spots.push([b.x[c], b.y[c]]); until(w, 9, () => !w.magic!.cast[c], stay); }
    for (let n = 1; n < 3; n++) expect(Math.hypot(spots[n][0] - spots[n - 1][0], spots[n][1] - spots[n - 1][1])).toBeGreaterThan(1.5);
  });

  it('is undone by one touch of Arcane: his ground goes out, he reels, and the goblins beside him go down', () => {
    const { w, c, stay } = alone('fire', 1), b = w.bodies;
    until(w, 6, () => surfAt(w, 0, 1) === SURF.fire, stay);
    const g = devSpawnEnemy(w, ARCH.swarmer, b.x[c] + 1.5, b.y[c]);
    expect(arcane(w, b.x[c], b.y[c], stay)).toContain(EV.castUndone);
    expect(surfAt(w, 0, 1)).not.toBe(SURF.fire);
    expect(b.stun[c]).toBeGreaterThan(T(1.5));
    expect(b.down[g]).toBeGreaterThan(0);
    expect(w.magic!.cast[c]).toBe(0);
  });

  it('has the fire he laid before put out as well, when Arcane comes while he marks new ground', () => {
    const { w, c, stay } = alone('fire', 1), m = w.magic!;
    until(w, 6, () => surfAt(w, 0, 1) === SURF.fire, stay);
    const away = () => { put(w, 0, 4, 1); w.bodies.hp[0] = w.bodies.maxHp[0]; };
    expect(until(w, 5, () => m.cast[c] > 0 && m.cx[c] > 2, away)).toBe(true);
    expect(surfAt(w, 0, 1)).toBe(SURF.fire);
    arcane(w, w.bodies.x[c], w.bodies.y[c], away);
    expect(surfAt(w, 0, 1)).not.toBe(SURF.fire);
  });
});

describe('a caster of Cold', () => {
  it('chills whoever stays in his spray, and a wet wizard freezes for no longer than an enemy may hold them', () => {
    const { w, c, stay } = alone('cold', -2), b = w.bodies;
    expect(until(w, 6, () => castHeld(w, c), stay)).toBe(true);
    run(w, T(0.6), {}, stay);
    expect(b.chill[0]).toBeGreaterThan(0.05);
    let most = 0;
    until(w, 8, () => { most = Math.max(most, b.frozen[0]); return false; }, () => { stay(); if (!b.frozen[0]) { b.wet[0] = 1; b.soak[0] = 1; } });
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(T(STATUS.freezeByFoe));
  });
});

describe('a caster of Life', () => {
  it('mends the brute, until somebody stands in the beam', () => {
    const { w, c, stay } = alone('life', 6), b = w.bodies, [br] = enemies(w, ARCH.brute), hold = () => { stay(); put(w, br, 0, -1); };
    b.hp[br] = 100;
    expect(until(w, 6, () => castHeld(w, c), hold)).toBe(true);
    run(w, 60, {}, hold);
    expect(b.hp[br]).toBeGreaterThan(112);
    const was = b.hp[br];
    b.hp[0] = 50;
    run(w, 30, {}, () => { put(w, br, 0, -1); put(w, 0, b.x[c] * 0.5, (b.y[c] - 1) / 2); });
    expect(b.hp[br]).toBeLessThan(was + 2);
    expect(b.hp[0]).toBeGreaterThan(50);
  });
});

describe('a caster of Shield', () => {
  it('holds his pane before a friend, not himself, and lets it go', () => {
    const { w, c, stay } = alone('shield', 3), b = w.bodies, g = devSpawnEnemy(w, ARCH.brute, 2, -5), hold = () => { stay(); put(w, g, 2, -5); };
    expect(until(w, 6, () => paneOf(w, c) >= 0, hold)).toBe(true);
    const k = paneOf(w, c), x = (w.walls.x1[k] + w.walls.x2[k]) / 2, y = (w.walls.y1[k] + w.walls.y2[k]) / 2;
    expect(Math.hypot(x - b.x[g], y - b.y[g])).toBeLessThan(1.6);
    expect(until(w, 7, () => paneOf(w, c) < 0, hold)).toBe(true);
  });
});

describe('two casters', () => {
  it('Fire and Cold never go for the same wizard at once', () => {
    const { w, c, stay } = alone('fire', -2), d = devSpawnEnemy(w, ARCH.shaman, 3, -6), m = w.magic!;
    m.el[d] = EL.cold;
    let fire = 0, cold = 0;
    for (let t = 0; t < T(40); t++) {
      run(w, 1, {}, stay);
      const f = m.cast[c] > 0 || m.laid[c] > 0, i = m.cast[d] > 0;
      expect(f && i).toBe(false);
      if (f) fire++; if (i) cold++;
    }
    expect(fire).toBeGreaterThan(0);
    expect(cold).toBeGreaterThan(0);
  });
});
