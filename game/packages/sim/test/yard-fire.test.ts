// The guards' yard on fire (yard-fire.ts): the last fight of the Water stop, where Water is the answer and blows still do.
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BALES, EL, KIND, NO_INPUT, BTN, SURF, quantize, remaining, spawnEnemy, type PlayerInput, T, YARD_FIRE, YF, YF_PHASE, baleAt, baleBurns, bramAtGate, bramSits, bringsTo, createWorld, drumAt, drumOver, fireBram, floorDisc, hashWorld, kindle, loadRoom, restore, snapshot, step, yardFireCalled, yardFirePhase, type World } from '../src';
import { put } from './flame-play';
import { attackers, burningBales, playYard, yard } from './yard-fire-play';

beforeAll(async () => { await loadRoom('opening'); });
const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, idle); };
/** Seat 0 by the drum, where he is in the picture; harm to it is undone every tick. */
const watch = (w: World, s: number, until?: () => boolean): void => {
  const [x, y] = drumAt(w);
  for (let t = 0; t < T(s) && !until?.(); t++) { put(w, 0, x, y + 4.5); w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, idle); }
};
const clear = (w: World): void => { for (const i of attackers(w)) w.bodies.kind[i] = KIND.none; };

describe('the guards\' yard on fire', () => {
  it('is not there until it is called, at any other start', () => {
    for (const id of ['start', 'yard', 'shield', 'freeplay']) {
      const w = createWorld(2, 1, { room: 'opening', checkpoint: id });
      put(w, 0, drumAt(w)[0], drumAt(w)[1] + 6);
      run(w, 0.5);
      expect([id, yardFireCalled(w), attackers(w).length]).toEqual([id, false, 0]);
    }
  });

  it('starts with two fires for one wizard and more for more; the sergeant\'s lesson stays over and the old soldier is nowhere else', () => {
    for (const n of [1, 2, 4]) {
      const w = yard(n);
      run(w, 0.2);
      expect(burningBales(w)).toHaveLength(YARD_FIRE.start[n - 1].length);
      expect(drumOver(w)).toBe(true);
      expect(w.bodies.kind.filter((k, i) => k === KIND.ally && w.bodies.arch[i] === ARCH.patient)).toHaveLength(1);
      expect(w.party!.pools[EL.water - 1]).toBe(1);
    }
  });

  it('nothing gets worse before a wizard has him in the picture; after that the fire is carried towards him and he goes down, but never dies', () => {
    const w = yard(1);
    run(w, 25);
    const hp = w.bodies.hp[fireBram(w)];
    expect([yardFirePhase(w), burningBales(w)]).toEqual([YF_PHASE.lit, [0, 1]]);
    let carried = false;
    watch(w, 40, () => { carried ||= attackers(w).some((i) => bringsTo(w, i) >= 0); return false; });
    expect(carried).toBe(true);
    expect(burningBales(w).length).toBeGreaterThan(4);
    expect(w.bodies.hp[fireBram(w)]).toBeLessThan(hp / 2);
    watch(w, 60, () => bramSits(w));
    expect(bramSits(w)).toBe(true);
    watch(w, 15);
    expect(fireBram(w)).toBeGreaterThan(0);
    w.bodies.hp[fireBram(w)] = w.bodies.maxHp[fireBram(w)] * YARD_FIRE.mended; // healed
    watch(w, 1.2);
    expect(bramSits(w)).toBe(false);
  });

  it('a puddle puts a bale out for good, and all the torchbearers in it; nothing lights it again', () => {
    const w = yard(1), [x, y] = (run(w, 0.1), baleAt(w, 1));
    floorDisc(w, x, y, 1.8, EL.water);
    expect(w.surf.kind.some((k) => k === SURF.water)).toBe(true);
    run(w, 0.2);
    expect([baleBurns(w, 1), attackers(w).length]).toEqual([false, YARD_FIRE.his]);
    w.bodies.burn[w.yardFire!.slot[1]] = 60;
    run(w, 0.1);
    expect(baleBurns(w, 1)).toBe(false);
  });

  it('a pack runs to and fro round its bale, and never through the old soldier at his', () => {
    const w = yard(2), b = w.bodies, far = new Map<number, number>();
    run(w, 1);
    const pack = attackers(w).filter((i) => w.yardFire!.home[i] > 0), m = fireBram(w);
    for (let t = 0; t < T(8); t++) {
      const was = pack.map((i) => [b.x[i], b.y[i]]);
      step(w, idle);
      pack.forEach((i, k) => {
        far.set(i, (far.get(i) ?? 0) + Math.hypot(b.x[i] - was[k][0], b.y[i] - was[k][1]));
        const [x, y] = baleAt(w, w.yardFire!.home[i] - 1);
        expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(3.2);
        expect(Math.hypot(b.x[i] - b.x[m], b.y[i] - b.y[m])).toBeGreaterThan(0.9);
      });
    }
    expect(pack.length).toBeGreaterThan(3);
    for (const i of pack) expect(far.get(i)).toBeGreaterThan(4);
    const [x, y] = baleAt(w, 0);
    expect(Math.hypot(b.x[m] - x - YARD_FIRE.stands[0], b.y[m] - y - YARD_FIRE.stands[1])).toBeLessThan(1);
  });

  it('Fire lights a dry bale, and a flame that is no bale pulls a pack off its own', () => {
    const w = yard(1), [x, y] = (run(w, 0.5), baleAt(w, 1)), mine = attackers(w).filter((i) => w.yardFire!.home[i] === 2);
    expect(mine).toHaveLength(YARD_FIRE.pack);
    kindle(w, x + 4, y + 1, 1, 3);
    run(w, 2);
    for (const i of mine) expect(Math.hypot(w.bodies.x[i] - x - 4, w.bodies.y[i] - y - 1)).toBeLessThan(2.6);
    run(w, 3);
    for (const i of mine) expect(Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y)).toBeLessThan(2.6);
    w.bodies.burn[w.yardFire!.slot[4]] = 60;
    run(w, 0.1);
    expect(baleBurns(w, 4)).toBe(true);
  });

  it('a party\'s own flames never push a burning bale off the list, nor make it newer', () => {
    const w = yard(1), [x, y] = (run(w, 0.1), drumAt(w));
    for (let k = 0; k < 14; k++) kindle(w, x + 30 + k, y, 1, 0.5);
    run(w, 1);
    const z = w.blazes, at = BALES.map((_, k) => baleAt(w, k)).map(([bx, by]) => z.x.findIndex((v, q) => v === bx && z.y[q] === by && z.until[q] > w.clock[0]));
    expect([at[0] >= 0, at[1] >= 0]).toEqual([true, true]);
    expect(z.born[at[1]]).toBeLessThan(5);
  });

  it('ends only with the last fire: then he gets up, and walks down to the main gate', () => {
    const w = yard(1);
    watch(w, 0.5);
    w.yardFire!.state[YF.waves] = YARD_FIRE.waves.length;
    clear(w);
    watch(w, 2);
    expect(yardFirePhase(w)).toBe(YF_PHASE.fight);
    w.bodies.hp[fireBram(w)] = 0.5;
    for (const k of burningBales(w)) { w.yardFire!.beat[k] = 1; w.yardFire!.beatT[k] = 9; }
    watch(w, 0.2);
    expect(yardFirePhase(w)).toBe(YF_PHASE.out);
    const go = (n: number): void => { for (let t = 0; t < T(n) && !bramAtGate(w); t++) { const i = fireBram(w); put(w, 0, Math.max(47, w.bodies.x[i]), w.bodies.y[i] + 3); step(w, idle); } }; // beside him
    go(40);
    expect(bramAtGate(w)).toBe(true);
    watch(w, 1);
    expect([w.bodies.face[fireBram(w)], w.yardFire!.state[YF.stood] > 30]).toEqual([YARD_FIRE.wayOn, true]);
    const [x, y] = baleAt(w, 5);
    floorDisc(w, x, y, 1.8, EL.fire);
    watch(w, 0.5);
    expect(w.bodies.burn[w.yardFire!.slot[5]]).toBeGreaterThan(0); // the fire has it
    watch(w, 1.5);
    expect(burningBales(w)).toEqual([]);
  });

  it('everyone down: up again at the steps, with what is out still out', () => {
    const w = yard(2);
    watch(w, 0.5);
    w.yardFire!.beat[1] = 1; w.yardFire!.beatT[1] = 9;
    run(w, 0.1);
    w.enc.state[0] = 1;
    for (let t = 0; t < T(20) && !w.bodies.downed[0]; t++) { w.bodies.hp[0] = w.bodies.hp[1] = 0; step(w, idle); }
    expect(w.bodies.downed[0]).toBe(1);
    for (let t = 0; t < T(5); t++) step(w, [{ ...NO_INPUT, aimX: 9 }, { ...NO_INPUT, aimX: 9 }, NO_INPUT, NO_INPUT]);
    expect([w.bodies.downed[0], w.bodies.downed[1], baleBurns(w, 1)]).toEqual([0, 0, false]);
    expect(w.bodies.y[0]).toBeGreaterThan(drumAt(w)[1] + 8);
  });

  it.each([1, 4])('%i: Water laid on them is about twice as fast as the blade, its spray nearly so, and all get there', (n) => {
    const splash = playYard(yard(n), 'splash', 120), spray = playYard(yard(n), 'spray', 120), blade = playYard(yard(n), 'blade', 150);
    expect([splash.downs, blade.s < 150]).toEqual([0, true]);
    expect(blade.s / splash.s).toBeGreaterThan(1.9);
    expect(blade.s / spray.s).toBeGreaterThan(1.7);
  }, 60000);

  it('one torchbearer killed starts it for a party too, and the straw is no part of any fight\'s count', () => {
    const w = yard(2);
    run(w, 0.2);
    expect([yardFirePhase(w), remaining(w)]).toEqual([YF_PHASE.lit, attackers(w).length]);
    w.bodies.kind[attackers(w)[7]] = KIND.none;
    run(w, 0.1);
    expect(yardFirePhase(w)).toBe(YF_PHASE.fight);
  });

  it('straw taken away comes back, as the Tools panel\'s clearing does', () => {
    const w = yard(1);
    run(w, 0.2);
    for (let i = 0; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none;
    run(w, 0.2);
    expect(w.bodies.kind.filter((k, i) => k === KIND.enemy && w.bodies.arch[i] === ARCH.bale)).toHaveLength(BALES.length);
  });

  it('a spray puts out a line of torchbearers together, the last as fast as the first', () => {
    const w = yard(1), [x, y] = (run(w, 0.2), drumAt(w));
    clear(w);
    put(w, 0, x - 1, y + 7);
    const line = [2, 3, 4].map((d) => spawnEnemy(w, ARCH.torchbearer, x - 1 + d, y + 7));
    const inputs = (t: number): PlayerInput[] => [quantize({ ...NO_INPUT, aimX: 320, press0: t === 0 ? EL.water : 0, buttons: t > 1 ? BTN.force : 0 }), NO_INPUT, NO_INPUT, NO_INPUT];
    const out = [0, 0, 0];
    for (let t = 0; t < 90; t++) { for (const [k, i] of line.entries()) { if (w.bodies.kind[i]) { w.bodies.x[i] = x + 1 + k; w.bodies.y[i] = y + 7; } if (!out[k] && (!w.bodies.kind[i] || w.bodies.hp[i] <= 0)) out[k] = t; } step(w, inputs(t)); }
    expect(Math.min(...out)).toBeGreaterThan(0);
    expect(Math.max(...out) - Math.min(...out)).toBeLessThan(4);
  });

  it('a restored world plays on the same', () => {
    const w = yard(2);
    playYard(w, 'blade', 12);
    const s = snapshot(w);
    playYard(w, 'spray', 6);
    const h = hashWorld(w);
    restore(w, s);
    playYard(w, 'spray', 6);
    expect(hashWorld(w)).toEqual(h);
  });
});
