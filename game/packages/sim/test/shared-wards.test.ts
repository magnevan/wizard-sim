import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, CASTING, DISPEL, DISRUPT, EL, MAX_SEATS, N_EL, NO_INPUT, STRUCT, WARD, createWorld, elementId, hashWorld, quantize, restore, snapshot, step, wardsOn, wornGlass, type PlayerInput, type World } from '../src';
import { applyHit, slabBlock, softenBlow, type HitOpts } from '../src/hit';
import { dispel, disruptSeat } from '../src/held';
import { energyLoad, heldBindings } from '../src/walls';
import { wardFrom } from '../src/wards';

const opts = (over: Partial<HitOpts> = {}): HitOpts => ({ scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, ...over });
const els = (...es: Element[]): Uint8Array => { const a = new Uint8Array(N_EL); for (const e of es) a[elementId(e) - 1]++; return a; };
const world = (): World => { const w = createWorld(1, 4, { dummies: false }); for (let i = 0; i < 4; i++) { w.bodies.x[i] = i * 4; w.bodies.y[i] = 0; } return w; };

/** Seat `seat` acts with the cursor on seat `on`, everybody else idles. */
function act(w: World, seat: number, on: number, over: Partial<PlayerInput> = {}, n = 1): void {
  const b = w.bodies;
  for (let k = 0; k < n; k++) {
    const all = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
    all[seat] = quantize({ ...NO_INPUT, aimX: (b.x[on] - b.x[seat]) * 32, aimY: (b.y[on] - b.y[seat]) * 32, ...over });
    step(w, all);
  }
}
/** Seat `seat` casts Shield + `with_` on seat `on`. */
function ward(w: World, seat: number, on: number, ...with_: Element[]): void {
  for (const e of ['shield', ...with_] as Element[]) act(w, seat, on, { press0: elementId(e) });
  act(w, seat, on, { buttons: BTN.self });
  act(w, seat, on, {}, 40);
}
/** What a hit on seat 1 costs it, and what each seat pays in Concentration. */
function hitOne(w: World, hit: Uint8Array, over: Partial<HitOpts> = {}): { hp: number; paid: number[] } {
  const hp = w.bodies.hp[1], conc = [...w.seats.conc];
  applyHit(w, 1, hit, 0, opts(over));
  return { hp: hp - w.bodies.hp[1], paid: conc.map((c, i) => c - w.seats.conc[i]) };
}

describe('wards from several casters', () => {
  it("a friend's ward stands beside yours, and each caster's new one replaces only their own", () => {
    const w = world();
    ward(w, 1, 1, 'fire'); ward(w, 0, 1);
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([1, 0]);
    ward(w, 0, 1, 'cold');
    expect(wardsOn(w, 1).length).toBe(2);
    expect(w.seats.wardEls[wardFrom(w, 1, 0, WARD.ward) * N_EL + EL.cold - 1]).toBe(1);
    expect(w.seats.wardEls[wardFrom(w, 1, 1, WARD.ward) * N_EL + EL.fire - 1]).toBe(1);
  });

  it('two plain Shields stop what one does and split the cost', () => {
    const one = world(), two = world(), hit = els('lightning', 'lightning');
    ward(one, 0, 1); ward(two, 0, 1); ward(two, 2, 1);
    const a = hitOne(one, hit), b = hitOne(two, hit);
    expect(b.hp).toBeCloseTo(a.hp);
    expect(b.paid[0]).toBeCloseTo(a.paid[0] / 2);
    expect(b.paid[2]).toBeCloseTo(a.paid[0] / 2);
    expect(b.paid[1]).toBe(0);
    // and of a blow, which only they meet
    const conc = [...two.seats.conc];
    expect(softenBlow(two, 1, 20)).toBeCloseTo(20 * (1 - STRUCT.wardSoftens));
    expect(conc[0] - two.seats.conc[0]).toBeCloseTo(CASTING.wardGeneral * 20 * STRUCT.wardSoftens / 2);
  });

  it('the elemental ward answers its element, the plain one the rest', () => {
    const w = world(), only = world();
    ward(w, 0, 1); ward(w, 2, 1, 'lightning'); ward(only, 2, 1, 'lightning');
    const bolt = hitOne(w, els('lightning')), alone = hitOne(only, els('lightning'));
    expect(bolt.hp).toBeCloseTo(alone.hp);
    expect(bolt.paid[2]).toBeCloseTo(alone.paid[2]);
    expect(bolt.paid[0]).toBe(0);
    const rock = hitOne(w, els('earth'), { down: false });
    expect(rock.paid[2]).toBe(0);
    expect(rock.paid[0]).toBeGreaterThan(0);
  });

  it('of two against one element the stronger protects, and they split the cost', () => {
    const w = world(), only = world(), hit = els('lightning', 'lightning');
    ward(only, 0, 1, 'lightning', 'lightning', 'lightning');
    ward(w, 0, 1, 'lightning', 'lightning', 'lightning'); ward(w, 2, 1, 'lightning');
    const a = hitOne(only, hit), b = hitOne(w, hit);
    expect(b.hp).toBeCloseTo(a.hp);
    expect(b.paid[0]).toBeCloseTo(a.paid[0] / 2);
    expect(b.paid[2]).toBeCloseTo(a.paid[0] / 2);
  });

  it('no hit does more through more wards, whatever they are', () => {
    const kinds: Element[][] = [[], ['fire'], ['cold', 'cold'], ['earth'], ['lightning'], ['life'], ['arcane']], bad: string[] = [];
    for (const hit of [els('fire', 'fire'), els('cold'), els('water'), els('lightning', 'arcane'), els('ice'), els('earth', 'fire')]) for (const mine of kinds) for (const theirs of kinds) {
      const run = (both: boolean): number => {
        const w = world(); w.bodies.hp[1] = w.bodies.maxHp[1] = 1000;
        ward(w, 1, 1, ...mine); if (both) ward(w, 0, 1, ...theirs);
        return hitOne(w, hit, { spell: true, down: false }).hp;
      };
      if (run(true) > run(false) + 1e-9) bad.push(`${hit} through ${mine} with ${theirs}`);
    }
    expect(bad).toEqual([]);
  });

  it("when one caster runs out only their wards drop", () => {
    const w = world();
    ward(w, 0, 1); ward(w, 2, 1); ward(w, 0, 3);
    w.seats.conc[0] = 0; // spent (regen would lift it off the floor's edge)
    act(w, 3, 3, {}, 2);
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([2]);
    expect(wardsOn(w, 3)).toEqual([]);
  });

  it('stone meets a blow first, and a plain Shield softens what breaks through', () => {
    const w = world();
    ward(w, 1, 1, 'earth'); ward(w, 0, 1);
    const conc = w.seats.conc[0];
    expect(softenBlow(w, 1, slabBlock(w, 1, 5))).toBe(0); // the slab stops it, and nobody pays
    expect(w.seats.conc[0]).toBe(conc);
    const alone = world(); ward(alone, 1, 1, 'earth'); slabBlock(alone, 1, 5);
    const past = slabBlock(alone, 1, 200);
    expect(softenBlow(w, 1, slabBlock(w, 1, 200))).toBeCloseTo(past * (1 - STRUCT.wardSoftens));
    // as an element's hit too: what the stone lets by meets the plain Shield
    const both = world(), stone = world();
    ward(both, 1, 1, 'earth'); ward(both, 0, 1); ward(stone, 1, 1, 'earth');
    const a = hitOne(both, els('lightning'), { scale: 5 }), b = hitOne(stone, els('lightning'), { scale: 5 });
    expect(b.hp).toBeGreaterThan(0);
    expect(a.hp).toBeCloseTo(b.hp * (1 - STRUCT.wardSoftens));
    expect(a.paid[0]).toBeCloseTo(CASTING.wardGeneral * b.hp * STRUCT.wardSoftens);
  });

  it('your stone armour and your ward stand together, whichever comes first, and a new one replaces only its like', () => {
    for (const order of [[['earth'], ['fire']], [['fire'], ['earth']]] as Element[][][]) {
      const w = world(), kinds = (): number[] => wardsOn(w, 1).map((k) => w.seats.ward[k]).sort();
      for (const e of order) ward(w, 1, 1, ...e);
      expect(kinds()).toEqual([WARD.ward, WARD.stone]);
      expect(heldBindings(w, 1)).toBe(1);
      ward(w, 1, 1, 'cold'); ward(w, 1, 1, 'earth', 'earth');
      expect(kinds()).toEqual([WARD.ward, WARD.stone]);
      expect(w.seats.wardEls[wardFrom(w, 1, 1, WARD.ward) * N_EL + EL.cold - 1]).toBe(1);
      expect(w.seats.wardEls[wardFrom(w, 1, 1, WARD.stone) * N_EL + EL.earth - 1]).toBe(2);
      expect(heldBindings(w, 1)).toBe(1);
    }
  });

  it('out of Concentration, your ward goes and your stone stays', () => {
    const w = world();
    ward(w, 1, 1, 'earth', 'life'); ward(w, 1, 1);
    w.seats.conc[1] = 0;
    act(w, 3, 3, {}, 2);
    expect(wardsOn(w, 1).map((k) => w.seats.ward[k])).toEqual([WARD.stone]);
    expect(w.seats.wardEls[1 * N_EL + EL.life - 1]).toBe(0);
  });

  it('a double tap of Shield takes back both, from you or from a friend', () => {
    for (const on of [1, 2]) {
      const w = world();
      ward(w, 1, on, 'earth'); ward(w, 1, on); ward(w, 0, on);
      expect(wardsOn(w, on).length).toBe(3);
      for (let n = 0; n < 2; n++) { act(w, 1, on, { press0: EL.shield }); act(w, 1, on, {}); }
      expect(wardsOn(w, on).map((k) => w.seats.wardBy[k])).toEqual([0]);
    }
  });

  it('there is room for both kinds from all four, and nobody loses theirs', () => {
    const w = world();
    for (const by of [0, 1, 2, 3]) { ward(w, by, 1, 'earth'); ward(w, by, 1); }
    expect(wardsOn(w, 1).length).toBe(8);
  });

  it("each caster's stone armour holds their own Binding", () => {
    const w = world();
    ward(w, 0, 1, 'earth'); ward(w, 2, 1, 'earth');
    expect([0, 1, 2].map((i) => heldBindings(w, i))).toEqual([1, 0, 1]);
  });

  it("a friend's Life stands on a plain Shield; two Life wards give the stronger one's health and split its upkeep", () => {
    const w = world(), max = w.bodies.maxHp[1];
    ward(w, 1, 1); ward(w, 0, 1, 'life');
    expect(w.bodies.maxHp[1]).toBeCloseTo(max * (1 + STRUCT.wardLife));
    const alone = energyLoad(w, 0);
    ward(w, 2, 1, 'life', 'life', 'life');
    expect(w.bodies.maxHp[1]).toBeCloseTo(max * (1 + 3 * STRUCT.wardLife));
    expect(energyLoad(w, 0)).toBeLessThanOrEqual(alone);
    expect(wardsOn(w, 1).length).toBe(3);
  });

  it('Arcane is split by the wards it meets, and a dispel takes one for each cushion', () => {
    const w = world();
    ward(w, 0, 1); ward(w, 2, 1);
    const conc = [...w.seats.conc];
    disruptSeat(w, 1, 10);
    expect(conc[0] - w.seats.conc[0]).toBeCloseTo(conc[2] - w.seats.conc[2]);
    dispel(w, 1, Math.ceil(STRUCT.wardHp / DISPEL.perRune));
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([2]);
  });

  it('the same casters pay when stone armour breaks in the middle of the hit', () => {
    const w = world(), hit = els('lightning', 'lightning');
    ward(w, 1, 1, 'earth'); ward(w, 0, 1); ward(w, 2, 1);
    w.seats.wardHp[1] = 1;
    const { hp, paid } = hitOne(w, hit, { scale: 2 });
    expect(hp).toBeGreaterThan(0);
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([0, 2]);
    expect(paid[0]).toBeGreaterThan(0);
    expect(paid[2]).toBeCloseTo(paid[0]);
  });

  it("a ward nobody holds (Charm's) takes no part of Arcane's price, and splits a hit's by wearing out", () => {
    const alone = world(), w = world();
    ward(alone, 0, 1); ward(w, 1, 1); ward(w, 0, 1);
    w.seats.wardBy[1] = -1;
    const pay = (v: World): number => { const c = v.seats.conc[0]; disruptSeat(v, 1, 10); return c - v.seats.conc[0]; };
    expect(pay(w)).toBeCloseTo(pay(alone));
    const hp = w.seats.wardHp[1], { paid } = hitOne(w, els('lightning'));
    expect(hp - w.seats.wardHp[1]).toBeCloseTo(paid[0] / CASTING.wardGeneral);
  });

  it('what a dispel spends on the wards it takes, the others do not pay', () => {
    const w = world();
    ward(w, 0, 1); ward(w, 2, 1);
    const runes = Math.ceil(STRUCT.wardHp / DISPEL.perRune), conc = w.seats.conc[2];
    dispel(w, 1, runes);
    expect(conc - w.seats.conc[2]).toBeCloseTo(DISRUPT.shield * (DISPEL.perRune * runes - STRUCT.wardHp));
  });

  it('double-tap Shield: on a friend it takes back yours alone, on yourself your own before theirs', () => {
    const w = world(), drop = (seat: number, on: number) => { act(w, seat, on, { press0: elementId('shield') }); act(w, seat, on); act(w, seat, on, { press0: elementId('shield') }); act(w, seat, on, {}, 5); };
    ward(w, 1, 1); ward(w, 0, 1); ward(w, 2, 1);
    drop(0, 1);
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([1, 2]);
    drop(1, 1);
    expect(wardsOn(w, 1).map((k) => w.seats.wardBy[k])).toEqual([2]);
    drop(1, 1);
    expect(wardsOn(w, 1)).toEqual([]);
  });

  it('is drawn as one coat of them all, and survives a rollback', () => {
    const w = world();
    ward(w, 0, 1, 'fire'); ward(w, 2, 1, 'cold', 'cold');
    const { els: e, ks } = wornGlass(w, 1);
    expect([e[EL.fire - 1], e[EL.cold - 1], ks.length]).toEqual([1, 2, 2]);
    expect(ks).toEqual([1, 1 + MAX_SEATS]);
    const h = hashWorld(w), snap = snapshot(w);
    w.seats.ward[ks[1]] = WARD.none;
    restore(w, snap);
    expect(hashWorld(w)).toBe(h);
  });
});
