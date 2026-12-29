import { describe, expect, it } from 'vitest';
import { EL, PHASE, QUEUE_MAX, createWorld, type World } from '@wizard-sim/sim';
import { GO_S, RuneRow, runesOf } from '../src/friend-runes';

const two = (): World => createWorld(7, 2, { room: 'sanctum', dummies: false });
const queue = (w: World, i: number, ...ids: number[]): void => { w.seats.queue.fill(0, i * QUEUE_MAX, (i + 1) * QUEUE_MAX); w.seats.queue.set(ids, i * QUEUE_MAX); w.seats.queueLen[i] = ids.length; };
/** Seat i's queue goes off, as cast.ts begins one. */
const cast = (w: World, i: number, phase: number): void => {
  const s = w.seats, at = i * QUEUE_MAX;
  s.castQueue.set(s.queue.subarray(at, at + QUEUE_MAX), at); s.castLen[i] = s.queueLen[i]; s.phase[i] = phase; queue(w, i);
};

describe("a friend's queued runes", () => {
  it('are their own, in order, grey while one is owed', () => {
    const w = two();
    queue(w, 0, EL.life); queue(w, 1, EL.fire, EL.fire, EL.earth);
    w.seats.owe[QUEUE_MAX + 1] = 1;
    expect(runesOf(w, 1)).toEqual({ els: [EL.fire, EL.fire, EL.earth], ghosts: [false, true, false], lit: false });
  });
  it('stay bright through the wind-up, then fade', () => {
    const w = two(), r = new RuneRow();
    queue(w, 1, EL.fire, EL.earth); r.update(w, 1, 1);
    cast(w, 1, PHASE.windup);
    expect(r.update(w, 1, 1.1)).toMatchObject({ els: [EL.fire, EL.earth], lit: true, gone: 0 });
    w.seats.phase[1] = PHASE.recover; r.update(w, 1, 2);
    expect(r.update(w, 1, 2 + GO_S / 2).gone).toBeCloseTo(0.5);
    expect(r.update(w, 1, 2 + GO_S).els).toEqual([]);
  });
  it('light up for a cast with no wind-up, and are just gone when put away', () => {
    const w = two(), r = new RuneRow();
    queue(w, 1, EL.arcane); r.update(w, 1, 1); cast(w, 1, PHASE.recover);
    expect(r.update(w, 1, 1.02)).toMatchObject({ els: [EL.arcane], lit: true });
    queue(w, 1, EL.fire); r.update(w, 1, 1.1); queue(w, 1); // while the last cast still recovers
    expect(r.update(w, 1, 1.12).els).toEqual([]);
  });
  it('are just gone when put away while the same spell still runs, and light up when it goes again', () => {
    const w = two(), r = new RuneRow(), s = w.seats;
    queue(w, 1, EL.fire); r.update(w, 1, 1); cast(w, 1, PHASE.channel); r.update(w, 1, 1.1);
    queue(w, 1, EL.fire); r.update(w, 1, 2); queue(w, 1);
    expect(r.update(w, 1, 2.1).els).toEqual([]);
    s.phase[1] = PHASE.recover; s.timer[1] = 5; queue(w, 1, EL.fire); r.update(w, 1, 2.2);
    cast(w, 1, PHASE.recover); s.timer[1] = 20;
    expect(r.update(w, 1, 2.3)).toMatchObject({ els: [EL.fire], lit: true });
  });
  it('are lit while an Arcane burst charges, and just gone if it is called off', () => {
    const w = two(), r = new RuneRow();
    queue(w, 1, EL.arcane); expect(r.update(w, 1, 1).lit).toBe(false);
    w.seats.weaponArm[1] = 1; w.seats.chargeT[1] = 3; expect(r.update(w, 1, 1.1).lit).toBe(true);
    queue(w, 1); expect(r.update(w, 1, 1.2).els).toEqual([]);
  });
  it('are not shown for somebody down', () => {
    const w = two(), r = new RuneRow();
    queue(w, 1, EL.fire); r.update(w, 1, 1); w.bodies.downed[1] = 1;
    expect(r.update(w, 1, 1.1).els).toEqual([]);
  });
});
