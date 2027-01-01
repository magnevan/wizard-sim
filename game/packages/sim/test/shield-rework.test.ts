import { describe, expect, it } from 'vitest';
import { ARCH, BTN, CASTING, COMBAT, DAMAGE, EL, EV, KIND, N_EL, STATUS, STRUCT, T, WALL, WARD, createWorld, spawnBody, step, NO_INPUT, type World } from '../src';
import { weaponBlow } from '../src/blows';
import { applyHit, tickStatuses } from '../src/hit';
import { batterWall, coatBite } from '../src/wallblow';
import { chargeCap, chargeOf, damageWall, magicOf } from '../src/walls';
import { friendlyFire } from './friendly-fire';

const els = (c: Record<string, number>): Uint8Array => {
  const a = new Uint8Array(N_EL);
  for (const [k, n] of Object.entries(c)) a[EL[k as keyof typeof EL] - 1] = n;
  return a;
};
const opts = (src = -1, extra: object = {}) => ({ scale: 1, heal: false, scald: false, freeze: false, source: src, dirX: 0, dirY: 0, push: 0, ...extra });
const world = (): World => createWorld(1, 2, { dummies: false });
const idle = (w: World, n: number) => { for (let t = 0; t < n; t++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };
const seg = (w: World, k: number, type: number, owner: number, c: Record<string, number>, hp = 100) => {
  const wl = w.walls;
  wl.type[k] = type; wl.owner[k] = owner; wl.x1[k] = 3; wl.x2[k] = 3; wl.y1[k] = -1; wl.y2[k] = 1; wl.hp[k] = wl.maxHp[k] = hp; wl.born[k] = w.clock[0]; wl.bit[k] = -100;
  wl.els.set(els(c), k * N_EL);
};

describe('wards: general and specific', () => {
  it('a general ward (Shield alone) softens every element by its share, and costs a point for a point', () => { friendlyFire();
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60;
    const c = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ fire: 1 }), 0, opts(0));
    const plain = DAMAGE.fire;
    expect(hp - w.bodies.hp[1]).toBeCloseTo(plain * (1 - STRUCT.wardSoftens), 4);
    expect(c - s.conc[0]).toBeCloseTo(CASTING.wardGeneral * plain * STRUCT.wardSoftens, 4);
  });

  it('an elemental ward stops its element as well as a plain one with one rune, and far cheaper, and leaves the others alone', () => { friendlyFire();
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60; s.wardEls[1 * N_EL + EL.fire - 1] = 1;
    const c = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ fire: 1 }), 0, opts(0));
    const took = hp - w.bodies.hp[1];
    expect(took).toBeCloseTo(DAMAGE.fire * (1 - STRUCT.wardSoftens), 4);
    expect(c - s.conc[0]).toBeCloseTo(CASTING.wardSpecific * took, 4);
    const hp2 = w.bodies.hp[1];
    applyHit(w, 1, els({ cold: 1 }), 0, opts(0));
    expect(hp2 - w.bodies.hp[1]).toBeCloseTo(DAMAGE.cold, 4);
  });

  it('every rune of an element a ward has makes both your health and Concentration last as much longer as the first', () => { friendlyFire();
    const lost = (n: number): number[] => {
      const w = world(), s = w.seats;
      s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60; s.wardEls[1 * N_EL + EL.fire - 1] = n;
      const c = s.conc[0], hp = w.bodies.hp[1];
      applyHit(w, 1, els({ fire: 1 }), 0, opts(0));
      return [hp - w.bodies.hp[1], c - s.conc[0]];
    };
    for (const n of [1, 2, 3, 4]) for (const x of lost(n)) expect(x).toBeCloseTo(DAMAGE.fire / (4 * n), 4);
  });

  it('a ward meets the burn, steam and the extra a soaked body takes from Lightning like any hit, splitting them evenly', () => { friendlyFire();
    const lost = (ward: Record<string, number>, hit: Record<string, number>, o: { soaked?: boolean; scald?: boolean; burn?: boolean } = {}): number[] => {
      const w = world(), s = w.seats, b = w.bodies;
      b.hp[1] = b.maxHp[1] = 1000;
      s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60; s.wardEls.set(els(ward), N_EL);
      if (o.soaked) { b.wet[1] = 60; b.soak[1] = 1; }
      const c = s.conc[0], hp = b.hp[1];
      applyHit(w, 1, els(hit), 0, opts(0, { scald: !!o.scald }));
      if (!o.burn) return [hp - b.hp[1], c - s.conc[0]];
      const at = b.hp[1], conc = s.conc[0];
      let n = 0;
      while (b.burn[1] > 0 && n++ < 600) tickStatuses(w);
      return [at - b.hp[1], conc - s.conc[0]];
    };
    for (const n of [1, 2]) {
      for (const x of lost({ fire: n }, { fire: 2 }, { burn: true })) expect(x).toBeCloseTo(DAMAGE.fire * (1 + COMBAT.formScaling) * STATUS.burnShareFire / (4 * n), 2);
      const [dry] = lost({ lightning: n }, { lightning: 1 }), wet = lost({ lightning: n }, { lightning: 1 }, { soaked: true });
      expect(wet[0]).toBeGreaterThan(dry * 1.5);
      expect(wet[0]).toBeLessThan(dry * 2.01);
      expect(wet[1]).toBeCloseTo(wet[0], 4);
    }
    const steam = lost({ fire: 1, water: 1 }, { fire: 1, water: 1 }, { scald: true });
    expect(steam[1]).toBeCloseTo(steam[0], 4);
    // only the warded part of a mix is paid for
    expect(lost({ fire: 2 }, { fire: 1, earth: 1 })[1]).toBeCloseTo(DAMAGE.fire / 8, 4);
  });

  it('a general ward softens a physical blow by its share and pays for it; a specific ward lets it through', () => {
    const blow = (els_: Record<string, number>): { took: number; paid: number } => {
      const w = world(), s = w.seats;
      s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60;
      for (const [k, n] of Object.entries(els_)) s.wardEls[1 * N_EL + EL[k as keyof typeof EL] - 1] = n;
      const c = s.conc[0], hp = w.bodies.hp[1];
      const gob = spawnBody(w, KIND.enemy, 3, 0, ARCH.swarmer);
      w.bodies.team[gob] = 9;
      weaponBlow(w, gob, 0, { half: 0.5, reach: 5, dmg: 10, knock: 0, scale: 1, look: 0, p: null, move: 'strike', ox: 0, oy: 0 });
      return { took: hp - w.bodies.hp[1], paid: c - s.conc[0] };
    };
    const general = blow({}), specific = blow({ fire: 1 });
    expect(general.took).toBeGreaterThan(0);
    expect(specific.took).toBeCloseTo(general.took / (1 - STRUCT.wardSoftens), 4);
    expect(general.paid).toBeCloseTo(CASTING.wardGeneral * specific.took * STRUCT.wardSoftens, 4);
    expect(specific.paid).toBe(0);
  });

  it('a blow that is physical by its source (an arrow) meets the general ward the same way', () => {
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60;
    const gob = spawnBody(w, KIND.enemy, 3, 0, ARCH.swarmer);
    const c = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ earth: 1 }), 0, opts(gob));
    const took = hp - w.bodies.hp[1];
    expect(c - s.conc[0]).toBeCloseTo(CASTING.wardGeneral * took * STRUCT.wardSoftens / (1 - STRUCT.wardSoftens), 4);
    s.wardEls[1 * N_EL + EL.fire - 1] = 1;
    const hp2 = w.bodies.hp[1];
    applyHit(w, 1, els({ earth: 1 }), 0, opts(gob));
    expect(hp2 - w.bodies.hp[1]).toBeCloseTo(took / (1 - STRUCT.wardSoftens), 4);
  });
});

describe('coats are ammunition', () => {
  it('each bite spends some of the coat and bites the enemy; spent, the segment is a plain barrier', () => {
    const w = world();
    w.bodies.team[1] = 9;
    const per = STRUCT.coat;
    seg(w, 0, WALL.curtain, 0, { shield: 1, fire: 2 }, per);
    const hp = w.bodies.hp[1];
    let bites = 0;
    while (w.walls.type[0] === WALL.curtain && bites < 100) { expect(coatBite(w, 0, 1)).toBe(true); bites++; }
    expect(bites).toBe(Math.ceil(per / STRUCT.coatBite));
    expect(w.bodies.hp[1]).toBeLessThan(hp);
    expect(w.walls.type[0]).toBe(WALL.barrier);
    expect(w.walls.els[EL.fire - 1]).toBe(0);
    expect(w.events.some((e) => e.ev === EV.coatSpent)).toBe(true);
    expect(coatBite(w, 0, 1)).toBe(false);
  });

  it('an Arcane coat does not bite and spends nothing', () => {
    const w = world();
    w.bodies.team[1] = 9;
    seg(w, 0, WALL.curtain, 0, { shield: 1, arcane: 2 }, 60);
    expect(coatBite(w, 0, 1)).toBe(false);
    expect(w.walls.hp[0]).toBe(60);
  });

  it('battering a coated field bites the attacker, at most every half second', () => {
    const w = world();
    w.bodies.team[1] = 9;
    seg(w, 0, WALL.curtain, 0, { shield: 1, fire: 1 }, 30);
    const hp = w.bodies.hp[1];
    batterWall(w, 0, 5, 0, 3, 0, 0, 1, 0);
    const first = hp - w.bodies.hp[1];
    expect(first).toBeGreaterThan(0);
    batterWall(w, 0, 5, 0, 3, 0, 0, 1, 0);
    expect(hp - w.bodies.hp[1]).toBe(first); // too soon for a second bite
    expect(w.walls.hp[0]).toBe(30 - STRUCT.coatBite);
  });
});

describe('the charged rock wall', () => {
  it('stores magic (not rocks) up to its cap and bursts it, allies too, when broken', () => { friendlyFire();
    const w = world();
    seg(w, 0, WALL.rock, 0, { shield: 1, earth: 1, arcane: 1 }, 1000);
    expect(magicOf(els({ earth: 1, fire: 1 }), 0, 1)).toBe(0);
    damageWall(w, 0, 5, 0, NaN, NaN, 0, 0); // a blow stores nothing
    expect(chargeOf(w, 0)).toBe(0);
    const fire = magicOf(els({ fire: 1 }), 0, 1);
    damageWall(w, 0, 5, 0, NaN, NaN, 0, fire);
    expect(w.walls.charge[0]).toBeCloseTo(fire, 6);
    damageWall(w, 0, 5, 0, NaN, NaN, 0, 1000);
    expect(w.walls.charge[0]).toBe(STRUCT.chargePerArcane);
    expect(chargeOf(w, 0)).toBe(1);
    w.bodies.x[1] = 3.5; w.bodies.y[1] = 0; w.bodies.x[0] = 4; w.bodies.y[0] = 0.5; // an enemy-side ally beside it, and the caster
    const hp1 = w.bodies.hp[1], hp0 = w.bodies.hp[0];
    damageWall(w, 0, 5000, 0);
    expect(w.walls.type[0]).toBe(WALL.none);
    let burst = false;
    for (let t = 0; t < 2; t++) { step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); burst = burst || w.events.some((e) => e.ev === EV.chargeBurst); }
    expect(w.walls.charge[0]).toBe(0);
    expect(burst).toBe(true);
    expect(hp1 - w.bodies.hp[1]).toBeGreaterThan(5);
    expect(hp0 - w.bodies.hp[0]).toBeGreaterThan(5); // allies too
  });

  it('an uncharged wall bursts nothing, and an expired charged wall does not burst', () => {
    const w = world();
    seg(w, 0, WALL.rock, 0, { shield: 1, earth: 1 }, 10);
    damageWall(w, 0, 5, 0, NaN, NaN, 0, 99);
    expect(w.walls.charge[0]).toBe(0);
  });
});

describe('the living hedge', () => {
  it('regrows its own hp, Fire burns it fast, and it does not heal those beside it', () => {
    const w = world();
    seg(w, 0, WALL.rock, 0, { shield: 1, earth: 1, life: 1 }, 120);
    w.walls.hp[0] = 60; w.walls.born[0] = w.clock[0];
    idle(w, 60);
    expect(w.walls.hp[0]).toBeCloseTo(60 + STRUCT.hedgeRegen, 1);
    w.walls.hp[0] = 100;
    damageWall(w, 0, 10, 1);
    expect(w.walls.hp[0]).toBeCloseTo(100 - 10 * STRUCT.hedgeBurn + STRUCT.hedgeRegen / 60 * 0, 1);
    seg(w, 1, WALL.rock, 0, { shield: 1, earth: 1 }, 120);
    w.walls.hp[1] = 60;
    idle(w, 60);
    expect(w.walls.hp[1]).toBe(60);
    expect(T(1)).toBe(60);
  });
});

describe('one cast makes one arc of wall', () => {
  /** The pieces of a wall cast with `els` at `aim` u in front of the wizard: 0 is the ring, 3 the quick arc. */
  const raised = (aim: number, runes: (keyof typeof EL)[]): { w: World; ks: number[]; go: (o?: object) => void } => {
    const w = createWorld(1, 1, { dummies: false });
    const go = (o: object = {}) => step(w, [{ ...NO_INPUT, aimX: aim * 32, ...o }, NO_INPUT, NO_INPUT, NO_INPUT]);
    go();
    for (const e of runes) { go({ press0: EL[e] }); go(); }
    for (let t = 0; t < 20; t++) go({ buttons: BTN.area });
    for (let t = 0; t < 20; t++) go();
    return { w, ks: [...w.walls.type.keys()].filter((k) => w.walls.type[k] && w.walls.owner[k] === 0), go };
  };
  const total = ({ w, ks }: ReturnType<typeof raised>) => ks.reduce((n, k) => n + w.walls.maxHp[k], 0);

  it.each([['rock', ['shield', 'earth']], ['ice', ['shield', 'water', 'cold']], ['a coat', ['shield', 'fire']]] as [string, (keyof typeof EL)[]][])('%s: a ring has the strength of an arc, spread over its pieces', (_, runes) => {
    const arc = raised(3, runes), ring = raised(0, runes);
    expect([arc.ks.length, ring.ks.length]).toEqual([STRUCT.arcSegs, STRUCT.ringSegs]);
    expect(total(arc)).toBeGreaterThan(0);
    expect(total(ring)).toBeCloseTo(total(arc), 6);
  });

  it('more runes in a coat add no bites', () => {
    expect(total(raised(3, ['shield', 'fire', 'fire', 'fire']))).toBeCloseTo(total(raised(3, ['shield', 'fire'])), 6);
  });

  it('an ice wall loses strength with each stab, until it breaks', () => {
    const r = raised(3, ['shield', 'water', 'cold']), { w, ks, go } = r, wl = w.walls, k = ks[2];
    const foe = spawnBody(w, -1, KIND.enemy, 2, (wl.x1[k] + wl.x2[k]) / 2 + 0.6, (wl.y1[k] + wl.y2[k]) / 2, 1e6, 0.3);
    const x = w.bodies.x[foe], y = w.bodies.y[foe], hp = () => ks.reduce((n, j) => n + (wl.type[j] ? wl.hp[j] : 0), 0), before = hp();
    for (let t = 0; t < 31; t++) { w.bodies.x[foe] = x; w.bodies.y[foe] = y; go(); }
    expect(w.bodies.hp[foe]).toBeLessThan(1e6);
    expect(before - hp()).toBeCloseTo(STRUCT.iceStab, 6);
  });

  it('a piece that breaks on its own stab does not let the next one stab the same body again', () => {
    const { w, ks, go } = raised(3, ['shield', 'water', 'cold']), wl = w.walls, [a, b] = [ks[1], ks[2]];
    const foe = spawnBody(w, -1, KIND.enemy, 2, wl.x2[a] + 0.5, wl.y2[a], 1e6, 0.3), x = w.bodies.x[foe], y = w.bodies.y[foe];
    wl.hp[a] = STRUCT.iceStab;
    const full = wl.hp[b];
    for (let t = 0; t < 31 && wl.type[a]; t++) { w.bodies.x[foe] = x; w.bodies.y[foe] = y; go(); }
    expect(wl.type[a]).toBe(WALL.none);
    expect(wl.hp[b]).toBe(full);
  });

  it('a charged ring stores what an arc does', () => {
    const cap = (aim: number) => { const { w, ks } = raised(aim, ['shield', 'earth', 'arcane']); return ks.reduce((n, k) => n + chargeCap(w, k), 0); };
    expect(cap(3)).toBeCloseTo(STRUCT.arcSegs * STRUCT.chargePerArcane, 6);
    expect(cap(0)).toBeCloseTo(cap(3), 6);
  });
});
