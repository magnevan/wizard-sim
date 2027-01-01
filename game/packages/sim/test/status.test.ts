import { describe, expect, it } from 'vitest';
import { applyHit, chillSlowOf, freezeBody, tryFreeze, type HitOpts } from '../src/hit';
import { fireSpell } from '../src/effects';
import { EL, N_EL } from '../src/elements';
import { AI, ARCH, ARCHETYPES, BTN, KIND, NO_INPUT, SHAPES, STATUS, STRUCT, T, TEAM, WARD, ZONE, compile, createWorld, elementId, quantize, spawnBody, spawnEnemy, step, type World } from '../src';

const idle = (w: World, n: number) => { for (let k = 0; k < n; k++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };
const press = (w: World, over: object) => step(w, [quantize({ ...NO_INPUT, aimX: 32, aimY: 0, ...over }), NO_INPUT, NO_INPUT, NO_INPUT]);

function windingGoblin(chill: number): { w: World; e: number } {
  const w = createWorld(1, 1, { dummies: false }), a = ARCHETYPES[ARCH.swarmer], b = w.bodies;
  b.x[0] = 0; b.y[0] = 0;
  const e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 0.9, 0, a.hp, a.radius);
  b.arch[e] = ARCH.swarmer; b.ai[e] = AI.windup; b.target[e] = 0; b.chill[e] = chill;
  return { w, e };
}

describe('statuses', () => {
  it('chill slows an attack, not only walking', () => {
    const plain = windingGoblin(0), cold = windingGoblin(1);
    idle(plain.w, 30); idle(cold.w, 30);
    expect(plain.w.bodies.aiT[plain.e]).toBe(30);
    expect(cold.w.bodies.aiT[cold.e]).toBeLessThan(20);
  });

  it('a regen aura heals its wearer and nobody around them', () => {
    const w = createWorld(1, 2, { dummies: false }), b = w.bodies;
    b.x[0] = 0; b.y[0] = 0; b.x[1] = 0; b.y[1] = 1.5; // off the aim: a Sigil Self aimed at an ally is theirs
    const a = ARCHETYPES[ARCH.swarmer], e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, -1, 0, a.hp, a.radius);
    b.arch[e] = ARCH.swarmer;
    for (const el of ['sigil', 'life'] as const) press(w, { press0: elementId(el) });
    press(w, { buttons: BTN.self });
    idle(w, 40);
    b.hp[0] = 50; b.hp[1] = 50; b.hp[e] = 5;
    idle(w, 60);
    expect(b.hp[0]).toBeGreaterThan(50);
    expect(b.hp[1]).toBe(50);
    expect(b.hp[e]).toBeLessThanOrEqual(5);
  });

  it('a regen aura announces its heals, so the numbers show', () => {
    const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
    for (const el of ['sigil', 'life'] as const) press(w, { press0: elementId(el) });
    press(w, { buttons: BTN.self });
    idle(w, 40);
    b.hp[0] = 50;
    let healed = 0;
    for (let k = 0; k < 90; k++) { idle(w, 1); for (const e of w.events) if (e.kind === 'heal' && e.who === 0) healed += e.amount ?? 0; }
    expect(healed).toBeGreaterThan(0);
    expect(b.hp[0]).toBeCloseTo(50 + healed, 5);
  });

  it('steam does not douse a fire imp, plain water does', () => {
    const hit = (scald: boolean) => {
      const w = createWorld(1, 1, { dummies: false }), a = ARCHETYPES[ARCH.imp];
      const e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 3, 0, a.hp, a.radius);
      w.bodies.arch[e] = ARCH.imp;
      const c = new Uint8Array(N_EL); c[EL.water - 1] = 1; if (scald) c[EL.fire - 1] = 1;
      applyHit(w, e, c, 0, { scale: 1, heal: false, scald, freeze: false, source: 0, dirX: 1, dirY: 0, push: 0 });
      return w.events.some((ev) => ev.text === 'Doused');
    };
    expect(hit(false)).toBe(true);
    expect(hit(true)).toBe(false);
  });
});

describe('chill, thaw and freeze', () => {
  const HIT: HitOpts = { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 };
  const of = (el: 'cold' | 'fire' | 'water', n = 1) => { const c = new Uint8Array(N_EL); c[EL[el] - 1] = n; return c; };
  /** A body of `hp` on its feet, 3 u off. */
  const body = (hp: number) => {
    const w = createWorld(1, 1, { dummies: false }), e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 3, 0, hp, 0.4);
    w.bodies.arch[e] = ARCH.swarmer;
    return { w, e, b: w.bodies };
  };
  const slow = (hp: number, n: number) => { const { w, e, b } = body(hp); applyHit(w, e, of('cold', n), 0, HIT); return chillSlowOf(b.chill[e]); };

  it('one Cold rune about halves a body of 100, big bodies slow less, and four runes reach the most', () => {
    expect(slow(100, 1)).toBeGreaterThan(0.5);
    expect(slow(100, 1)).toBeLessThan(0.54);
    expect(slow(345, 1)).toBeCloseTo(0.41, 1);
    expect(slow(100, 2)).toBeGreaterThan(slow(100, 1));
    expect(slow(100, 4)).toBeCloseTo(0.8, 6);
    expect(chillSlowOf(0)).toBe(0);
  });

  it('a Fire rune takes off what a Cold rune put on, and only what is left of the flame burns', () => {
    const { w, e, b } = body(1000);
    applyHit(w, e, of('cold', 3), 0, HIT);
    const full = b.chill[e];
    applyHit(w, e, of('fire'), 0, HIT);
    expect(b.chill[e]).toBeCloseTo(full * 2 / 3, 6);
    expect(b.burn[e]).toBe(0);
    applyHit(w, e, of('fire', 4), 0, HIT); // two runes thaw the rest, two burn
    expect(b.chill[e]).toBe(0);
    const plain = body(1000);
    applyHit(plain.w, plain.e, of('fire', 4), 0, HIT);
    expect(b.burnPool[e]).toBeCloseTo(plain.b.burnPool[plain.e] / 2, 6);
  });

  it('with chillMax up, an enemy holds more chill than full: as slow and as long frozen as at full, and slow for longer', () => {
    const was = STATUS.chillMax, hit = (kind: number, n: number) => { const x = body(30); x.b.kind[x.e] = kind; applyHit(x.w, x.e, of('cold', n), 0, HIT); return x; };
    try {
      expect(hit(KIND.enemy, 4).b.chill[4]).toBe(1);
      STATUS.chillMax = 2;
      const { w, e, b } = hit(KIND.enemy, 8);
      expect(b.chill[e]).toBe(2);
      expect(chillSlowOf(2)).toBe(STATUS.chillSlow);
      for (const kind of [KIND.wizard, KIND.ally]) { const x = hit(kind, 8); expect(x.b.chill[x.e]).toBe(1); }
      // Fire takes off what a rune takes, and loses no more of its flame to it than to a full chill
      const burnt = (chill: number) => { const x = body(30); x.b.chill[x.e] = chill; applyHit(x.w, x.e, of('fire', 3), 0, HIT); return [x.b.chill[x.e], x.b.burnPool[x.e]]; };
      const [left, over] = burnt(2), [none, full] = burnt(1);
      expect(none).toBe(0); expect(left).toBeGreaterThan(0); expect(full).toBeGreaterThan(0); expect(over).toBe(full);
      // full till the rest has drained
      idle(w, T(9)); expect(chillSlowOf(b.chill[e])).toBe(STATUS.chillSlow);
      b.wet[e] = b.soak[e] = 1; b.chill[e] = 2; freezeBody(w, e);
      expect(b.frozen[e]).toBe(T(STATUS.freeze)); expect(b.chill[e]).toBe(1);
    } finally { STATUS.chillMax = was; }
  });

  it('a frozen body thaws with half its chill, which does not fade in the ice; Fire frees it at once', () => {
    const { w, e, b } = body(100);
    const freeze = () => { b.frozen[e] = 0; b.chill[e] = 1; b.wet[e] = 1; b.soak[e] = 1; b.burn[e] = 0; applyHit(w, e, of('cold'), 0, HIT); };
    freeze();
    expect(b.frozen[e]).toBe(T(STATUS.freeze));
    idle(w, T(STATUS.freeze));
    expect(b.frozen[e]).toBe(0);
    expect(b.chill[e]).toBeCloseTo(STATUS.freezeKeeps, 1);
    freeze();
    applyHit(w, e, of('fire'), 0, HIT);
    expect(b.frozen[e]).toBe(0);
    expect(b.chill[e]).toBeCloseTo(STATUS.freezeKeeps, 6);
    expect(b.burn[e]).toBe(0);
  });
});

describe('how long a freeze lasts', () => {
  const body = (kind: number, arch = ARCH.brute): { w: World; i: number } => {
    const w = createWorld(1, 1, { dummies: false }), i = kind === KIND.wizard ? 0 : spawnEnemy(w, arch, 3, 0, {});
    w.bodies.kind[i] = kind;
    return { w, i };
  };
  it('is shorter on wizards and allies than on an enemy', () => {
    const held = (kind: number, chill: number, soak: number): number => { const { w, i } = body(kind), b = w.bodies; b.chill[i] = chill; b.wet[i] = 1; b.soak[i] = soak; freezeBody(w, i); return b.frozen[i]; };
    expect(held(KIND.enemy, 1, 1)).toBe(T(STATUS.freeze));
    expect(held(KIND.enemy, STATUS.freezeMin, 1)).toBe(T(STATUS.freezeShort));
    for (const k of [KIND.wizard, KIND.ally]) {
      expect(held(k, 1, 1)).toBe(T(STATUS.freezeOwn));
      expect(held(k, STATUS.freezeMin, 1)).toBe(T(STATUS.freezeOwnShort));
    }
  });

  it('is over 4 s on a goblin from one rune of Water and one of Cold, and a second one right after is shorter', () => {
    const { w, i } = body(KIND.enemy, ARCH.swarmer), b = w.bodies, o: HitOpts = { scale: 0.7, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 };
    const twice = [0, 1].map(() => {
      b.hp[i] = b.maxHp[i]; b.chill[i] = 0;
      for (const el of ['water', 'cold'] as const) { const c = new Uint8Array(N_EL); c[EL[el] - 1] = 1; applyHit(w, i, c, 0, o); }
      const n = b.frozen[i];
      while (b.frozen[i]) { b.hp[i] = b.maxHp[i]; idle(w, 1); }
      return n;
    });
    expect(twice[0]).toBeGreaterThan(T(4));
    expect(twice[1]).toBeLessThan(twice[0] * 0.65);
  });

  it('never adds up to being frozen for good, however fast it is soaked and chilled, and wears off', () => {
    const { w, i } = body(KIND.enemy), b = w.bodies;
    let frozen = 0;
    const cold = (): void => { b.wet[i] = b.soak[i] = b.chill[i] = 1; tryFreeze(w, i); };
    for (let t = 0; t < T(60); t++) { cold(); idle(w, 1); b.hp[i] = b.maxHp[i]; if (b.frozen[i]) frozen++; }
    expect(frozen / T(60)).toBeLessThan(2 / 3);
    b.frozen[i] = 0; b.wet[i] = b.soak[i] = 0;
    idle(w, T(STATUS.freezeTires / STATUS.freezeRests));
    cold();
    expect(b.frozen[i]).toBe(T(STATUS.freeze));
  });
});

describe('a ward against effects', () => {
  /** Wizard 0 behind a ward of `els`, hit once by one rune of `el`. */
  const hitOnce = (els: (keyof typeof EL)[], el: keyof typeof EL) => {
    const w = createWorld(1, 1, { dummies: false }), s = w.seats, c = new Uint8Array(N_EL);
    if (els.length) { s.ward[0] = WARD.ward; s.wardBy[0] = 0; for (const e of els) s.wardEls[EL[e] - 1]++; }
    c[EL[el] - 1] = 1;
    applyHit(w, 0, c, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: SHAPES.push });
    return w.bodies;
  };

  it.each([['plain', ['shield']], ['matching', ['shield', 'SAME']]] as const)('a %s ward lets a quarter of chill, soak and push through', (_, els) => {
    const ward = (el: keyof typeof EL) => els.map((e) => (e === 'SAME' ? el : e)) as (keyof typeof EL)[];
    const quarter = 1 - STRUCT.wardSoftens;
    expect(hitOnce(ward('cold'), 'cold').chill[0]).toBeCloseTo(quarter * hitOnce([], 'cold').chill[0], 2);
    expect(hitOnce(ward('water'), 'water').soak[0]).toBeCloseTo(quarter * hitOnce([], 'water').soak[0], 2);
    expect(hitOnce(ward('water'), 'water').kx[0]).toBeCloseTo(quarter * hitOnce([], 'water').kx[0], 1);
  });

  it('a Cold rune costs a ward as much as a rune that does full damage', () => {
    const drain = (el: keyof typeof EL) => {
      const w = createWorld(1, 1, { dummies: false }), s = w.seats, c = new Uint8Array(N_EL);
      s.ward[0] = WARD.ward; s.wardBy[0] = -1; s.wardHp[0] = 60; s.wardEls[EL.shield - 1] = 1; c[EL[el] - 1] = 1;
      applyHit(w, 0, c, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 });
      return 60 - s.wardHp[0];
    };
    expect(drain('cold')).toBeCloseTo(drain('lightning'), 6);
    expect(drain('water')).toBeCloseTo(drain('lightning'), 6);
  });

  it('a one-Cold ward pays for a quarter of a full rune, and a plain Shield makes knockdown rarer', () => {
    const w = createWorld(1, 1, { dummies: false }), s = w.seats, cold = new Uint8Array(N_EL); cold[EL.cold - 1] = 1;
    s.ward[0] = WARD.ward; s.wardBy[0] = 0; s.wardEls[EL.shield - 1] = 1; s.wardEls[EL.cold - 1] = 1;
    const before = s.conc[0];
    applyHit(w, 0, cold, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 });
    expect(before - s.conc[0]).toBeCloseTo(2.5, 1);
    const floors = (warded: boolean) => {
      const v = createWorld(1, 1, { dummies: false }), c = new Uint8Array(N_EL); c[EL.earth - 1] = 1;
      let n = 0;
      for (let k = 0; k < 2000; k++) {
        v.seats.ward[0] = warded ? WARD.ward : WARD.none; v.seats.wardBy[0] = -1; v.seats.wardHp[0] = 60; v.seats.wardEls[EL.shield - 1] = 1;
        v.bodies.hp[0] = 100; v.bodies.down[0] = 0;
        applyHit(v, 0, c, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 });
        if (v.bodies.down[0]) n++;
      }
      return n / 2000;
    };
    expect(floors(true)).toBeLessThan(floors(false) - 0.2);
  });

  it('a ward of another element lets the whole effect through', () => {
    expect(hitOnce(['shield', 'fire'], 'cold').chill[0]).toBeCloseTo(hitOnce([], 'cold').chill[0], 6);
  });

  it('Lightning stuns through a plain Shield far less often', () => {
    const stuns = (warded: boolean) => {
      const w = createWorld(1, 1, { dummies: false }), c = new Uint8Array(N_EL); c[EL.lightning - 1] = 1;
      let n = 0;
      for (let k = 0; k < 2000; k++) {
        w.seats.ward[0] = warded ? WARD.ward : WARD.none; w.seats.wardBy[0] = -1; w.seats.wardHp[0] = 60; w.seats.wardEls[EL.shield - 1] = 1;
        w.bodies.hp[0] = 100; w.bodies.stun[0] = 0;
        applyHit(w, 0, c, 0, { scale: 1, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 });
        if (w.bodies.stun[0]) n++;
      }
      return n / 2000;
    };
    expect(stuns(false)).toBeCloseTo(0.46, 1);
    expect(stuns(true)).toBeCloseTo(0.175, 1);
  });
});

describe('what a placed spell leaves', () => {
  const place = (q: Parameters<typeof compile>[0]) => {
    const w = createWorld(1, 1, { dummies: false });
    const e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 6, 0, 500, 0.4);
    w.bodies.arch[e] = ARCH.swarmer; w.bodies.x[0] = -6;
    fireSpell(w, 0, compile(q, 'place'), 0, 6, 0, 0);
    return { w, e, life: Math.max(...w.zones.life) };
  };

  it('a steam cloud hurts nobody, on landing or after', () => {
    const { w, e } = place(['steam', 'steam']);
    expect(w.zones.type.includes(ZONE.steam)).toBe(true);
    w.bodies.arch[e] = ARCH.brute;
    idle(w, 120);
    expect(w.bodies.hp[e]).toBe(500);
    expect(w.bodies.burn[e]).toBe(0);
  });

  it('a spring and a fog last as long with four runes as with one; steam lasts longer', () => {
    expect(place(['life']).life).toBe(T(SHAPES.springLife));
    expect(place(['life', 'life', 'life', 'life']).life).toBe(T(SHAPES.springLife));
    expect(place(['cold', 'cold', 'cold']).life).toBe(place(['cold']).life);
    expect(place(['steam', 'steam']).life).toBeGreaterThan(place(['steam']).life);
  });
});

describe('knockdown', () => {
  const ROCK: HitOpts = { spell: true, scale: SHAPES.rockTap, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 };
  const earth = (n: number) => { const c = new Uint8Array(N_EL); c[EL.earth - 1] = n; return c; };
  /** Share of 2000 Earth hits that floor a standing body of `hp`. */
  const floored = (hp: number, o: Partial<HitOpts> = {}, n = 1) => {
    const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
    const e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 3, 0, hp, 0.4);
    b.arch[e] = ARCH.swarmer;
    let down = 0;
    for (let k = 0; k < 2000; k++) { b.hp[e] = hp; b.down[e] = 0; applyHit(w, e, earth(n), 0, { ...ROCK, ...o }); if (b.down[e]) down++; }
    return down / 2000;
  };

  it('is a chance that falls with body size and grows with the hit', () => {
    const goblin = floored(ARCHETYPES[ARCH.swarmer].hp), wizard = floored(100), brute = floored(ARCHETYPES[ARCH.brute].hp);
    expect(goblin).toBeCloseTo(0.785, 1);
    expect(wizard).toBeCloseTo(0.667, 1);
    expect(brute).toBeCloseTo(0.519, 1);
    expect(goblin).toBeGreaterThan(wizard);
    expect(wizard).toBeGreaterThan(brute);
    expect(floored(100, { scale: 1 }, 3)).toBeGreaterThan(wizard);
  });

  it('never comes from a hit under the minimum weight', () => {
    expect(floored(30, { scale: STATUS.knockMin * 0.99 })).toBe(0);
    expect(floored(30, { scale: STATUS.knockMin })).toBeGreaterThan(0);
  });

  it('lasts 0.1 s longer for each Earth past the first', () => {
    const fall = (n: number) => {
      const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
      while (!b.down[0]) { b.hp[0] = 100; applyHit(w, 0, earth(n), 0, { ...ROCK, scale: 1 }); }
      return b.down[0];
    };
    expect(fall(1)).toBe(T(0.6));
    expect(fall(4)).toBe(T(0.9));
  });

  it('is not renewed while the body is down', () => {
    const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
    for (let k = 0; k < 200; k++) { b.hp[0] = 100; b.down[0] = 5; applyHit(w, 0, earth(3), 0, { ...ROCK, scale: 1 }); expect(b.down[0]).toBe(5); }
  });

  it('a sliver leaking through a stone slab hurts but never floors; most of a blow getting through can', () => {
    const through = (n: number) => {
      const w = createWorld(1, 1, { dummies: false }), b = w.bodies;
      let hurt = 0, down = 0;
      for (let k = 0; k < 200; k++) {
        w.seats.ward[0] = WARD.stone; w.seats.wardMax[0] = w.seats.wardHp[0] = 60; b.hp[0] = 100; b.down[0] = 0; // slabs of 20
        if (applyHit(w, 0, earth(n), 0, { ...ROCK, scale: 2.8 }) > 0) hurt++;
        if (b.down[0]) down++;
      }
      return { hurt, down };
    };
    expect(through(1)).toEqual({ hurt: 200, down: 0 }); // 28 on a slab that stops 25
    expect(through(2).down).toBeGreaterThan(100);
  });
});
