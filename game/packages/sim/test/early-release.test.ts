import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, CASTING, EL, N_EL, NO_INPUT, RHYTHM, RUNES, STRUCT, T, createWorld, elementId, quantize, step, wardsOn, type World } from '../src';

const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
/** Seat 0 acts with the cursor (dx, dy) u from itself. */
function act(w: World, over: object, n = 1, aimX = 6, aimY = 0): void {
  for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: aimX * 32, aimY: aimY * 32, ...over }), ...idle.slice(1)]);
}
const queue = (w: World, ...els: Element[]): void => { for (const e of els) { act(w, { press0: elementId(e) }); act(w, {}); } };
const world = (seats = 1): World => { const w = createWorld(1, seats, { dummies: false }); w.bodies.x[0] = w.bodies.y[0] = 0; if (seats > 1) { w.bodies.x[1] = 5; w.bodies.y[1] = 0; } return w; };
const near = (w: World): number => w.seats.phase[0];

describe('a held spell let go early gives runes back', () => {
  /** Runes of `el` missing after holding the spell for `ticks` of its channel, with regen off. */
  function spent(el: Element, els: Element[], ticks: number, stun = false): number {
    const was = RUNES.regen; (RUNES as { regen: number }).regen = 0;
    try {
      const w = world(), k = elementId(el) - 1, full = w.seats.runes[k];
      queue(w, ...els);
      for (let t = 0; t < 60 && near(w) !== 3; t++) act(w, { buttons: BTN.force });
      act(w, { buttons: BTN.force }, ticks);
      if (stun) w.bodies.stun[0] = 5;
      act(w, {}, 3);
      return full - w.seats.runes[k];
    } finally { (RUNES as { regen: number }).regen = was; }
  }
  const free = T(RHYTHM.naturalChannel);

  it('spends the share of the free time used, a beam and a spray alike', () => {
    expect(spent('arcane', ['arcane', 'arcane'], free / 2)).toBeCloseTo(1, 1);
    expect(spent('fire', ['fire', 'fire'], free / 2)).toBeCloseTo(1, 1);
  });
  it('let go in the wind-up it costs nothing, a tap channelLeast, the whole free time all of it', () => {
    expect(spent('fire', ['fire'], 0)).toBeCloseTo(0, 5);
    expect(spent('fire', ['fire'], 1)).toBeCloseTo(RHYTHM.channelLeast, 5);
    expect(spent('fire', ['fire'], free - 1)).toBeGreaterThan(0.97);
  });
  it('an Ice stream gives back Water and Cold', () => {
    expect(spent('water', ['water', 'cold'], free / 2)).toBeCloseTo(0.5, 1);
    expect(spent('cold', ['water', 'cold'], free / 2)).toBeCloseTo(0.5, 1);
  });
  it('past the free time nothing comes back, nor when a stun breaks it', () => {
    expect(spent('fire', ['fire'], free + 30)).toBeGreaterThan(1);
    expect(spent('fire', ['fire'], 10, true)).toBeCloseTo(1, 5);
  });
});

describe('clearing afflictions', () => {
  const self = (w: World, els: Element[], aimX = 0): void => { for (const e of els) act(w, { press0: elementId(e) }, 1, aimX); act(w, { buttons: BTN.self }, 1, aimX); act(w, {}, 30, aimX); };

  it('one Fire on yourself dries a full soak, chilled or not, and lights nothing', () => {
    for (const chill of [0, 0.25]) {
      const w = world(), b = w.bodies;
      b.wet[0] = b.soak[0] = 1; b.chill[0] = chill;
      self(w, ['fire']);
      expect([b.wet[0], b.soak[0], b.burn[0]]).toEqual([0, 0, 0]);
    }
  });
  it('Steam on yourself leaves you wet', () => {
    const w = world(); w.bodies.wet[0] = w.bodies.soak[0] = 1;
    self(w, ['fire', 'water']);
    expect(w.bodies.wet[0]).toBe(1);
  });

  const afflict = (w: World, i: number): void => { const b = w.bodies; b.wet[i] = b.soak[i] = 1; b.chill[i] = 1; b.burn[i] = 600; b.burnPool[i] = 1; b.burnRate[i] = 0.001; };
  it('a ward clears its own element and leaves the others', () => {
    const left = (els: Element[]): boolean[] => { const w = world(), b = w.bodies; afflict(w, 0); self(w, ['shield', ...els]); expect(wardsOn(w, 0)).toHaveLength(1); return [b.wet[0] > 0, b.burn[0] > 0, b.chill[0] > 0]; };
    expect(left(['water'])).toEqual([false, true, true]);
    expect(left(['fire'])).toEqual([true, false, true]);
    expect(left(['cold'])).toEqual([true, true, false]);
    expect(left([])).toEqual([true, true, true]);
    expect(left(['earth', 'water'])).toEqual([true, true, true]);
  });
  it("a Cold ward frees a frozen friend, and its caster pays", () => {
    const paid = (frozen: number): number => {
      const w = world(2); w.bodies.frozen[1] = frozen;
      for (const e of ['shield', 'cold'] as Element[]) act(w, { press0: elementId(e) }, 1, 5);
      const conc = w.seats.conc[0]; let low = conc;
      act(w, { buttons: BTN.self }, 1, 5);
      for (let t = 0; t < 30; t++) { act(w, {}, 1, 5); low = Math.min(low, w.seats.conc[0]); }
      expect(w.bodies.frozen[1]).toBe(0);
      expect(wardsOn(w, 1)).toHaveLength(1);
      return conc - low;
    };
    expect(paid(0)).toBeLessThan(1);
    expect(paid(600)).toBeCloseTo(CASTING.wardClears, 0);
  });
  it('the price never takes the ward down', () => {
    const w = world(); w.bodies.wet[0] = w.bodies.soak[0] = 1;
    for (const e of ['shield', 'water'] as Element[]) act(w, { press0: elementId(e) }, 1, 0);
    w.seats.conc[0] = STRUCT.reserve + 0.5;
    act(w, { buttons: BTN.self }, 1, 0); act(w, {}, 30, 0);
    expect(w.bodies.wet[0]).toBe(0);
    expect(wardsOn(w, 0)).toHaveLength(1);
    expect(w.seats.wardEls[wardsOn(w, 0)[0] * N_EL + EL.water - 1]).toBe(1);
  });
});
