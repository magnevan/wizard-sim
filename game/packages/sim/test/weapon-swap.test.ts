/** Conjuring a weapon while you hold one takes over its Binding at once (#577). */
import { afterEach, describe, expect, it } from 'vitest';
import { BTN, EL, FRONT, NO_INPUT, ROUTE, T, bindMax, createWorld, freeBindings, quantize, step, unlock, type PlayerInput, type World } from '../src';

const run = (w: World, n: number, p: Partial<PlayerInput> = {}) => { for (let t = 0; t < n; t++) step(w, [quantize({ ...NO_INPUT, aimX: 200, ...p }), NO_INPUT, NO_INPUT, NO_INPUT]); };
const press = (w: World, id: number) => { run(w, 1, { press0: id }); run(w, 1); };
const conjure = (w: World) => { run(w, 2, { buttons: BTN.weapon }); run(w, T(0.7)); };

/** One wizard with the route's one Binding, holding the plain blade, with Fire to spend. */
function bladed(): World {
  const w = createWorld(3, 1, { room: 'drum' });
  unlock(w, EL.fire, 2);
  w.seats.runes[EL.fire - 1] = 2;
  run(w, 2);
  press(w, EL.sigil); conjure(w);
  expect(w.seats.weapon[0]).toBe(EL.sigil);
  expect([bindMax(w, 0), freeBindings(w, 0)]).toEqual([ROUTE.sigil, 0]);
  return w;
}

const was = { ...FRONT };
afterEach(() => { Object.assign(FRONT, was); });

describe('a weapon that holds no Binding (FRONT.arms)', () => {
  it('lets no Sigil be queued or cast that could not be without it', () => {
    Object.assign(FRONT, { arms: 1 });
    const w = createWorld(3, 1, { dummies: false });
    press(w, EL.fire); press(w, EL.sigil); conjure(w);
    expect([w.seats.weapon[0], freeBindings(w, 0)]).toEqual([EL.fire, bindMax(w, 0)]);
    for (let n = 0; n < bindMax(w, 0); n++) { press(w, EL.cold); press(w, EL.sigil); run(w, 2, { buttons: BTN.force }); run(w, T(1)); }
    expect(freeBindings(w, 0)).toBe(0);
    press(w, EL.sigil);
    expect(w.seats.queueLen[0]).toBe(0);
    run(w, T(1)); press(w, EL.sigil); press(w, EL.sigil); // (let one go: now a Sigil can wait for it)
    run(w, T(0.7)); press(w, EL.sigil);
    expect(w.seats.queueLen[0]).toBe(1);
    conjure(w);
    expect(w.seats.queueLen[0]).toBe(1); // not before the Binding is back
    run(w, T(4)); conjure(w);
    expect(w.seats.queueLen[0]).toBe(0);
  });
});

describe('swapping the weapon you hold, with no free Binding', () => {
  it('gives the new one at once, and no Binding cools down', () => {
    const w = bladed();
    press(w, EL.fire); press(w, EL.sigil); conjure(w);
    expect(w.seats.weapon[0]).toBe(EL.fire);
    run(w, T(1));
    press(w, EL.sigil); conjure(w);
    expect(w.seats.weapon[0]).toBe(EL.sigil); // and back again straight away
  });

  it('keeps Sigil pressed twice quickly over nothing as letting it go', () => {
    const w = bladed();
    press(w, EL.sigil); press(w, EL.sigil);
    expect(w.seats.weapon[0]).toBe(0);
    expect(w.seats.queueLen[0]).toBe(0);
  });

  it('lets go with a double-tap after a Sigil left queued', () => {
    const w = bladed();
    press(w, EL.sigil); run(w, T(1));
    press(w, EL.sigil); press(w, EL.sigil);
    expect(w.seats.weapon[0]).toBe(0);
  });

  it('lets go with a double-tap on a full queue', () => {
    const w = bladed();
    unlock(w, EL.life, 5);
    w.seats.runes[EL.life - 1] = 5;
    for (let k = 0; k < 5; k++) press(w, EL.life);
    press(w, EL.sigil); press(w, EL.sigil);
    expect(w.seats.weapon[0]).toBe(0);
  });

  it('keeps it when the two presses are slow', () => {
    const w = bladed();
    press(w, EL.sigil); run(w, T(1)); press(w, EL.sigil);
    expect(w.seats.weapon[0]).toBe(EL.sigil);
  });
});
