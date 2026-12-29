// What the 2026-12-23 playtest asked for, cast with real inputs. why: design/2026-12-23-playtest-numbers
import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { AIM_UNIT, BODY, BTN, DEVICE, KIND, NO_INPUT, T, chargeReach, compile, createWorld, elementId, freeBindings, palmReach, quantize, ringRadius, step, type PlayerInput, type World } from '../src';

const FOE = 6;
class Hands {
  aim = [1, 0];
  constructor(readonly w: World) {}
  tick(over: Partial<PlayerInput> = {}, n = 1): this {
    for (let k = 0; k < n; k++) step(this.w, [quantize({ ...NO_INPUT, aimX: (this.aim[0] - this.w.bodies.x[0]) / AIM_UNIT, aimY: (this.aim[1] - this.w.bodies.y[0]) / AIM_UNIT, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);
    return this;
  }
  at(x: number, y: number): this { this.aim = [x, y]; return this; }
  queue(...els: Element[]): this { for (const e of els) this.tick({ press0: elementId(e) }); return this; }
  cast(buttons: number, hold = 4, after = 40): this { return this.tick({ buttons }, hold).tick({}, after); }
}
/** `players` wizards, seat 0 in the middle, the rest where you put them, and a foe if you ask for one. */
function stage(players = 1, foe?: [number, number]): { w: World; h: Hands } {
  const w = createWorld(1, players, { dummies: false }), b = w.bodies;
  b.x[0] = b.y[0] = 0;
  if (foe) { b.kind[FOE] = KIND.dummy; b.team[FOE] = 2; b.r[FOE] = 0.5; b.hp[FOE] = b.maxHp[FOE] = 400; [b.x[FOE], b.y[FOE]] = foe; }
  return { w, h: new Hands(w) };
}
const hurt = (w: World, i: number, x: number, y: number): void => { w.bodies.x[i] = x; w.bodies.y[i] = y; w.bodies.hp[i] = 40; };

describe('healing', () => {
  it('a Life burst aimed far reaches a friend further off, and close it is wide', () => {
    const got = (aim: number, x: number, y: number): boolean => {
      const { w, h } = stage(2);
      hurt(w, 1, x, y);
      h.at(aim, 0).queue('life').cast(BTN.weapon);
      return w.bodies.hp[1] > 45;
    };
    const far = palmReach(compile(['life'], 'conjure'), 1), near = palmReach(compile(['life'], 'conjure'), 0);
    expect(far).toBeGreaterThan(near + 1.5);
    expect(got(12, far - 0.3, 0)).toBe(true);
    expect(got(1.5, far - 0.3, 0)).toBe(false);
    expect(got(1.5, 2.4, 1.4)).toBe(true);
    expect(got(12, 2.4, 1.4)).toBe(false);
  });

  it('a healing turret heals whoever planted it, whichever Life spell it casts', () => {
    for (const q of [['life'], ['life', 'cold'], ['life', 'water', 'cold']] as Element[][]) {
      const { w, h } = stage();
      h.at(3, 0).queue('sigil', ...q).cast(BTN.force);
      expect(Array.from(w.devices.type)).toContain(DEVICE.turret);
      w.bodies.hp[0] = 40;
      h.tick({}, T(3));
      expect(w.bodies.hp[0], q.join('+')).toBeGreaterThan(45);
    }
  });

  it('a Life turret beams through an enemy to the friend it heals', () => {
    const { w, h } = stage(2), b = w.bodies;
    h.at(3, 0).queue('sigil', 'life').cast(BTN.force);
    b.kind[4] = KIND.dummy; b.team[4] = 2; b.x[4] = 4.5; b.y[4] = 0; b.r[4] = 0.5; b.maxHp[4] = 400; b.hp[4] = 100;
    hurt(w, 1, 6, 0);
    const was = b.hp[1];
    h.tick({}, T(1.5));
    expect(b.hp[1]).toBeGreaterThan(was + 5);
    expect(b.hp[4]).toBe(100);
  });

  it('Life + Lightning placed heals where it lands and leaps on to the next hurt friend', () => {
    const { w, h } = stage(3);
    hurt(w, 1, 6, 0); hurt(w, 2, 8, 1);
    h.at(6, 0).queue('life', 'lightning').cast(BTN.area, 4, 90);
    expect(w.bodies.hp[1]).toBeGreaterThan(45);
    expect(w.bodies.hp[2]).toBeGreaterThan(45);
    expect(w.bodies.hp[2] - 40).toBeLessThan(w.bodies.hp[1] - 40);
  });
});

describe('who pays', () => {
  it('an aura or stone armour given to a friend holds your Binding, not theirs', () => {
    for (const q of [['sigil', 'fire'], ['shield', 'earth']] as Element[][]) {
      const { w, h } = stage(2);
      w.bodies.x[1] = 3; w.bodies.y[1] = 0;
      const mine = freeBindings(w, 0), theirs = freeBindings(w, 1);
      h.at(3, 0).queue(...q).cast(BTN.self);
      expect([freeBindings(w, 0), freeBindings(w, 1)], q.join('+')).toEqual([mine - 1, theirs]);
    }
  });

  it('and a double tap with the cursor on them takes it back', () => {
    for (const q of [['sigil', 'fire'], ['shield', 'earth']] as Element[][]) {
      const { w, h } = stage(2);
      w.bodies.x[1] = 3; w.bodies.y[1] = 0;
      h.at(3, 0).queue(...q).cast(BTN.self);
      expect(w.seats.aura[1] + w.seats.ward[1]).toBeGreaterThan(0);
      h.queue(q[0]).tick({}, 3).queue(q[0]).tick({}, 3);
      expect([w.seats.aura[1], w.seats.ward[1]], q.join('+')).toEqual([0, 0]);
    }
  });
});

describe('reach', () => {
  it('Place, Blink and a turret go where the cursor is, however far', () => {
    const far = 11;
    const { w, h } = stage(1, [far, 0]);
    h.at(far, 0).queue('fire').cast(BTN.area, 4, 60);
    expect(w.bodies.hp[FOE]).toBeLessThan(400);
    const blink = stage();
    blink.h.at(far, 0).queue('shield').cast(BTN.force);
    expect(blink.w.bodies.x[0]).toBeCloseTo(far, 0);
  });

  it('a ring reaches as far as its preview says, and no further', () => {
    for (const q of [['fire'], ['cold', 'cold'], ['earth'], ['arcane', 'arcane']] as Element[][]) {
      const spec = compile(q, 'area');
      const got = (x: number, r: number): boolean => {
        const { w, h } = stage(1, [x, 0]);
        w.bodies.r[FOE] = r;
        h.at(0, 0).queue(...q).cast(BTN.weapon, spec.form === elementId('arcane') ? T(3) : 4, 60);
        return w.bodies.hp[FOE] < 400;
      };
      const reach = ringRadius(stage().w, 0, spec, 1), r = 0.2;
      expect(chargeReach(1)).toBe(1);
      expect(got(reach + r - 0.1, r), `${q.join('+')} inside`).toBe(true);
      expect(got(reach + r + 0.15, r), `${q.join('+')} outside`).toBe(false);
    }
  });
});

describe('changing your mind', () => {
  const casts = (w: World, h: Hands, from: number, to: number): number => { h.queue('fire').tick({ buttons: from }, 5).tick({ buttons: to }, 5); return w.seats.queueLen[0]; };
  it('letting go of one Shift cast as the other goes down casts nothing, and the other is cast on release', () => {
    for (const [from, to] of [[BTN.area, BTN.weapon], [BTN.weapon, BTN.area]] as const) {
      const { w, h } = stage(1, [2, 0]);
      h.at(2, 0);
      expect(casts(w, h, from, to)).toBe(1);
      expect(w.bodies.hp[FOE]).toBe(400);
      h.tick({}, 40);
      expect(w.seats.queueLen[0]).toBe(0);
      const patch = w.zones.type.some((z) => z > 0) || w.surf.kind.some((k) => k > 0);
      expect(patch).toBe(to === BTN.area);
    }
  });
});

it('walks 5.5 u/s, twice that with Haste', () => {
  const run = (haste: boolean): number => {
    const { w, h } = stage();
    if (haste) { h.at(0, 0).queue('sigil').cast(BTN.self); }
    h.tick({ moveX: 127 }, 20);
    const x1 = w.bodies.x[0];
    h.tick({ moveX: 127 }, 30);
    return (w.bodies.x[0] - x1) * 2;
  };
  expect(run(false)).toBeCloseTo(BODY.walkSpeed, 1);
  expect(run(true)).toBeCloseTo(BODY.walkSpeed * 2, 1);
});
