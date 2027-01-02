/** Floating lights (src/lights.ts): Sigil alone on Force. */
import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, CASTING, EL, KIND, LIGHTS, MAX_LIGHTS, MAX_SEATS, N_EL, NO_INPUT, createWorld, elementId, freeBindings, quantize, step, type PlayerInput, type World } from '../src';

const tick = (w: World, at: readonly [number, number], over: Partial<PlayerInput> = {}, n = 1): void => {
  for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: (at[0] - w.bodies.x[0]) * 32, aimY: (at[1] - w.bodies.y[0]) * 32, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);
};
const cast = (w: World, els: readonly Element[], at: readonly [number, number], btn: number, hold = 1, after = 90): void => {
  for (const e of els) tick(w, at, { press0: elementId(e) });
  tick(w, at, { buttons: btn }, hold); tick(w, at, {}, after);
};
const arena = (): World => { const w = createWorld(1, 1, { dummies: false }); w.bodies.x[0] = w.bodies.y[0] = 0; return w; };
const up = (w: World): number => w.lights.on.reduce((n, on) => n + on, 0);
const runes = (w: World, k = 0): number[] => Array.from(w.lights.els.subarray(k * N_EL, (k + 1) * N_EL));
const colour = (w: World, k = 0): number[] => runes(w, k).flatMap((n, e) => (n ? [e + 1] : []));

describe('the floating light', () => {
  it('drifts from your hand to the cursor and holds no Binding', () => {
    const w = arena();
    cast(w, ['sigil'], [5, -2], BTN.force, 1, 4);
    expect(up(w)).toBe(0); // (still winding up)
    while (!up(w) && w.clock[0] < 120) tick(w, [5, -2]);
    expect(Math.hypot(w.lights.x[0], w.lights.y[0])).toBeLessThan(1);
    expect(w.seats.queueLen[0]).toBe(0);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings);
    tick(w, [-3, 3], {}, 150); // (where you aim since doesn't matter)
    expect(w.lights.x[0]).toBeCloseTo(5, 1); expect(w.lights.y[0]).toBeCloseTo(-2, 1);
    expect(colour(w)).toEqual([]);
  });

  it('you keep three: the next puts out the oldest', () => {
    expect(MAX_LIGHTS).toBe(MAX_SEATS * LIGHTS.each);
    const w = arena();
    for (let n = 0; n < LIGHTS.each + 1; n++) cast(w, ['sigil'], [3 + n, 0], BTN.force);
    expect(up(w)).toBe(LIGHTS.each);
    expect(Array.from(w.lights.homeX.subarray(0, LIGHTS.each)).map(Math.round).sort()).toEqual([4, 5, 6]);
  });

  const SPELLS: [string, Element[], number, readonly [number, number], number, number[]][] = [
    ['a spray', ['fire', 'fire'], BTN.force, [4, 0], 40, [EL.fire]],
    ['a beam', ['arcane'], BTN.force, [6, 0], 40, [EL.arcane]],
    ['a healing beam', ['life'], BTN.force, [6, 0], 40, [EL.life]],
    ['a rock', ['earth'], BTN.force, [6, 0], 30, [EL.earth]],
    ['ice shards', ['water', 'cold'], BTN.force, [6, 0], 60, [EL.ice]],
    ['lightning with nobody to strike', ['lightning'], BTN.force, [6, 0], 30, [EL.lightning]],
    ['a patch on the ground', ['water'], BTN.area, [3, 0.5], 1, [EL.water]],
    ['a healing spring', ['life'], BTN.area, [3, 0.5], 1, [EL.life]],
    ['a steam cloud', ['water', 'fire'], BTN.area, [3, 0.5], 1, [EL.water, EL.fire]],
    ['a burst', ['cold'], BTN.weapon, [3, 0], 1, [EL.cold]],
    ['two elements at once', ['fire', 'arcane'], BTN.force, [6, 0], 40, [EL.arcane, EL.fire]],
  ];
  it('takes the colour of whatever spell passes through it, and swings back to its place', () => {
    const wrong: string[] = [];
    for (const [name, els, btn, at, hold, want] of SPELLS) {
      const w = arena();
      cast(w, ['sigil'], [3, 0], BTN.force);
      cast(w, els, at, btn, hold, 0);
      let far = 0;
      for (let k = 0; k < 240; k++) { tick(w, at); far = Math.max(far, Math.hypot(w.lights.x[0] - 3, w.lights.y[0])); }
      const got = colour(w), back = Math.hypot(w.lights.x[0] - 3, w.lights.y[0]);
      if (String(got) !== String(want)) wrong.push(`${name}: ${got} and not ${want}`);
      if (far > LIGHTS.string || far < 0.1 || back > 0.05) wrong.push(`${name}: went ${far.toFixed(2)} u, ${back.toFixed(2)} u off in the end`);
    }
    expect(wrong).toEqual([]);
  });

  it('a spell that goes by leaves it alone, and it stops nothing', () => {
    const w = arena(), b = w.bodies;
    cast(w, ['sigil'], [3, 0], BTN.force);
    cast(w, ['fire'], [0, 5], BTN.force, 40);
    expect(colour(w)).toEqual([]);
    b.kind[8] = KIND.dummy; b.team[8] = 2; b.x[8] = 6; b.y[8] = 0; b.r[8] = 0.5; b.hp[8] = b.maxHp[8] = 400;
    cast(w, ['earth'], [6, 0], BTN.force, 30);
    expect(colour(w)).toEqual([EL.earth]);
    expect(b.hp[8]).toBeLessThan(400);
  });
});
