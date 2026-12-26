import { describe, expect, it } from 'vitest';
import { BIND, BIND_CLICK, BUFF_CLICK, DEVICE, EL, MAX_SEATS, N_EL, NO_INPUT, WARD, auraHolder, auraRunes, aurasOn, bindingsHeld, createWorld, step, wardsOn, type World } from '../src';
import { WALL } from '../src/compile';
import { heldBindings } from '../src/walls';

const world = (): World => createWorld(1, 3, { dummies: false });
const click = (w: World, seat: number, kind: number, n: number): void => step(w, Array.from({ length: MAX_SEATS }, (_, i) => (i === seat ? { ...NO_INPUT, press0: kind, press1: n + 1 } : NO_INPUT)));
function aura(w: World, on: number, by: number, el = 0): void {
  const k = on + aurasOn(w, on).length * MAX_SEATS;
  w.seats.aura[k] = 600; w.seats.auraBy[k] = by;
  if (el) w.seats.auraEls[k * N_EL + el - 1] = 1;
}
const kinds = (w: World, i: number): number[] => bindingsHeld(w, i).map((h) => h.kind);
/** One of everything seat 0 can hold, in the HUD's order. */
function everything(w: World): void {
  const s = w.seats, dv = w.devices, wl = w.walls;
  [DEVICE.turret, DEVICE.glyph, DEVICE.orbital, DEVICE.orbital].forEach((t, k) => { dv.type[k] = t; dv.owner[k] = 0; dv.timer[k] = dv.life[k] = 6000; dv.charges[k] = 3; dv.x[k] = 200; dv.y[k] = 200; });
  aura(w, 0, 0, EL.life); aura(w, 1, 0);
  s.motes[0] = 3; s.weapon[0] = EL.fire; s.weaponUses[0] = 5;
  s.ward[1] = WARD.stone; s.wardBy[1] = 0; s.wardHp[1] = s.wardMax[1] = 60; s.wardEls[N_EL + EL.earth - 1] = 1;
  s.guard[0] = 1;
  for (let k = 0; k < 4; k++) { wl.type[k] = WALL.rock; wl.owner[k] = 0; wl.hp[k] = 100; wl.x1[k] = 200 + k; wl.x2[k] = 201 + k; wl.y1[k] = wl.y2[k] = 210; wl.born[k] = k < 2 ? -20 : -10; }
}

describe('clicks on the HUD', () => {
  it('a Binding clicked ends what it holds and that alone, whatever it is', () => {
    const w0 = world();
    everything(w0);
    const all = kinds(w0, 0);
    expect(all).toEqual([BIND.turret, BIND.glyph, BIND.orbital, BIND.aura, BIND.aura, BIND.motes, BIND.weapon, BIND.stone, BIND.guard, BIND.wall, BIND.wall]);
    const wrong: unknown[] = [];
    all.forEach((_, p) => {
      const w = world();
      everything(w);
      click(w, 0, BIND_CLICK, p);
      const want = all.filter((__, q) => q !== p), got = kinds(w, 0);
      if (got.join() !== want.join() || heldBindings(w, 0) !== want.length) wrong.push([p, got]);
    });
    expect(wrong).toEqual([]);
  });

  it('of two walls, the one clicked comes down whole', () => {
    const w = world();
    everything(w);
    click(w, 0, BIND_CLICK, kinds(w, 0).length - 1);
    expect([...w.walls.type.subarray(0, 4)].map(Boolean)).toEqual([true, true, false, false]);
  });

  it('stone armour on a friend goes, and nothing of theirs', () => {
    const w = world(), s = w.seats;
    everything(w);
    const k = 1 + MAX_SEATS;
    s.ward[k] = WARD.ward; s.wardBy[k] = 1; s.wardHp[k] = s.wardMax[k] = 60;
    click(w, 0, BIND_CLICK, kinds(w, 0).indexOf(BIND.stone));
    expect(wardsOn(w, 1).map((n) => s.wardBy[n])).toEqual([1]);
  });

  it("a buff clicked ends that buff, yours or a friend's, and the others stay", () => {
    const w = world();
    aura(w, 0, 0, EL.life); aura(w, 0, 1); aura(w, 0, 2, EL.fire); aura(w, 1, 0);
    click(w, 0, BUFF_CLICK, 1);
    expect(aurasOn(w, 0).map((k) => auraHolder(w, k))).toEqual([0, 2]);
    expect(auraRunes(w, aurasOn(w, 0)[1], EL.fire)).toBe(1);
    expect(aurasOn(w, 1).length).toBe(1);
  });

  it('a click on nothing does nothing, and queues no rune', () => {
    const w = world();
    aura(w, 1, 1);
    for (const n of [-1, 0, 7, 14]) { click(w, 0, BIND_CLICK, n); click(w, 0, BUFF_CLICK, n); }
    expect([aurasOn(w, 1).length, w.seats.queueLen[0]]).toEqual([1, 0]);
  });
});
