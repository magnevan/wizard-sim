import { describe, expect, it } from 'vitest';
import { ARCH, BEND_PHASE, BS_BEND, EL, KIND, MAX_SEATS, QS, QUARRY_PHASE, bendPhase, byBend, createWorld, lampOut, markerOf, relightWestRoad, runeMax, step, westLamps } from '../src';
import { bend, bruteOf, clearBend } from './bend-play';
import { goTo, inputs } from './ice-play';

describe('the bend above the quarry', () => {
  it('has a brute standing soaked under the leak, archers behind him, and nobody stirring until somebody comes up', () => {
    const w = bend();
    for (let t = 0; t < 180; t++) step(w, inputs({}));
    const i = bruteOf(w);
    expect(runeMax(w, 0, EL.earth)).toBe(1);
    expect(w.bodies.arch[i]).toBe(ARCH.brute); expect(w.bodies.wet[i]).toBeGreaterThan(0);
    expect(bendPhase(w)).toBe(BEND_PHASE.wait);
    expect([...w.bend!.tag].filter((t) => t > 1).length).toBe(2);
    expect(w.bodies.hp[0]).toBe(100);
  });

  it('falls to Cold, then Earth, alone, in twos and in fours, in well under half a minute', () => {
    for (const n of [1, 2, 4]) {
      const r = clearBend(n, 'hammer');
      if (process.env.TOLD) console.log(n, r);
      expect(r.shatters, `${n}`).toBeGreaterThan(1);
      expect(r.brute).toBeGreaterThan(2); expect(r.brute).toBeLessThan(12);
      expect(r.seconds).toBeGreaterThan(8); expect(r.seconds).toBeLessThan(30);
    }
  });

  it('has the brute badly hurt by the first break, and not finished before the fourth', () => {
    let hp = 0, frozen = 0, first = -1;
    const r = clearBend(1, 'hammer', 5, 120, (w) => {
      const i = bruteOf(w), b = w.bodies;
      if (first < 0 && frozen > 1 && i >= 0 && !b.frozen[i]) first = b.hp[i] / b.maxHp[i];
      if (i >= 0) { frozen = b.frozen[i]; hp = Math.max(hp, b.hp[i] / b.maxHp[i]); }
    });
    expect(hp).toBe(1);
    expect(first).toBeGreaterThan(0.6); expect(first).toBeLessThan(0.8);
    expect(r.shatters).toBe(4);
  });

  it('waits for the hammer: nobody is there while it pounds, and they start over with the quarry\'s fight below', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'quarry' }), b = w.bodies, st = w.quarry!.state;
    const there = (): number => [...w.bend!.tag].filter((n, i) => n && b.kind[i] === KIND.enemy).length;
    [b.x[0], b.y[0]] = byBend(w, [-1.6, 12]);
    for (let t = 0; t < 60; t++) step(w, inputs({}));
    expect(there()).toBe(0);
    st[QS.phase] = QUARRY_PHASE.fight; st[QS.seen] = st[QS.mend] = 60;
    step(w, inputs({}));
    expect(there()).toBe(3);
    w.bend!.state[BS_BEND.phase] = BEND_PHASE.on; b.hp[bruteOf(w)] = 5; b.hp[0] = -500;
    for (let t = 0; t < 60 * 20 && bendPhase(w) === BEND_PHASE.on; t++) step(w, inputs({}));
    expect(bendPhase(w)).toBe(BEND_PHASE.wait); expect(there()).toBe(3); expect(b.hp[bruteOf(w)]).toBeGreaterThan(5);
    const m = markerOf(w.def, 'quarry-mouth')!;
    expect(Math.hypot(b.x[0] - m.x, b.y[0] - m.y)).toBeLessThan(6);
  });

  it('starts over from the cut\'s foot once everybody has gone down', () => {
    const w = bend(2), b = w.bodies, [x, y] = byBend(w, [-1.6, 4]);
    for (let t = 0; t < 60 * 12 && bendPhase(w) !== BEND_PHASE.on; t++) step(w, inputs({ 0: goTo(w, 0, x, y), 1: goTo(w, 1, x + 1.4, y) }));
    expect(bendPhase(w)).toBe(BEND_PHASE.on);
    for (let i = 0; i < 2; i++) b.hp[i] = -500;
    let t = 0;
    for (; t < 60 * 30 && bendPhase(w) === BEND_PHASE.on; t++) step(w, inputs({}));
    expect(bendPhase(w)).toBe(BEND_PHASE.wait);
    step(w, inputs({}));
    expect([...w.bend!.tag].filter((n, i) => n && b.kind[i] === KIND.enemy).length).toBe(4);
    for (let i = 0; i < 2; i++) { expect(b.downed[i]).toBe(0); expect(b.hp[i]).toBeGreaterThan(0); expect(b.y[i]).toBeGreaterThan(y + 12); }
  });

  it('is won wherever the last archer falls, also chased far along the road', () => {
    const w = bend(), b = w.bodies, [x, y] = byBend(w, [-1.6, 4]);
    for (let t = 0; t < 60 * 12 && bendPhase(w) !== BEND_PHASE.on; t++) step(w, inputs({ 0: goTo(w, 0, x, y) }));
    [b.x[0], b.y[0]] = byBend(w, [44, 0]);
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.bend!.tag[i]) b.hp[i] = -500;
    for (let t = 0; t < 30; t++) step(w, inputs({}));
    expect(bendPhase(w)).toBe(BEND_PHASE.won);
  });

  it('falls to Fire and Lightning too, but later', () => {
    const r = clearBend(1, 'fire');
    expect(r.shatters).toBe(0);
    expect(r.brute).toBeGreaterThan(clearBend(1, 'hammer').brute * 1.5);
    const all = (how: 'hammer' | 'fire'): number => [5, 6, 7, 8].reduce((s, seed) => s + clearBend(1, how, seed).seconds, 0) / 4;
    expect(all('fire')).toBeGreaterThan(all('hammer') * 1.3);
  });
});

describe('the west road', () => {
  it('has its lamps go out in order ahead of whoever walks it, once the bend is won, and come on again when asked', () => {
    const w = bend(), b = w.bodies, o = markerOf(w.def, 'earth-well')!, all = westLamps(w.def).length, went: number[] = [], ahead: number[] = [];
    expect(all).toBe(5);
    const walk = (x: number, y: number): void => {
      for (let t = 0; t < 60 * 30 && Math.hypot(b.x[0] - o.x - x, b.y[0] - o.y - y) > 0.6; t++) {
        step(w, inputs({ 0: goTo(w, 0, o.x + x, o.y + y) }));
        for (let k = 0; k < all; k++) if (lampOut(w, k) >= 0 && !went.includes(k)) { went.push(k); const [lx, ly] = westLamps(w.def)[k]; ahead.push(Math.hypot(lx - b.x[0], ly - b.y[0])); }
      }
    };
    b.x[0] = o.x - 5.6; b.y[0] = o.y - 36.5;
    step(w, inputs({}));
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.bend!.tag[i]) b.kind[i] = KIND.none;
    step(w, inputs({})); step(w, inputs({}));
    expect(bendPhase(w)).toBe(BEND_PHASE.won);
    expect(went).toEqual([]);
    walk(76.4, -40.5); walk(96.4, -20.5); walk(96.4, -12.5); walk(110.4, -3.5);
    walk(110.4, 17.5);
    expect(went).toEqual([0, 1, 2, 3, 4]);
    for (const d of ahead) expect(d).toBeGreaterThan(9);
    // and back on from the court outward, when the opening's end asks for it
    relightWestRoad(w);
    const back: number[] = [];
    for (let t = 0; t < 60 * 4; t++) { step(w, inputs({})); for (let k = 0; k < all; k++) if (lampOut(w, k) < 0 && !back.includes(k)) back.push(k); }
    expect(back).toEqual([4, 3, 2, 1, 0]);
  });
});
