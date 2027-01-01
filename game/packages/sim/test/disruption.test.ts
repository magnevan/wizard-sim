import { describe, expect, it } from 'vitest';
import { CASTING, GEAR, DISRUPT, EL, KIND, N_EL, STRUCT, T, WARD, createWorld, DEVICE, type World } from '../src';
import { applyHit, type HitOpts } from '../src/hit';
import { heldMagic, HELD, disruptDevices } from '../src/held';
import { damageWall, disruptOf, wardResist } from '../src/walls';
import { WALL } from '../src/compile';
import { friendlyFire } from './friendly-fire';

const opts = (over: Partial<HitOpts> = {}): HitOpts => ({ scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0, ...over });
const els = (c: Partial<Record<keyof typeof EL, number>>): Uint8Array => {
  const a = new Uint8Array(N_EL);
  for (const [k, n] of Object.entries(c)) a[EL[k as keyof typeof EL] - 1] = n as number;
  return a;
};
const world = (): World => createWorld(1, 2, { dummies: false });

describe('Arcane disruption', () => {
  it('its amount is the Arcane share of the hit times its damage', () => {
    expect(disruptOf(els({ arcane: 1 }), 0, 1)).toBeCloseTo(GEAR.arcane);
    expect(disruptOf(els({ arcane: 1, fire: 1 }), 0, 1)).toBeCloseTo((GEAR.arcane + GEAR.fire) / 2);
    expect(disruptOf(els({ fire: 2 }), 0, 1)).toBe(0);
  });

  it('a hit on a warded wizard drains the holder an extra point per D, and still deals its damage', () => {
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60;
    const before = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ arcane: 1 }), 0, opts());
    expect(hp - w.bodies.hp[1]).toBeCloseTo(GEAR.arcane);
    expect(before - s.conc[0]).toBeCloseTo(DISRUPT.shield * GEAR.arcane);
  });

  it('an Arcane coat resists the disruption by rune', () => {
    for (const [n, k] of [1, 2, 3].map((n) => [n, 1 / (1 + wardResist(n)) * DISRUPT.shield])) { // the coat's cut times the shield rate
      const w = world(), s = w.seats;
      s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60; s.wardEls[1 * N_EL + EL.arcane - 1] = n;
      const before = s.conc[0];
      applyHit(w, 1, els({ arcane: 1 }), 0, opts());
      expect((before - s.conc[0]) / GEAR.arcane).toBeCloseTo(k, 2);
    }
  });

  it('stone armour is out of its reach', () => {
    const w = world(), s = w.seats;
    s.ward[1] = WARD.stone; s.wardBy[1] = 1; s.wardHp[1] = s.wardMax[1] = 60;
    const before = s.conc[1];
    applyHit(w, 1, els({ arcane: 1 }), 0, opts());
    expect(s.conc[1]).toBe(before);
    expect(s.ward[1]).toBe(WARD.stone);
  });

  it('a force field drains its owner more from Arcane; a rock wall takes the damage and nothing more', () => {
    const w = world(), wl = w.walls, s = w.seats;
    wl.type[0] = WALL.barrier; wl.owner[0] = 0; wl.type[1] = WALL.rock; wl.owner[1] = 0; wl.hp[1] = 100; wl.maxHp[1] = 100;
    const d = disruptOf(els({ arcane: 1 }), 0, 1), dmg = GEAR.arcane;
    let c = s.conc[0];
    damageWall(w, 0, dmg, 0, NaN, NaN, d);
    expect(c - s.conc[0]).toBeCloseTo(CASTING.barrierBlow * dmg + DISRUPT.shield * d);
    c = s.conc[0];
    damageWall(w, 1, dmg, 0, NaN, NaN, d);
    expect(s.conc[0]).toBe(c);
    expect(wl.hp[1]).toBeCloseTo(100 - dmg);
  });

  it('a held weapon loses a use per 10 D, an aura 0.1 s per D', () => {
    const w = world(), s = w.seats;
    s.weapon[1] = 1; s.weaponUses[1] = STRUCT.weaponUses; s.aura[1] = T(12);
    applyHit(w, 1, els({ arcane: 1 }), 0, opts());
    expect(s.weaponUses[1]).toBe(STRUCT.weaponUses - Math.floor(GEAR.arcane / DISRUPT.perUse));
    expect(s.aura[1]).toBe(T(12) - Math.round(T(DISRUPT.auraSecPerD) * GEAR.arcane));
    expect(heldMagic(w, 1).map(([k]) => k)).toEqual([HELD.weapon, HELD.aura]);
  });

  it('a burst strips a turret of HP and a glyph or orbital of at least one charge, never its owner\'s', () => { friendlyFire();
    const w = world(), dv = w.devices;
    dv.type[0] = DEVICE.turret; dv.owner[0] = 1; dv.x[0] = 5; dv.y[0] = 5; dv.life[0] = DISRUPT.turretHp;
    dv.type[1] = DEVICE.glyph; dv.owner[1] = 1; dv.x[1] = 5.2; dv.y[1] = 5; dv.charges[1] = 3;
    dv.type[2] = DEVICE.glyph; dv.owner[2] = 0; dv.x[2] = 5; dv.y[2] = 5.2; dv.charges[2] = 3;
    disruptDevices(w, 0, 5, 5, 2, 16);
    expect(dv.life[0]).toBe(DISRUPT.turretHp - 16);
    expect(dv.charges[1]).toBe(2);
    expect(dv.charges[2]).toBe(3);
    disruptDevices(w, 0, 5, 5, 2, 31);
    expect(dv.charges[1]).toBe(0);
    expect(dv.type[1]).toBe(DEVICE.none);
  });

  it('flesh takes Arcane damage as before (no Expose to ride on)', () => {
    const w = world();
    const hp = w.bodies.hp[1];
    applyHit(w, 1, els({ arcane: 1 }), 0, opts());
    applyHit(w, 1, els({ fire: 1 }), 0, opts());
    expect(hp - w.bodies.hp[1]).toBeCloseTo(GEAR.arcane + GEAR.fire);
    expect(w.bodies.kind[1]).not.toBe(KIND.none);
  });
});
