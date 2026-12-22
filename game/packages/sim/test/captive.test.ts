// The goblin tied at the main gate and the guard with it (captive.ts): there while someone is near, and nothing changes them.
import { describe, expect, it } from 'vitest';
import { ARCH, CAPTIVE, EL, EV, KIND, NO_INPUT, T, captiveBody, captiveOf, captiveSpot, captiveStrain, createWorld, hashWorld, restore, snapshot, alive, spawnAlly, spawnEnemy, step, type PlayerInput, type World } from '../src';
import { applyHit } from '../src/hit';
import { floorDisc } from '../src/surfaces';
import { weaponBlow } from '../src/blows';

const run = (w: World, ticks: number, input: PlayerInput = NO_INPUT) => { for (let i = 0; i < ticks; i++) step(w, [input, NO_INPUT, NO_INPUT, NO_INPUT]); };
/** The opening, with a wizard (dx, dy) from the goblin. */
function at(dx: number, dy: number): World {
  const w = createWorld(7, 1, { room: 'opening' });
  put(w, dx, dy);
  step(w, [NO_INPUT]);
  return w;
}
function put(w: World, dx: number, dy: number): void {
  const [x, y] = captiveSpot(w.def, 'goblin');
  w.bodies.x[0] = x + dx; w.bodies.y[0] = y + dy;
}
const both = (w: World) => [captiveBody(w, 'goblin'), captiveBody(w, 'guard')];
const count = (w: World) => [...w.bodies.arch].filter((a, i) => a === ARCH.captive && w.bodies.kind[i] === KIND.ally).length;

describe('the goblin at the gate', () => {
  it('is there with its guard while a wizard is near, and gone when all have left', () => {
    const w = at(-20, 3);
    expect(both(w).every((i) => i >= 0)).toBe(true);
    expect(captiveOf(w, captiveBody(w, 'guard'))).toBe('guard');
    put(w, -CAPTIVE.leave - 5, 0);
    run(w, 2);
    expect(count(w)).toBe(0);
    put(w, -20, 3);
    run(w, 2);
    expect(count(w)).toBe(2);
  });

  it('throws itself at the rope as you pass, then rests', () => {
    const w = at(-20, 3);
    run(w, T(2));
    expect(captiveStrain(w)).toBe(-1);
    put(w, 1, 3.5);
    run(w, 2);
    expect(captiveStrain(w)).toBeGreaterThanOrEqual(0);
    run(w, T(CAPTIVE.strain));
    expect(captiveStrain(w)).toBe(-1);
    run(w, T(CAPTIVE.rest));
    expect(captiveStrain(w)).toBeGreaterThanOrEqual(0);
  });

  it('is not hurt, moved, healed or marked by anything, nor is its guard', () => {
    const w = at(1, 3.5), b = w.bodies;
    for (const i of both(w)) {
      const [x, y] = [b.x[i], b.y[i]];
      for (const el of [EL.fire, EL.water, EL.cold, EL.lightning, EL.earth, EL.arcane, EL.life]) {
        const els = new Uint8Array(9); els[el - 1] = 4;
        applyHit(w, i, els, 0, { scale: 1, heal: el === EL.life, scald: false, freeze: false, frontal: false, dirX: 1, dirY: 0, push: 5, source: 0 } as Parameters<typeof applyHit>[4]);
      }
      weaponBlow(w, 0, 0, { half: 0.5, reach: 12, dmg: 50, knock: 20, scale: 1, look: 0, p: null, move: 'sweep' });
      // the blow shows that it did no harm, and no number
      expect(w.events.filter((e) => e.who === i && e.ev === EV.knock)).toHaveLength(1);
      expect(w.events.some((e) => e.who === i && (e.kind === 'hit' || e.kind === 'heal'))).toBe(false);
      run(w, 30);
      expect([b.x[i], b.y[i], b.hp[i]]).toEqual([x, y, b.maxHp[i]]);
      expect([b.burn[i], b.wet[i], b.chill[i], b.frozen[i], b.stun[i], b.down[i]]).toEqual([0, 0, 0, 0, 0, 0]);
    }
  });

  it('stands in a fire, a puddle or the rain and shows nothing of it', () => {
    for (const el of [EL.fire, EL.water, EL.ice]) {
      const w = at(4, 6), b = w.bodies;
      for (let k = 0; k < 90; k++) { for (const i of both(w)) floorDisc(w, b.x[i], b.y[i], 1, el); step(w, [NO_INPUT]); }
      for (const i of both(w)) expect([b.hp[i], b.burn[i], b.wet[i], b.chill[i], b.frozen[i]], `floor ${el}`).toEqual([b.maxHp[i], 0, 0, 0, 0]);
    }
  });

  it('is in the way of nothing you cast, but nobody walks through it', () => {
    const w = at(-3, 0), b = w.bodies, g = captiveBody(w, 'goblin');
    expect(alive(w, g)).toBe(false);
    const from = b.x[g] - 0.5;
    b.x[0] = from; b.y[0] = b.y[g];
    run(w, 5);
    expect(Math.hypot(b.x[0] - b.x[g], b.y[0] - b.y[g])).toBeGreaterThan(b.r[g] + b.r[0] - 0.05);
  });

  it('is laid again with its guard after its slot went to somebody else', () => {
    const w = at(1, 3.5), b = w.bodies, [g, h] = both(w);
    b.kind[g] = b.kind[h] = KIND.none;
    expect(spawnAlly(w, ARCH.soldier, b.x[0] - 6, b.y[0], {})).toBe(Math.min(g, h));
    run(w, 2);
    expect(count(w)).toBe(2);
    expect(new Set(both(w)).size).toBe(2);
  });

  it('is nothing an enemy goes for', () => {
    const w = at(-14, 3), g = captiveBody(w, 'goblin');
    const e = spawnEnemy(w, ARCH.swarmer, w.bodies.x[g] + 3, w.bodies.y[g] + 3, {});
    const far = Math.abs(w.bodies.x[e] - w.bodies.x[0]);
    run(w, 60);
    expect(Math.abs(w.bodies.x[e] - w.bodies.x[0])).toBeLessThan(far);
  });

  it('rolls back in the middle of a throw', () => {
    const w = at(1, 3.5);
    run(w, 40);
    const s = snapshot(w);
    run(w, 50);
    const h = hashWorld(w);
    restore(w, s);
    run(w, 50);
    expect(hashWorld(w)).toBe(h);
  });
});
