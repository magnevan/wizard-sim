/** The tide stone, a trial: a wizard with it turned on harms enemies less and controls them more with Water and Cold (tide.ts). */
import { afterEach, describe, expect, it } from 'vitest';
import { ARCH, BUFF_CLICK, EL, MAX_SEATS, N_EL, NO_INPUT, TIDE_CLICK, createWorld, spawnEnemy, step, tideOn, tideTurning, type World } from '../src';
import { putAura } from '../src/auras';
import { compile } from '../src/compile';
import { TIDE } from '../src/config';
import { hit, hitOpts, payloadOf } from '../src/payload';

const was = { ...TIDE };
afterEach(() => { Object.assign(TIDE, was); });
const world = (): World => createWorld(3, 2, { room: 'practice', dummies: false } as never);
const click = (w: World, seat = 0): void => step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s === seat ? { ...NO_INPUT, press0: BUFF_CLICK, press1: TIDE_CLICK + 1 } : NO_INPUT)));
const wait = (w: World, secs: number): void => { for (let t = 0; t < secs * 60; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };

describe('the tide stone', () => {
  it('is nobody\'s while the match has none', () => {
    const w = world(); click(w); wait(w, TIDE.turns + 1);
    expect([tideOn(w, 0), w.seats.tideT[0], w.seats.queueLen[0]]).toEqual([false, 0, 0]);
  });

  it('turns some seconds after a click, for who clicked it only, and a second click before that calls it off', () => {
    TIDE.on = 1;
    const w = world(); click(w);
    wait(w, TIDE.turns - 0.5); expect([tideOn(w, 0), tideTurning(w, 0) > 0]).toEqual([false, true]);
    wait(w, 1); expect([tideOn(w, 0), tideOn(w, 1), tideTurning(w, 0)]).toEqual([true, false, 0]);
    click(w); wait(w, 1); click(w); wait(w, TIDE.turns + 1); expect(tideOn(w, 0)).toBe(true);
    click(w); wait(w, TIDE.turns + 1); expect(tideOn(w, 0)).toBe(false);
  });

  it('reaches the enemies round an aura too, and goes back to off when the trial does', () => {
    TIDE.on = 1;
    const near = (els: ('cold' | 'water' | 'fire')[], on: boolean) => {
      const w = world(), b = w.bodies, t = spawnEnemy(w, ARCH.brute, b.x[0] + 1.6, b.y[0]);
      w.seats.tide[0] = on ? 1 : 0;
      const counts = new Uint8Array(N_EL); counts[EL.sigil - 1] = 1; counts[EL[els[0]] - 1] = 1; putAura(w, 0, 0, counts, 600);
      for (let n = 0; n < 40; n++) { b.x[t] = b.x[0] + 1.6; b.y[t] = b.y[0]; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); }
      return { chill: b.chill[t], soak: b.soak[t], burn: b.burnPool[t] + b.maxHp[t] - b.hp[t] };
    };
    for (const [el, what, times] of [['cold', 'chill', TIDE.more], ['water', 'soak', TIDE.more], ['fire', 'burn', TIDE.harm]] as const) {
      const [off, on] = [near([el], false)[what], near([el], true)[what]];
      expect(off, el).toBeGreaterThan(0); expect(on / off, el).toBeGreaterThan(times - 0.15); expect(on / off, el).toBeLessThan(times * 1.3); // (it wears off meanwhile, so what is on tops up by more than its share)
    }
    const w = world(); w.seats.tide[0] = 1; TIDE.on = 0; wait(w, 0.1); TIDE.on = 1; expect(tideOn(w, 0)).toBe(false);
  });

  it('halves what its wearer does to an enemy, burn and all, and makes their Water and Cold do half again as much; not to a friend', () => {
    TIDE.on = 1;
    const struck = (els: ('fire' | 'cold' | 'water' | 'lightning')[], on: boolean, foe = true) => {
      const w = world(), b = w.bodies, t = foe ? spawnEnemy(w, ARCH.brute, 5, 5) : 1, hp = b.hp[t];
      w.seats.tide[0] = on ? 1 : 0;
      const p = payloadOf(compile(els, 'force')); hit(w, t, p, hitOpts(p, 0, 0.5, 1, 0));
      return { hurt: hp - b.hp[t], burn: b.burnPool[t], chill: b.chill[t], soak: b.soak[t] };
    };
    const [bolt, less] = [struck(['fire', 'lightning'], false), struck(['fire', 'lightning'], true)];
    expect(less.hurt).toBeCloseTo(bolt.hurt * TIDE.harm); expect(less.burn).toBeCloseTo(bolt.burn * TIDE.harm);
    const [cold, colder] = [struck(['cold'], false), struck(['cold'], true)], [wet, wetter] = [struck(['water'], false), struck(['water'], true)];
    expect(cold.chill).toBeGreaterThan(0); expect(colder.chill).toBeCloseTo(cold.chill * TIDE.more); expect(colder.hurt).toBeCloseTo(cold.hurt * TIDE.harm);
    expect(wet.soak).toBeGreaterThan(0); expect(wetter.soak).toBeCloseTo(wet.soak * TIDE.more);
    expect(struck(['cold'], true, false)).toEqual(struck(['cold'], false, false));
  });
});
