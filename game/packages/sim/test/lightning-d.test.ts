import { describe, expect, it } from 'vitest';
import type { Element } from '@wizard-sim/rules';
import { BTN, KIND, NO_INPUT, PHASE, createWorld, elementId, quantize, step, type World } from '../src';
import { jumpTarget } from '../src/effects';

/** Lightning in rule set D: jumps go to the wettest body then the nearest; a shock's stun breaks a channel (code/2026-12-21-lightning-d). */
const body = (w: World, slot: number, x: number, y: number, team = 2) => {
  const b = w.bodies;
  b.kind[slot] = KIND.dummy; b.team[slot] = team; b.x[slot] = x; b.y[slot] = y; b.r[slot] = 0.5; b.hp[slot] = b.maxHp[slot] = 400;
  return slot;
};

describe('the shared Lightning jump picker', () => {
  it('prefers the wettest in reach, then the nearest', () => {
    const w = createWorld(1, 1, { dummies: false });
    const near = body(w, 8, 1, 0), far = body(w, 9, 3, 0), farther = body(w, 10, 0, 3);
    expect(jumpTarget(w, 0, 0, 5, [0], 0)).toBe(near); // all dry: the nearest
    w.bodies.wet[far] = 1; w.bodies.soak[far] = 0.4;
    expect(jumpTarget(w, 0, 0, 5, [0], 0)).toBe(far); // a damp one beats a nearer dry one
    w.bodies.wet[farther] = 1; w.bodies.soak[farther] = 1;
    expect(jumpTarget(w, 0, 0, 5, [0], 0)).toBe(far); // wet is wet: between two wet bodies, the nearer (a tie goes by index)
    w.bodies.soak[far] = 0.1; w.bodies.soak[farther] = 0.1;
    expect(jumpTarget(w, 0, 0, 5, [0], 0)).toBe(near); // barely damp doesn't count (SHAPES.arcWetPick)
    expect(jumpTarget(w, 0, 0, 2, [0], 0)).toBe(near); // out of reach does not count
  });
  it('skips what it is told to, and side picks foes or friends', () => {
    const w = createWorld(1, 2, { dummies: false });
    w.bodies.x[1] = 1; w.bodies.y[1] = 0;
    const foe = body(w, 8, 2, 0);
    expect(jumpTarget(w, 0, 0, 5, [0], 1, false, -1)).toBe(foe);
    expect(jumpTarget(w, 0, 0, 5, [0], 1, false, 1)).toBe(1);
    expect(jumpTarget(w, 0, 0, 5, [0, foe], 1, false, -1)).toBe(-1);
  });
});

describe('a shock breaks a channel', () => {
  it('a stunned wizard\'s beam ends, and the stun is Lightning\'s', () => {
    const w = createWorld(1, 1, { dummies: false });
    w.bodies.x[0] = 0; w.bodies.y[0] = 0;
    const press = (e: Element) => step(w, [quantize({ ...NO_INPUT, press0: elementId(e) })]);
    press('fire'); press('fire');
    for (let k = 0; k < 90 && w.seats.phase[0] !== PHASE.channel; k++) step(w, [quantize({ ...NO_INPUT, aimX: 32, buttons: BTN.force })]);
    expect(w.seats.phase[0]).toBe(PHASE.channel);
    w.bodies.stun[0] = 20; // what a Lightning hit sets
    step(w, [quantize({ ...NO_INPUT, aimX: 32, buttons: BTN.force })]);
    expect(w.seats.phase[0]).toBe(PHASE.recover);
  });
});
