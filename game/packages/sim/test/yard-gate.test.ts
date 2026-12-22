// The drill in the guards' yard (yard-gate.ts), in the opening's one world, played with real inputs.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BOUT, BOUT_PHASE, BS, BSTEP, BTN, DA, DRUM, DRUM_PHASE, DS, EL, GATE_YARD, KIND, NO_INPUT, T, createWorld, drumAt,
  drumCounted, drumOver, drumParty, hashWorld, markerOf, orderlyAt, restore, snapshot, step, wellHeld, yardSteps, type World,
} from '../src';
import { remaining } from '../src/encounter';
import { aimDrum, conjure, heavy, inputs, phase, put, run, stand, strike } from './drum-play';
import { Player, loose, play } from './bout-play';

const opening = (players = 1, checkpoint?: string): World => {
  const w = createWorld(7, players, { room: 'opening', checkpoint });
  step(w, inputs({}));
  return w;
};
const st = (w: World): Int32Array => w.drum!.state;
const bodies = (w: World, arch: number): number[] =>
  Array.from(w.bodies.kind.keys()).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch);
/** u from the drum's middle. */
const out = (w: World, i: number): number => Math.hypot(w.bodies.x[i] - drumAt(w)[0], w.bodies.y[i] - drumAt(w)[1]);
const court = (w: World, i: number): void => { const m = markerOf(w.def, 'court--start-0')!; put(w, i, m.x, m.y + i); };
const well = (w: World, i: number): void => { const m = markerOf(w.def, 'infirmary--well')!; put(w, i, m.x + 6, m.y + i); };
/** Seats on the floor, at the brass. */
const atBrass = (w: World, seats: number[]): void => seats.forEach((i, k) => stand(w, i, 2.6, 0.2 + k * 0.08));
/** Walks seat `seats` down the steps onto the floor, on their own feet. */
function walkIn(w: World, seats: number[]): void {
  run(w, 70, Object.fromEntries(seats.map((i) => [i, { moveY: -127 }])));
}
/** From the steps: in, a blade each, the bout played out, then a Heavy each at the drum until it stops. */
function playThrough(w: World, seats: number[]): void {
  walkIn(w, seats);
  seats.forEach((i, k) => stand(w, i, 8.5, 0.16 + k * 0.06));
  conjure(w, seats);
  expect(play(w, seats.map((i) => new Player(i)), loose, 200)).toBe(true);
  atBrass(w, seats);
  run(w, T(DRUM.stillMin));
  conjure(w, seats);
  for (let n = 0; n < 40 && phase(w) !== DRUM_PHASE.done; n++) {
    for (const i of seats) { w.bodies.hp[i] = w.bodies.maxHp[i]; }
    atBrass(w, seats);
    heavy(w, seats, 80);
  }
  expect(phase(w)).toBe(DRUM_PHASE.done);
}

describe('the drill in the opening', () => {
  it('sleeps while nobody is near: no bodies, no clocks', () => {
    const w = opening(2);
    run(w, 120, { 0: { moveX: 127 } });
    expect(st(w)[DS.laid]).toBe(0);
    for (const a of [ARCH.drum, ARCH.hung, ARCH.sergeant]) expect(bodies(w, a)).toHaveLength(0);
    expect(w.drum!.arm[DA.angle]).toBe(0);
  });

  it('lays itself out as a wizard comes near, and counts nobody until they are on the floor', () => {
    const w = opening(1, 'yard'), [cx, cy] = drumAt(w);
    expect(out(w, 0)).toBeGreaterThan(BOUT.floorR);
    expect([cx, cy]).toEqual([53, -5]);
    expect(Math.hypot(yardSteps(w)[0] - cx, yardSteps(w)[1] - cy)).toBeCloseTo(BOUT.floorR, 5);
    expect(Math.hypot(orderlyAt(w)[0] - cx, orderlyAt(w)[1] - cy)).toBeLessThan(BOUT.keepR);
    expect(bodies(w, ARCH.drum)).toHaveLength(1);
    expect(bodies(w, ARCH.sergeant)).toHaveLength(1);
    expect(bodies(w, ARCH.hung)).toHaveLength(8);
    expect(remaining(w)).toBe(0);
    expect(drumParty(w)).toEqual([]);
    run(w, T(1));
    expect([phase(w), w.bout!.state[BS.phase], st(w)[DS.entered]]).toEqual([DRUM_PHASE.calm, 0, 0]);
    expect(w.drum!.arm[DA.angle]).toBeGreaterThan(0); // the arms turn for whoever is coming
    walkIn(w, [0]);
    expect(drumParty(w)).toEqual([0]);
    expect(st(w)[DS.entered]).toBe(1);
  });

  for (const n of [1, 4]) {
    it(`plays through once for ${n}, stays stopped, and keeps the sergeant inside the wall`, () => {
      const w = opening(n, 'yard'), seats = Array.from({ length: n }, (_, i) => i);
      playThrough(w, seats);
      for (const i of seats) expect(w.seats.weapon[i]).toBe(EL.sigil);
      run(w, T(DRUM.replay) + T(4));
      expect(drumOver(w)).toBe(true);
      expect(phase(w)).toBe(DRUM_PHASE.done);
      expect(bodies(w, ARCH.hung)).toHaveLength(0);
      const before = hashWorld(w), her = w.bout!.state[BS.her];
      expect(out(w, her)).toBeLessThanOrEqual(BOUT.keepR + 1e-6);
      const at = [w.drum!.state[DS.t], w.bout!.state[BS.t]];
      run(w, T(20));
      expect([w.drum!.state[DS.t], w.bout!.state[BS.t]]).toEqual(at); // nothing of it ticks any more
      expect(hashWorld(w)).not.toBe(before); // (the world itself does)
    }, 30000);
  }

  it('she follows no further out than the wall, to a wizard at the floor\'s edge', () => {
    const w = opening(1, 'yard'), [cx, cy] = drumAt(w);
    walkIn(w, [0]);
    stand(w, 0, 8.5);
    conjure(w);
    let far = 0;
    const p = new Player(0, { answer: 'none' });
    const act = p.act.bind(p);
    p.act = (x) => { put(x, 0, cx + BOUT.floorR - 0.1, cy); return act(x); };
    play(w, [p], () => false, BOUT.startAfter + 12, (x) => { far = Math.max(far, out(x, x.bout!.state[BS.her])); });
    expect(far).toBeGreaterThan(BOUT.keepR - 0.5);
    expect(far).toBeLessThanOrEqual(BOUT.keepR + 1e-6);
  });

  it('leaves a friend in the court their blade, their fire and the count', () => {
    const w = opening(2, 'yard');
    court(w, 1);
    walkIn(w, [0]);
    conjure(w, [0, 1]);
    stand(w, 0, 8.5);
    expect(drumCounted(w)).toEqual([0]);
    expect(play(w, [new Player(0)], loose, 200)).toBe(true);
    expect(w.seats.weapon[0]).toBe(0);
    expect(w.seats.weapon[1]).toBe(EL.sigil);
    expect(st(w)[DS.need]).toBe(DRUM.cracks);
  });

  it('nudges a friend on the floor only; in the court a blow lands as anywhere', () => {
    const w = opening(2, 'yard');
    const swing = (place: () => void): number => {
      place();
      const hp = w.bodies.hp[1];
      strike(w, 0, [w.bodies.x[1], w.bodies.y[1]]);
      return hp - w.bodies.hp[1];
    };
    court(w, 0); court(w, 1);
    conjure(w, [0, 1]);
    expect(swing(() => { court(w, 0); put(w, 1, w.bodies.x[0] + 1.2, w.bodies.y[0]); })).toBeGreaterThan(0);
    expect(swing(() => { stand(w, 0, 9); stand(w, 1, 10.2); })).toBe(0);
  });

  it('gives a late joiner the same yard: stopped if it has stopped, not counted from outside it', () => {
    const w = opening(1, 'yard');
    walkIn(w, [0]);
    stand(w, 0, 8.5);
    step(w, inputs({ 1: { buttons: BTN.join } }));
    run(w, 2);
    expect(w.seats.active[1]).toBe(1);
    expect(drumParty(w)).toEqual([0]);
    const done = opening(1, 'infirmary');
    step(done, inputs({ 1: { buttons: BTN.join } }));
    put(done, 1, ...yardSteps(done));
    run(done, 70, { 1: { moveY: -127 } });
    expect(drumOver(done)).toBe(true);
    expect(bodies(done, ARCH.drum)).toHaveLength(1);
    expect(bodies(done, ARCH.hung)).toHaveLength(0);
    conjure(done, [1]);
    stand(done, 1, 2.6);
    heavy(done, [1]);
    expect([phase(done), st(done)[DS.cracks]]).toEqual([DRUM_PHASE.done, 0]);
  });

  it('is stopped from the start at every checkpoint from the infirmary on, and not before', () => {
    const stopped = (checkpoint?: string) => drumOver(opening(1, checkpoint));
    for (const c of ['infirmary', 'infirmary-free', 'infirmary-lit', 'ambush', 'battery', 'battery-repair']) expect(stopped(c), c).toBe(true);
    for (const c of [undefined, 'court', 'yard', 'freeplay']) expect(stopped(c), String(c)).toBe(false);
  });

  it('is over once someone reaches the infirmary who never entered it, and the infirmary starts as normal', () => {
    const w = opening(1);
    well(w, 0);
    run(w, 2);
    expect(drumOver(w)).toBe(true);
    expect(w.inf!.state[0]).toBe(1); // its knots are laid
    put(w, 0, ...yardSteps(w));
    walkIn(w, [0]);
    expect([st(w)[DS.laid], phase(w)]).toEqual([1, DRUM_PHASE.done]);
    expect(bodies(w, ARCH.hung)).toHaveLength(0);
  });

  it('runs one beat at a time: an entered yard holds the well shut and has 30 s left; left empty, it ends', () => {
    const w = opening(2, 'yard');
    walkIn(w, [0]);
    stand(w, 0, 8.5);
    conjure(w);
    well(w, 1);
    run(w, 2);
    expect(drumOver(w)).toBe(false);
    expect(w.bout!.state[BS.lit]).toBeGreaterThanOrEqual(T(BOUT.afterBlade - GATE_YARD.hurry));
    // a knot of the well takes no blow while the drill runs
    const knot = bodies(w, ARCH.vine).find((i) => w.mode.struck!(w, 1, i, {} as never) === 'skip');
    expect(knot).toBeDefined();
    expect(play(w, [new Player(0, { answer: 'none' })], loose, GATE_YARD.hurry + 8)).toBe(true);

    const e = opening(1, 'yard');
    walkIn(e, [0]);
    well(e, 0); // the walk down takes more than BOUT.floorFor s
    run(e, T(BOUT.floorFor) - 30);
    expect(drumOver(e)).toBe(false);
    run(e, 60);
    expect(drumOver(e)).toBe(true);
  });

  it('never leaves a wizard at the well behind an idle friend, or a drill that drags on', () => {
    const idle = opening(2, 'yard');
    walkIn(idle, [0]);
    stand(idle, 0, 8.5);
    conjure(idle);
    well(idle, 1);
    run(idle, T(BOUT.inputFor) + 10); // seat 0 stands on the floor and presses nothing
    expect(drumOver(idle)).toBe(true);
    expect(wellHeld(idle)).toBe(false);

    const slow = opening(2, 'yard');
    walkIn(slow, [0]);
    stand(slow, 0, 8.5);
    conjure(slow);
    well(slow, 1);
    for (let t = 0; t < T(GATE_YARD.wait) + 10; t++) { court(slow, 0); stand(slow, 0, 12); step(slow, inputs({ 0: { moveX: t & 1 ? 1 : -1 } })); }
    expect(drumOver(slow)).toBe(true);
  });

  it('leaves the sergeant quiet in a yard that was skipped', () => {
    const w = opening(1);
    well(w, 0);
    run(w, 2);
    expect([w.bout!.state[BS.phase], w.bout!.state[BS.target], w.bout!.state[BS.glanceT]]).toEqual([BOUT_PHASE.clear, -1, 0]);
  });

  it('waits while nobody who counts is at it', () => {
    const w = opening(1, 'yard');
    walkIn(w, [0]);
    conjure(w);
    stand(w, 0, 8.5);
    run(w, T(3));
    court(w, 0);
    run(w, T(BOUT.floorFor) + 2);
    const clocks = [w.bout!.state[BS.lit], w.bout!.state[BS.t], st(w)[DS.t]];
    run(w, T(60), { 0: { moveX: 1 } });
    expect([w.bout!.state[BS.lit], w.bout!.state[BS.t], st(w)[DS.t]]).toEqual(clocks);
    expect(phase(w)).toBe(DRUM_PHASE.calm);
  });

  it('lies a fainted wizard down on the floor only, even once the battery\'s fight runs', () => {
    const w = opening(1, 'yard');
    walkIn(w, [0]);
    stand(w, 0, 9);
    w.enc.state[0] = 1; w.enc.state[1] = BSTEP.repair;
    run(w, 10);
    w.bodies.hp[0] = 0;
    step(w, inputs({}));
    expect(w.bodies.downed[0]).toBe(0);
    expect(w.drum!.faintT[0]).toBeGreaterThan(0);
    expect(remaining(w)).toBe(0);
  });

  it('rolls back and replays to the same bytes, from asleep through the fight', () => {
    const w = opening(2);
    const s = snapshot(w);
    const go = () => {
      put(w, 0, ...yardSteps(w)); put(w, 1, ...yardSteps(w));
      walkIn(w, [0, 1]);
      atBrass(w, [0, 1]);
      conjure(w, [0, 1]);
      for (let t = 0; t < T(30); t++) step(w, inputs({ 0: { ...NO_INPUT, ...aimDrum(w, 0), buttons: t % 60 < 30 ? BTN.force : 0 } }));
      return hashWorld(w);
    };
    const first = go();
    restore(w, s);
    expect(go()).toBe(first);
  });
});
