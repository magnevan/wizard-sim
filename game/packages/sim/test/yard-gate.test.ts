// The drill in the guards' yard (yard-gate.ts), in the opening's one world, played with real inputs.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BOUT, BOUT_PHASE, BRAM, BS, BSTEP, BTN, DA, DRUM, DRUM_PHASE, DS, EL, GATE_YARD, GS, KIND, LINE, MAX_BODIES, NO_INPUT, OLD, PATIENTS, PT, T, captionNow, createWorld,
  drumAt, drumCounted, drumOver, drumParty, hashWorld, lineAt, markerOf, orderlyAt, restore, snapshot, speakerAt, step, wellHeld, wellKnot, yardSteps, type World,
} from '../src';
import { remaining } from '../src/encounter';
import { aimDrum, conjure, heavy, inputs, phase, put, run, stand, strike } from './drum-play';
import { LineBot, bp, done, her, lineBots, loose, playLine, type Way } from './line-play';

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
/** From the steps: in, a blade each, the exercise played out, then a Heavy each at the drum until it stops. */
function playThrough(w: World, seats: number[]): void {
  walkIn(w, seats);
  conjure(w, seats);
  expect(playLine(w, lineBots(seats.map(() => 'bars')), loose, 60)).toBe(true);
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
    expect([phase(w), w.bout!.state[BS.show], st(w)[DS.entered]]).toEqual([DRUM_PHASE.calm, 1, 0]);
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

  it('has the exercise going on for whoever is still on their way, and stopped by the first to come down to the line', () => {
    const w = opening(1, 'yard'), seen = new Set<number>(), lines = new Set<string>();
    playLine(w, [], () => false, 25, (x) => { seen.add(bp(x)); const l = captionNow(x, [0]); if (l) lines.add(l.key); });
    expect([...seen]).toEqual(expect.arrayContaining([BOUT_PHASE.swing, BOUT_PHASE.thrown, BOUT_PHASE.tap]));
    expect([...lines]).toEqual(['goneBram']);
    expect([w.bout!.state[BS.show], st(w)[DS.entered], w.bout!.state[BS.raised]]).toEqual([1, 0, 0]);
    walkIn(w, [0]);
    expect(w.bout!.state[BS.show]).toBe(0);
    run(w, T(1));
    expect(captionNow(w, [0])?.key).toBe('gateLine');
  });

  /** Seconds from the first step onto the floor to the drum breaking loose. */
  const timed = (ways: Way[], seconds = 100): { w: World; s: number; far: number } => {
    const w = opening(ways.length, 'yard'), seats = ways.map((_, i) => i);
    walkIn(w, seats);
    const t0 = w.clock[0];
    conjure(w, seats);
    let far = 0;
    expect(playLine(w, lineBots(ways), loose, seconds, (x) => { far = Math.max(far, out(x, x.bout!.state[BS.her])); })).toBe(true);
    return { w, s: (w.clock[0] - t0) / 60, far };
  };
  for (const [name, ways, max, throws] of [
    ['one who bars her way', ['bars'], 30, LINE.throws], ['four who do', ['bars', 'bars', 'bars', 'bars'], 45, 4],
    ['one who stands there', ['stands'], 80, 0], ['one who only hits straw', ['straw'], 80, 0], ['one who only hits her from behind', ['behind'], 85, 0],
  ] as [string, Way[], number, number][]) {
    it(`breaks loose in time for ${name}`, () => {
      const { w, s, far } = timed(ways);
      expect(s).toBeLessThan(max);
      expect(w.bout!.state[BS.throws]).toBe(throws);
      if (throws) ways.forEach((_, i) => expect(done(w, i)).toBe(true));
      expect(far).toBeLessThanOrEqual(BOUT.keepR + 1e-6);
    });
  }

  it('reaches the line at either end of it, inside the wall, and taps', () => {
    for (const end of [-1, 1]) {
      const w = opening(1, 'yard'), [lx, ly] = lineAt(w), x0 = lx + end * LINE.half;
      walkIn(w, [0]);
      conjure(w);
      put(w, 0, x0, ly - 1);
      const bot = new LineBot(0, 'stands', end * LINE.half);
      expect(playLine(w, [bot], (x) => bp(x) === BOUT_PHASE.open, 30)).toBe(true); // they were in her way
      expect(playLine(w, [bot], (x) => bp(x) === BOUT_PHASE.tap, 15)).toBe(true);
      expect(out(w, w.bout!.state[BS.her])).toBeLessThanOrEqual(BOUT.keepR);
    }
  });

  it('has a wizard who steps in and then presses nothing swung at, then waits for them', () => {
    const w = opening(1, 'yard'), [lx, ly] = lineAt(w);
    walkIn(w, [0]);
    conjure(w);
    put(w, 0, lx, ly - 0.8);
    step(w, inputs({ 0: { moveX: 1 } }));
    expect(playLine(w, [], (x) => bp(x) === BOUT_PHASE.open, 20)).toBe(true);
    playLine(w, [], () => false, 90);
    expect([phase(w), bp(w)]).toEqual([DRUM_PHASE.calm, BOUT_PHASE.wait]);
    expect(playLine(w, lineBots(['bars']), loose, 40)).toBe(true);
  });

  it('has the old soldier in one place throughout: showing it, by the wall, knocked down, sat there, then at the well', () => {
    const w = opening(1, 'yard'), bt = w.bout!, does = () => bt.state[BS.bram], jumps: number[] = [];
    let at = speakerAt(w, 'oldSoldier')!;
    const watch = () => { const to = speakerAt(w, 'oldSoldier')!; const d = Math.hypot(to[0] - at[0], to[1] - at[1]); if (d > 0.3) jumps.push(d); at = to; };
    playLine(w, [], () => false, 20, watch);
    walkIn(w, [0]); watch(); at = speakerAt(w, 'oldSoldier')!; jumps.length = 0;
    conjure(w); at = speakerAt(w, 'oldSoldier')!;
    playLine(w, lineBots(['bars']), loose, 60, watch);
    playLine(w, [], (x) => phase(x) === DRUM_PHASE.wild, 10, watch);
    run(w, 1);
    expect(does()).toBe(BRAM.down);
    const there = new LineBot(0, 'stands'); // (the drum waits for somebody at the keys)
    playLine(w, [there], (x) => phase(x) === DRUM_PHASE.done, DRUM.stopAt + 5, watch);
    run(w, 1);
    expect(does()).toBe(BRAM.sit);
    expect(jumps).toEqual([]);
    const sat = speakerAt(w, 'oldSoldier');
    run(w, T(DRUM.replay + 5));
    expect([drumOver(w), speakerAt(w, 'oldSoldier')]).toEqual([true, sat]);
    w.inf!.phase[OLD] = PT.down;
    expect(speakerAt(w, 'oldSoldier')).toBeUndefined();
  });

  it('keeps him in the yard while its drill runs, though a friend is at the well already', () => {
    const w = opening(2, 'yard');
    walkIn(w, [0]);
    conjure(w);
    well(w, 1);
    run(w, T(1), { 0: { moveX: 1 } });
    expect([wellHeld(w), w.inf!.phase[OLD]]).toEqual([true, PT.away]);
    expect(speakerAt(w, 'oldSoldier')).toEqual([w.bout!.at[0], w.bout!.at[1]]);
    playLine(w, lineBots(['bars']), loose, 60);
    w.drum!.state[DS.phase] = DRUM_PHASE.done; w.drum!.state[DS.t] = T(DRUM.replay);
    run(w, 2);
    expect(w.inf!.phase[OLD]).toBe(PT.away); // seat 0 would see him go
    put(w, 0, ...yardSteps(w)); w.bodies.y[0] += 40;
    run(w, 2);
    expect(w.inf!.phase[OLD]).toBe(PT.away); // and seat 1 would see him come
    const x = w.bodies.x[1];
    w.bodies.x[1] = x - 58;
    run(w, 2);
    expect(w.inf!.phase[OLD]).toBe(PT.down);
  });

  it('has him on his stretcher by the well\'s last knot, though a friend was left behind in the yard', () => {
    const w = opening(2, 'yard');
    walkIn(w, [0]);
    conjure(w);
    well(w, 1);
    run(w, T(GATE_YARD.wait) + T(BOUT.floorFor));
    expect([wellHeld(w), w.inf!.phase[OLD]]).toEqual([false, PT.away]);
    for (let t = 0; t < MAX_BODIES; t++) if (wellKnot(w, t)) w.bodies.hp[t] = 0;
    run(w, 5);
    expect(w.inf!.phase[OLD]).toBe(PT.down);
  });

  it('puts whoever was saved back by the well at once, though a friend is still in the yard', () => {
    const w = createWorld(7, 2, { room: 'opening', checkpoint: 'infirmary' }), k = PATIENTS.findIndex((p) => p.sinking);
    w.party!.saved[k] = 1;
    put(w, 0, ...yardSteps(w)); well(w, 1);
    run(w, 2);
    expect(w.inf!.phase[k]).toBe(PT.safe);
  });

  it('is over when nobody is left to run it', () => {
    const w = opening(1);
    w.battery!.guard[GS.came] = 1;
    put(w, 0, ...yardSteps(w));
    run(w, 3);
    expect([drumOver(w), wellHeld(w), w.bout!.state[BS.bram]]).toEqual([true, false, BRAM.sit]);
  });

  it('has him sat by the wall already in a yard that was over before anyone came', () => {
    const w = opening(1, 'infirmary');
    put(w, 0, ...yardSteps(w));
    run(w, 3);
    expect([w.bout!.state[BS.bram], bp(w), w.bout!.state[BS.show]]).toEqual([BRAM.sit, BOUT_PHASE.clear, 0]);
    expect(speakerAt(w, 'oldSoldier')).toBeUndefined(); // this start has him at the well by now
    w.inf!.phase[OLD] = PT.away;
    expect(speakerAt(w, 'oldSoldier')).toEqual([w.bout!.at[0], w.bout!.at[1]]);
    expect(Math.hypot(...her(w).map((v, k) => v - drumAt(w)[k]) as [number, number])).toBeCloseTo(Math.hypot(LINE.startX, LINE.startY), 1);
  });

  it('leaves a friend in the court their blade, their fire and the count', () => {
    const w = opening(2, 'yard');
    court(w, 1);
    walkIn(w, [0]);
    conjure(w, [0, 1]);
    stand(w, 0, 8.5);
    expect(drumCounted(w)).toEqual([0]);
    expect(playLine(w, lineBots(['bars']), loose, 60)).toBe(true);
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
    expect(w.bout!.state[BS.raised]).toBeGreaterThanOrEqual(T(LINE.limit - GATE_YARD.hurry));
    // a knot of the well takes no blow while the drill runs
    const knot = bodies(w, ARCH.vine).find((i) => w.mode.struck!(w, 1, i, {} as never) === 'skip');
    expect(knot).toBeDefined();
    expect(playLine(w, lineBots(['hops']), loose, GATE_YARD.hurry + 8)).toBe(true);
    expect(drumOver(w)).toBe(false);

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

  it('waits while nobody who counts is at it, the sergeant at her place', () => {
    const w = opening(1, 'yard');
    walkIn(w, [0]);
    conjure(w);
    stand(w, 0, 8.5);
    run(w, T(3));
    put(w, 0, ...yardSteps(w)); // off the floor, near enough to see it
    w.bodies.y[0] += 6;
    run(w, T(BOUT.floorFor) + 2);
    const clocks = [w.bout!.state[BS.lit], w.bout!.state[BS.taps], st(w)[DS.t]];
    for (let k = 0; k < 60; k++) { run(w, 30, { 0: { moveX: 40 } }); run(w, 30, { 0: { moveX: -40 } }); }
    expect([w.bout!.state[BS.lit], w.bout!.state[BS.taps], st(w)[DS.t]]).toEqual(clocks);
    expect(bp(w)).toBe(BOUT_PHASE.wait);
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
      conjure(w, [0, 1]);
      expect(playLine(w, lineBots(['bars', 'bars']), loose, 60)).toBe(true);
      expect(playLine(w, [], (x) => phase(x) === DRUM_PHASE.wild, 10)).toBe(true);
      atBrass(w, [0, 1]);
      conjure(w, [0, 1]);
      for (let t = 0; t < T(20); t++) step(w, inputs({ 0: { ...NO_INPUT, ...aimDrum(w, 0), buttons: t % 60 < 30 ? BTN.force : 0 } }));
      return hashWorld(w);
    };
    const first = go();
    restore(w, s);
    expect(go()).toBe(first);
  });
});
