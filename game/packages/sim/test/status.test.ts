import { describe, expect, it } from 'vitest';
import { applyHit, type HitOpts } from '../src/hit';
import { EL, N_EL } from '../src/elements';
import { AI, ARCH, ARCHETYPES, BTN, KIND, NO_INPUT, STATUS, TEAM, WARD, createWorld, elementId, quantize, spawnBody, step, type World } from '../src';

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

describe('knockdown', () => {
  const ROCK: HitOpts = { scale: 0.5, heal: false, scald: false, freeze: false, source: -1, dirX: 1, dirY: 0, push: 0 };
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
        if (applyHit(w, 0, earth(n), 0, { ...ROCK, scale: 1 }) > 0) hurt++;
        if (b.down[0]) down++;
      }
      return { hurt, down };
    };
    expect(through(1)).toEqual({ hurt: 200, down: 0 }); // 28 on a slab that stops 25
    expect(through(2).down).toBeGreaterThan(100);
  });
});
