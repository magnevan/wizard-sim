// The sergeant's lesson (yard-lesson.ts) in the practice room, played by scripted players with real inputs.
import { describe, expect, it } from 'vitest';
import {
  BOUT, BOUT_PHASE, BOUT_SEAT, BRAM, BS, BTN, DID, DRUM, DRUM_PHASE, DS, EL, NO_INPUT, T, YARD_LESSON, captionNow, drumAt, hashWorld, hopsOf, restore, snapshot, step, stepOver, unasked,
  type World,
} from '../src';
import { aimAt, conjure, drum, heavy, inputs, phase, put, run, stand, strike } from './drum-play';
import { bp, fromHer, her, lesson, play, type Way } from './lesson-play';

const done = (w: World): boolean => phase(w) === DRUM_PHASE.done;
/** The lines said, in order, and when (s). */
const listen = (said: [string, number][]) => (w: World): void => { const key = captionNow(w, [0, 1, 2, 3])?.key; if (key && said.at(-1)?.[0] !== key) said.push([key, w.clock[0] / 60]); };
/** Past the drum, with her calling them over: `n` wizards on the floor with the lesson's first steps behind them. */
function stopped(n = 1): World {
  const w = drum(n);
  conjure(w, Array.from({ length: n }, (_, i) => i));
  w.drum!.did.fill(DID.blade | DID.strike | DID.fold);
  w.drum!.state[DS.phase] = DRUM_PHASE.brake; w.drum!.state[DS.fight] = T(DRUM.stopAt) - 1;
  for (let i = 0; i < n; i++) stand(w, i, 9, 0.25 + i * 0.02);
  run(w, 2);
  expect(phase(w)).toBe(DRUM_PHASE.split);
  return w;
}
/** Side by side in front of her. */
const upTo = (w: World, i: number, k = 0): void => put(w, i, her(w)[0] - 2.2, her(w)[1] + 0.4 + k);

describe('the lesson, played', () => {
  it('one who reads it: each step on its own line, in order, and over with the second hop', () => {
    const { w, bots } = lesson(['reads']), said: [string, number][] = [];
    expect(play(w, bots, done, 80, listen(said))).toBe(true);
    run(w, 5); listen(said)(w);
    expect(said.map(([k]) => k)).toEqual(['dangerous', 'hitOne', 'many', 'notRight', 'hitMiddle', 'comeHere', 'thatllDo']);
    expect(hopsOf(w, 0)).toBe(YARD_LESSON.hops);
    expect(w.bodies.hp[0]).toBeGreaterThan(50);
  });

  it('nothing hurts anybody until the drum runs wild, a couple of seconds after the Sweep', () => {
    const { w, bots } = lesson(['reads', 'reads']);
    expect(play(w, bots, (x) => phase(x) === DRUM_PHASE.wild, 60, (x) => { for (const i of [0, 1]) expect(x.bodies.hp[i]).toBe(x.bodies.maxHp[i]); })).toBe(true);
    expect(DRUM.breaking).toBeGreaterThanOrEqual(2);
  });

  for (const [name, ways, most] of [
    ['one who knows the moves', ['knows'], 35], ['four', ['reads', 'reads', 'reads', 'reads'], 60],
    ['one who never hops', ['stands'], 90], ['one who will not go up to her', ['shy'], 75], ['one with an idle friend', ['reads', 'away'], 90],
  ] as [string, Way[], number][]) it(`comes to an end for ${name}`, () => {
    const { w, bots } = lesson(ways);
    expect(play(w, bots, done, most)).toBe(true);
    ways.forEach((way, i) => expect(hopsOf(w, i) === YARD_LESSON.hops).toBe(way === 'reads' || way === 'knows'));
  });

  it('gives a friend YARD_LESSON.wait s after the first to do a step, and goes on without them', () => {
    const w = drum(2), did = w.drum!.did;
    did[0] = DID.blade;
    run(w, T(YARD_LESSON.wait) - 2);
    expect([stepOver(w, 'blade'), stepOver(w, 'strike')]).toEqual([false, false]);
    run(w, 4);
    expect(stepOver(w, 'blade')).toBe(true);
    did[0] |= DID.strike; did[1] = DID.strike;
    expect(stepOver(w, 'strike')).toBe(true); // both have: no wait
    did.fill(0); run(w, 2);
    expect(stepOver(w, 'blade')).toBe(false); // whoever had done it has gone: no old clock counts
  });

  it('lets one who knows it skip her words, and waits as long as it takes for one who does nothing', () => {
    const { w, bots } = lesson(['knows'], 0.3), said: [string, number][] = [];
    expect(play(w, bots, (x) => phase(x) === DRUM_PHASE.breaking, 8, listen(said))).toBe(true);
    expect(said.map(([k]) => k)).toEqual(['dangerous']);
    const idle = drum();
    run(idle, T(120));
    expect(phase(idle)).toBe(DRUM_PHASE.calm);
  });

  it('is set off by the last wizard’s Sweep, or the first after sweptFor s', () => {
    const { w, bots } = lesson(['knows', 'knows'], 1.5);
    expect(play(w, bots, (x) => !!(x.drum!.did[0] & DID.fold), 20)).toBe(true);
    expect(phase(w)).toBe(DRUM_PHASE.calm);
    expect(play(w, bots, (x) => phase(x) === DRUM_PHASE.breaking, 25)).toBe(true);
    expect(w.drum!.did[1] & DID.fold).toBeTruthy();

    const slow = lesson(['knows', 'away']);
    expect(play(slow.w, slow.bots, (x) => x.drum!.state[DS.swept] > 0, 20)).toBe(true);
    const t0 = slow.w.clock[0];
    expect(play(slow.w, slow.bots, (x) => phase(x) === DRUM_PHASE.breaking, 25)).toBe(true);
    expect((slow.w.clock[0] - t0) / 60).toBeGreaterThanOrEqual(DRUM.sweptFor);
  });
});

describe('the sergeant', () => {
  it('shows the Sweep once, after she has said so, and touches nobody', () => {
    const { w, bots } = lesson(['reads']);
    let spins = 0, was = -1;
    const at = her(w);
    play(w, bots, (x) => phase(x) === DRUM_PHASE.breaking, 40, (x) => { if (bp(x) === BOUT_PHASE.spin && was !== BOUT_PHASE.spin) { spins++; expect(captionNow(x, [0])).toBeUndefined(); } was = bp(x); expect(her(x)).toEqual(at); });
    expect(spins).toBe(1);
    // over the head of one who won't step back
    const near = drum();
    conjure(near); near.drum!.did[0] = DID.blade | DID.strike;
    const keep = () => upTo(near, 0);
    for (let t = 0; t < T(20) && bp(near) !== BOUT_PHASE.spin; t++) { keep(); run(near, 1, { 0: { moveX: t & 1 ? 1 : -1 } }); }
    expect(bp(near)).toBe(BOUT_PHASE.spin);
    for (let t = 0; t < T(2); t++) { keep(); run(near, 1); }
    expect(near.bodies.hp[0]).toBe(near.bodies.maxHp[0]);
  });

  it('raises the maul only for one who has walked up, once she has done speaking, and longer the first time', () => {
    const w = stopped(), long: number[] = [];
    run(w, T(12));
    expect(bp(w)).toBe(BOUT_PHASE.wait);
    upTo(w, 0);
    for (let n = 0; n < 2; n++) {
      while (bp(w) !== BOUT_PHASE.raise) { upTo(w, 0); run(w, 1); expect(captionNow(w, [0])).toBeUndefined(); }
      let t = 0;
      while (bp(w) === BOUT_PHASE.raise) { run(w, 1); t++; }
      long.push(t / 60);
      run(w, T(0.2)); run(w, 1, { 0: { ...aimAt(w, 0, ...her(w)), buttons: BTN.weapon } });
      while (bp(w) === BOUT_PHASE.swing) run(w, 1);
      expect(hopsOf(w, 0)).toBe(n + 1);
    }
    expect(long[0]).toBeCloseTo(YARD_LESSON.raiseLong, 1);
    expect(long[1]).toBeCloseTo(YARD_LESSON.raise, 1);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
  });

  it('knocks back one who misses it, for a little, says Again, and waits for them to come back', () => {
    const w = stopped();
    run(w, T(8));
    upTo(w, 0);
    while (bp(w) !== BOUT_PHASE.lean) run(w, 1);
    expect(w.bodies.maxHp[0] - w.bodies.hp[0]).toBe(BOUT.dmg);
    run(w, 30);
    expect(fromHer(w, 0)).toBeGreaterThan(YARD_LESSON.near);
    expect(captionNow(w, [0])?.key).toBe('again');
    run(w, T(6));
    expect([bp(w), hopsOf(w, 0)]).toEqual([BOUT_PHASE.wait, 0]);
  });

  it('hits nobody she gave no warning: one who has learned it, or who walks in as it falls', () => {
    const w = stopped(3);
    run(w, T(8));
    w.bout!.seat[1] |= BOUT_SEAT.once | BOUT_SEAT.twice; // (only now: the wait for the others counts from here)
    upTo(w, 0); upTo(w, 1, 1);
    while (bp(w) !== BOUT_PHASE.swing) run(w, 1);
    run(w, 10); upTo(w, 2, -1);
    while (bp(w) !== BOUT_PHASE.lean) run(w, 1);
    expect([0, 1, 2].map((i) => w.bodies.maxHp[i] - w.bodies.hp[i])).toEqual([BOUT.dmg, 0, 0]);
  });

  it('never empties a wizard, however often she meets them', () => {
    const w = stopped();
    w.bodies.hp[0] = 2;
    run(w, T(8)); upTo(w, 0);
    while (bp(w) !== BOUT_PHASE.lean) run(w, 1);
    expect([w.bodies.hp[0], w.bodies.down[0]]).toEqual([1, 0]);
  });

  it('takes the maul down again if they walk off before it falls', () => {
    const w = stopped();
    run(w, T(8)); upTo(w, 0);
    while (bp(w) !== BOUT_PHASE.raise) run(w, 1);
    stand(w, 0, 9);
    const seen = new Set<number>();
    for (let t = 0; t < T(4); t++) { run(w, 1); seen.add(bp(w)); }
    expect(seen.has(BOUT_PHASE.swing)).toBe(false);
    expect(bp(w)).toBe(BOUT_PHASE.wait);
  });

  it('swings at two at once, and gives a newcomer the whole of their own warning', () => {
    const w = stopped(2);
    run(w, T(8)); upTo(w, 0); upTo(w, 1, 1);
    while (bp(w) !== BOUT_PHASE.swing) run(w, 1);
    run(w, 15); run(w, 1, { 0: { ...aimAt(w, 0, ...her(w)), buttons: BTN.weapon }, 1: { ...aimAt(w, 1, ...her(w)), buttons: BTN.weapon } });
    while (bp(w) === BOUT_PHASE.swing) run(w, 1);
    expect([hopsOf(w, 0), hopsOf(w, 1)]).toEqual([1, 1]);

    const n = stopped(2);
    run(n, T(8)); upTo(n, 0);
    while (bp(n) !== BOUT_PHASE.raise) run(n, 1);
    run(n, T(1.5)); upTo(n, 1, 1);
    let t = 0;
    while (bp(n) === BOUT_PHASE.raise) { run(n, 1); t++; }
    expect(t / 60).toBeGreaterThan(YARD_LESSON.raiseLong - 0.1);
  });

  it('is a wall to every blow', () => {
    const w = stopped();
    upTo(w, 0);
    const at = her(w), slot = w.bout!.state[BS.her];
    heavy(w, [0]); strike(w, 0, at);
    expect([her(w), w.bodies.hp[slot]]).toEqual([at, w.bodies.maxHp[slot]]);
  });
});

describe('the rest of the yard', () => {
  it('sits the old soldier up where he fell once it stops, and stands him up as the room starts over', () => {
    const { w, bots } = lesson(['reads']);
    expect(w.bout!.state[BS.bram]).toBe(BRAM.stand);
    play(w, bots, (x) => phase(x) === DRUM_PHASE.wild, 60);
    expect(w.bout!.state[BS.bram]).toBe(BRAM.down);
    play(w, bots, done, 60);
    expect(w.bout!.state[BS.bram]).toBe(BRAM.sit);
    run(w, T(DRUM.replay) + 5);
    expect([phase(w), w.bout!.state[BS.bram], hopsOf(w, 0)]).toEqual([DRUM_PHASE.calm, BRAM.stand, 0]);
    expect(play(w, bots, done, 80)).toBe(true); // and the whole of it can be played again
  });

  it('keeps no keys from anybody in the practice room', () => expect(unasked(drum(), 0)).toBe(false));

  it('rolls back and replays to the same bytes, from the first blade to the last hop', () => {
    const w = drum(2);
    const s = snapshot(w);
    const go = (): number => {
      const { bots } = lesson(['reads', 'knows']), at: number[] = [];
      for (let t = 0; t < T(45); t++) { step(w, inputs(Object.fromEntries(bots.map((p) => [p.seat, { ...NO_INPUT, ...p.act(w) }])))); at.push(phase(w)); }
      expect(at).toContain(DRUM_PHASE.done);
      return hashWorld(w);
    };
    const first = go();
    restore(w, s);
    expect(go()).toBe(first);
    expect(w.seats.weapon[0]).toBe(EL.sigil);
    expect(drumAt(w)).toHaveLength(2);
  });
});
