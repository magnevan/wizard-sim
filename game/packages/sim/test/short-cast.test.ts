import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, EL, N_EL, NO_INPUT, PHASE, RUNES, T, createWorld, elementId, heldPlace, paidSlots, quantize, queueOf, step, wardsOn, type World } from '../src';

/** Seat 0 acts with the cursor (aimX, 0) u from itself. */
function act(w: World, over: object, n = 1, aimX = 6): void {
  for (let k = 0; k < n; k++) step(w, [quantize({ ...NO_INPUT, aimX: aimX * 32, aimY: 0, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);
}
const queue = (w: World, ...els: Element[]): void => { for (const e of els) { act(w, { press0: elementId(e) }); act(w, {}); } };
const id = (el: Element): number => elementId(el) - 1;
/** A world whose pools hold these runes, and nothing of any other element, with regen off unless asked. */
function withRunes(pools: Partial<Record<Element, number>>, regen: boolean, fn: (w: World) => void): void {
  const was = RUNES.regen; if (!regen) (RUNES as { regen: number }).regen = 0;
  try {
    const w = createWorld(1, 1, { dummies: false });
    w.bodies.x[0] = w.bodies.y[0] = 0;
    w.seats.runes.fill(0, 0, N_EL);
    for (const [el, n] of Object.entries(pools)) w.seats.runes[id(el as Element)] = n;
    fn(w);
  } finally { (RUNES as { regen: number }).regen = was; }
}
const casting = (w: World): Element[] => queueOf(w, 0, true);

describe('a cast goes with the runes you have', () => {
  it('leaves out the runes you lack once there is one of each element, at once', () => {
    withRunes({ fire: 1, arcane: 1 }, false, (w) => {
      queue(w, 'fire', 'arcane', 'fire', 'fire');
      expect(paidSlots(w, 0)).toEqual([true, true, false, false]);
      act(w, { buttons: BTN.force });
      expect(w.seats.phase[0]).toBe(PHASE.windup);
      expect(casting(w)).toEqual(['fire', 'arcane']);
      expect(w.seats.queueLen[0]).toBe(0);
      expect(Array.from(w.seats.owe.subarray(0, 5))).toEqual([0, 0, 0, 0, 0]);
      expect(w.seats.runes[id('fire')]).toBe(0);
    });
  });
  it('waits while an element has no rune at all, then goes with the first one', () => {
    withRunes({ fire: 2 }, false, (w) => {
      queue(w, 'fire', 'arcane', 'fire');
      act(w, { buttons: BTN.force }, T(3));
      expect(w.seats.phase[0]).toBe(PHASE.idle);
      expect(w.seats.queueLen[0]).toBe(3);
    });
    withRunes({}, true, (w) => {
      queue(w, 'fire', 'fire', 'fire');
      for (let k = 0; k < T(1 / RUNES.regen) + 5 && w.seats.phase[0] === PHASE.idle; k++) act(w, { buttons: BTN.force });
      expect(casting(w)).toEqual(['fire']);
    });
  });
  it('gives back the paid half of an Ice it leaves out', () => {
    withRunes({ water: 2, cold: 1 }, false, (w) => {
      queue(w, 'water', 'cold', 'water', 'cold');
      act(w, { buttons: BTN.force });
      expect(casting(w)).toEqual(['ice']);
      expect(w.seats.runes[id('water')]).toBeCloseTo(1, 9);
      expect(w.seats.runes[id('cold')]).toBeCloseTo(0, 9);
    });
  });
  it('a rune paid for a second Cold goes to the Ice that has none', () => {
    withRunes({ cold: 2, water: 1 }, false, (w) => {
      queue(w, 'cold', 'cold', 'cold', 'water');
      expect(queueOf(w, 0)).toEqual(['cold', 'cold', 'ice']);
      expect(paidSlots(w, 0)).toEqual([true, false, true]);
      act(w, { buttons: BTN.force });
      expect(casting(w)).toEqual(['cold', 'ice']);
      expect(w.seats.runes[id('cold')]).toBeCloseTo(0, 9);
      expect(w.seats.runes[id('water')]).toBeCloseTo(0, 9);
    });
  });
  it('waits when the runes you have would make another spell', () => {
    withRunes({ life: 1, cold: 1, water: 1, earth: 1 }, false, (w) => {
      // three Cold and an Earth heal as a cooling spray, one of each as a heal-stone
      queue(w, 'life', 'cold', 'cold', 'cold', 'earth');
      act(w, { buttons: BTN.force }, 20);
      expect(w.seats.phase[0]).toBe(PHASE.idle);
      w.seats.runes[id('cold')] = 1;
      act(w, { buttons: BTN.force }, 2);
      expect(casting(w)).toEqual(['life', 'cold', 'cold', 'earth']);
    });
  });
  it('waits when a device would carry another spell', () => {
    withRunes({ water: 1, life: 1, earth: 1 }, false, (w) => {
      // a turret of two Water, Life and Earth heals with a spray, of one each with a stone
      queue(w, 'water', 'water', 'life', 'earth', 'sigil');
      act(w, { buttons: BTN.force }, 3); act(w, {}, 10);
      expect(w.seats.phase[0]).toBe(PHASE.idle);
      expect(w.seats.queueLen[0]).toBe(5);
    });
  });
  it('a burst charged on one rune is not full for the two it goes off with', () => {
    withRunes({ arcane: 1 }, false, (w) => {
      queue(w, 'arcane', 'arcane');
      w.seats.phase[0] = PHASE.recover; w.seats.timer[0] = T(3);
      act(w, { buttons: BTN.weapon }, T(2)); act(w, {});
      w.seats.runes[id('arcane')] = 1;
      act(w, {}); w.seats.timer[0] = 0; act(w, {}, 2);
      expect(casting(w)).toEqual(['arcane', 'arcane']);
      expect(w.seats.castCharge[0]).toBeCloseTo(1 / Math.SQRT2, 1);
    });
  });
  it('a ward goes up with the coat you can pay for, and a held Place previews what would go off', () => {
    withRunes({ fire: 1 }, false, (w) => {
      queue(w, 'shield', 'fire', 'fire');
      act(w, { buttons: BTN.area }, 2);
      expect(heldPlace(w, 0)!.spec.counts[EL.fire - 1]).toBe(1);
      act(w, { buttons: BTN.clear }); act(w, {}, T(1));
      queue(w, 'shield', 'fire', 'fire');
      act(w, { buttons: BTN.self }); act(w, {}, T(1));
      expect(wardsOn(w, 0).length).toBe(1);
      expect(w.seats.queueLen[0]).toBe(0);
    });
  });
});
