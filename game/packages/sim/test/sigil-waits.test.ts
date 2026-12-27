/** Sigil queues while a Binding is on its way back, and only then. why: design/2026-12-27-sigil-queues-while-it-comes-back */
import { describe, expect, it } from 'vitest';
import { BTN, CASTING, DEVICE, EL, NO_INPUT, RHYTHM, T, createWorld, freeBindings, quantize, sigilWaits, step, type PlayerInput, type World } from '../src';

const run = (w: World, n: number, p: Partial<PlayerInput> = {}) => { for (let t = 0; t < n; t++) step(w, [quantize({ ...NO_INPUT, aimX: 200, ...p }), NO_INPUT, NO_INPUT, NO_INPUT]); };
const press = (w: World, id: number) => { run(w, 1, { press0: id }); run(w, 1); };
const glyphs = (w: World) => Array.from(w.devices.type).filter((t) => t === DEVICE.glyph).length;
const glyph = (w: World, aimY: number) => { run(w, 3, { buttons: BTN.area, aimY }); run(w, T(0.8), { aimY }); };

/** Every Binding in a snare glyph, each a little apart. */
function spent(): World {
  const w = createWorld(3, 1, { room: 'practice' });
  for (let k = 0; k < CASTING.bindings; k++) { press(w, EL.sigil); glyph(w, k * 100 - 100); }
  expect([glyphs(w), freeBindings(w, 0)]).toEqual([CASTING.bindings, 0]);
  return w;
}
/** The same with the first glyph gone, so one Binding is cooling. */
function cooling(): World {
  const w = spent();
  w.devices.type[Array.from(w.devices.type).findIndex((t) => t === DEVICE.glyph)] = DEVICE.none;
  run(w, 2);
  expect([freeBindings(w, 0), sigilWaits(w, 0)]).toEqual([0, true]);
  return w;
}

describe('Sigil while no Binding is free', () => {
  it('is refused with every Binding held', () => {
    const w = spent();
    press(w, EL.sigil);
    expect(w.seats.queueLen[0]).toBe(0);
  });

  it('queues while one cools, is refused a cast, and goes once it is back', () => {
    const w = cooling();
    press(w, EL.sigil);
    expect(w.seats.queueLen[0]).toBe(1);
    glyph(w, 150);
    expect([glyphs(w), w.seats.queueLen[0]]).toEqual([CASTING.bindings - 1, 1]);
    run(w, T(CASTING.bindCooldown));
    expect([glyphs(w), sigilWaits(w, 0)]).toEqual([CASTING.bindings - 1, false]); // the refused click never goes off by itself
    glyph(w, 150);
    expect([glyphs(w), w.seats.queueLen[0]]).toEqual([CASTING.bindings, 0]);
  });

  it('keeps your creations when a cast comes between two quick presses', () => {
    const w = cooling();
    w.seats.bindCool.forEach((n, j) => { if (n) w.seats.bindCool[j] = 4; });
    press(w, EL.sigil);
    expect(w.seats.queueLen[0]).toBe(1);
    run(w, 4, { buttons: BTN.area, aimY: 150 });
    let n = 6;
    while (glyphs(w) < CASTING.bindings && n < 60) { run(w, 1, { aimY: 150 }); n++; }
    expect(n).toBeLessThan(T(RHYTHM.dryTap));
    expect(glyphs(w)).toBe(CASTING.bindings);
    press(w, EL.sigil);
    expect(glyphs(w)).toBe(CASTING.bindings);
  });

  it('still takes back your oldest creation when pressed twice quickly', () => {
    const w = cooling();
    run(w, 1, { press0: EL.sigil, aimX: -200 }); run(w, 1, { aimX: -200 });
    run(w, 1, { press0: EL.sigil, aimX: -200 });
    expect([glyphs(w), w.seats.queueLen[0]]).toEqual([CASTING.bindings - 2, 0]);
  });
});
