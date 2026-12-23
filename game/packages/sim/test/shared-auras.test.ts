import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, EL, MAX_BIND, MAX_SEATS, N_EL, NO_INPUT, OPENING, STRUCT, T, WARD, auraHolder, aurasOn, bindingSlots, createWorld, elementId, freeBindings, hasteOf, hasted, opened, quantize, steamVeil, step, wardsOn, type PlayerInput, type World } from '../src';
import { putAura } from '../src/auras';
import { applyHit, type HitOpts } from '../src/hit';
import { disruptSeat } from '../src/held';
import { heldBindings } from '../src/walls';

const opts = (over: Partial<HitOpts> = {}): HitOpts => ({ scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, ...over });
const els = (...es: Element[]): Uint8Array => { const a = new Uint8Array(N_EL); for (const e of es) a[elementId(e) - 1]++; return a; };
const world = (): World => { const w = createWorld(1, 4, { dummies: false }); for (let i = 0; i < 4; i++) { w.bodies.x[i] = i * 4; w.bodies.y[i] = 0; } return w; };

function act(w: World, seat: number, on: number, over: Partial<PlayerInput> = {}, n = 1): void {
  const b = w.bodies;
  for (let k = 0; k < n; k++) {
    const all = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
    all[seat] = quantize({ ...NO_INPUT, aimX: (b.x[on] - b.x[seat]) * 32, aimY: (b.y[on] - b.y[seat]) * 32, ...over });
    step(w, all);
  }
}
/** Seat `seat` casts `runes` on seat `on` with Self. */
function self(w: World, seat: number, on: number, ...runes: Element[]): void {
  for (const e of runes) act(w, seat, on, { press0: elementId(e) });
  act(w, seat, on, { buttons: BTN.self });
  act(w, seat, on, {}, 40);
}
const holders = (w: World, i: number): number[] => aurasOn(w, i).map((k) => auraHolder(w, k));
/** Puts an aura straight on seat `on`. */
function put(w: World, on: number, by: number, ticks: number, ...es: Element[]): void {
  const k = on + aurasOn(w, on).length * MAX_SEATS;
  w.seats.aura[k] = ticks; w.seats.auraBy[k] = by; w.seats.auraEls.set(els(...es), k * N_EL);
}
const doubleTap = (w: World, seat: number, on: number): void => { act(w, seat, on, { press0: EL.sigil }); act(w, seat, on); act(w, seat, on, { press0: EL.sigil }); act(w, seat, on, {}, 3); };

describe('several Sigil buffs on one wizard', () => {
  it("a friend's Haste stands beside your Regeneration, each holding its caster's Binding, and both work", () => {
    const w = world();
    self(w, 1, 1, 'sigil', 'life'); self(w, 0, 1, 'sigil');
    expect(holders(w, 1)).toEqual([1, 0]);
    expect([heldBindings(w, 0), heldBindings(w, 1)]).toEqual([1, 1]);
    expect(hasted(w, 1)).toBe(true);
    const hp = w.bodies.hp[1] = 50;
    act(w, 0, 0, {}, 60);
    expect(w.bodies.hp[1]).toBeCloseTo(hp + 2 * STRUCT.regenAura);
  });

  it('the only limit is the Bindings of whoever casts them', () => {
    const w = world(), n = freeBindings(w, 1);
    for (let k = 0; k <= n; k++) self(w, 1, 1, 'sigil', 'life');
    expect(aurasOn(w, 1).length).toBe(n);
    expect(bindingSlots(w, 1).length).toBe(n);
  });

  it('the same buff twice: Regeneration is stronger, Haste lasts longer and runs no faster', () => {
    const w = world();
    put(w, 1, 1, T(4), 'life'); put(w, 1, 0, T(4), 'life');
    put(w, 1, 1, T(2)); put(w, 1, 0, T(2));
    w.bodies.hp[1] = 50;
    const fast = hasteOf(w, 1);
    expect(fast).toBeCloseTo(STRUCT.hasteMult);
    act(w, 0, 0, {}, 60);
    expect(w.bodies.hp[1]).toBeCloseTo(50 + 4 * STRUCT.regenAura);
    act(w, 0, 0, {}, T(2.5));
    expect(hasteOf(w, 1)).toBeCloseTo(STRUCT.hasteMult); // 3.5 s in, on the second one
    expect(aurasOn(w, 1).length).toBe(3);
    act(w, 0, 0, {}, T(1));
    expect([hasteOf(w, 1), aurasOn(w, 1).length]).toEqual([1, 0]);
  });

  it("one caster's Mist does not turn another's Fire into steam", () => {
    const w = world();
    put(w, 1, 1, T(4), 'fire'); put(w, 1, 0, T(4), 'water');
    expect(steamVeil(w, 1)).toBe(false);
    put(w, 1, 2, T(4), 'fire', 'water');
    expect(steamVeil(w, 1)).toBe(true);
  });

  it('a double tap takes back what you gave a friend, and on yourself your own before theirs', () => {
    const w = world();
    put(w, 1, 1, T(9), 'life'); put(w, 1, 0, T(9)); put(w, 1, 2, T(9), 'cold');
    doubleTap(w, 0, 1);
    expect(holders(w, 1)).toEqual([1, 2]);
    doubleTap(w, 1, 1);
    expect(holders(w, 1)).toEqual([2]);
    doubleTap(w, 1, 1);
    expect(holders(w, 1)).toEqual([]);
  });

  it('every Binding four wizards could have fits on one of them', () => {
    const w = world(), els1 = els('life');
    for (let n = 0; n < MAX_SEATS * MAX_BIND; n++) putAura(w, 1, n % MAX_SEATS, els1, T(9));
    expect(aurasOn(w, 1).length).toBe(MAX_SEATS * MAX_BIND);
  });

  it('Arcane takes time from each', () => {
    const w = world();
    put(w, 1, 1, 100, 'life'); put(w, 1, 0, 600);
    disruptSeat(w, 1, 30);
    expect(aurasOn(w, 1).map((k) => auraHolder(w, k))).toEqual([0]);
    expect(w.seats.aura[1]).toBeLessThan(600);
  });
});

describe('Opening a friend', () => {
  const hit = els('lightning', 'lightning');
  const hurt = (w: World): number[] => { const hp = [...w.bodies.hp.slice(0, 4)]; applyHit(w, 1, hit, 0, opts({ scale: 2 })); return hp.map((h, i) => h - w.bodies.hp[i]); };

  it('they keep their wards; a quarter of the whole hit lands on you, whatever you wear', () => {
    const bare = hurt(world())[1], w = world();
    self(w, 1, 1, 'shield'); self(w, 0, 0, 'shield'); self(w, 0, 1, 'sigil', 'arcane');
    expect([opened(w, 1), wardsOn(w, 1).length]).toEqual([true, 1]);
    const lost = hurt(w);
    expect(lost[1]).toBeCloseTo(bare * (1 - STRUCT.wardSoftens));
    expect(lost[0]).toBeCloseTo(bare * OPENING.share);
    expect([lost[2], lost[3]]).toEqual([0, 0]);
  });

  it('stone armour stops a hit whole, and the share still lands', () => {
    const w = world();
    put(w, 1, 0, T(9), 'arcane');
    w.seats.ward[1] = WARD.stone; w.seats.wardHp[1] = w.seats.wardMax[1] = 3000; w.seats.wardBy[1] = 1;
    const lost = hurt(w);
    expect(lost[1]).toBe(0);
    expect(lost[0]).toBeGreaterThan(0);
  });

  it('two who open the same friend each pay, and give half as much regen again each', () => {
    const w = world();
    put(w, 1, 0, T(9), 'arcane'); put(w, 1, 2, T(9), 'arcane');
    const lost = hurt(w);
    expect(lost[0]).toBeGreaterThan(0);
    expect(lost[2]).toBeCloseTo(lost[0]);
  });

  it('is refused from too far off, and ends when the two of you part or you fall', () => {
    const far = world();
    far.bodies.x[0] = -11; far.bodies.x[1] = -11 + OPENING.range + 1;
    self(far, 0, 1, 'sigil', 'arcane');
    expect(opened(far, 1)).toBe(false);
    act(far, 0, 1, { buttons: BTN.clear }); act(far, 0, 1);
    self(far, 0, 1, 'sigil', 'life'); // other buffs reach as far as ever
    expect(aurasOn(far, 1).length).toBe(1);
    for (const part of [(w: World) => { w.bodies.x[0] = -11; w.bodies.x[1] = -11 + OPENING.range + 1; }, (w: World) => { w.bodies.downed[0] = 1; }]) {
      const w = world();
      put(w, 1, 0, T(9), 'arcane'); put(w, 1, 1, T(9), 'life');
      step(w, []);
      expect(opened(w, 1)).toBe(true);
      part(w);
      step(w, []);
      expect([opened(w, 1), aurasOn(w, 1).length]).toEqual([false, 1]);
    }
  });

  it('a hit that strips the last of an Opening is still paid for, and an opener already down pays nothing', () => {
    const w = world(), arcane = els('arcane', 'arcane');
    put(w, 1, 0, 5, 'arcane');
    applyHit(w, 1, arcane, 0, opts({ scale: 2 }));
    expect(opened(w, 1)).toBe(false);
    const hp = w.bodies.hp[0];
    expect(hp).toBeLessThan(w.bodies.maxHp[0]);
    put(w, 1, 0, T(9), 'arcane');
    w.bodies.downed[0] = 1;
    hurt(w);
    expect(w.bodies.hp[0]).toBe(hp);
  });

  it('it can bring you down', () => {
    const w = world();
    put(w, 1, 0, T(9), 'arcane');
    w.bodies.hp[0] = 0.5;
    hurt(w);
    expect(w.bodies.hp[0]).toBeLessThan(0);
  });
});
