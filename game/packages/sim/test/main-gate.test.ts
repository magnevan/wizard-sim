// The main gate, the end of the burning yard and the harbor's people (main-gate.ts, yard-fire.ts, harbor-folk.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import {
  BEAT, DOCK, HARBOR_FOLK, HARBOR_WAY, KIND, MAIN_PHASE, NO_INPUT, T, YF, YF_PHASE, bramAtGate, createWorld, fireBram, gateSnow, gateWide, harborBody, harborFrost, hashWorld,
  lineDone, loadRoom, mainGateAt, mainPhase, restore, shoulderAt, snapshot, spokenIn, step, yardFirePhase, type PlayerInput, type World,
} from '../src';
import { aimAt, inputs, put } from './flame-play';
import { playYard, yard } from './yard-fire-play';

beforeAll(async () => { await loadRoom('opening'); });
const at = (id: string, n = 1): World => createWorld(3, n, { room: 'opening', checkpoint: id });
const idle = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, s: number, until?: () => boolean): number => { let t = 0; for (; t < T(s) && !until?.(); t++) step(w, idle); return t / 60; };

/** The road from the yard through the gate, over the courtyard and down to the quay's foot. */
const ROAD = [[53, 10], [49, 20], ...HARBOR_WAY.slice(0, 17).reverse()] as const;
/** Wizards who walk it with the stick; `from` is the first point. They wait while the gate is shut. */
function walkOn(w: World, n: number, leg: number[]): PlayerInput[] {
  const b = w.bodies, out: Record<number, Partial<PlayerInput>> = {};
  for (let i = 0; i < n; i++) {
    if (leg[i] >= ROAD.length) continue;
    const [tx, ty] = ROAD[leg[i]], y = ty + (i - (n - 1) / 2) * 0.9, dx = tx - b.x[i], dy = y - b.y[i], d = Math.hypot(dx, dy);
    if (d < 1.4) { leg[i]++; continue; }
    if (leg[i] === 2 && b.x[i] > 43 && b.x[i] < 48 && mainPhase(w) !== MAIN_PHASE.wide) continue;
    out[i] = { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127), ...aimAt(w, i, tx, y) };
  }
  return inputs(out);
}

describe('the main gate', () => {
  it('stands open early, and stays open while somebody is by it; it shuts while they are away at the shield fight', () => {
    const w = at('yard');
    run(w, 1);
    expect(mainPhase(w)).toBe(MAIN_PHASE.open);
    const s = at('shield');
    run(s, 2.5);
    expect([mainPhase(s), s.mainGate!.at[0], gateSnow(s)]).toEqual([MAIN_PHASE.shut, 0, -1]);
    const near = at('shield'), [x, y] = mainGateAt(near.def);
    for (let t = 0; t < 60; t++) { put(near, 0, x + 10, y); step(near, idle); }
    expect(mainPhase(near)).toBe(MAIN_PHASE.open);
  });

  it('nobody walks in through it shut, and whoever is inside is let out and it shuts behind them', () => {
    const w = at('yard-fire'), [x, y] = mainGateAt(w.def);
    put(w, 0, x + 3, y);
    for (let t = 0; t < 120; t++) step(w, inputs({ 0: { moveX: -127 } }));
    expect(w.bodies.x[0]).toBeGreaterThan(x);
    put(w, 0, x - 12, y);
    for (let t = 0; t < 300; t++) step(w, inputs({ 0: { moveX: 127 } }));
    expect(w.bodies.x[0]).toBeGreaterThan(x + 3);
    run(w, 1.5);
    expect([mainPhase(w), w.mainGate!.at[0]]).toEqual([MAIN_PHASE.shut, 0]);
  });
});

describe('the yard is saved', () => {
  it('Bram says so, stops as the cold reaches him, pushes the gate open with the snow starting as he does, and points on', () => {
    const w = at('gate'), order: string[] = [];
    const note = (what: string, is: boolean): void => { if (is && !order.includes(what)) order.push(what); };
    let shut = Infinity, slip = 0;
    for (let t = 0; t < T(45) && !bramAtGate(w); t++) {
      const b = w.bodies, i = fireBram(w), [gx, gy] = mainGateAt(w.def);
      if (i >= 0) put(w, 0, Math.max(gx + 5, b.x[i] - 1), Math.min(gy + 2, b.y[i] + 4)); // with him all the way
      step(w, idle);
      note('saved', spokenIn(w, 'yard')?.key === 'savedMe'); note('summer', spokenIn(w, 'yard')?.key === 'inSummer');
      if (!order.includes('push') && gateSnow(w) >= 0) shut = w.mainGate!.at[0];
      note('push', gateSnow(w) >= 0);
      if (mainPhase(w) === MAIN_PHASE.push) { const [x, y] = shoulderAt(w); slip = Math.max(slip, Math.hypot(b.x[i] - x, b.y[i] - y)); }
    }
    expect(order).toEqual(['saved', 'summer', 'push']);
    expect(shut).toBeLessThan(0.01);
    expect(slip).toBeLessThan(0.05);   // his shoulder stays on the leaf
    expect([mainPhase(w), w.mainGate!.at[0], w.mainGate!.at[1]]).toEqual([MAIN_PHASE.wide, 1, 1]);
  });

  it('he waits at the gate for somebody to see him', () => {
    const w = at('gate');
    for (let t = 0; t < T(40); t++) { put(w, 0, 53, -15); step(w, idle); } // the back of the yard: he is off that screen
    expect(w.yardFire!.state[YF.beat]).toBeLessThanOrEqual(BEAT.on);
    expect(mainPhase(w)).toBe(MAIN_PHASE.shut);
  });
});

describe('the harbor\'s people', () => {
  it.each([1, 4])('run in past %i wizards, all of them seen, none in the way, the dock worker heard on the stair, and all gone after', (n) => {
    const w = at('gate', n), leg = Array(n).fill(0), seen = new Set<number>(), b = w.bodies;
    let t = 0, spoke = false, open = 0, near = Infinity, stood = 0, most = 0, apart = 0;
    for (; t < T(140) && leg.some((l) => l < ROAD.length); t++) {
      const x0 = b.x[0], y0 = b.y[0];
      const ins = walkOn(w, n, leg);
      step(w, ins);
      if (!open && mainPhase(w) === MAIN_PHASE.wide) open = t / 60;
      if (open && (ins[0].moveX || ins[0].moveY) && Math.hypot(b.x[0] - x0, b.y[0] - y0) < 0.02) { stood++; most = Math.max(most, stood); } else stood = 0;
      HARBOR_FOLK.forEach((_, k) => { const i = harborBody(w, k); if (i >= 0 && Math.abs(b.x[i] - b.x[0]) < 20 && b.y[i] - b.y[0] < 8 && b.y[i] - b.y[0] > -13) seen.add(k); });
      const porter = harborBody(w, 2), sister = harborBody(w, 4);
      if (porter >= 0 && sister >= 0) apart = Math.max(apart, Math.hypot(b.x[porter] - b.x[sister], b.y[porter] - b.y[sister]));
      if (spokenIn(w, 'harbor')?.key === 'seaFrozen') { spoke = true; const i = harborBody(w, DOCK); near = Math.min(near, Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])); }
    }
    expect(leg.every((l) => l === ROAD.length)).toBe(true);
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(spoke).toBe(true);
    expect(near).toBeLessThan(8);
    expect(most).toBeLessThan(20);
    expect(apart).toBeLessThan(5);
    run(w, 30);
    expect(HARBOR_FOLK.map((_, k) => harborBody(w, k))).toEqual(HARBOR_FOLK.map(() => -1));
  });

  it('a friend far behind still meets them all, and hears of nobody vanishing on the road', () => {
    const w = at('gate', 2), leg = [0, 0], b = w.bodies, near = HARBOR_FOLK.map(() => Infinity);
    for (let t = 0; t < T(170) && leg[1] < ROAD.length; t++) {
      const ins = walkOn(w, 2, leg);
      if (b.x[0] > -50 && leg[0] > 1) ins[1] = NO_INPUT; // sets off once the first is 90 u ahead
      step(w, ins);
      HARBOR_FOLK.forEach((_, k) => { const i = harborBody(w, k); if (i >= 0) near[k] = Math.min(near[k], Math.hypot(b.x[i] - b.x[1], b.y[i] - b.y[1])); });
    }
    expect(Math.max(...near)).toBeLessThan(8);
  });

  it('a start past the gate finds it wide, with the snow lying', () => {
    const w = at('gate');
    gateWide(w); put(w, 0, 20, 19);
    run(w, 5);
    expect([mainPhase(w), w.mainGate!.at[0], gateSnow(w) > 10, harborBody(w, 0) >= 0]).toEqual([MAIN_PHASE.wide, 1, true, true]);
  });

  it('Life heals one, Fire thaws one, nothing kills one', () => {
    const w = at('gate'), leg = [0], b = w.bodies;
    for (let t = 0; t < T(60) && harborBody(w, 0) < 0; t++) step(w, walkOn(w, 1, leg));
    const i = harborBody(w, 0), j = harborBody(w, 1);
    expect([harborFrost(w, 0), b.chill[i] > 0]).toEqual([true, true]);
    b.burn[i] = 30; b.hp[j] = 2; b.burn[j] = 200;
    run(w, 4);
    expect([harborFrost(w, 0), b.kind[j], b.hp[j] >= 1]).toEqual([false, KIND.ally, true]);
  });

  it('a rollback through the push and the first of them plays the same', () => {
    const w = at('gate'), leg = [0];
    for (let t = 0; t < T(60) && gateSnow(w) < 1; t++) step(w, walkOn(w, 1, leg));
    const was = snapshot(w);
    run(w, 6);
    const h = hashWorld(w);
    restore(w, was);
    run(w, 6);
    expect(hashWorld(w)).toBe(h);
  });
});

describe('the yard played, then the way on', () => {
  it('goes from the last fire to the open gate', () => {
    const w = yard(1);
    playYard(w, 'spray');
    expect(yardFirePhase(w)).toBe(YF_PHASE.out);
    const leg = [0];
    for (let t = 0; t < T(60) && mainPhase(w) !== MAIN_PHASE.wide; t++) step(w, walkOn(w, 1, leg));
    expect([mainPhase(w), lineDone(w, 'inSummer')]).toEqual([MAIN_PHASE.wide, true]);
  });
});
