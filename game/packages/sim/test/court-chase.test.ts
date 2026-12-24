// The goblins on the way from the main gate to the harbor (court-chase.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import { BTN, CHASE, EL, KIND, T, chases, createWorld, grasps, harborBody, hashWorld, loadRoom, restore, snapshot, step, type World } from '../src';
import { SISTER } from '../src/harbor-folk';
import { cast, goTo, inputs, put } from './ice-play';
import { hunter, pastGate, walkDown } from './chase-play';

beforeAll(async () => { await loadRoom('opening'); });
const lot = (w: World, stair = false): number[] => [...w.chase!.tag].flatMap((t, i) => (t && (t > 100) === stair && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 ? [i] : []));
const off = (w: World, i: number, j: number): number => Math.hypot(w.bodies.x[i] - w.bodies.x[j], w.bodies.y[i] - w.bodies.y[j]);
/** Steps till `until`, seat 0 walking to (x, y) if there is one; fails after `s` seconds. */
function till(w: World, s: number, until: () => boolean, to?: readonly [number, number]): void {
  let t = 0;
  for (; t < T(s) && !until(); t++) step(w, inputs(to ? { 0: goTo(w, 0, ...to) } : {}));
  expect(t).toBeLessThan(T(s));
}
/** Seat 0 in the courtyard as the porter's lot sets off. */
function inCourt(n = 1): World {
  const w = pastGate(n);
  for (let i = 0; i < n; i++) put(w, i, -46, 32.4 + i);
  till(w, 5, () => lot(w).length > 0, [-60, 33.2]);
  return w;
}
/** Seat 0 near the head of the stair as those there set off. */
function atStair(): World {
  const w = pastGate();
  put(w, 0, -186, 18.5);
  till(w, 5, () => lot(w, true).length > 0, [-195, 18.5]);
  return w;
}

describe('the goblins after the harbor\'s people', () => {
  it('come in behind the sister, out of sight, stay at her heels, never reach her, and turn on the wizard they meet', () => {
    const w = inCourt(), b = w.bodies, them = lot(w);
    expect(them.length).toBe(CHASE.court[0]);
    for (const i of them) expect(Math.abs(b.x[i] - b.x[0])).toBeGreaterThan(30);
    let least = Infinity, most = 0, slow = Infinity, grabbed = 0;
    for (let t = 0; t < T(20) && them.every((i) => chases(w, i)); t++) {
      const was = them.map((i) => [b.x[i], b.y[i]]);
      step(w, inputs({}));
      const s = harborBody(w, SISTER);
      for (const [k, i] of them.entries()) { least = Math.min(least, off(w, i, s) - b.r[i] - b.r[s]); most = Math.max(most, off(w, i, s)); if (t > 5) slow = Math.min(slow, chases(w, i) ? Math.hypot(b.x[i] - was[k][0], b.y[i] - was[k][1]) * 60 : Infinity); if (grasps(w, i)) grabbed++; }
    }
    expect(them.some((i) => hunter(w, i))).toBe(true);
    expect([least > 0.8, most < 8, slow > 3, grabbed > 60]).toEqual([true, true, true, true]);
    const porter = harborBody(w, 2), hp = b.hp[porter];
    till(w, 10, () => b.hp[0] < 100);
    expect(b.hp[porter]).toBe(hp); // (they are after the wizard, not after those who got away)
    till(w, 30, () => harborBody(w, SISTER) < 0);
  });

  it('are chilled enough for one Water to freeze one, and only till the chill has worn off', () => {
    const w = inCourt(), b = w.bodies, [i] = lot(w);
    till(w, 20, () => hunter(w, i));
    cast(w, EL.water, BTN.area, b.x[i], b.y[i], 6, 40);
    expect(b.frozen[i]).toBeGreaterThan(0);
    const late = inCourt(), [j] = lot(late);
    till(late, 20, () => hunter(late, j));
    till(late, 20, () => late.bodies.chill[j] < 0.05);
  });

  it('all turn when one of them is hit from afar on the run', () => {
    const w = inCourt(), b = w.bodies, them = lot(w);
    till(w, 20, () => off(w, 0, them[0]) < 11.5);
    b.hp[them[0]] -= 1; b.lastHit[them[0]] = w.clock[0];
    step(w, inputs({}));
    expect(them.slice(0, 1).every((i) => hunter(w, i))).toBe(true);
    till(w, 3, () => them.every((i) => hunter(w, i)));
  });

  it('come up the harbor stair one after another, out of sight', () => {
    const w = atStair(), b = w.bodies, them = lot(w, true);
    expect(them.length).toBe(CHASE.stair[0]);
    for (const i of them) expect(b.y[i] - b.y[0]).toBeGreaterThan(22);
    const met: number[] = [];
    for (let t = 0; t < T(40) && met.length < them.length; t++) {
      step(w, inputs({ 0: goTo(w, 0, -210, 40, 0.5) }));
      b.hp[0] = 100;
      them.forEach((i, k) => { if (met[k] === undefined && hunter(w, i)) met[k] = t; });
    }
    expect(met.filter((t) => t !== undefined).length).toBe(them.length);
    for (let k = 1; k < met.length; k++) expect(met[k] - met[k - 1]).toBeGreaterThan(T(1));
  });

  it.each(['water', 'fire', 'blade'] as const)('both lots are won with %s, for little health; the dock worker comes up after, and speaks in peace', (how) => {
    const o = walkDown(1, how, 3);
    expect([o.court.came, o.stair.came, o.downs, o.spokeInFight, o.dockHurt]).toEqual([CHASE.court[0], CHASE.stair[0], 0, false, false]);
    expect(o.seconds).toBeGreaterThan(0);
    expect(o.spoke).toBeGreaterThan(o.stair.from + o.stair.seconds);
    expect(o.court.bites + o.stair.bites).toBeLessThan(35);
    if (how === 'water') expect(o.court.froze).toBeGreaterThan(1);
  });

  it('more of them for four, who win too', () => {
    const o = walkDown(4, 'fire', 3);
    expect([o.court.came, o.stair.came]).toEqual([CHASE.court[0] + 3 * CHASE.court[1], CHASE.stair[0] + 3 * CHASE.stair[1]]);
    expect(o.seconds).toBeGreaterThan(0);
  });

  it('whoever runs past them is let go: nobody follows onto the quay, and they are gone', () => {
    let low = Infinity;
    const o = walkDown(1, 'run', 3, 200, (w) => { for (const i of [...lot(w), ...lot(w, true)]) if (hunter(w, i)) low = Math.min(low, 112 - w.bodies.y[i]); }), w = o.w;
    expect(low).toBeGreaterThan(CHASE.low - 1);
    till(w, 40, () => !lot(w).length && !lot(w, true).length);
    expect([o.spoke > 0, o.spokeInFight || w.bodies.hp[0] < 100]).toEqual([true, false]); // (the dock worker still tells them)
  });

  it('with everybody down they run on, and are gone', () => {
    const w = inCourt(2), b = w.bodies;
    till(w, 20, () => lot(w).some((i) => hunter(w, i)));
    b.hp[0] = b.hp[1] = 0;
    till(w, 1, () => b.downed[0] === 1 && b.downed[1] === 1);
    till(w, 1, () => lot(w).every((i) => chases(w, i)));
    till(w, 60, () => !lot(w).length);
  });

  it('none of them for a start at the harbor or past it', () => {
    for (const checkpoint of ['harbor', 'lighthouse', 'floes', 'quarry', 'bend']) {
      const w = createWorld(3, 1, { room: 'opening', checkpoint });
      expect(w.chase!.tag.some((t) => t)).toBe(false);
      put(w, 0, -186, 18.5);
      for (let t = 0; t < T(2); t++) step(w, inputs({ 0: goTo(w, 0, -200, 19) }));
      expect(w.chase!.tag.some((t) => t)).toBe(false);
    }
  });

  it('a rollback through a turn plays the same', () => {
    const w = inCourt(), [i] = lot(w);
    till(w, 20, () => off(w, 0, i) < 10);
    const was = snapshot(w), go = (): number => { for (let t = 0; t < T(5); t++) step(w, inputs({})); return hashWorld(w); }, h = go();
    restore(w, was);
    expect(go()).toBe(h);
  });
});
