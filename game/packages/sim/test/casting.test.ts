import { describe, expect, it } from 'vitest';
import { rules, type Element } from '@wizard-sim/rules';
import {
  ARCH, BTN, CHARGE, COMBAT, DAMAGE, DISPEL, DISPELLED, EL, EV, KEYED_EL, KIND, N_EL, NO_INPUT, OPENING, PHASE, RHYTHM, RUNES, SHAPES, STATUS, STRUCT, SURF, T, WARD, ZONE, compile, createWorld, elementId, fullMask, quantize, regenRate, spawnEnemy, step, streamLane, streamLaneOf,
  type PlayerInput, type World,
} from '../src';
import { cellAt } from '../src/surfaces';
import { applyHit, ignite } from '../src/hit';
import { RES, taken } from '../src/guards';
import { friendlyFire } from './friendly-fire';

// A tiny driver: seat 0 acts, everyone else idles. Aim is a world point, kept between steps.
class Driver {
  aim = { x: 1, y: 0 };
  constructor(readonly w: World) {}
  tick(over: Partial<PlayerInput> = {}, n = 1): this {
    const b = this.w.bodies;
    for (let k = 0; k < n; k++) {
      const me = quantize({ ...NO_INPUT, aimX: (this.aim.x - b.x[0]) * 32, aimY: (this.aim.y - b.y[0]) * 32, ...over });
      step(this.w, [me, NO_INPUT, NO_INPUT, NO_INPUT]);
    }
    return this;
  }
  aimAt(x: number, y: number): this { this.aim = { x, y }; return this; }
  queue(...els: Element[]): this { for (const e of els) this.tick({ press0: elementId(e) }); return this; }
  /** Press a button, hold it `hold` ticks, release, then let the cast play out. */
  cast(btn: number, hold = 1, after = 40): this { this.tick({ buttons: btn }, hold); return this.tick({}, after); }
  /**
   * Aimed at yourself and released there (the ring merged into the burst, 2026-11-22): with `btn` Weapon an element's ring,
   * with Area (Place) Shield's ring or Sigil's orbitals and motes.
   */
  onMe(btn: number, hold = 1, after = 40): this {
    const a = this.aim, me = () => { this.aim = { x: this.w.bodies.x[0], y: this.w.bodies.y[0] }; };
    me(); this.tick({ buttons: btn }, hold); me(); this.tick({}, 1); this.aim = a;
    return this.tick({}, Math.max(0, after - 1));
  }
  /** An element's ring: the burst aimed at yourself. */
  ring(hold = 1, after = 40): this { return this.onMe(BTN.weapon, hold, after); }
  place(x: number, y: number, hold = 30): this { this.aimAt(x, y); return this.cast(BTN.area, hold); }
}

/** A world with one wizard at (0, 0) and a dummy at (dx, 0). */
function range(dx = 3, players = 1): { w: World; d: Driver; dummy: number } {
  const w = createWorld(1, players, { dummies: false });
  const b = w.bodies;
  b.x[0] = 0; b.y[0] = 0;
  const dummy = 4;
  b.kind[dummy] = KIND.dummy; b.team[dummy] = 2; b.x[dummy] = dx; b.y[dummy] = 0; b.r[dummy] = 0.5; b.hp[dummy] = b.maxHp[dummy] = 400;
  const d = new Driver(w).aimAt(dx, 0);
  return { w, d, dummy };
}
const rune = (w: World, el: Element) => w.seats.runes[elementId(el) - 1];

describe('runes and the queue', () => {
  it('queueing reserves a rune, Esc gives it back', () => {
    const { w, d } = range();
    d.queue('fire');
    expect(rune(w, 'fire')).toBeCloseTo(RUNES.max.fire - 1, 1);
    d.tick({ buttons: BTN.clear });
    expect(w.seats.queueLen[0]).toBe(0);
    expect(rune(w, 'fire')).toBeCloseTo(RUNES.max.fire, 1);
  });

  it('runes in the queue do not regenerate outside a fight: the queue never holds more than the pool', () => {
    const { w, d } = range();
    d.queue('earth', 'earth', 'water', 'cold'); // Earth, Earth and an Ice (a Water and a Cold)
    d.tick({}, 300);
    expect(rune(w, 'earth')).toBeCloseTo(RUNES.max.earth - 2, 5);
    expect(rune(w, 'water')).toBeCloseTo(RUNES.max.water - 1, 5);
    expect(rune(w, 'cold')).toBeCloseTo(RUNES.max.cold - 1, 5);
    d.tick({ buttons: BTN.clear });
    expect(rune(w, 'earth')).toBeCloseTo(RUNES.max.earth, 5); // given back, never above the max
  });

  it('a cancel refunds the cancelled rune and never spends the new one', () => {
    const { w, d } = range();
    d.queue('fire', 'cold');
    expect(w.seats.queueLen[0]).toBe(0);
    expect(rune(w, 'fire')).toBeCloseTo(RUNES.max.fire, 1);
    expect(rune(w, 'cold')).toBeCloseTo(RUNES.max.cold, 1);
  });

  it('an element you are out of queues as a ghost, and all your regen fills it', () => {
    const { w, d } = range();
    w.seats.runes[elementId('earth') - 1] = 0.5;
    d.queue('earth');
    expect(w.seats.queueLen[0]).toBe(1);
    expect(w.seats.owe[0]).toBe(1);
    d.tick({}, Math.ceil(60 * 0.5 / RUNES.regen) + 2); // half a rune, at all of R
    expect(w.seats.owe[0]).toBe(0);
    expect(rune(w, 'earth')).toBeLessThan(0.1);
  });

  it('a cast with a ghost unpaid waits for it, then goes: no pool ever goes below zero', () => {
    const { w, d, dummy } = range();
    w.seats.runes[elementId('arcane') - 1] = 0;
    d.queue('arcane').tick({ buttons: BTN.force }, 10); // pressed at once, held: it waits on the ghost
    expect(w.seats.queueLen[0]).toBe(1);
    expect(w.bodies.hp[dummy]).toBe(400);
    d.tick({ buttons: BTN.force }, Math.ceil(60 / RUNES.regen) + 30); // the ghost fills in a rune's time, then the beam goes
    expect(w.seats.queueLen[0]).toBe(0);
    expect(w.bodies.hp[dummy]).toBeLessThan(400);
    expect(rune(w, 'arcane')).toBeGreaterThanOrEqual(0);
  });

  it('ghosts never stretch a pool: the queue holds at most its max of an element', () => {
    const { w, d } = range();
    d.queue('earth', 'earth', 'earth', 'earth', 'earth');
    expect(w.seats.queueLen[0]).toBe(RUNES.max.earth);
  });

  it('full charge takes 0.4 x sqrt(n) s: 0.4 s for one rune, about 0.9 s for five; a tapped Rock spends half of its runes and a held one all', () => {
    expect(CHARGE.fullSec).toBe(0.4);
    expect(CHARGE.fullSec * Math.sqrt(5)).toBeCloseTo(0.894, 2);
    const left = (hold: number) => {
      const { w, d } = range();
      d.queue('earth').tick({ buttons: BTN.force }, hold);
      for (let k = 0; k < 80 && w.seats.phase[0] !== PHASE.recover; k++) d.tick({}, 1); // the release tick, before regen blurs it
      return { runes: rune(w, 'earth'), charge: w.seats.castCharge[0] };
    };
    const regen = RUNES.regen;
    RUNES.regen = 0; // regen would blur what the release gives back
    let tap, held;
    try { tap = left(2); held = left(2 + T(CHARGE.fullSec) + 20); } finally { RUNES.regen = regen; }
    expect(tap.charge).toBe(0);
    expect(held.charge).toBeCloseTo(1, 5);
    expect(held.runes - tap.runes).toBeLessThan(-CHARGE.minShare * 0.9); // the tap got half of the rune back
  });

  it('a Rock holds in its charge phase once full', () => {
    const { w, d } = range();
    d.queue('earth');
    d.tick({ buttons: BTN.force }, 2 + T(CHARGE.fullSec) + 20);
    expect(w.seats.phase[0]).toBe(PHASE.charge);
  });

  it('the Arcane nova charges while Weapon is held on yourself, spends the charged share and grows with it', () => {
    const run = (hold: number) => {
      const { w, d, dummy } = range(2.6);
      d.queue('arcane', 'arcane');
      d.ring(hold, 40);
      return { hp: 400 - w.bodies.hp[dummy], charge: w.seats.castCharge[0], runes: rune(w, 'arcane') };
    };
    const tap = run(2), full = run(T(CHARGE.arcaneSec * Math.sqrt(2)) + 4);
    expect(tap.charge).toBeLessThan(0.1);
    expect(full.charge).toBeCloseTo(1, 5);
    expect(full.hp).toBeGreaterThan(tap.hp * 1.5);
    expect(tap.runes).toBeGreaterThan(full.runes); // the tap kept (refunded) half its runes
  });

  it('while Weapon is held with Arcane queued the sim exposes the charge (chargeT), and walking slows', () => {
    const { w, d } = range();
    d.queue('arcane');
    d.tick({ buttons: BTN.weapon }, 10);
    expect(w.seats.chargeT[0]).toBeGreaterThan(5);
    d.tick({ buttons: 0 }, 1);
    expect(w.seats.chargeT[0]).toBe(0);
  });

  it('says once when a charge fills: a held nova (EV.chargeFull), and the Rock with its runes', () => {
    const fills = (els: Element[], btn: number, short: number) => {
      const { w, d } = range();
      d.queue(...els);
      const seen: { el?: number; amount?: number }[] = [];
      for (let k = 0; k < T((btn === BTN.weapon ? CHARGE.arcaneSec : CHARGE.fullSec) * Math.sqrt(els.length)) + short; k++) {
        d.tick({ buttons: btn });
        for (const e of w.events) if (e.kind === 'note' && e.ev === EV.chargeFull) seen.push({ el: e.el, amount: e.amount });
      }
      return seen;
    };
    expect(fills(['arcane', 'arcane'], BTN.weapon, 30)).toEqual([{ el: EL.arcane, amount: 0 }]);
    expect(fills(['arcane', 'arcane'], BTN.weapon, -4)).toEqual([]);
    expect(fills(['earth', 'earth'], BTN.force, 30)).toEqual([{ el: EL.earth, amount: 2 }]);
    expect(fills(['earth', 'life'], BTN.force, 30)).toEqual([{ el: EL.life, amount: 2 }]); // the heal-stone
  });

  it('a Dispel tells the view who threw it, on whom, and whether a ward broke (EV.dispel)', () => {
    const run = (wear: (w: World) => void, ...els: Element[]) => {
      const { w, d } = range(3, 2);
      w.bodies.x[1] = 1.5; w.bodies.y[1] = 0;
      wear(w);
      d.aimAt(1.5, 0).queue(...els);
      const seen: (number | undefined)[][] = [];
      for (let k = 0; k < 20; k++) {
        d.tick({ buttons: k ? 0 : BTN.self });
        for (const e of w.events) if (e.kind === 'note' && e.ev === EV.dispel) seen.push([e.who, e.src, e.amount]);
      }
      return seen;
    };
    const ward = (kind: number) => (w: World) => { w.seats.ward[1] = kind; w.seats.wardBy[1] = 1; w.seats.wardHp[1] = 60; };
    expect(run(ward(WARD.ward), 'arcane', 'arcane')).toEqual([[1, 0, DISPELLED.wardBroken]]);
    expect(run(() => {}, 'arcane', 'arcane')).toEqual([[1, 0, DISPELLED.nothing]]);
    expect(run((w) => { w.seats.aura[1] = T(12); w.seats.auraEls[N_EL + EL.fire - 1] = 1; }, 'arcane')).toEqual([[1, 0, DISPELLED.stripped]]);
    expect(run(ward(WARD.stone), 'arcane', 'arcane')).toEqual([[1, 0, DISPELLED.stripped]]);
    expect(run(ward(WARD.stone), 'arcane')).toEqual([[1, 0, DISPELLED.nothing]]); // stone goes whole or not at all
  });

  it('Dispel (Arcane on yourself) strips an aura and Haste by amount, hurts nothing and does not change your regen', () => {
    const { w, d } = range();
    w.seats.aura[0] = T(12); w.seats.auraEls[0 * N_EL + EL.fire - 1] = 1;
    const hp = w.bodies.hp[0];
    d.queue('arcane').cast(BTN.self, 1, 20);
    expect(w.bodies.hp[0]).toBe(hp);
    expect(w.seats.aura[0]).toBeLessThan(T(12) - T(DISPEL.perRune * 0.1) + 30);
    expect(w.seats.aura[0]).toBeGreaterThan(0);
  });

  it('Dispel with enough Arcane drops a ward', () => {
    const { w, d } = range();
    w.seats.ward[0] = WARD.ward; w.seats.wardBy[0] = 0; w.seats.wardHp[0] = 60;
    d.queue('arcane', 'arcane').cast(BTN.self, 1, 20);
    expect(w.seats.ward[0]).toBe(WARD.none);
  });

  it('Opening: regen x1.5, and a hit costs a quarter more past any ward; wards hold', () => {
    const { w, d } = range();
    w.seats.ward[0] = WARD.ward; w.seats.wardBy[0] = 0; w.seats.wardHp[0] = 60;
    d.queue('sigil', 'arcane').cast(BTN.self, 1, 20);
    expect(w.seats.aura[0]).toBeGreaterThan(0);
    expect(w.seats.ward[0]).toBe(WARD.ward);
    // regen
    w.seats.runes[elementId('fire') - 1] = 0;
    const rate = regenRate(w, 0, elementId('fire'), fullMask(w, 0));
    d.tick({}, 30);
    expect(rune(w, 'fire')).toBeCloseTo((rate * OPENING.regen) / 2, 4);
    // damage
    const rock = new Uint8Array(N_EL); rock[EL.earth - 1] = 1;
    const hurt = (): number => { w.bodies.hp[0] = 100; applyHit(w, 0, rock, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 0, dirY: 0, push: 0 }); return 100 - w.bodies.hp[0]; };
    const warded = hurt(); w.seats.ward[0] = WARD.none;
    const open = hurt(); w.seats.aura[0] = 0;
    const plain = hurt();
    expect(open / plain).toBeCloseTo(1 + OPENING.share, 5);
    expect(warded / plain).toBeCloseTo(1 - STRUCT.wardSoftens + OPENING.share, 5);
  });

  it('regen is one shared budget R: equal shares for the pools that are not full, two for an empty one', () => {
    const { w, d } = range();
    // only Fire is refilling: it gets all of R
    w.seats.runes[elementId('fire') - 1] = 0;
    d.tick({}, 30);
    expect(rune(w, 'fire')).toBeCloseTo(0.5 * RUNES.regen, 6);
    // Fire empty, Cold part-full: Fire takes two shares, Cold one
    w.seats.runes[elementId('fire') - 1] = 0; w.seats.runes[elementId('cold') - 1] = 2;
    d.tick({}, 6);
    expect(rune(w, 'fire') / (rune(w, 'cold') - 2)).toBeCloseTo(RUNES.emptyShare, 6);
    // every pool empty: equal shares whatever their size, and the whole of R is used
    for (let e = 0; e < 9; e++) w.seats.runes[e] = 0;
    d.tick({}, 30);
    let total = 0;
    for (let e = 0; e < 9; e++) total += w.seats.runes[e];
    expect(total).toBeCloseTo(0.5 * RUNES.regen, 6);
    expect(rune(w, 'fire')).toBeCloseTo(rune(w, 'life'), 6); // equal shares whatever the pool's size (Shield and Sigil are no pools)
  });
});

describe('Force casts', () => {
  it('a flamethrower burns the dummy', () => {
    const { w, d, dummy } = range();
    d.queue('fire').cast(BTN.force, 60);
    expect(w.bodies.hp[dummy]).toBeLessThan(400);
    expect(w.bodies.burn[dummy]).toBeGreaterThan(0);
  });

  it('wet targets take double from lightning', () => {
    const a = range(), b = range();
    a.w.bodies.wet[a.dummy] = 600;
    for (const { d } of [a, b]) d.queue('lightning').cast(BTN.force, 30);
    const lostWet = 400 - a.w.bodies.hp[a.dummy], lostDry = 400 - b.w.bodies.hp[b.dummy];
    expect(lostWet).toBeGreaterThan(lostDry * 1.8);
  });

  it('Cold alone never freezes, however much of it', () => {
    const { w, d, dummy } = range();
    w.bodies.maxHp[dummy] = 30; w.bodies.hp[dummy] = 30;
    d.queue('cold', 'cold', 'cold').cast(BTN.force, 200, 0);
    expect(w.bodies.chill[dummy]).toBeGreaterThan(0.9);
    expect(w.bodies.frozen[dummy]).toBe(0);
  });

  it('chill fills by Cold rune: a big body fills more slowly but can fill, and a weak source can stall', () => {
    const fill = (maxHp: number, runes: Element[], ticks: number) => {
      const { w, d, dummy } = range();
      w.bodies.maxHp[dummy] = maxHp; w.bodies.hp[dummy] = maxHp;
      d.queue(...runes).cast(BTN.force, ticks, 0);
      return w.bodies.chill[dummy];
    };
    const one: Element[] = ['cold'], three: Element[] = ['cold', 'cold', 'cold'];
    expect(fill(345, three, 60)).toBeLessThan(fill(30, three, 60));
    expect(fill(345, one, 150)).toBeLessThan(STATUS.freezeMin); // over a channel's free 2.5 s, one Cold rune can't make a Brute freezable
    expect(fill(345, three, 150)).toBeGreaterThan(STATUS.freezeMin); // three can: a frost-heavy spell is a slow-heavy spell
    expect(fill(4000, one, 280)).toBe(0); // one Cold can't outrun the decay of something this big: it takes more Cold or a second caster
  });

  it('chill counts Cold\'s share of a mixed spell: more Cold chills more, and a freeze uses up half', () => {
    const mix = (q: Element[]) => { const { w, d, dummy } = range(2); d.queue(...q).ring(1, 25); return w.bodies.chill[dummy]; };
    expect(mix(['arcane', 'cold', 'cold'])).toBeGreaterThan(mix(['arcane', 'arcane', 'cold']) * 1.5);
    const { w, d, dummy } = range(2);
    w.bodies.maxHp[dummy] = 30; w.bodies.wet[dummy] = 600;
    d.queue('cold').ring(1, 15);
    expect(w.bodies.frozen[dummy]).toBeGreaterThan(0);
    expect(w.bodies.chill[dummy]).toBeCloseTo(STATUS.freezeKeeps); // it waits in the ice
  });

  it('a freeze lasts longer the colder the body was, and too little chill does not freeze', () => {
    const freeze = (chill: number) => {
      const { w, d, dummy } = range(2);
      w.bodies.maxHp[dummy] = 2000; w.bodies.wet[dummy] = 600; w.bodies.chill[dummy] = chill; // too big for one ring to chill to a freeze
      d.queue('cold').ring(1, 20);
      return w.bodies.frozen[dummy];
    };
    expect(freeze(0)).toBe(0);
    expect(freeze(0.9)).toBeGreaterThan(freeze(0.35));
  });

  it('burn is a pool, filled by Fire\'s own damage and nothing of the rest, with no ceiling', () => {
    const pool = (q: Element[]) => {
      const { w, d, dummy } = range(2);
      d.queue(...q).ring(1, 0);
      let peak = 0;
      for (let k = 0; k < 40; k++) { d.tick({}, 1); peak = Math.max(peak, w.bodies.burnPool[dummy]); }
      return peak;
    };
    expect(pool(['fire'])).toBeCloseTo(DAMAGE.fire * SHAPES.ringPower * STATUS.burnShareFire, 0);
    expect(pool(['fire', 'fire', 'fire'])).toBeGreaterThan(pool(['fire']) * 1.5);
    // one Fire burns the same whatever it rides in on
    expect(pool(['earth', 'earth', 'fire'])).toBeCloseTo(pool(['earth', 'fire']), 5);
    expect(pool(['fire', 'fire', 'fire', 'fire', 'fire'])).toBeGreaterThan(100);
    const { w, d, dummy } = range(2);
    const hp = w.bodies.hp[dummy];
    d.queue('fire').ring(1, 300);
    expect(hp - w.bodies.hp[dummy]).toBeCloseTo(DAMAGE.fire * SHAPES.ringPower + pool(['fire']), 0); // the hit, then all of the pool
    expect(w.bodies.burn[dummy]).toBe(0);
  });

  it('a new hit never lowers how hot a body burns: a weak one makes it burn longer, and none of the damage is lost', () => {
    const { w, d, dummy } = range(2), b = w.bodies;
    ignite(w, dummy, 80, 0);
    const hot = b.burnRate[dummy], hp = b.hp[dummy];
    expect(hot * T(STATUS.burn)).toBeCloseTo(80, 5);
    d.tick({}, 60);
    const left = b.burn[dummy];
    ignite(w, dummy, 1, 0);
    expect(b.burnRate[dummy]).toBe(hot);
    expect(b.burn[dummy]).toBe(left + 3); // 1 more damage at 20 a second
    ignite(w, dummy, 60, 0);
    expect(b.burnRate[dummy]).toBeGreaterThan(hot); // a strong one burns hotter
    d.tick({}, T(STATUS.burn) + 1);
    expect(hp - b.hp[dummy]).toBeCloseTo(141, 4);
    expect(b.burn[dummy]).toBe(0);
    // many small hits on a burning body: the pops still say what burned, once each half second
    ignite(w, dummy, 80, 0);
    let said = 0;
    const from = b.hp[dummy];
    for (let t = 0; t < 120; t++) { ignite(w, dummy, 0.05, 0); d.tick({}, 1); for (const e of w.events) if (e.kind === 'hit' && e.dot && e.who === dummy) said += e.amount ?? 0; }
    expect(said).toBeCloseTo(from - b.hp[dummy], 4);
  });

  it('a doused body lit again burns from nothing, and a short burn on a burning body only adds to it', () => {
    const { w, d, dummy } = range(2), b = w.bodies;
    ignite(w, dummy, 200, 0); d.tick({}, 10);
    b.burn[dummy] = 0; // a douse
    ignite(w, dummy, 8, 0);
    expect(b.burnPool[dummy]).toBe(8);
    expect(b.burnRate[dummy]).toBeCloseTo(8 / T(STATUS.burn), 10);
    ignite(w, dummy, 18, 0, T(3)); // an imp's bite, 3 s, while 4 s are left
    expect(b.burn[dummy]).toBe(T(STATUS.burn));
    expect(b.burnRate[dummy]).toBeCloseTo(26 / T(STATUS.burn), 10);
  });

  it('shock is a chance: a Lightning channel stuns now and then but never locks, and a big body less often', () => {
    const stunned = (maxHp: number) => {
      const { w, d, dummy } = range();
      w.bodies.maxHp[dummy] = maxHp; w.bodies.hp[dummy] = maxHp;
      d.queue('lightning');
      let n = 0;
      for (let t = 0; t < 150; t++) { d.tick({ buttons: BTN.force }, 1); if (w.bodies.stun[dummy]) n++; w.bodies.hp[dummy] = maxHp; }
      return n / 150;
    };
    const small = stunned(30), big = stunned(345);
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThan(0.95); // the old rule refreshed the stun every zap: a lock
    expect(big).toBeLessThan(small);
  });

  it('a fire floor burns by the Fire that made it', () => {
    const burnt = (q: Element[]) => {
      const { w, d, dummy } = range(4);
      d.queue(...q).tick({ buttons: BTN.area }, 30);
      let peak = 0;
      for (let k = 0; k < 360; k++) { d.tick({}, 1); peak = Math.max(peak, w.bodies.burnPool[dummy]); } // past the first burn, when the floor re-lights
      return peak;
    };
    expect(burnt(['fire', 'fire', 'fire'])).toBeGreaterThan(burnt(['fire']) * 1.5);
  });

  it('a fire floor: a brush lights you a little, standing in it keeps burning', () => {
    const lost = (stay: number) => {
      const { w, d, dummy } = range(4);
      w.bodies.x[dummy] = 20; // off the floor while it's laid, so only the floor burns it
      d.queue('fire').tick({ buttons: BTN.area }, 30);
      d.tick({}, 20);
      w.bodies.x[dummy] = 4;
      for (let k = 0; k < stay; k++) { d.tick({}, 1); w.bodies.x[dummy] = 4; }
      w.bodies.x[dummy] = 20;
      d.tick({}, 400);
      return 400 - w.bodies.hp[dummy];
    };
    const brush = lost(1), stand = lost(180);
    expect(brush).toBeGreaterThan(STATUS.burnFloorTouch * 0.9);
    expect(stand).toBeGreaterThan(brush * 2);
  });

  it('soak: more Water soaks more, and Lightning pays by how soaked', () => {
    const zap = (soak: number) => {
      const { w, d, dummy } = range();
      if (soak) { w.bodies.wet[dummy] = 1; w.bodies.soak[dummy] = soak; }
      d.queue('lightning').cast(BTN.force, 30);
      return 400 - w.bodies.hp[dummy];
    };
    expect(zap(0.3)).toBeGreaterThan(zap(0));
    expect(zap(1)).toBeGreaterThan(zap(0.3));
    const ring = (q: Element[]) => { const { w, d, dummy } = range(2); d.queue(...q).ring(1, 30); return w.bodies.soak[dummy]; };
    expect(ring(['water', 'water'])).toBeGreaterThan(ring(['water']) * 1.5);
  });

  it('steam never soaks, and a soaked body takes more Fire to dry', () => {
    const steam = range(2);
    steam.d.queue('water', 'fire').ring(1, 30);
    expect(steam.w.bodies.wet[steam.dummy]).toBe(0);
    const dried = (fire: number) => {
      const { w, d, dummy } = range(2);
      w.bodies.maxHp[dummy] = 135; w.bodies.wet[dummy] = 1; w.bodies.soak[dummy] = 1;
      d.queue(...Array<Element>(fire).fill('fire')).ring(1, 30);
      return w.bodies.soak[dummy];
    };
    expect(dried(1)).toBeGreaterThan(0); // one Fire leaves a soaked body damp
    expect(dried(3)).toBeLessThan(dried(1));
  });

  it('a Water spray soaks long enough to follow with Cold', () => {
    const { w, d, dummy } = range();
    w.bodies.maxHp[dummy] = w.bodies.hp[dummy] = 135;
    d.queue('water').cast(BTN.force, 60, 2);
    expect(w.bodies.soak[dummy]).toBeGreaterThan(0.25); // a second of one Water rune soaks a 135-HP body a good way
    d.tick({}, T(3));
    expect(w.bodies.wet[dummy]).toBeGreaterThan(0); // still wet 3 s on: time to follow with Cold
  });

  it('Water finishes a freeze on a body already cold enough, and not on one that is not', () => {
    const water = (chill: number) => {
      const { w, d, dummy } = range(2);
      w.bodies.chill[dummy] = chill;
      d.queue('water').ring(1, 20);
      return w.bodies;
    };
    const dummy = 4;
    const cold = water(0.6);
    expect(cold.frozen[dummy]).toBeGreaterThan(0);
    expect(cold.chill[dummy]).toBeGreaterThan(0.2);
    expect(cold.chill[dummy]).toBeLessThanOrEqual(0.6 * STATUS.freezeKeeps);
    expect(cold.wet[dummy]).toBe(0);
    const cool = water(0.15);
    expect(cool.frozen[dummy]).toBe(0);
    expect(cool.wet[dummy]).toBeGreaterThan(0);
  });

  it('a frost spray freezes the wet, and a rock shatters the frozen for double', () => {
    const { w, d, dummy } = range();
    w.bodies.maxHp[dummy] = 30; w.bodies.wet[dummy] = 600;
    d.queue('cold', 'cold').cast(BTN.force, 70, 0);
    expect(w.bodies.frozen[dummy]).toBeGreaterThan(0);
    const before = w.bodies.hp[dummy];
    w.bodies.frozen[dummy] = 200; // keep it frozen however long the spray took
    d.queue('earth').cast(BTN.force, 90, 20);
    expect(before - w.bodies.hp[dummy]).toBeGreaterThan(16 * 0.7 * 2 - 1);
  });

  it('cold freezes the wet: a plain frost ring on a soaked target', () => {
    const { w, d, dummy } = range(2);
    w.bodies.maxHp[dummy] = 30; w.bodies.wet[dummy] = 600;
    d.queue('cold').ring(1, 30);
    expect(w.bodies.frozen[dummy]).toBeGreaterThan(0);
    expect(w.bodies.wet[dummy]).toBe(0);
  });

  it('water + cold is ice: it neither soaks nor freezes a dry target, but freezes one already wet', () => {
    const dry = range(2);
    dry.d.queue('water', 'cold').ring(1, 30);
    expect(dry.w.bodies.chill[dry.dummy]).toBeGreaterThan(0);
    expect(dry.w.bodies.wet[dry.dummy]).toBe(0);
    expect(dry.w.bodies.frozen[dry.dummy]).toBe(0);
    const wet = range(2);
    wet.w.bodies.maxHp[wet.dummy] = 30; wet.w.bodies.wet[wet.dummy] = 600;
    wet.d.queue('water', 'cold').ring(1, 30);
    expect(wet.w.bodies.frozen[wet.dummy]).toBeGreaterThan(0);
  });

  it('water then cold make Ice, and Ice as Force is the Shard stream: a channel of missiles while held', () => {
    const spec = compile(['ice'], 'force');
    expect(spec.title).toBe('Shard stream');
    expect(spec.shape).toBe('stream');
    expect(spec.channel).toBe(true);
    const { w, d, dummy } = range(6);
    d.queue('water', 'cold');
    // hold for a second: a shard every SHAPES.streamGap, several in flight at once, the dummy ahead taking them
    let most = 0;
    for (let t = 0; t < 70; t++) { d.tick({ buttons: BTN.force }, 1); most = Math.max(most, Array.from(w.missiles.alive).filter((a) => a).length); }
    expect(w.seats.phase[0]).toBe(PHASE.channel);
    expect(most).toBeGreaterThanOrEqual(2);
    d.tick({}, 30);
    // a second of the stream lands about streamPower x 16 if every shard hits: well over half of it here
    expect(400 - w.bodies.hp[dummy]).toBeGreaterThan(16 * SHAPES.streamPower * 0.5);
    // nothing new leaves once you let go
    expect(Array.from(w.missiles.alive).filter((a) => a).length).toBe(0);
  });

  it('water then fire make one Steam rune (rules D); Cold cancels it; its spells are the scald spells', () => {
    const { w, d } = range();
    const water0 = w.seats.runes[EL.water - 1], fire0 = w.seats.runes[EL.fire - 1];
    d.queue('water', 'fire');
    expect(w.seats.queueLen[0]).toBe(1);
    expect(w.seats.queue[0]).toBe(EL.steam);
    expect(water0 - w.seats.runes[EL.water - 1]).toBeGreaterThan(0.9); // it costs a Water and a Fire
    expect(fire0 - w.seats.runes[EL.fire - 1]).toBeGreaterThan(0.9);
    d.queue('cold');
    expect(w.seats.queueLen[0]).toBe(0); // Cold cancels Steam as it cancels Fire
    for (const cast of ['force', 'area', 'place', 'conjure'] as const) {
      const st = compile(['steam'], cast), wf = compile(['water', 'fire'], cast);
      expect([st.shape, st.scald, st.look, st.form, Array.from(st.counts)]).toEqual([wf.shape, wf.scald, wf.look, wf.form, Array.from(wf.counts)]);
    }
    expect(compile(['steam'], 'force').title).toBe('Scalding spray');
    expect(compile(['sigil', 'steam'], 'conjure').sub).toBe(EL.water); // the Steam trident is the Tide trident for now
  });

  it('a Steam ghost owes its Water and its Fire, and holds them in the queue once paid', () => {
    const { w, d } = range();
    w.seats.runes[EL.fire - 1] = 0.2;
    d.queue('water', 'fire');
    expect(w.seats.queue[0]).toBe(EL.steam);
    expect(w.seats.owe[0]).toBe(2); // the Water was paid (bit 1), the Fire is owed (bit 2)
    d.tick({}, Math.ceil(60 / RUNES.regen) + 10);
    expect(w.seats.owe[0]).toBe(0);
  });

  it('a full queue of five Ice fits: Water and Cold each hold enough for it', () => {
    const { w, d } = range();
    for (let k = 0; k < 5; k++) d.queue('water', 'cold');
    expect(w.seats.queueLen[0]).toBe(5);
    expect(compile(['ice', 'ice', 'ice', 'ice', 'ice'], 'force').formN).toBe(5);
  });

  it('the Shard stream fires a pair of lanes per Ice up to 10, the new tiers filling in 1 4 2 5 3', () => {
    expect([1, 2, 3, 4, 5].map((n) => streamLane(n, 0, 6).lanes)).toEqual([2, 4, 6, 8, 10]);
    const at = (tier: number) => Math.abs(streamLane(5, (tier - 1) * 2, 6).turn);
    const order = [1, 2, 3, 4, 5].sort((a, b) => at(a) - at(b));
    expect(order).toEqual([1, 4, 2, 5, 3]);
    expect(at(3)).toBeCloseTo(SHAPES.streamArcSpread); // tiers 1 to 3 keep their places
    expect(streamLane(3, 4, 6).turn).toBeCloseTo(streamLane(5, 4, 6).turn);
  });

  it('the Shard stream leaves off the beat (streamJitter) but keeps its rate: every shot once, the gaps uneven', () => {
    const { w, d } = range(7);
    d.queue('water', 'cold');
    const prev = new Uint8Array(w.missiles.alive.length), gaps = new Set<number>();
    let shots = 0, last = -1;
    for (let t = 0; t < 120; t++) {
      d.tick({ buttons: BTN.force }, 1);
      let born = 0;
      for (let j = 0; j < prev.length; j++) { if (w.missiles.alive[j] && !prev[j]) born++; prev[j] = w.missiles.alive[j]; }
      if (born) { if (last >= 0) gaps.add(t - last); last = t; shots += born; }
    }
    const want = (120 * SHAPES.streamRate) / 60;
    expect(Math.abs(shots - want)).toBeLessThanOrEqual(2);
    expect(gaps.size).toBeGreaterThan(3);
  });

  it('the Shard stream shuffles each round of its lanes (streamShuffle): every lane once a round, the order changing', () => {
    const orders = new Set<string>();
    for (let round = 0; round < 8; round++) {
      const lanes = Array.from({ length: 6 }, (_, k) => streamLaneOf(3, round * 6 + k));
      expect([...lanes].sort()).toEqual([0, 1, 2, 3, 4, 5]);
      orders.add(lanes.join());
    }
    expect(orders.size).toBeGreaterThan(5);
  });

  it('the arc of the Shard stream (on trial): shards leave to the side and curve onto the cursor, landing on what stands there', () => {
    const was = SHAPES.streamArc;
    (SHAPES as { streamArc: number }).streamArc = 1;
    try {
      const { w, d, dummy } = range(7);
      d.queue('water', 'cold');
      let wide = 0;
      for (let t = 0; t < 60; t++) {
        d.tick({ buttons: BTN.force }, 1);
        for (let j = 0; j < w.missiles.alive.length; j++) if (w.missiles.alive[j]) wide = Math.max(wide, Math.abs(w.missiles.y[j]));
      }
      d.tick({}, 40);
      expect(wide).toBeGreaterThan(0.5); // it bowed out to the side
      expect(400 - w.bodies.hp[dummy]).toBeGreaterThan(16 * SHAPES.streamPower * 0.5); // and still landed on the cursor
    } finally { (SHAPES as { streamArc: number }).streamArc = was; }
  });

  it('the Shard stream pays channel upkeep: past its free time each Ice costs from both Water and Cold', () => {
    const { w, d } = range(6);
    d.queue('water', 'cold', 'water', 'cold', 'water', 'cold');
    d.tick({ buttons: BTN.force }, T(RHYTHM.naturalChannel));
    const water = rune(w, 'water'), cold = rune(w, 'cold');
    d.tick({ buttons: BTN.force }, 60);
    expect(rune(w, 'water')).toBeLessThan(water);
    expect(rune(w, 'cold')).toBeLessThan(cold);
  });

  it('the arcane beam hits the first body only, ally or not (friendly fire)', () => { friendlyFire();
    const { w, d, dummy } = range(6, 2);
    w.bodies.x[1] = 3; w.bodies.y[1] = 0; // the ally stands in the way
    d.queue('arcane').cast(BTN.force, 60);
    expect(w.bodies.hp[1]).toBeLessThan(100);
    expect(w.bodies.hp[dummy]).toBe(400);
  });

  it('even a fully charged rock stops on the first body (piercing is Ice\'s)', () => {
    const { w, d, dummy } = range(3);
    const b = w.bodies;
    b.kind[5] = KIND.dummy; b.team[5] = 2; b.x[5] = 6; b.y[5] = 0; b.r[5] = 0.5; b.hp[5] = b.maxHp[5] = 400;
    d.queue('earth').cast(BTN.force, 75, 60);
    expect(b.hp[dummy]).toBeLessThan(400);
    expect(b.hp[5]).toBe(400);
  });

  it('the look rule: arcane + fire is a fire beam that burns', () => {
    const spec = compile(['arcane', 'fire'], 'force');
    expect(spec.title).toBe('Fire beam');
    expect(spec.look).toBe(EL.fire);
    const { w, d, dummy } = range();
    d.queue('arcane', 'fire').cast(BTN.force, 40);
    expect(w.bodies.burn[dummy]).toBeGreaterThan(0);
  });

  it('channels cost upkeep past their natural duration', () => {
    const { w, d } = range();
    d.queue('arcane');
    const start = rune(w, 'arcane');
    d.tick({ buttons: BTN.force }, 60 * 8);
    expect(w.seats.phase[0]).toBe(PHASE.channel);
    // 8 s of regen, minus 3 s of upkeep past the 5 s natural duration.
    expect(rune(w, 'arcane')).toBeLessThan(start + 8 * RUNES.regen - 0.5);
  });

  it('Blink is instant and moves you along your aim', () => {
    const { w, d } = range();
    d.aimAt(10, 0).queue('shield').tick({ buttons: BTN.force });
    expect(w.bodies.x[0]).toBeGreaterThan(3.5);
  });
});

describe('Life (support)', () => {
  it('the Life beam heals an ally and harms no one', () => {
    const { w, d, dummy } = range(6, 2);
    w.bodies.x[1] = 3; w.bodies.y[1] = 0; w.bodies.hp[1] = 40;
    d.queue('life').cast(BTN.force, 60);
    expect(w.bodies.hp[1]).toBeGreaterThan(40);
    expect(w.bodies.hp[dummy]).toBe(400);
  });

  it('the Life beam passes through a crowd of enemies to the friend behind, and mends none of them', () => {
    const { w, d, dummy } = range(2, 2), b = w.bodies;
    const crowd = [dummy, ...[3, 4].map((x) => { const g = spawnEnemy(w, ARCH.swarmer, x, 0); b.speedMult[g] = 0; b.stun[g] = 600; return g; })];
    b.x[1] = 5.5; b.y[1] = 0; b.hp[1] = 10;
    for (const g of crowd) b.hp[g] = 20;
    d.aimAt(5.5, 0).queue('life').cast(BTN.force, 30);
    expect(b.hp[1]).toBeGreaterThan(12);
    expect(crowd.map((g) => b.hp[g])).toEqual([20, 20, 20]);
  });

  it('a wall or an enemy barrier still stops the Life beam', () => {
    for (const els of [['earth'], ['shield']] as Element[][]) {
      const healed = [false, true].map((walled) => {
        const { w, d } = range(20, 2), b = w.bodies;
        b.x[1] = 6; b.y[1] = 0;
        if (walled) {
          d.aimAt(3, 0).queue('shield', ...els.filter((e) => e !== 'shield')).cast(BTN.area, 1);
          for (let k = 0; k < w.walls.type.length; k++) if (w.walls.type[k]) w.walls.owner[k] = 4; // the dummy's
        }
        b.hp[1] = 40;
        d.aimAt(6, 0).queue('life').cast(BTN.force, 30);
        return b.hp[1] > 40;
      });
      expect(healed, els.join('+')).toEqual([true, false]);
    }
  });

  it('the Life beam still stops at the first friend', () => {
    const { w, d } = range(20, 3), b = w.bodies;
    b.x[1] = 3; b.y[1] = 0; b.x[2] = 5; b.y[2] = 0; b.hp[1] = b.hp[2] = 40;
    d.aimAt(5, 0).queue('life').cast(BTN.force, 30);
    expect(b.hp[1]).toBeGreaterThan(40);
    expect(b.hp[2]).toBe(40);
  });

  it('the Healing ring heals everyone around, enemies too', () => {
    const { w, d, dummy } = range(2);
    w.bodies.hp[dummy] = 100; w.bodies.hp[0] = 50;
    d.queue('life').ring(2);
    expect(w.bodies.hp[dummy]).toBeGreaterThan(100);
    expect(w.bodies.hp[0]).toBeGreaterThan(50);
  });

  it('Life + an element on yourself heals and imbues you; the element hurts only without Life', () => {
    const { w, d } = range(6);
    w.bodies.hp[0] = 40;
    d.queue('life', 'fire').cast(BTN.self, 1, 20);
    expect(w.bodies.hp[0]).toBeGreaterThan(40);
    expect(w.bodies.burn[0]).toBe(0);
    expect(taken(w, 0, RES.fire)).toBeLessThan(0.8);
  });

  it('a heal spray builds the imbue up tick by tick: Life + Fire on an ally', () => {
    // its per-tick share is small (a second of channel is one hit's worth): it must add up, not be cleared each tick
    const { w, d } = range(6, 2);
    w.bodies.x[1] = 2.5; w.bodies.y[1] = 0; w.bodies.hp[1] = 40;
    d.aimAt(2.5, 0).queue('life', 'fire').cast(BTN.force, 60, 2);
    expect(w.bodies.hp[1]).toBeGreaterThan(40);
    expect(w.bodies.blessT[1]).toBeGreaterThan(0);
    expect(taken(w, 1, RES.fire)).toBeLessThan(0.8);
  });

  it('every other element in a heal builds up its resistance, which fades: Life + Lightning + Cold', () => {
    const { w, d, dummy } = range(2);
    w.bodies.hp[dummy] = 100;
    d.queue('life', 'lightning', 'cold').ring(2);
    expect(w.bodies.hp[dummy]).toBeGreaterThan(100);
    expect(w.bodies.blessT[dummy]).toBeGreaterThan(0);
    expect(taken(w, dummy, RES.cold)).toBeLessThan(1); // the Cold, not leading the shape, still counts
    expect(taken(w, dummy, RES.lightning)).toBeLessThan(1);
    expect(taken(w, dummy, RES.fire)).toBe(1); // strengths only: no Rime weakness to fire
    const soon = taken(w, dummy, RES.cold);
    d.tick({}, 180);
    expect(taken(w, dummy, RES.cold)).toBeGreaterThan(soon); // it fades
    d.tick({}, 3000);
    expect(taken(w, dummy, RES.cold)).toBe(1); // and lapses (half-life ~7 s)
  });

  it('a Life spray: more Fire widens the raindrop, more Life heals harder', () => {
    const healAt = (q: Element[], x: number, y: number) => {
      const { w, d } = range(8, 2);
      w.bodies.x[1] = x; w.bodies.y[1] = y; w.bodies.hp[1] = 20;
      d.queue(...q).cast(BTN.force, 45, 5);
      return w.bodies.hp[1] - 20;
    };
    // an ally beside the far end of the raindrop: outside a one-Fire spray's bulb, inside a three-Fire one's
    expect(healAt(['life', 'fire'], 5.5, 1.6)).toBe(0);
    expect(healAt(['life', 'fire', 'fire', 'fire'], 5.5, 1.6)).toBeGreaterThan(0);
    expect(healAt(['life', 'life', 'fire'], 2.5, 0)).toBeGreaterThan(healAt(['life', 'fire'], 2.5, 0));
  });

  it('heal + element: more Ice lends more healing shards; Cold lends a cooling spray', () => {
    expect(compile(['life', 'ice', 'ice'], 'force').sizeN).toBe(2);
    expect(compile(['life', 'ice'], 'force').shape).toBe('stream');
    expect(compile(['life', 'cold'], 'force').shape).toBe('spray');
    const shards = (q: Element[]) => { const { w, d } = range(8, 2); d.queue(...q).tick({ buttons: BTN.force }, 24); return Array.from(w.missiles.alive).filter((a) => a).length; };
    expect(shards(['life', 'water', 'cold', 'water', 'cold'])).toBeGreaterThan(shards(['life', 'water', 'cold']));
  });

  it('a Rescue spray shoves back the enemies it touches, and only heals allies', () => {
    const { w, d, dummy } = range(2.5, 2);
    w.bodies.kind[dummy] = KIND.enemy; w.bodies.arch[dummy] = 0; w.bodies.hp[dummy] = 100;
    w.bodies.x[1] = 2.5; w.bodies.y[1] = 0.6; w.bodies.hp[1] = 40;
    const ex = w.bodies.x[dummy], ax = w.bodies.x[1];
    d.queue('life', 'water').cast(BTN.force, 60, 2);
    expect(w.bodies.x[dummy]).toBeGreaterThan(ex + 0.5);
    expect(Math.abs(w.bodies.x[1] - ax)).toBeLessThan(0.3);
    expect(w.bodies.hp[1]).toBeGreaterThan(40);
  });

  it('heal + element: more Earth gives the lobbed heal-stone a bigger splash', () => {
    const healAt = (q: Element[]) => {
      const { w, d } = range(8, 2);
      w.bodies.x[1] = 4.0; w.bodies.y[1] = 2.75; w.bodies.hp[1] = 20; // off to the side of where the stone lands
      d.aimAt(4, 0).queue(...q).cast(BTN.force, 1, 90);
      return w.bodies.hp[1] - 20;
    };
    expect(healAt(['life', 'earth'])).toBe(0);
    expect(healAt(['life', 'earth', 'earth', 'earth'])).toBeGreaterThan(0);
  });

  it('life + lightning is Chain heal, which seeks hurt allies', () => {
    const spec = compile(['life', 'lightning'], 'force');
    expect(spec.title).toBe('Chain heal');
    expect(spec.shape).toBe('arc');
  });
});

describe('Area and Place', () => {
  it('an Area cast leaves no floor, so it neither soaks nor burns its caster', () => {
    for (const el of ['water', 'fire', 'cold'] as const) {
      const { w, d } = range(4);
      d.queue(el, el).ring(1, 60);
      expect(Array.from(w.surf.kind).every((k) => k === 0)).toBe(true);
      expect(w.bodies.wet[0]).toBe(0);
      expect(w.bodies.burn[0]).toBe(0);
    }
  });

  it('Fire and Cold rings hit up front, more runes pay, Cold stays under Fire, and the burst follows the ring', () => {
    const first = (q: Element[], btn: number) => {
      const { w, d, dummy } = range(1.6);
      const hp = w.bodies.hp[dummy];
      if (btn === BTN.area) d.queue(...q).ring(1, 20); else d.aimAt(4, 0).queue(...q).cast(btn, 1, 20); // before much of the burn has ticked (Area: the ring, aimed at yourself)
      return hp - w.bodies.hp[dummy];
    };
    expect(first(['fire'], BTN.area)).toBeGreaterThan(DAMAGE.fire * SHAPES.ringPower * 0.9);
    expect(first(['fire', 'fire', 'fire'], BTN.area)).toBeGreaterThan(first(['fire'], BTN.area) * 1.8);
    expect(first(['cold'], BTN.area)).toBeCloseTo(DAMAGE.cold * SHAPES.ringPower, 3);
    expect(first(['cold', 'cold', 'cold'], BTN.area)).toBeCloseTo(DAMAGE.cold * SHAPES.ringPower * (1 + 2 * COMBAT.formScaling), 3);
    expect(first(['cold', 'cold', 'cold'], BTN.area)).toBeLessThan(first(['fire', 'fire', 'fire'], BTN.area));
    expect(first(['arcane'], BTN.weapon)).toBeCloseTo(first(['arcane'], BTN.area) * SHAPES.arcaneBurst, 3);
  });

  it('a flood leaves water on the floor, and a lightning strike on it surges', () => {
    const { w, d, dummy } = range(4);
    d.queue('water').place(4, 0);
    expect(w.surf.kind[cellAt(w, 4, 0)]).toBe(SURF.water);
    const before = w.bodies.hp[dummy];
    d.queue('lightning').place(4, 0);
    expect(w.bodies.hp[dummy]).toBeLessThan(before);
  });

  it('Water Place rains for about 5 s (+1 s a rune), soaking whoever stands under it', () => {
    const rainOf = (w: World) => { for (let k = 0; k < w.zones.type.length; k++) if (w.zones.type[k] === ZONE.rain) return k; return -1; };
    const one = range(8);
    one.d.queue('water').place(4, 0, 30); // released at tick 30, then 40 ticks of play-out
    const k = rainOf(one.w);
    expect(k).toBeGreaterThanOrEqual(0);
    expect(one.w.zones.life[k]).toBeGreaterThan(T(SHAPES.rainLife) - 70);
    expect(one.w.zones.life[k]).toBeLessThanOrEqual(T(SHAPES.rainLife));
    expect(one.w.zones.r[k]).toBeCloseTo(SHAPES.patchRadius);
    one.d.tick({}, T(SHAPES.rainLife));
    expect(rainOf(one.w)).toBe(-1); // and then it stops
    const two = range(8);
    two.d.queue('water', 'water').place(4, 0, 30);
    expect(two.w.zones.life[rainOf(two.w)]).toBeGreaterThan(T(SHAPES.rainLife + SHAPES.rainPerRune) - 70);
    // and wider: the user wanted both. Twice the ground, as every spell with a rune more.
    expect(two.w.zones.r[rainOf(two.w)]).toBeCloseTo(SHAPES.patchRadius * Math.SQRT2);
  });

  it('rain keeps dousing: a burning body walking in at 3 s is put out, then soaked', () => {
    const { w, d, dummy } = range(8);
    const b = w.bodies;
    d.queue('water').place(4, 0, 30); // the dummy at (8, 0) is outside the rain at (4, 0)
    expect(b.wet[dummy]).toBe(0);
    d.tick({}, T(3) - 70); // 3 s after the cast
    b.burn[dummy] = T(STATUS.burn); b.x[dummy] = 4; b.y[dummy] = 0.5;
    d.tick({}, 1);
    expect(b.burn[dummy]).toBe(0);
    d.tick({}, T(1));
    expect(b.wet[dummy]).toBeGreaterThan(0);
    expect(b.soak[dummy]).toBeGreaterThan(0.9); // still raining on it: soaked through
    expect(w.surf.kind[cellAt(w, 4, 0)]).toBe(SURF.water);
  });

  it('cold on water makes walkable ice; fire on ice melts it', () => {
    const { w, d } = range(8);
    d.queue('water').place(3, 3).queue('cold').place(3, 3);
    expect(w.surf.kind[cellAt(w, 3, 3)]).toBe(SURF.ice);
    d.queue('fire').place(3, 3);
    expect(w.surf.kind[cellAt(w, 3, 3)]).toBe(SURF.water);
  });

  it('Cold Place is a freezing fog that chills without laying ice; Ice Place is caltrops, which stab only who walks', () => { friendlyFire();
    const { w, d } = range(8, 2);
    const b = w.bodies;
    b.x[1] = 3; b.y[1] = 3;
    d.queue('cold').place(3, 3);
    d.tick({}, 60);
    expect(w.surf.kind[cellAt(w, 3, 3)]).toBe(SURF.none);
    expect(b.chill[1]).toBeGreaterThan(0);
    // Water + Cold is Ice, whose Place is caltrops: no ice on the floor, no harm where they land, a stab for walking
    const walk = (moving: boolean) => {
      const ice = range(8, 2), bb = ice.w.bodies;
      bb.x[1] = 3; bb.y[1] = 3;
      const hp = bb.hp[1];
      ice.d.queue('water').queue('cold').place(3, 3);
      expect(ice.w.surf.kind[cellAt(ice.w, 3, 3)]).toBe(SURF.none);
      for (let t = 0; t < 60; t++) { if (moving) bb.vx[1] = 3; bb.x[1] = 3; bb.y[1] = 3; ice.d.tick({}, 1); }
      return hp - bb.hp[1];
    };
    expect(walk(false)).toBe(0);
    expect(walk(true)).toBeGreaterThan(5);
  });

  it('an earthquake knocks down everyone around you', () => {
    const { w, d, dummy } = range(2);
    const { knockRate, knockdown } = STATUS;
    STATUS.knockRate = 1e12; STATUS.knockdown = 100; // the fall is a chance: make it certain and long enough to see
    try { d.queue('earth').ring(2, 15); } finally { STATUS.knockRate = knockRate; STATUS.knockdown = knockdown; }
    expect(w.bodies.down[dummy]).toBeGreaterThan(0);
    expect(w.bodies.hp[dummy]).toBeLessThan(400);
  });

  it('every non-structure cell of the grid compiles to a real shape', () => {
    const plain: Element[] = ['water', 'life', 'cold', 'lightning', 'arcane', 'fire', 'earth'];
    const todo: string[] = [];
    for (const a of plain) for (const b of [null, ...plain]) for (const cast of ['force', 'area', 'place', 'conjure'] as const) {
      const q = b ? [a, b] : [a];
      const spec = compile(q, cast);
      if (spec.shape === 'todo') todo.push(`${q.join('+')}/${cast}: ${spec.title}`);
    }
    expect(todo).toEqual([]);
  });
});

describe('counts layout', () => {
  it('N_EL matches the rules: the nine keyed elements, then Ice and Steam', () => { expect(N_EL).toBe(rules.ALL.length); expect(N_EL).toBe(11); expect(KEYED_EL).toBe(rules.BASE.length); });
});
