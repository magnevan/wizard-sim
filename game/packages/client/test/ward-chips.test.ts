import { describe, expect, it } from 'vitest';
import { EL, MAX_SEATS, N_EL, NO_INPUT, WARD, WARD_CLICK, createWorld, step, wardsOn, type World } from '@wizard-sim/sim';
import { wardChips, wardTip } from '../src/ward-chips';

/** Puts a ward of `els` on seat `on`, held by `by`. */
function put(w: World, on: number, by: number, ...els: number[]): void {
  const s = w.seats, k = on + wardsOn(w, on).length * MAX_SEATS;
  s.ward[k] = els.includes(EL.earth) ? WARD.stone : WARD.ward; s.wardHp[k] = s.wardMax[k] = 60; s.wardBy[k] = by;
  for (const e of els) s.wardEls[k * N_EL + e - 1]++;
}
const click = (w: World, seat: number, kind: number, other: number): void => step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i === seat ? { ...NO_INPUT, press0: kind, press1: other + 1 } : NO_INPUT)));
const sum = (w: World, i: number): [number, number, number[]][] => wardChips(w, i).map((c) => [c.click, c.seat, c.els]);

describe("the HUD's wards", () => {
  it('lists the ones you hold, your own first, then the ones friends keep on you', () => {
    const w = createWorld(1, 3, { dummies: false });
    put(w, 1, 0, EL.cold, EL.cold, EL.fire); put(w, 1, 1); put(w, 1, 2, EL.fire); put(w, 0, 1, EL.earth);
    expect(sum(w, 1)).toEqual([[WARD_CLICK.held, 1, []], [WARD_CLICK.held, 0, [EL.earth]], [WARD_CLICK.worn, 0, [EL.cold, EL.fire]], [WARD_CLICK.worn, 2, [EL.fire]]]);
    expect(wardChips(w, 1).map((c) => wardTip(c, 1))).toEqual([
      'Your Plain ward on yourself · click to end it', 'Your stone armour on Red · click to end it',
      'Cold and Fire ward on you from Red · click to end it', 'Fire ward on you from Gold · click to end it']);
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
    // somebody else's ward on a friend is not yours to end
    click(w, 0, WARD_CLICK.held, 1);
    expect(wardsOn(w, 1).length).toBe(1);
  });
});
