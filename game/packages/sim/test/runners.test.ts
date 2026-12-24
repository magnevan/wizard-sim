import { describe, expect, it } from 'vitest';
import { BEND_PHASE, BS_BEND, KIND, LOOSE, MAX_SEATS, RN, RS, RUN, T, byRing, createWorld, markerOf, runAlong, runAt, step, type World } from '../src';
import { BTN, EL, clipRay } from '../src';
import { cast, goTo, inputs, put } from './ice-play';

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
        if (process.env.TOLD && t % 60 === 0) process.stdout.write(`${t / 60} wiz ${lags.map((_, i) => `${w.bodies.x[i].toFixed(0)},${w.bodies.y[i].toFixed(0)}`)} to ${w.runners!.state[RN.wait]} | ${l.map((i) => `${w.bodies.x[i].toFixed(0)},${w.bodies.y[i].toFixed(0)}`).join(' ')}\n`);
        if (ran < 0 && w.runners!.state[RN.t]) ran = t;
        if (ran < 0 || t < ran + 60) continue;
        expect(l.length).toBe(3);
        for (const i of l) { most = Math.max(most, Math.min(...lags.map((_, s) => gap(w, i, s)))); least = Math.min(least, ...lags.map((_, s) => gap(w, i, s))); }
      }
      if (process.env.TOLD) process.stdout.write(`lags ${lags}: ${t / 60} s, nearest wizard ${least.toFixed(1)} to ${most.toFixed(1)} u\n`);
      expect(w.ring!.state[RS.look]).toBeGreaterThan(0);
      expect(most).toBeLessThan(29); expect(least).toBeGreaterThan(2.5);
      expect(w.bodies.hp[0]).toBe(100);
    }
  });

  it('run at once and all the way to the first waiting place, whatever the wizard does, and stay there behind cover', () => {
    const w = onRoad(1), go = walker(0), b = w.bodies;
    for (let t = 0; t < 60 * 30 && !w.runners!.state[RN.t]; t++) step(w, inputs({ 0: go(w) }));
    const l = three(w), sx = b.x[0], sy = b.y[0];
    for (let t = 0; t < 60 * 8; t++) {
      const at = l.map((i) => [b.x[i], b.y[i]]);
      step(w, inputs({}));
      if (t > 40 && t < 180) l.forEach((i, k) => expect(Math.hypot(b.x[i] - at[k][0], b.y[i] - at[k][1])).toBeGreaterThan(0.03));
    }
    expect(Math.hypot(b.x[0] - sx, b.y[0] - sy)).toBeLessThan(0.5);
    for (const i of l) {
      const [x, y] = byRing(w, RUN.waits[0].at[w.runners!.tag[i] - 1]);
      expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(1);
    }
    const was = l.map((i) => b.x[i]);
    for (let t = 0; t < 300; t++) step(w, inputs({}));
    l.forEach((i, k) => expect(b.x[i]).toBeCloseTo(was[k], 1));
  });

  it('wait along the arcade where nothing thrown from the way behind them gets to them', () => {
    const w = onRoad(1);
    for (const p of RUN.waits.slice(0, 4)) {
      let shown = 0, of = 0;
      for (const at of p.at) for (const back of [10, 13, 16, 19, 22]) for (const side of [-2, 0, 2]) {
        const [x, y] = byRing(w, at), [ex, ey] = runAt(w, p.s - back, side), d = Math.hypot(x - ex, y - ey);
        of++; if (clipRay(w, ex, ey, (x - ex) / d, (y - ey) / d, d)[1] === -1) shown++;
      }
      expect(shown / of, `${p.s}`).toBeLessThan(0.15);
    }
  });

  it('run on to the next place when one of them is hit where they wait, or killed outright', () => {
    for (const kills of [false, true]) {
      const w = onRoad(1), go = walker(0), b = w.bodies;
      for (let t = 0; t < 60 * 30 && !w.runners!.state[RN.t]; t++) step(w, inputs({ 0: go(w) }));
      for (let t = 0; t < 60 * 8; t++) step(w, inputs({}));
      expect(w.runners!.state[RN.wait]).toBe(0);
      const [i, ...rest] = three(w);
      // (hurt every tick from here on, as by a burn: that sends them on once)
      if (kills) b.hp[i] = 0;
      for (let t = 0; t < 60 * 6; t++) { if (!kills) b.lastHit[i] = w.clock[0]; step(w, inputs({})); }
      expect(w.runners!.state[RN.wait]).toBe(1);
      for (const k of rest) { const [x, y] = byRing(w, RUN.waits[1].at[w.runners!.tag[k] - 1]); expect(Math.hypot(b.x[k] - x, b.y[k] - y)).toBeLessThan(1); }
    }
  });

  it('are not shot down one by one by a wizard who stops at the terrace and casts at them', () => {
    for (const [el, button, hold] of [[EL.lightning, BTN.force, 60], [EL.fire, BTN.force, 30], [EL.lightning, BTN.area, 6], [EL.earth, BTN.force, 30], [EL.cold, BTN.force, 60]] as const) {
      const w = onRoad(1), go = walker(0), b = w.bodies;
      for (let t = 0; t < 60 * 30 && !w.runners!.state[RN.t]; t++) step(w, inputs({ 0: go(w) }));
      for (let k = 0; k < 12; k++) {
        const near = three(w).sort((p, q) => gap(w, p, 0) - gap(w, q, 0))[0];
        if (near === undefined) break;
        cast(w, el, button, b.x[near], b.y[near], hold, 40);
      }
      if (process.env.TOLD) process.stdout.write(`shot at with ${el}, ${button}: ${three(w).length} left with ${three(w).map((i) => b.hp[i].toFixed(0))} hp, bound for ${w.runners!.state[RN.wait]}\n`);
      expect(three(w).length, `${el}`).toBeGreaterThanOrEqual(2);
    }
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
