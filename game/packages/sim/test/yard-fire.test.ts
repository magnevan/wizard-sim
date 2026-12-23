// The guards' yard on fire (yard-fire.ts): the last fight of the Water stop, where Water is the answer and blows still do.
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BALES, EL, KIND, NO_INPUT, SURF, T, YARD_FIRE, YF, YF_PHASE, baleAt, baleBurns, bramAtGate, bramSits, bringsTo, createWorld, drumAt, drumOver, fireBram, floorDisc, hashWorld, kindle, loadRoom, restore, snapshot, step, yardFireCalled, yardFirePhase, type World } from '../src';
import { put } from './flame-play';
import { burningBales, cinders, playYard, yard } from './yard-fire-play';

beforeAll(async () => { await loadRoom('opening'); });
const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, idle); };
/** Seat 0 by the drum, where he is in the picture; harm to it is undone every tick. */
const watch = (w: World, s: number, until?: () => boolean): void => {
  const [x, y] = drumAt(w);
  for (let t = 0; t < T(s) && !until?.(); t++) { put(w, 0, x, y + 4.5); w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, idle); }
};
const clear = (w: World): void => { for (const i of cinders(w)) w.bodies.kind[i] = KIND.none; };

describe('the guards\' yard on fire', () => {
  it('is not there until it is called, at any other start', () => {
    for (const id of ['start', 'yard', 'shield', 'freeplay']) {
      const w = createWorld(2, 1, { room: 'opening', checkpoint: id });
      put(w, 0, drumAt(w)[0], drumAt(w)[1] + 6);
      run(w, 0.5);
      expect([id, yardFireCalled(w), cinders(w).length]).toEqual([id, false, 0]);
    }
  });

  it('starts with two fires for one wizard and three for more; the sergeant\'s lesson stays over and the old soldier is nowhere else', () => {
    for (const n of [1, 2, 4]) {
      const w = yard(n);
      run(w, 0.2);
      expect(burningBales(w)).toHaveLength(n > 1 ? 3 : 2);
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
    watch(w, 40, () => { carried ||= cinders(w).some((i) => bringsTo(w, i) >= 0); return false; });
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

  it('a puddle puts a bale out for good, and all the cinders in it; nothing lights it again', () => {
    const w = yard(1), [x, y] = (run(w, 0.1), baleAt(w, 1));
    floorDisc(w, x, y, 1.8, EL.water);
    expect(w.surf.kind.some((k) => k === SURF.water)).toBe(true);
    run(w, 0.2);
    expect([baleBurns(w, 1), cinders(w).length]).toEqual([false, YARD_FIRE.his]);
    w.bodies.burn[w.yardFire!.slot[1]] = 60;
    run(w, 0.1);
    expect(baleBurns(w, 1)).toBe(false);
  });

  it('Fire lights a dry bale, and a flame that is no bale pulls a pack off its own', () => {
    const w = yard(1), [x, y] = (run(w, 0.5), baleAt(w, 1)), mine = cinders(w).filter((i) => w.yardFire!.home[i] === 2);
    expect(mine).toHaveLength(YARD_FIRE.pack);
    kindle(w, x + 4, y + 1, 1, 3);
    run(w, 2);
    for (const i of mine) expect(Math.hypot(w.bodies.x[i] - x - 4, w.bodies.y[i] - y - 1)).toBeLessThan(1.8);
    run(w, 3);
    for (const i of mine) expect(Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y)).toBeLessThan(1.8);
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
    watch(w, 30, () => bramAtGate(w));
    expect(bramAtGate(w)).toBe(true);
  });

  it('everyone down: up again at the steps, with what is out still out', () => {
    const w = yard(2);
    watch(w, 0.5);
    w.yardFire!.beat[1] = 1; w.yardFire!.beatT[1] = 9;
    run(w, 0.1);
    w.enc.state[0] = 1;
    for (let t = 0; t < T(20) && !w.bodies.downed[0]; t++) { w.bodies.hp[0] = w.bodies.hp[1] = 0; step(w, idle); }
    for (let t = 0; t < T(5); t++) step(w, [{ ...NO_INPUT, aimX: 9 }, { ...NO_INPUT, aimX: 9 }, NO_INPUT, NO_INPUT]);
    expect([w.bodies.downed[0], w.bodies.downed[1], baleBurns(w, 1)]).toEqual([0, 0, false]);
    expect(w.bodies.y[0]).toBeGreaterThan(drumAt(w)[1] + 8);
  });

  it.each([1, 4])('%i: Water laid on them is at least twice as fast as the blade, and both get there', (n) => {
    const splash = playYard(yard(n), 'splash', 120), blade = playYard(yard(n), 'blade', 150);
    expect([splash.downs, blade.s < 150]).toEqual([0, true]);
    expect(blade.s / splash.s).toBeGreaterThan(2);
  }, 60000);

  it('one wizard alone is also twice as fast with the spray', () => {
    expect(playYard(yard(1), 'blade', 150).s / playYard(yard(1), 'spray', 120).s).toBeGreaterThan(2);
  }, 60000);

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
