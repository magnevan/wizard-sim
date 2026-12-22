// The sergeant's bout (bout.ts) in the practice room (bout-play.ts boutDrum), from calm to the drum breaking loose, played with real inputs.
import { describe, expect, it } from 'vitest';
import {
  BOUT, BOUT_PHASE, BOUT_SEAT, BS, DRUM, DRUM_PHASE, DS, EV, T, drumAt, hashWorld, restore, snapshot, step, thrustTime,
  type World,
} from '../src';
import { Player, boutDrum as drum, bp, clock, done, gap, her, loose, play } from './bout-play';
import { conjure, foldCalm, inputs, phase, put, run, stand } from './drum-play';

/** A yard with blades lit and seat 0's pair just felled, so she starts. */
function yard(n: number): { w: World; players: Player[] } {
  const w = drum(n), seats = Array.from({ length: n }, (_, i) => i);
  conjure(w, seats);
  foldCalm(w, 0);
  seats.forEach((i) => stand(w, i, 8.5 + (i % 2), 0.25 + (i - (n - 1) / 2) * 0.05));
  return { w, players: seats.map((i) => new Player(i)) };
}
const opening = (w: World) => bp(w) === BOUT_PHASE.open;
const raising = (w: World) => bp(w) === BOUT_PHASE.raise;

describe('the sergeant', () => {
  it('stands by until a pair has been felled', () => {
    const w = drum();
    conjure(w);
    const at = her(w);
    run(w, 120, { 0: { moveX: 1 } });
    expect(bp(w)).toBe(BOUT_PHASE.wait);
    expect(her(w)).toEqual(at);
    foldCalm(w, 0);
    run(w, 2, { 0: { moveX: 1 } });
    expect(bp(w)).not.toBe(BOUT_PHASE.wait);
  });

  it('starts BOUT.startAfter s after the first lit blade though no pair falls', () => {
    const w = drum();
    conjure(w);
    stand(w, 0, 9);
    const p = [new Player(0)];
    play(w, p, (x) => clock(x, BS.lit) > BOUT.startAfter - 1);
    expect(bp(w)).toBe(BOUT_PHASE.wait);
    play(w, p, (x) => bp(x) !== BOUT_PHASE.wait, 3);
    expect(clock(w, BS.lit)).toBeCloseTo(BOUT.startAfter, 1);
  });

  it('solo, from calm to break-loose: the first swing is slow, a hop avoids it, a Heavy in the opening ends it', () => {
    const { w, players } = yard(1);
    expect(play(w, players, raising)).toBe(true);
    expect(w.bout!.state[BS.dur]).toBe(T(BOUT.raiseFirst));
    const hp = w.bodies.hp[0];
    expect(play(w, players, opening)).toBe(true);
    expect(w.bodies.hp[0]).toBe(hp);
    expect(w.bout!.seat[0] & BOUT_SEAT.hopOk).toBeTruthy();
    expect(w.bout!.state[BS.dur]).toBe(T(BOUT.openLong));
    expect(play(w, players, (x) => done(x, 0), 4)).toBe(true);
    expect(w.bout!.seat[0] & BOUT_SEAT.heavyOk).toBeTruthy();
    let knelt = 0, lifting = 0;
    expect(play(w, players, loose, 12, (x) => { knelt += +(bp(x) === BOUT_PHASE.kneel); lifting += +(bp(x) === BOUT_PHASE.lift); })).toBe(true);
    expect(knelt / 60).toBeCloseTo(BOUT.kneel, 1);
    expect(lifting / 60).toBeCloseTo(BOUT.lift, 1);
    expect(phase(w)).toBe(DRUM_PHASE.still);
    expect(clock(w, BS.lit)).toBeLessThan(20);
  });

  it('walking out of the swing fails: it puts you down until she is ready again, for BOUT.dmg', () => {
    const { w, players } = yard(1);
    players[0].how = { flees: true, hops: false };
    play(w, players, raising);
    const hp = w.bodies.hp[0];
    let walked = 0, x = w.bodies.x[0], y = w.bodies.y[0], low = hp; // walking away may end in the orderly's light, which heals a tick's worth at once
    play(w, players, opening, 8, () => { walked += Math.hypot(w.bodies.x[0] - x, w.bodies.y[0] - y); x = w.bodies.x[0]; y = w.bodies.y[0]; low = Math.min(low, w.bodies.hp[0]); });
    expect(walked).toBeGreaterThan(4);
    expect(hp - low).toBeGreaterThan(BOUT.dmg - 1);
    expect(hp - low).toBeLessThanOrEqual(BOUT.dmg);
    expect(w.bodies.down[0]).toBeGreaterThanOrEqual(w.bout!.state[BS.dur] - 2);
    // and the next raise is the quick one
    players[0].how = {};
    play(w, players, raising);
    expect(w.bout!.state[BS.dur]).toBe(T(BOUT.raise));
    expect(w.bodies.down[0]).toBe(0);
  });

  it('a Heavy outside an opening and a Strike inside one ring off', () => {
    const { w, players } = yard(1);
    play(w, players, raising);
    // a Heavy into the raised maul
    let rang = false;
    for (let t = 0; t < 30; t++) {
      step(w, inputs({ 0: { ...players[0].act(w), buttons: t < 20 ? 1 : 0 } }));
      rang ||= w.events.some((e) => e.kind === 'note' && e.ev === EV.boutRing && e.who === 0);
    }
    expect(rang).toBe(true);
    expect(done(w, 0)).toBe(false);
    players[0].how = { answer: 'strike' };
    let glanced = false;
    play(w, players, opening);
    play(w, players, (x) => !opening(x), 5, (x) => { glanced ||= x.bout!.state[BS.glanceT] > 0; });
    expect(glanced).toBe(true);
    expect(done(w, 0)).toBe(false);
    expect(w.bodies.hp[w.bout!.state[BS.her]]).toBe(w.bodies.maxHp[w.bout!.state[BS.her]]);
    expect(loose(w)).toBe(false);
  });

  it('swings at everyone in reach, not only at whoever she goes for', () => {
    const { w, players } = yard(2);
    play(w, players, raising);
    const other = 1 - w.bout!.state[BS.target];
    players[other].how = { hops: false };
    let hit = false;
    play(w, players, opening, 8, (x) => {
      hit ||= x.events.some((e) => e.kind === 'hit' && e.who === other);
      if (raising(x) || bp(x) === BOUT_PHASE.swing) put(x, other, her(x)[0] + 2, her(x)[1]);
    });
    expect(hit).toBe(true);
  });

  it('owes a thrust to whoever has landed one, quicker each time it is hopped, never under the floor', () => {
    const { w, players } = yard(2);
    players[1].how = { answer: 'none' };
    const times: number[] = [];
    let was = -1, between = 0;
    play(w, players, loose, 40, (x) => {
      const p = bp(x);
      if (p === was) return;
      if (p === BOUT_PHASE.thrust) { expect(x.bout!.state[BS.target]).toBe(0); times.push(x.bout!.state[BS.dur]); expect(++between).toBe(1); }
      if (p === BOUT_PHASE.swing) between = 0;
      was = p;
    });
    expect(times.length).toBeGreaterThanOrEqual(4);
    expect(times[0]).toBe(T(BOUT.thrust));
    for (let k = 1; k < times.length; k++) expect(times[k]).toBeLessThanOrEqual(times[k - 1]);
    expect(Math.min(...times)).toBe(T(BOUT.thrustMin));
    expect(thrustTime(w, 0)).toBeGreaterThanOrEqual(BOUT.thrustMin);
  });

  it('a hop pressed on reaction, a quarter second in, beats the quickest thrust; standing does not', () => {
    const { w, players } = yard(2);
    players[1].how = { answer: 'none' };
    play(w, players, (x) => bp(x) === BOUT_PHASE.thrust, 30);
    w.bout!.hopped[0] = 99;
    w.bout!.state[BS.dur] = T(thrustTime(w, 0));
    const s = snapshot(w);
    const hurt = (press: number): number => {
      restore(w, s);
      const hp = w.bodies.hp[0];
      for (let t = w.bout!.state[BS.t]; bp(w) === BOUT_PHASE.thrust; t++) step(w, inputs({ 0: { ...new Player(0, { hops: false }).act(w), buttons: t === press ? 8 : 0 } }));
      return hp - w.bodies.hp[0];
    };
    expect(hurt(-1)).toBe(BOUT.dmg);
    for (const react of [0.2, 0.25, 0.3]) expect(hurt(T(react))).toBe(0);
  });

  for (const n of [2, 4]) {
    it(`with ${n}, she goes for whoever has not landed a Heavy, and kneels once all have`, () => {
      const { w, players } = yard(n);
      expect(play(w, players, loose, 45)).toBe(true);
      for (let i = 0; i < n; i++) expect(done(w, i)).toBe(true);
      expect(clock(w, BS.finished)).toBeLessThan(BOUT.afterFirst);
    });

    it(`with ${n}, one who never finishes holds it only until BOUT.afterFirst s after the first who did`, () => {
      const { w, players } = yard(n);
      players[n - 1].how = { answer: 'none' };
      expect(play(w, players, (x) => bp(x) === BOUT_PHASE.lift, 80)).toBe(true);
      expect(done(w, n - 1)).toBe(false);
      expect(clock(w, BS.finished)).toBeCloseTo(BOUT.afterFirst, 1);
      expect(play(w, players, loose, 2)).toBe(true);
    });
  }

  it('cuts her short BOUT.afterBlade s after the first lit blade, mid-swing, when nobody ever finishes', () => {
    const { w, players } = yard(2);
    for (const p of players) p.how = { answer: 'none' };
    play(w, players, (x) => clock(x, BS.lit) > BOUT.afterBlade - 3, 160);
    expect(loose(w)).toBe(false);
    expect(play(w, players, (x) => bp(x) === BOUT_PHASE.lift, 4)).toBe(true);
    expect(clock(w, BS.lit)).toBeCloseTo(BOUT.afterBlade, 1);
    expect(play(w, players, loose, 2)).toBe(true);
  });

  it('no limit cuts the kneel and the rise short', () => {
    const { w, players } = yard(1);
    expect(play(w, players, (x) => bp(x) === BOUT_PHASE.kneel)).toBe(true);
    w.bout!.state[BS.lit] = T(BOUT.afterBlade);
    w.bout!.state[BS.finished] = T(BOUT.afterFirst);
    let knelt = 0, rose = 0;
    expect(play(w, players, loose, 12, (x) => { knelt += +(bp(x) === BOUT_PHASE.kneel); rose += +(bp(x) === BOUT_PHASE.rise); })).toBe(true);
    expect(knelt / 60).toBeCloseTo(BOUT.kneel, 1);
    expect(rose / 60).toBeCloseTo(BOUT.rise, 1);
  });

  it('never breaks loose while nobody has conjured a blade', () => {
    const w = drum();
    play(w, [new Player(0)], loose, BOUT.afterBlade + 20);
    expect(loose(w)).toBe(false);
    expect(bp(w)).toBe(BOUT_PHASE.wait);
  });

  it('the yard waits while nobody is at it', () => {
    const { w, players } = yard(1);
    play(w, players, raising);
    const then = clock(w, BS.lit);
    run(w, T(BOUT.afterBlade + 10));
    expect(loose(w)).toBe(false);
    expect(clock(w, BS.lit)).toBeLessThan(then + BOUT.aimIdle + 1);
  });

  it('does not aim at an idle seat, then stops counting it', () => {
    const { w, players } = yard(2);
    players[1].how = { away: true };
    play(w, players, (x) => x.bout!.idleT[1] > T(BOUT.aimIdle), 20);
    // the idle one is right beside her: she still goes for the other
    let atIdle = 0;
    play(w, players, (x) => x.bout!.idleT[1] > T(BOUT.inputFor) - 5, 30, (x) => { atIdle += +(x.bout!.state[BS.target] === 1); });
    expect(atIdle).toBe(0);
    expect(done(w, 0)).toBe(true);
    expect(loose(w)).toBe(false);
    expect(play(w, players, loose, 12)).toBe(true);
    expect(clock(w, BS.finished)).toBeLessThan(BOUT.afterFirst);
  });

  it('spars on up to BOUT.sparFor s for a friend still on the way, and no longer', () => {
    const w = drum(2), [cx, cy] = drumAt(w);
    // off the floor from the first tick, and still walking somewhere
    const friend = new Player(1);
    friend.act = (x) => { put(x, 1, cx + 17, cy); return { moveY: x.clock[0] & 64 ? 40 : -40 }; };
    put(w, 1, cx + 17, cy);
    step(w, inputs({ 1: { moveY: 40 } }));
    conjure(w);
    foldCalm(w, 0);
    stand(w, 0, 8.5);
    const players = [new Player(0), friend];
    expect(play(w, players, (x) => done(x, 0), 20)).toBe(true);
    // the friend counts for BOUT.floorFor s after they were last on the floor; from then she is sparring for them
    expect(play(w, players, (x) => x.bout!.state[BS.spar] > 0, BOUT.floorFor + 2)).toBe(true);
    expect(play(w, players, loose, BOUT.sparFor - 0.5)).toBe(false);
    expect(play(w, players, loose, 12)).toBe(true); // the blow she is in, then the kneel
    expect(clock(w, BS.spar)).toBeGreaterThanOrEqual(BOUT.sparFor);
    expect(clock(w, BS.finished)).toBeLessThan(BOUT.afterFirst + 12);
  });

  it('stands clear and cannot be hit while the drum is loose, and starts over when it is calm', () => {
    const { w, players } = yard(1);
    play(w, players, loose, 30);
    conjure(w);
    while (phase(w) === DRUM_PHASE.still) run(w, 1);
    run(w, T(3));
    expect(bp(w)).toBe(BOUT_PHASE.clear);
    const [x, y] = her(w), [cx, cy] = drumAt(w);
    expect(x - cx).toBeCloseTo(BOUT.standX, 1);
    expect(y - cy).toBeCloseTo(BOUT.standY, 1);
    put(w, 0, x, y + 1.5);
    const p = new Player(0);
    for (let t = 0; t < 40; t++) step(w, inputs({ 0: { ...p.act(w), buttons: t < 20 ? 1 : 0 } }));
    expect(w.bout!.state[BS.glanceT]).toBe(0);
    play(w, [], (v) => phase(v) === DRUM_PHASE.calm, DRUM.stopAt + DRUM.replay + 2);
    run(w, 2);
    expect(bp(w)).toBe(BOUT_PHASE.wait);
    expect(done(w, 0)).toBe(false);
    expect(w.drum!.state[DS.cracks]).toBe(0);
  });

  it('rolls back and replays to the same bytes', () => {
    const { w, players } = yard(2);
    play(w, players, raising);
    const s = snapshot(w);
    const go = () => { play(w, [new Player(0), new Player(1)], loose, 30); return hashWorld(w); };
    const first = go();
    restore(w, s);
    expect(go()).toBe(first);
  });

  it('plays the same from the same inputs in two worlds', () => {
    const one = () => { const { w, players } = yard(4); play(w, players, loose, 45); return [hashWorld(w), gap(w, 0)]; };
    expect(one()).toEqual(one());
  });
});
