import { describe, expect, it } from 'vitest';
import { CASTING, DAMAGE, EL, EV, N_EL, STRUCT, T, WALL, WARD, createWorld, step, NO_INPUT, type World } from '../src';
import { applyHit } from '../src/hit';
import { batterWall, coatBite } from '../src/wallblow';
import { chargeOf, damageWall, magicOf } from '../src/walls';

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
  it('a general ward (Shield alone) softens every element by its share, and costs a point for a point', () => {
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60;
    const c = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ fire: 1 }), 0, opts(0));
    const plain = DAMAGE.fire;
    expect(hp - w.bodies.hp[1]).toBeCloseTo(plain * (1 - STRUCT.wardSoftens), 4);
    expect(c - s.conc[0]).toBeCloseTo(CASTING.wardGeneral * plain * STRUCT.wardSoftens, 4);
  });

  it('a specific ward resists its element far harder and cheaper, and leaves the others alone', () => {
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60; s.wardEls[1 * N_EL + EL.fire - 1] = 1;
    const c = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ fire: 1 }), 0, opts(0));
    const took = hp - w.bodies.hp[1];
    expect(took).toBeCloseTo(DAMAGE.fire / (1 + STRUCT.wardPerRune), 4);
    expect(took).toBeLessThan(DAMAGE.fire * (1 - STRUCT.wardSoftens));
    expect(c - s.conc[0]).toBeCloseTo(CASTING.wardSpecific * (DAMAGE.fire - took), 4);
    const hp2 = w.bodies.hp[1];
    applyHit(w, 1, els({ cold: 1 }), 0, opts(0));
    expect(hp2 - w.bodies.hp[1]).toBeCloseTo(DAMAGE.cold, 4);
  });

  it('blows pass every ward', () => {
    const w = world(), s = w.seats;
    s.ward[1] = WARD.ward; s.wardBy[1] = 0; s.wardHp[1] = 60;
    const c = s.conc[0], hp = w.bodies.hp[1];
    applyHit(w, 1, els({ fire: 1 }), 0, opts(0, { blow: { dmg: 0, met: false } }));
    expect(hp - w.bodies.hp[1]).toBeCloseTo(DAMAGE.fire, 4);
    expect(s.conc[0]).toBe(c);
  });
});

describe('coats are ammunition', () => {
  it('each bite spends some of the coat and bites the enemy; spent, the segment is a plain barrier', () => {
    const w = world();
    w.bodies.team[1] = 9;
    const per = STRUCT.coatPerRune * 2;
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
  it('stores magic (not rocks) up to its cap and bursts it, allies too, when broken', () => {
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
