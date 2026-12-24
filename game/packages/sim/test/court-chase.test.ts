// The goblins on the way from the main gate to the harbor (court-chase.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import { BTN, CHASE, DOCK, EL, KIND, T, chaseAt, chaseNear, chases, createWorld, grasps, harborBody, hashWorld, loadRoom, restore, snapshot, spokenIn, step, type World } from '../src';
import { SISTER } from '../src/harbor-folk';
import { cast, goTo, hands, inputs, put } from './ice-play';
import { hunter, pastGate, walkDown, wayInput } from './chase-play';

beforeAll(async () => { await loadRoom('opening'); });
const lot = (w: World, road = false): number[] => [...w.chase!.tag].flatMap((t, i) => (t && (t > 100) === road && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 ? [i] : []));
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
/** Seat 0 coming out by the west gate as those on the road set off. */
function outWest(n = 1): World {
  const w = pastGate(n);
  w.chase!.state[0] = 1;
  put(w, 0, -134, 18.5);
  till(w, 5, () => lot(w, true).length > 0, [-145, 18.5]);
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

  it('come round the corner one after another, out of sight at first, and meet the wizard on the road', () => {
    const w = outWest(), b = w.bodies, them = lot(w, true);
    expect(them.length).toBe(CHASE.road[0]);
    for (const i of them) expect(b.x[0] - b.x[i]).toBeGreaterThan(30);
    const met: number[] = [];
    for (let t = 0; t < T(40) && met.length < them.length; t++) {
      step(w, inputs({ 0: goTo(w, 0, -165, 18.5, 0.5) }));
      b.hp[0] = 100;
      them.forEach((i, k) => { if (met[k] === undefined && hunter(w, i)) { met[k] = t; expect(b.x[i]).toBeGreaterThan(-180); } });
    }
    expect(met.filter((t) => t !== undefined).length).toBe(them.length);
    for (let k = 1; k < met.length; k++) expect(met[k] - met[k - 1]).toBeGreaterThan(T(1));
  });

  it.each(['water', 'fire', 'blade'] as const)('both lots are won with %s, for little health; the dock worker comes up after, and speaks in peace', (how) => {
    const o = walkDown(1, how, 3);
    expect([o.court.came, o.road.came, o.downs, o.spokeInFight, o.dockHurt]).toEqual([CHASE.court[0], CHASE.road[0], 0, false, false]);
    expect(o.seconds).toBeGreaterThan(0);
    expect(o.spoke).toBeGreaterThan(o.road.from + o.road.seconds);
    expect(o.court.bites + o.road.bites).toBeLessThan(35);
    if (how === 'water') expect(o.court.froze).toBeGreaterThan(1);
  });

  it('more of them for four, who win too', () => {
    const o = walkDown(4, 'fire', 3);
    expect([o.court.came, o.road.came]).toEqual([CHASE.court[0] + 3 * CHASE.court[1], CHASE.road[0] + 3 * CHASE.road[1]]);
    expect(o.seconds).toBeGreaterThan(0);
  });

  it('whoever runs past them is let go: nobody follows onto the quay, and they are gone', () => {
    let low = Infinity;
    const o = walkDown(1, 'run', 3, 200, (w) => { for (const i of [...lot(w), ...lot(w, true)]) if (hunter(w, i)) low = Math.min(low, 112 - w.bodies.y[i]); }), w = o.w;
    expect(low).toBeGreaterThan(CHASE.low - 1);
    till(w, 40, () => !lot(w).length && !lot(w, true).length);
    expect([o.spoke > 0, o.spokeInFight || w.bodies.hp[0] < 100]).toEqual([true, false]); // (the dock worker still tells them)
  });

  it('one that a railing keeps from a wizard gives up and runs on', () => {
    for (const [x, y] of [[-203, 62], [-204, 76]] as const) {
      const w = outWest(), b = w.bodies, [i, ...rest] = lot(w, true), at = [0, 0, 0];
      for (const j of rest) b.kind[j] = KIND.none;
      put(w, 0, x, y); put(w, i, -211, y);
      let still = 0, hunted = 0;
      for (let t = 0; t < T(30) && b.kind[i] === KIND.enemy && w.chase!.tag[i]; t++) {
        if (t < 3) b.lastHit[i] = w.clock[0]; // (it was hit from up there)
        step(w, inputs({}));
        b.hp[0] = 100;
        if (hunter(w, i)) hunted++;
        if (b.ai[i] || Math.hypot(b.x[i] - at[0], b.y[i] - at[1]) > 0.4) { at[0] = b.x[i]; at[1] = b.y[i]; at[2] = t; } else still = Math.max(still, t - at[2]);
      }
      expect([hunted > T(1), still < T(3), b.hp[0]]).toEqual([true, true, 100]);
    }
  });

  it.each([70, 74, 80])('one who is followed down the stair and fights at y %i has no dock worker setting off into it or near it; he speaks in peace after it', (y) => {
    const w = outWest(), b = w.bodies, hs = hands(), them = lot(w, true);
    put(w, 0, -211, y);
    them.forEach((i, k) => { put(w, i, -211 + CHASE.roadSides[k], y - 5 - k * 2); b.lastHit[i] = w.clock[0]; });
    let fought = 0, spoke = -1, mixed = false, early = false, came = false;
    for (let t = 0; t < T(80) && spoke < 0; t++) {
      step(w, inputs({ 0: t < T(4) ? {} : wayInput(w, 0, 1, hs, 'blade') }));
      b.hp[0] = 100;
      const d = harborBody(w, DOCK);
      if (chaseNear(w)) fought++;
      if (d >= 0 && ((!came && chaseNear(w)) || lot(w, true).some((i) => hunter(w, i) && off(w, i, d) < 5))) early = true;
      came ||= d >= 0;
      if (spokenIn(w, 'harbor')?.key === 'seaFrozen') { spoke = t; mixed = chaseNear(w); }
    }
    expect([fought > T(4), early, spoke > 0, mixed]).toEqual([true, false, true, false]);
  });

  it('a wizard who runs ahead of a friend still meets the dock worker, who waits for the friend\'s fight to end', () => {
    const w = outWest(2), b = w.bodies, h = hands(), them = lot(w, true);
    put(w, 0, -211, 84); put(w, 1, -211, 42);
    them.forEach((i, k) => { put(w, i, -211 + CHASE.roadSides[k % 4], 46 + k * 0.8); b.lastHit[i] = w.clock[0]; });
    let spoke = false, amid = 0, waited = 0, past = false;
    for (let t = 0; t < T(120) && !past; t++) {
      // (the friend only stands there at first)
      step(w, inputs({ 1: t < T(20) ? {} : wayInput(w, 1, 2, h, 'blade') }));
      b.hp[0] = b.hp[1] = 100;
      if (spokenIn(w, 'harbor')?.key === 'seaFrozen') spoke = true;
      const d = harborBody(w, DOCK);
      if (d < 0) continue;
      if (chaseAt(w, b.x[d], b.y[d])) waited++;
      if (lot(w, true).some((i) => hunter(w, i) && off(w, i, d) < 5)) amid++;
      past = b.y[d] < 38;
    }
    expect([spoke, waited > T(2), amid, past]).toEqual([true, true, 0, true]);
  });

  it('with everybody down they run on, and none goes while somebody sees it', () => {
    const w = inCourt(2), b = w.bodies;
    till(w, 20, () => lot(w).some((i) => hunter(w, i)));
    b.hp[0] = b.hp[1] = 0;
    till(w, 1, () => b.downed[0] === 1 && b.downed[1] === 1);
    till(w, 1, () => lot(w).every((i) => chases(w, i)));
    const were = lot(w), seen = new Map<number, number>();
    expect(were.length).toBeGreaterThan(2);
    for (let t = 0; t < T(15); t++) { for (const i of lot(w)) seen.set(i, Math.min(off(w, i, 0), off(w, i, 1))); step(w, inputs({})); }
    for (const i of were) if (!lot(w).includes(i)) expect(seen.get(i)).toBeGreaterThan(20);
  });

  it('none of them for a start at the harbor or past it', () => {
    for (const checkpoint of ['harbor', 'lighthouse', 'floes', 'quarry', 'bend']) {
      const w = createWorld(3, 1, { room: 'opening', checkpoint });
      expect(w.chase!.tag.some((t) => t)).toBe(false);
      put(w, 0, -134, 18.5);
      for (let t = 0; t < T(2); t++) step(w, inputs({ 0: goTo(w, 0, -150, 19) }));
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
