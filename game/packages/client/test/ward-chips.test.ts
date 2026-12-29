import { describe, expect, it } from 'vitest';
import { ARCH, BIND, WARD_SLOTS, allyClick, spawnAlly, takePlace, wearPlace, wornAt, BUFF_CLICK, EL, MAX_SEATS, N_EL, NO_INPUT, STRUCT, T, WARD, WARD_CLICK, aurasOn, bindingsHeld, createWorld, step, wardClickOn, wardsOn, type World } from '@wizard-sim/sim';
import { bindingTip, ringsHeld } from '../src/binding-rings';
import { buffChips, rowChips, wardChips, wardTip } from '../src/ward-chips';

/** Puts a ward of `els` on seat `on`, held by `by`. */
function put(w: World, on: number, by: number, ...els: number[]): void {
  const s = w.seats, k = on + wardsOn(w, on).length * MAX_SEATS;
  s.ward[k] = els.includes(EL.earth) ? WARD.stone : WARD.ward; s.wardHp[k] = s.wardMax[k] = 60; s.wardBy[k] = by;
  for (const e of els) s.wardEls[k * N_EL + e - 1]++;
}
const click = (w: World, seat: number, kind: number, other: number): void => step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i === seat ? { ...NO_INPUT, press0: kind, press1: other + 1 } : NO_INPUT)));
const sum = (w: World, i: number): [number, number, number[]][] => wardChips(w, i).map((c) => [c.click, c.seat, c.els]);

/** Puts an aura of `els` on seat `on`, held by `by`, with this share of its time left. */
function buff(w: World, on: number, by: number, left: number, ...els: number[]): void {
  const s = w.seats, k = on + aurasOn(w, on).length * MAX_SEATS;
  s.aura[k] = Math.round(T(STRUCT.auraTime) * left); s.auraBy[k] = by;
  for (const e of els) s.auraEls[k * N_EL + e - 1]++;
}

describe("the HUD's buffs", () => {
  it('lists every buff on you with its time left, whoever gave it, and none on a friend', () => {
    const w = createWorld(1, 3, { dummies: false });
    buff(w, 0, 0, 1, EL.life); buff(w, 0, 1, 0.5); buff(w, 0, 2, 0.25, EL.cold, EL.fire, EL.fire); buff(w, 1, 0, 1, EL.arcane);
    expect(buffChips(w, 0).map((c) => [c.click, c.seat, c.n, c.els, c.left])).toEqual([[BUFF_CLICK, 0, 0, [EL.life], 1], [BUFF_CLICK, 1, 1, [], 0.5], [BUFF_CLICK, 2, 2, [EL.fire, EL.cold], 0.25]]);
    expect(buffChips(w, 0).slice(0, 2).map((c) => wardTip(c, 0))).toEqual(['Regeneration on you · click to end it', 'Haste on you from Blue · click to end it']);
  });

  it('the row leaves your own buffs to their Bindings', () => {
    const w = createWorld(1, 3, { dummies: false });
    buff(w, 0, 0, 1, EL.life); buff(w, 0, 1, 0.5); buff(w, 1, 0, 1, EL.arcane); put(w, 0, 0, EL.fire); put(w, 1, 0);
    expect(rowChips(w, 0).map((c) => [c.click, c.seat])).toEqual([[WARD_CLICK.held, 0], [WARD_CLICK.held, 1], [BUFF_CLICK, 1]]);
  });

  it('your stone armour is a shield in the row, and not a ring of the Bindings too', () => {
    const w = createWorld(1, 3, { dummies: false });
    put(w, 1, 0, EL.earth); w.seats.guard[0] = 1;
    expect(bindingsHeld(w, 0).map((h) => h.kind)).toEqual([BIND.stone, BIND.guard]);
    expect(rowChips(w, 0).map((c) => [c.click, c.seat])).toEqual([[WARD_CLICK.held, 1]]);
    expect(ringsHeld(w, 0).map((r) => [r.h.kind, r.place])).toEqual([[BIND.guard, 1]]);
  });

  it("a Binding's ring says what it holds, and on whom", () => {
    const w = createWorld(1, 3, { dummies: false });
    buff(w, 0, 0, 1); buff(w, 1, 0, 1, EL.arcane);
    expect(bindingsHeld(w, 0).map((h) => bindingTip(w, h, 0))).toEqual(['Your Haste · click to end it', 'Your Opening on Blue · click to end it']);
  });
});

describe("the HUD's wards", () => {
  it('lists the ones you hold, your own first, then the ones friends keep on you', () => {
    const w = createWorld(1, 3, { dummies: false });
    put(w, 1, 0, EL.cold, EL.cold, EL.fire); put(w, 1, 1); put(w, 1, 2, EL.fire); put(w, 0, 1, EL.earth);
    expect(sum(w, 1)).toEqual([[WARD_CLICK.held, 1, []], [WARD_CLICK.held, 0, [EL.earth]], [WARD_CLICK.worn, 0, [EL.cold, EL.fire]], [WARD_CLICK.worn, 2, [EL.fire]]]);
    expect(wardChips(w, 1).map((c) => wardTip(c, 1))).toEqual([
      'Your Plain ward on yourself · click to end it', 'Your stone armour on Red · click to end it',
      'Cold and Fire ward on you from Red · click to end it', 'Fire ward on you from Gold · click to end it']);
  });

  it('lists the ones on soldiers after yours on wizards, and a click ends that one', () => {
    const w = createWorld(1, 2, { dummies: false }), him = spawnAlly(w, ARCH.soldier, 3, 0), s = w.seats;
    takePlace(w, him);
    const k = wornAt(wearPlace(w, him), 0, WARD_SLOTS);
    s.ward[k] = WARD.ward; s.wardHp[k] = 60; s.wardBy[k] = 0; s.wardEls[k * N_EL + EL.fire - 1] = 1;
    put(w, 1, 0);
    expect(wardChips(w, 0).map((c) => wardTip(c, 0))).toEqual(['Your Plain ward on Blue · click to end it', 'Your Fire ward on the soldier · click to end it']);
    expect(wardChips(w, 1).length).toBe(1);
    const [kind, on] = allyClick(wardChips(w, 0)[1].seat, false);
    click(w, 0, kind, on);
    expect([wardsOn(w, him).length, wardsOn(w, 1).length]).toEqual([0, 1]);
  });

  it('leaves out a ward nobody holds, which no click ends', () => {
    const w = createWorld(1, 2, { dummies: false });
    put(w, 0, -1);
    expect(wardChips(w, 0)).toEqual([]);
  });

  it('a click ends that ward and no other, wherever its wearer stands, and queues no rune', () => {
    const w = createWorld(1, 3, { dummies: false });
    put(w, 0, 0); put(w, 0, 2, EL.cold); put(w, 1, 0, EL.fire); put(w, 1, 1);
    w.bodies.x[1] = w.bodies.x[0] + 60;
    click(w, 0, WARD_CLICK.held, 1);
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([1]);
    click(w, 0, WARD_CLICK.worn, 2);
    expect(wardsOn(w, 0).map((k) => w.seats.wardBy[k])).toEqual([0]);
    expect(w.seats.queueLen[0]).toBe(0);
    // of your ward and your stone armour on one wizard, the one clicked
    put(w, 0, 0, EL.earth);
    click(w, 0, WARD_CLICK.held, wardClickOn(0, true));
    expect(wardsOn(w, 0).map((k) => w.seats.ward[k])).toEqual([WARD.ward]);
    // somebody else's ward on a friend is not yours to end
    click(w, 0, WARD_CLICK.held, 1);
    expect(wardsOn(w, 1).length).toBe(1);
  });
});
