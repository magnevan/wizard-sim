/** Tiredness on the roads through the wilds (tired.ts): what tires a party, what it costs them, and sleeping it off. */
import { describe, expect, it } from 'vitest';
import { BTN, EL, MAX_SEATS, N_EL, NO_INPUT, RUNES, TIRED, TIRED_STATE, createWorld, hashWorld, regenOf, restore, restTired, setTired, snapshot, step, tiredBring, tiredCarry, tiredRegen, tiredState, tiredWalk, tiredness, type PlayerInput, type World } from '../src/index';
import { room } from './trip-walk';

type Inputs = Partial<Record<number, Partial<PlayerInput>>>;
const go = (w: World, ticks: number, by: Inputs = {}): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, (_, s) => ({ ...NO_INPUT, aimX: 1, ...by[s] }))); };
/** Seat s is moved `far` u along, as fast as somebody walks. */
const carry = (w: World, s: number, far: number, step_ = 0.09): void => { for (let d = 0; d < Math.abs(far); d += step_) { w.bodies.x[s] += Math.sign(far) * step_; go(w, 1); } };
/** One Fire rune at nothing. */
const cast = (w: World, s: number): void => { w.seats.runes[s * 9 + EL.fire - 1] = 1; go(w, 1, { [s]: { press0: EL.fire } }); go(w, 2, { [s]: { buttons: BTN.force } }); go(w, 60); };

describe('what tires a party', () => {
  it('is travelling on, and not wandering about one place', () => {
    const w = room(1); go(w, 2);
    for (let k = 0; k < 4; k++) { carry(w, 0, 8); carry(w, 0, -8); }
    expect(tiredness(w, 0)).toBe(0);
    carry(w, 0, 14 + 18);
    expect(tiredness(w, 0)).toBeCloseTo(18 / TIRED.travel, 3);
  });

  it('is casting in a fight, and not outside one', () => {
    const w = room(1); go(w, 2);
    cast(w, 0);
    expect(tiredness(w, 0)).toBe(0);
    w.tired!.fight[0] = 1; w.seats.runes[EL.fire - 1] = 1;
    const was = snapshot(w);
    go(w, 1, { 0: { press0: EL.fire } }); w.tired!.fight[0] = 1;
    go(w, 1, { 0: { buttons: BTN.force } });
    expect(tiredness(w, 0)).toBeCloseTo(1 / TIRED.casts, 6);
    restore(w, was);
    expect(tiredness(w, 0)).toBe(0);
  });

  it('is shared out over the party, so whoever does the most isn’t worn out first', () => {
    const w = room(2); go(w, 2);
    carry(w, 0, 14 + 36);
    expect(tiredness(w, 0)).toBeCloseTo(18 / TIRED.travel, 3);
    expect(tiredness(w, 1)).toBe(tiredness(w, 0));
  });

  it('is not being put somewhere else', () => {
    const w = room(1); go(w, 2);
    w.bodies.x[0] += 200; go(w, 2);
    expect(tiredness(w, 0)).toBe(0);
  });

  it('finds whoever joins as tired as the others', () => {
    const w = room(1); go(w, 2); setTired(w, 0.5); w.tired!.k[1] = 0;
    go(w, 1, { 1: { buttons: BTN.join } }); go(w, 1);
    expect(w.seats.active[1]).toBe(1);
    expect(tiredness(w, 1)).toBeCloseTo(0.5, 6);
  });

  it('only happens on the roads', () => {
    const w = createWorld(3, 1, { room: 'sanctum' });
    setTired(w, 1); restTired(w, 0);
    expect(w.tired).toBeNull();
    expect([tiredness(w, 0), tiredState(w, 0), tiredRegen(w, 0), tiredWalk(w, 0)]).toEqual([0, TIRED_STATE.rested, 1, 1]);
  });
});

describe('what it does', () => {
  it('slows the runes when tired, and more, with the walking, when exhausted', () => {
    const w = room(1);
    const says = (k: number): number[] => { setTired(w, k); return [tiredState(w, 0), Math.round((regenOf(w, 0) / RUNES.regen) * 1e9) / 1e9, tiredWalk(w, 0)]; };
    expect(says(TIRED.from - 0.01)).toEqual([TIRED_STATE.rested, 1, 1]);
    expect(says(TIRED.from)).toEqual([TIRED_STATE.tired, TIRED.regen, 1]);
    expect(says(TIRED.exhausted - 0.01)[0]).toBe(TIRED_STATE.tired);
    expect(says(TIRED.exhausted)).toEqual([TIRED_STATE.exhausted, TIRED.exhaustedRegen, TIRED.exhaustedWalk]);
    const walked = (k: number): number => { setTired(w, k); const x = w.bodies.x[0]; go(w, 60, { 0: { moveX: 127 } }); return w.bodies.x[0] - x; };
    const rested = walked(0); go(w, 30);
    expect(walked(1) / rested).toBeCloseTo(TIRED.exhaustedWalk, 1);
  });

  it('is slept off, in part by whoever kept watch', () => {
    const w = room(2); setTired(w, 0.8);
    restTired(w, 0); restTired(w, 1, 0.5);
    expect([tiredness(w, 0), tiredness(w, 1)]).toEqual([0, 0.4]);
  });

  it('takes the attuned rune as you become exhausted, and not one attuned to after', () => {
    const w = room(1); go(w, 2);
    const g = w.night!.gift; g[EL.fire - 1] = 2; g[EL.cold - 1] = g[N_EL] = 1; setTired(w, TIRED.exhausted - 0.001); go(w, 2);
    expect([g[EL.fire - 1], g[EL.cold - 1]]).toEqual([2, 1]);
    carry(w, 0, 14 + 4);
    expect([tiredState(w, 0), g[EL.fire - 1], g[EL.cold - 1], g[N_EL]]).toEqual([TIRED_STATE.exhausted, 0, 0, 1]); // (and nobody else's)
    g[EL.fire - 1] = 1; go(w, 5);
    expect(g[EL.fire - 1]).toBe(1);
  });

  it('comes along into the next land', () => {
    const w = room(2), next = room(2); setTired(w, 0.8, 0); setTired(w, 0.3, 1);
    tiredBring(next, tiredCarry(w)); go(next, 2);
    expect([tiredness(next, 0), tiredness(next, 1)]).toEqual([expect.closeTo(0.8, 4), expect.closeTo(0.3, 4)]);
    tiredBring(next, []);
    expect(tiredness(next, 0)).toBe(0);
    expect(tiredCarry(createWorld(3, 1, { room: 'sanctum' }))).toEqual([]);
  });

  it('is the same again after a rollback', () => {
    const w = room(2); go(w, 2); setTired(w, 0.3);
    const was = snapshot(w); carry(w, 0, 30); const h = hashWorld(w);
    restore(w, was); carry(w, 0, 30);
    expect(hashWorld(w)).toBe(h);
  });
});
