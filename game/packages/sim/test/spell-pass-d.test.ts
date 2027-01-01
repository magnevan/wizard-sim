import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, CASTING, EL, KIND, NO_INPUT, STRUCT, createWorld, elementId, freeBindings, quantize, step, type PlayerInput, type World } from '../src';
import { friendlyFire } from './friendly-fire';

/** The spell pass (rule set D): the plain blade, aura friendly fire, spell shaping as a technique (code/2026-12-21-spell-pass-d). */
class Driver {
  aim = { x: 1, y: 0 };
  constructor(readonly w: World, readonly seat = 0) {}
  tick(over: Partial<PlayerInput> = {}, n = 1): this {
    const b = this.w.bodies;
    for (let k = 0; k < n; k++) {
      const all = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
      all[this.seat] = quantize({ ...NO_INPUT, aimX: (this.aim.x - b.x[this.seat]) * 32, aimY: (this.aim.y - b.y[this.seat]) * 32, ...over });
      step(this.w, all);
    }
    return this;
  }
  aimAt(x: number, y: number): this { this.aim = { x, y }; return this; }
  queue(...els: Element[]): this { for (const e of els) this.tick({ press0: elementId(e) }); return this; }
  cast(btn: number, hold = 1, after = 40): this { this.tick({ buttons: btn }, hold); return this.tick({}, after); }
}

function arena(players = 1) {
  const w = createWorld(1, players, { dummies: false });
  w.bodies.x[0] = 0; w.bodies.y[0] = 0;
  if (players > 1) { w.bodies.x[1] = 4; w.bodies.y[1] = 0; }
  const dummy = (x: number, y: number, slot = 8) => {
    const b = w.bodies;
    b.kind[slot] = KIND.dummy; b.team[slot] = 2; b.x[slot] = x; b.y[slot] = y; b.r[slot] = 0.5; b.hp[slot] = b.maxHp[slot] = 400;
    return slot;
  };
  return { w, d: new Driver(w), dummy };
}

describe('the plain blade (Sigil alone, conjured)', () => {
  it('is a weapon of its own: a Binding, full uses, physical hits that light and soak nothing', () => {
    const { w, d, dummy } = arena();
    const t = dummy(1.2, 0);
    d.aimAt(1.2, 0).queue('sigil').cast(BTN.weapon, 1, 20);
    expect(w.seats.weapon[0]).toBe(EL.sigil);
    expect(freeBindings(w, 0)).toBe(CASTING.bindings - 1); // it holds one Binding
    const uses = w.seats.weaponUses[0], hp = w.bodies.hp[t];
    d.cast(BTN.force, 1, 30);
    expect(w.seats.weaponUses[0]).toBe(uses - 1);
    expect(w.bodies.hp[t]).toBeLessThan(hp);
    expect(w.bodies.burn[t]).toBe(0);
    expect(w.bodies.wet[t]).toBe(0);
    expect(w.bodies.chill[t]).toBe(0);
  });

  it('has a Heavy and a Sweep, each 2 uses, like the sword without its flame', () => {
    const { w, d, dummy } = arena();
    const t = dummy(1.2, 0);
    d.aimAt(1.2, 0).queue('sigil').cast(BTN.weapon, 1, 20);
    const uses = w.seats.weaponUses[0];
    d.cast(BTN.force, 60, 40); // held past the tap: a Heavy
    expect(w.seats.weaponUses[0]).toBe(uses - 2);
    d.cast(BTN.area, 2, 60); // with nothing queued: the Special, a Sweep
    expect(w.seats.weaponUses[0]).toBe(uses - 4);
    expect(w.bodies.hp[t]).toBeLessThan(400);
    expect(w.bodies.burn[t]).toBe(0);
  });
});

describe('spell shaping, a technique', () => {
  it('is locked by default (a campaign mode): the plain blade is only a blade', () => {
    const { w, d } = arena();
    w.mode = { ...w.mode, shaping: false }; // as a campaign mode has it
    d.queue('sigil').cast(BTN.weapon, 1, 20);
    expect(w.seats.weapon[0]).toBe(EL.sigil);
    expect(w.seats.wand[0]).toBe(0);
  });

  it('is unlocked on the practice ground: the blade carries it', () => {
    const { w, d } = arena(2);
    d.queue('sigil').cast(BTN.weapon, 1, 20);
    expect(w.seats.wand[0]).toBe(1);
    expect(w.mode.shaping).toBe(true);
  });
});

describe('damaging auras hit friends, closer in', () => {
  const aura = (el: Element, ally: number) => {
    const { w, d, dummy } = arena(2);
    w.bodies.x[1] = ally; w.bodies.y[1] = 0;
    const foe = dummy(0, 2);
    d.aimAt(-0.6, 0).queue('sigil', el).cast(BTN.self, 1, 60);
    return { w, foe };
  };
  it('a Fire aura burns a friend at your shoulder, spares one beyond the friendly radius, burns the enemy in the full one', () => { friendlyFire();
    const near = aura('fire', 1.2), far = aura('fire', 2.2);
    expect(near.w.bodies.burn[1]).toBeGreaterThan(0);
    expect(near.w.bodies.burnSrc[1]).toBe(0);
    expect(far.w.bodies.burn[1]).toBe(0);
    expect(far.w.bodies.burn[far.foe]).toBeGreaterThan(0);
    expect(STRUCT.auraFriendShare).toBeLessThan(1);
  });
  it('a Lightning aura arcs to a close friend as well as the enemy', () => { friendlyFire();
    const { w, foe } = aura('lightning', 1.2);
    w.bodies.hp[1] = w.bodies.maxHp[1];
    for (let k = 0; k < 60; k++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(w.bodies.hp[1]).toBeLessThan(w.bodies.maxHp[1]);
    expect(w.bodies.hp[foe]).toBeLessThan(400);
  });
  it('a Life or Mist aura is unchanged: nothing burns, nothing is struck', () => {
    const { w } = aura('water', 1.2);
    expect(w.bodies.hp[1]).toBe(w.bodies.maxHp[1]);
  });
});

describe('spent blades and downed friends', () => {
  it('a blade that runs out of uses drops its wand mark too, so no ghost Binding is left', () => {
    const { w, d, dummy } = arena();
    dummy(1.2, 0);   // (a blow that meets nobody costs it nothing)
    d.queue('sigil').cast(BTN.weapon, 1, 20);
    expect(w.seats.wand[0]).toBe(1);
    w.seats.weaponUses[0] = 1;
    d.cast(BTN.force, 1, 30);
    expect(w.seats.weapon[0]).toBe(0);
    expect(w.seats.wand[0]).toBe(0);
  });

  it('damaging auras pass over a downed friend', () => {
    for (const el of ['fire', 'lightning'] as Element[]) {
      const { w, d } = arena(2);
      w.bodies.x[1] = 1.2;
      d.aimAt(-0.6, 0).queue('sigil', el).cast(BTN.self, 1, 1);
      w.bodies.downed[1] = 1;
      const hp = w.bodies.hp[1];
      d.tick({}, 90);
      expect(w.bodies.burn[1]).toBe(0);
      expect(w.bodies.hp[1]).toBe(hp);
    }
  });
});
