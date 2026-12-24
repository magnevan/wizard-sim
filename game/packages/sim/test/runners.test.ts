import { describe, expect, it } from 'vitest';
import { BEND_PHASE, BS_BEND, KIND, LOOSE, MAX_SEATS, RN, RS, RUN, RUN_LONG, T, byRing, createWorld, markerOf, runAlong, runAt, step, type World } from '../src';
import { goTo, inputs, put } from './ice-play';

/** The bend won, and the party coming along the road from it. */
function onRoad(players = 1): World {
  const w = createWorld(5, players, { room: 'opening', checkpoint: 'bend' });
  w.bend!.state[BS_BEND.laid] = 1; w.bend!.state[BS_BEND.phase] = BEND_PHASE.won;
  for (let i = 0; i < players; i++) put(w, i, -240 - i * 1.2, -15);
  return w;
}
const three = (w: World): number[] => [...w.runners!.tag].flatMap((t, i) => (t && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 ? [i] : []));
const gap = (w: World, i: number, s: number): number => Math.hypot(w.bodies.x[i] - w.bodies.x[s], w.bodies.y[i] - w.bodies.y[s]);
/** Seat i walks to the armillary the way they run; `after` > 0: so many ticks behind the others. */
const ROAD = (w: World): readonly (readonly [number, number])[] => [[-212.5, 0], ...[1, 2, 3].map((k) => { const [x, y] = RUN.way[k - 1]; return byRing(w, [x, y]); }), byRing(w, [-24, 0])];
function walker(i: number, after = 0): (w: World) => object {
  let leg = 0;
  return (w) => {
    if (after-- > 0) return {};
    const pts = ROAD(w), [x, y] = pts[leg];
    if (Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y) < 1 && leg < pts.length - 1) leg++;
    return goTo(w, i, ...pts[leg]);
  };
}

describe('the three who run ahead to the court', () => {
  it('stand at the stair\'s head, see the party come, and keep in sight all the way, alone and with a friend far behind', () => {
    for (const lags of [[0], [0, 100], [0, 20, 60, 140]]) {
      const w = onRoad(lags.length), go = lags.map((l, i) => walker(i, l));
      let most = 0, least = Infinity, t = 0, ran = -1;
      for (; t < 60 * 60 && !w.ring!.state[RS.look]; t++) {
        step(w, inputs(Object.fromEntries(go.map((g, i) => [i, g(w)]))));
        const l = three(w);
        if (process.env.TOLD && t % 60 === 0) process.stdout.write(`${t / 60} wiz ${lags.map((_, i) => `${w.bodies.x[i].toFixed(0)},${w.bodies.y[i].toFixed(0)}`)} at ${w.runners!.at[0].toFixed(1)} of ${RUN_LONG.toFixed(0)} | ${l.map((i) => `${w.bodies.x[i].toFixed(0)},${w.bodies.y[i].toFixed(0)}`).join(' ')}\n`);
        if (ran < 0 && w.runners!.state[RN.t]) ran = t;
        if (ran < 0 || t < ran + 60) continue;
        expect(l.length).toBe(3);
        for (const i of l) { most = Math.max(most, Math.min(...lags.map((_, s) => gap(w, i, s)))); least = Math.min(least, ...lags.map((_, s) => gap(w, i, s))); }
      }
      if (process.env.TOLD) process.stdout.write(`lags ${lags}: ${t / 60} s, nearest wizard ${least.toFixed(1)} to ${most.toFixed(1)} u\n`);
      expect(w.ring!.state[RS.look]).toBeGreaterThan(0);
      expect(most).toBeLessThan(15); expect(least).toBeGreaterThan(2.5);
      expect(w.bodies.hp[0]).toBe(100);
    }
  });

  it('wait for whoever is last, at the corner', () => {
    const w = onRoad(1), go = walker(0);
    for (let t = 0; t < 60 * 30 && runAlong(w, w.bodies.x[0], w.bodies.y[0]) < 3; t++) step(w, inputs({ 0: go(w) }));
    for (let t = 0; t < 300; t++) step(w, inputs({}));
    const was = three(w).map((i) => w.bodies.x[i]);
    expect(w.runners!.at[0]).toBeLessThan(30);
    for (let t = 0; t < 300; t++) step(w, inputs({}));
    three(w).forEach((i, k) => { expect(w.bodies.x[i]).toBeCloseTo(was[k], 1); expect(gap(w, i, 0)).toBeLessThan(16); });
  });

  it('are the near portal\'s once the ring has been seen, and count against its room', () => {
    const w = onRoad(1), go = walker(0);
    for (let t = 0; t < 60 * 60 && !w.ring!.state[RS.look]; t++) step(w, inputs({ 0: go(w) }));
    const l = three(w);
    let hurt = 0;
    for (let t = 0; t < T(LOOSE.look) - 2; t++) { step(w, inputs({})); hurt = Math.max(hurt, 100 - w.bodies.hp[0]); }
    expect(hurt).toBe(0);
    for (const i of l) expect(Math.hypot(...byRing(w, LOOSE.first.at).map((v, k) => v - (k ? w.bodies.y : w.bodies.x)[i]))).toBeLessThan(19); // (round the machine, not stuck at it)
    for (const i of l) expect(w.magic!.from[i]).toBe(1);
    let out = 0;
    for (let t = 0; t < 180; t++) { step(w, inputs({})); w.bodies.hp[0] = 100; let n = 0; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.magic!.from[i] === 1) n++; out = Math.max(out, n); }
    expect(out).toBe(LOOSE.first.cap);
    expect(three(w).length).toBe(0);
  });

  it('run on, and still hit nobody, if they were held up far back when a friend got to the ring', () => {
    const w = onRoad(2), go = walker(0);
    for (let t = 0; t < 60 * 30 && !w.runners!.state[RN.t]; t++) step(w, inputs({ 0: go(w) }));
    put(w, 1, ...byRing(w, LOOSE.start));
    for (let t = 0; t < 120; t++) step(w, inputs({ 1: goTo(w, 1, ...byRing(w, [-28, 0])) }));
    expect(w.ring!.state[RS.look]).toBeGreaterThan(0);
    const l = three(w);
    expect(l.length).toBe(3);
    for (const i of l) expect(w.magic!.from[i]).toBe(0);
    for (let t = 0; t < 60 * 40 && l.some((i) => w.runners!.tag[i]); t++) { step(w, inputs({ 0: go(w) })); if (l.every((i) => !w.magic!.from[i])) expect(w.bodies.hp[0]).toBe(100); w.bodies.hp[1] = 100; }
    for (const i of l) { expect(w.runners!.tag[i]).toBe(0); expect(w.bodies.kind[i] !== KIND.enemy || w.magic!.from[i] === 1).toBe(true); }
  });

  it('are gone for good once killed, and never there for a party that starts in the court', () => {
    const w = onRoad(1), go = walker(0);
    for (let t = 0; t < 60 * 30 && !w.runners!.state[RN.t]; t++) step(w, inputs({ 0: go(w) }));
    for (const i of three(w)) w.bodies.hp[i] = 0;
    for (let t = 0; t < 300; t++) step(w, inputs({ 0: go(w) }));
    expect(three(w).length).toBe(0);
    const c = createWorld(5, 1, { room: 'opening', checkpoint: 'court' });
    for (let t = 0; t < 120; t++) step(c, inputs({}));
    expect(c.runners!.state[RN.laid]).toBe(0);
    expect(markerOf(c.def, 'west-gate')).toBeDefined(); expect(runAt(c, 0)[0]).toBeLessThan(-190);
  });
});
