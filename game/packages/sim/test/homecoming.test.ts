// The way back to the graduation court (homecoming.ts), walked with real inputs.
import { describe, expect, it } from 'vitest';
import {
  ARCH, BS_BEND, BTN, CF, findTunable, resetTuning, courtBram, NO_INPUT, HOME, HOME_LONG, HS, KIND, LESSON, RING_PHASE, RS, T, WALK, benchAt, byRing, createWorld, goingHome, hashWorld, homeDusk, homeFor, homeLamp, homeLook, homeSaid, homeWave, lanternAt, lanternFor, restore, ringSergeant, saying, snapshot, spawnEnemy, step, wayDark, type World,
} from '../src';
import { goTo, inputs, put } from './ice-play';

const won = (n = 1, seed = 5): World => createWorld(seed, n, { room: 'opening', checkpoint: 'end' });
const idle = (w: World, s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({})); };
const lit = (w: World): number => w.home!.state[HS.lit];

/** Seat i's walk along the way and up to its lantern: the next point it is after. */
function walker(w: World, i: number, side = 0): () => ReturnType<typeof goTo> {
  const way = [...HOME.way.slice(1).map(([x, y]) => byRing(w, [x + side, y])), lanternAt(w, i)!];
  let k = 0;
  return () => {
    if (k < way.length - 1 && Math.hypot(w.bodies.x[i] - way[k][0], w.bodies.y[i] - way[k][1]) < 1.5) k++;
    return goTo(w, i, way[k][0], way[k][1]);
  };
}

describe('the way back', () => {
  it('begins with the last fight won, and not before', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'court' });
    idle(w, 1);
    expect([goingHome(w), homeFor(w), wayDark(w)]).toEqual([false, -1, true]);
    put(w, 0, ...lanternAt(w, 0)!);
    idle(w, 1);
    expect(lanternFor(w, 0)).toBe(-1);
    w.ring!.state[RS.phase] = RING_PHASE.mended; w.ring!.state[RS.over] = 1;
    step(w, inputs({}));
    expect(goingHome(w)).toBe(true);
    expect(createWorld(5, 1, { room: 'opening' }).home!.state[HS.t]).toBe(0);
  });

  it('lights no lamp off the way until everybody is past the garden\'s fork, and those beyond it before it is seen', () => {
    const w = won(2), out = w.bend!.state[BS_BEND.out], last = HOME.lamps.length - 1, seen = (i: number, y: number): void => put(w, i, ...byRing(w, [2, y]));
    expect(out).toBeGreaterThan(0);
    idle(w, 12);
    expect(w.bend!.state[BS_BEND.out]).toBe(out);
    // out of the passage, the two past the fork are lit and the one by the lower path is not
    seen(0, -98); seen(1, -98); idle(w, 5);
    expect(HOME.fork.lamps.every((k) => homeLamp(w, k) > 0)).toBe(true);
    expect(homeLamp(w, last)).toBe(-1);
    // one of them down the lower path, the other past the fork: still not
    put(w, 1, ...byRing(w, [17, -112])); put(w, 0, ...byRing(w, [33, -154])); idle(w, 5);
    expect(homeLamp(w, last - 1)).toBeGreaterThan(0);
    expect([homeLamp(w, last), w.bend!.state[BS_BEND.out]]).toEqual([-1, out]);
    put(w, 1, ...byRing(w, [12, -131])); idle(w, 1 + out * 0.6);
    expect(homeLamp(w, last)).toBeGreaterThan(0);
    expect(w.bend!.state[BS_BEND.out]).toBe(0);
    expect(HOME.lamps[HOME.court][0]).toEqual([25.8, -150.2]);
  });

  it('lights the first lamps by itself, with the view on them, and the rest a little ahead of whoever walks there', () => {
    const w = won();
    idle(w, 32);
    expect(homeLook(w)).toBeUndefined();
    expect(lit(w)).toBe(HOME.first);
    expect(homeLamp(w, 0)).toBeGreaterThan(homeLamp(w, HOME.first - 1));
    const go = walker(w, 0), at: number[] = [];
    for (let t = 0; t < T(50) && lanternFor(w, 0) < 0; t++) {
      const was = lit(w);
      step(w, inputs({ 0: go() }));
      expect(lit(w) - was).toBeLessThanOrEqual(1);
      if (lit(w) > was) {
        const g = HOME.lamps[was], [x, y] = byRing(w, g[0]);
        at.push(Math.hypot(w.bodies.x[0] - x, w.bodies.y[0] - y));
      }
    }
    expect(lit(w)).toBe(HOME.lamps.length);
    expect(Math.min(...at)).toBeGreaterThan(5);
    expect(wayDark(w)).toBe(false);
  });

  it('lets the evening fall slowly, only ever further, and done by the lantern, and for whoever stands still too', () => {
    const before = createWorld(5, 1, { room: 'opening', checkpoint: 'court' });
    idle(before, 2);
    expect(homeDusk(before)).toBe(0);
    const w = won(), go = walker(w, 0);
    expect(homeDusk(w)).toBeLessThan(0.01);
    let was = 0, most = 0;
    for (let t = 0; t < T(60) && lanternFor(w, 0) < 0; t++) {
      step(w, inputs({ 0: go() }));
      most = Math.max(most, homeDusk(w) - was); expect(homeDusk(w)).toBeGreaterThanOrEqual(was); was = homeDusk(w);
    }
    expect(was).toBe(1);
    expect(most * T(1)).toBeLessThanOrEqual(1 / HOME.dusk.fast + 1e-9);
    // (a blink to the way's end doesn't bring it down at once)
    const far = won();
    put(far, 0, ...lanternAt(far, 0)!);
    idle(far, 2);
    expect(homeDusk(far)).toBeLessThan(0.1);
    const still = won();
    idle(still, HOME.dusk.slow / 2);
    expect(homeDusk(still)).toBeCloseTo(0.5, 1);
  });

  it('is walked in about half a minute, and each lantern lights for its own wizard alone', () => {
    for (const n of [1, 2, 4]) {
      const w = won(n), go = Array.from({ length: n }, (_, i) => walker(w, i, (i - (n - 1) / 2) * 0.4));
      let t = 0;
      for (; t < T(60) && go.some((_, i) => lanternFor(w, i) < 0); t++) step(w, inputs(Object.fromEntries(go.map((g, i) => [i, g()]))));
      expect(t / 60, `${n}`).toBeLessThan(45);
      for (let i = 0; i < n; i++) expect(w.bodies.hp[i]).toBe(w.bodies.maxHp[i]);
    }
    const w = won(2);
    put(w, 1, ...lanternAt(w, 1)!);
    idle(w, 1);
    expect([lanternFor(w, 0), lanternFor(w, 1) > 0]).toEqual([-1, true]);
  });

  it('has the sergeant say once how quiet it is, near a wizard, before anybody of theirs sets off or a lamp lights', () => {
    for (const [n, x, y] of [[1, 21, -2], [4, 21, -2], [2, -4, -12], [1, -25, 0], [1, -20, 18], [1, 0, 40], [1, -18, 0], [1, 0, 18], [1, -18, -6]] as const) {
      const w = won(n), b = w.bodies, two = [ringSergeant(w), courtBram(w)], said: number[] = [];
      for (let i = 0; i < n; i++) put(w, i, ...byRing(w, [x + i, y]));
      for (let t = 0; t < T(16); t++) {
        step(w, inputs({}));
        const on = saying(w, 'listen');
        if (on && !said.length) { said.push(homeFor(w)); expect(Math.min(...Array.from({ length: n }, (_, i) => Math.hypot(b.x[i] - b.x[two[0]], b.y[i] - b.y[two[0]])))).toBeLessThan(HOME.lead.near + 1.1); }
        if (on) said[1] = homeFor(w);
        if (homeSaid(w) < 0) expect([w.home!.state[HS.look], lit(w), [...w.home!.walk]]).toEqual([0, 0, [WALK.waits, WALK.waits]]);
      }
      expect(said[0], `${n}`).toBeGreaterThan(1.9); expect(said[0], `${n}`).toBeLessThan(x > 0 ? 3 : 9);
      expect(said[1] - said[0], `${n}`).toBeLessThan(3.1);
    }
  });

  it('has her say it clear of whoever fell there, and on the camera\'s side of them', () => {
    for (const giant of [true, false]) {
      const w = won(); idle(w, 0.1);
      const b = w.bodies, her = ringSergeant(w), [x, y] = [b.x[her], b.y[her]];
      // the dead lie where she stands and all along her way to the wizard, as the fight leaves them
      const lie: number[] = [];
      for (let k = 0; k < (giant ? 1 : 7); k++) {
        const u = giant ? 0.55 : k / 7, i = spawnEnemy(w, giant ? ARCH.brute : ARCH.swarmer, x + (b.x[0] - x) * u, y + (b.y[0] - y) * u + (k % 2));
        b.hp[i] = 0; b.lastHit[i] = w.clock[0]; lie.push(i);
      }
      let said = 0;
      for (let t = 0; t < T(9) && !said; t++) { step(w, inputs({})); if (saying(w, 'listen')) said = homeFor(w); }
      expect(said).toBeGreaterThan(1.9); expect(said).toBeLessThan(5);
      for (const i of lie) {
        const dx = b.x[i] - b.x[her], dy = b.y[i] - b.y[her];
        expect(Math.hypot(dx, dy)).toBeGreaterThan(1.5 + b.r[i] - 0.01);
        expect(dy > 0 && dy < 3 && Math.abs(dx) < 1.4).toBe(false);
      }
      expect(Math.hypot(b.x[her] - b.x[0], b.y[her] - b.y[0])).toBeLessThan(HOME.lead.near + 0.1);
    }
  });

  it('has the sergeant walk with them, no further off than the picture, and stand among the rest in the end', () => {
    const w = won(), b = w.bodies, go = walker(w, 0), bench = benchAt(w)!;
    let most = 0;
    for (let t = 0; t < T(60); t++) {
      step(w, inputs({ 0: go() }));
      const i = ringSergeant(w);
      expect(i).toBeGreaterThan(0);
      if (t > T(18) && w.home!.walk[0] === WALK.walks) most = Math.max(most, Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0]));
    }
    const i = ringSergeant(w);
    expect(most).toBeLessThan(9);
    expect(Math.hypot(b.x[i] - bench.x - HOME.walkers[0].at[0], b.y[i] - bench.y - HOME.walkers[0].at[1])).toBeLessThan(0.3);
  });

  it('has the sergeant as close beside them at any pace (BODY.pace)', () => {
    const far = (pace: number): number => {
      findTunable('body.pace')!.set(pace);
      const w = won(), b = w.bodies, go = walker(w, 0); let most = 0;
      for (let t = 0; t < T(60); t++) { step(w, inputs({ 0: go() })); const i = ringSergeant(w); if (t > T(18) && w.home!.walk[0] === WALK.walks) most = Math.max(most, Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])); }
      return most;
    };
    try { expect([far(0.6), far(1.4)].filter((d) => !(d > 0 && d < 9))).toEqual([]); } finally { resetTuning(); }
  });

  it('has her stand while they stand, and never push one', () => {
    const w = won(), b = w.bodies, i = ringSergeant(w), go = walker(w, 0);
    for (let t = 0; t < T(16); t++) step(w, inputs({ 0: go() }));
    idle(w, 8);
    const at = [b.x[0], b.y[0], b.x[i], b.y[i]];
    idle(w, 3);
    expect([b.x[0], b.y[0]]).toEqual(at.slice(0, 2));
    expect(Math.hypot(b.x[i] - at[2], b.y[i] - at[3])).toBeLessThan(0.1);
  });

  it('has the two of them lead the way when nobody does: she waves, they walk to the stair\'s foot and wait there, and the first lamps catch as they get there', () => {
    const w = won(), b = w.bodies, two = [ringSergeant(w), courtBram(w)], from = two.map((i) => [b.x[i], b.y[i]]);
    const foot = HOME.walkers.map((o) => byRing(w, o.foot)), moved = (k: number): number => Math.hypot(b.x[two[k]] - from[k][0], b.y[two[k]] - from[k][1]), off = (k: number): number => Math.hypot(b.x[two[k]] - foot[k][0], b.y[two[k]] - foot[k][1]);
    idle(w, HOME.lead.still + 0.5);
    while (!w.home!.state[HS.near]) idle(w, 0.1);
    expect(Math.hypot(b.x[two[0]] - b.x[0], b.y[two[0]] - b.y[0])).toBeLessThan(HOME.lead.near);
    expect(Math.hypot(b.x[two[0]] - b.x[0], b.y[two[0]] - b.y[0])).toBeGreaterThan(5);
    idle(w, HOME.lead.turns - 0.15);
    const [mx, my] = byRing(w, [0, 0]);
    expect(Math.cos(b.face[two[0]] * Math.PI * 2 - Math.atan2(my - b.y[two[0]], mx - b.x[two[0]]))).toBeGreaterThan(0.95);
    expect(homeWave(w)).toBeUndefined();
    idle(w, 1);
    expect(homeWave(w)).toBeGreaterThan(0);
    expect(moved(1)).toBeLessThan(0.2);
    expect(homeLook(w)).toBeUndefined();
    idle(w, 1.2);
    expect(homeLook(w)).toBeGreaterThan(0);
    let t = homeFor(w);
    while (homeLamp(w, 0) < 0 && t < 40) { idle(w, 0.1); t = homeFor(w); }
    expect(t).toBeLessThan(HOME.latest);
    expect(off(0)).toBeLessThan(3);
    idle(w, 5);
    expect([off(0) < 0.3, off(1) < 0.3]).toEqual([true, true]);
    expect(w.home!.state[HS.foot]).toBeGreaterThan(0);
    // (and they stay, turned to the party, and she waves again)
    let waves = 0;
    for (let k = 0; k < 120; k++) { const was = homeWave(w); idle(w, 0.1); if (was === undefined && homeWave(w) !== undefined) waves++; }
    expect(waves).toBeGreaterThan(1);
    expect([off(0) < 0.3, off(1) < 0.3]).toEqual([true, true]);
    expect(Math.cos(b.face[two[0]] * Math.PI * 2 - Math.atan2(b.y[0] - b.y[two[0]], b.x[0] - b.x[two[0]]))).toBeGreaterThan(0.95);
  });

  it('has the two join whoever follows them, once and for all, and never stand and wait again', () => {
    for (const wait of [0, 4, 7, 11, 24]) {
      const w = won(), b = w.bodies, two = [ringSergeant(w), courtBram(w)], go = walker(w, 0);
      idle(w, wait);
      let joined = -1, most = 0;
      for (let t = 0; t < T(32) && lanternFor(w, 0) < 0; t++) {
        step(w, inputs({ 0: go() }));
        const s = [0, 1].map((k) => w.home!.walk[k]);
        if (joined < 0 && s.every((x) => x >= WALK.walks)) joined = t;
        if (joined >= 0) expect(Math.min(...s)).toBeGreaterThanOrEqual(WALK.walks);
        if (wait === 0) expect(s.includes(WALK.leads)).toBe(false);
        if (joined >= 0 && t > joined + T(3)) most = Math.max(most, ...two.map((i) => Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])));
        if (wait === 0) expect(homeWave(w)).toBeUndefined();
      }
      expect(joined, `${wait}`).toBeGreaterThanOrEqual(0);
      expect(joined, `${wait}`).toBeLessThan(T(14));
      expect(most, `${wait}`).toBeLessThan(16);
    }
  });

  it('is not put off by a step or two: whoever stops again is waved along after all, by both of them', () => {
    for (const [at, long] of [[2, 0.5], [2.6, 0.2], [2.7, 0.7], [4, 0.6], [6, 0.4], [1, 2]]) {
      const w = won(), go = walker(w, 0);
      idle(w, at);
      for (let t = 0; t < T(long); t++) step(w, inputs({ 0: go() }));
      idle(w, 26);
      expect([...w.home!.walk], `${at} ${long}`).toEqual([WALK.leads, WALK.leads]);
      expect(lit(w), `${at} ${long}`).toBe(HOME.first);
      const st = w.home!.state;
      expect(st[HS.foot] > st[HS.off] && st[HS.look] === st[HS.off], `${at} ${long}`).toBe(true);
    }
  });

  it('lights a wizard\'s lantern from either end of the bench too, and not from further off', () => {
    const bench = benchAt(won())!, y = bench.y - HOME.bench.north;
    for (const [dx, lights] of [[-4.2, true], [4.2, true], [-6, false], [6, false]] as const) {
      const w = won();
      put(w, 0, bench.x + dx, y);
      idle(w, 0.2);
      expect(lanternFor(w, 0) >= 0, `${dx}`).toBe(lights);
    }
  });

  it('is called by the teacher once, and only near the star', () => {
    const w = won(), bench = benchAt(w)!;
    idle(w, 1);
    expect(saying(w, 'yourTurn')).toBe(false);
    put(w, 0, bench.x + LESSON.star[0], bench.y + LESSON.star[1] + 5);
    idle(w, 1);
    expect(saying(w, 'yourTurn')).toBe(true);
  });

  it('leaves nobody lying', () => {
    const w = won(2);
    idle(w, 1);
    w.bodies.hp[0] = 0;
    idle(w, 4);
    expect([w.bodies.downed[0], w.bodies.kind[0], w.bodies.hp[0] > 0]).toEqual([0, KIND.wizard, true]);
  });

  it('is the same after a rollback', () => {
    const w = won(2), go = walker(w, 0);
    for (let t = 0; t < T(12); t++) step(w, inputs({ 0: go() }));
    const s = snapshot(w), runs: number[] = [];
    for (let k = 0; k < 2; k++) {
      for (let t = 0; t < T(6); t++) step(w, inputs({ 0: goTo(w, 0, ...byRing(w, HOME.way[6])) }));
      runs.push(hashWorld(w)); restore(w, s);
    }
    expect(runs[0]).toBe(runs[1]);
    expect(HOME_LONG).toBeGreaterThan(140);
  });

  it('puts whoever joins on the way beside the foremost, so that the lamps and the sergeant stay with the party', () => {
    const w = won();
    idle(w, 8);
    idle(w, 20);   // (she and Bram are at the stair's foot)
    const lamps = lit(w), her = ringSergeant(w), x = w.bodies.x[her], y = w.bodies.y[her];
    step(w, [NO_INPUT, { ...NO_INPUT, buttons: BTN.join }, NO_INPUT, NO_INPUT]);
    expect(w.seats.active[1]).toBe(1);
    expect(Math.hypot(w.bodies.x[1] - w.bodies.x[0], w.bodies.y[1] - w.bodies.y[0])).toBeLessThan(2);
    idle(w, 6);
    expect([lit(w), w.home!.state[HS.called]]).toEqual([lamps, 0]);
    expect(Math.hypot(w.bodies.x[her] - x, w.bodies.y[her] - y)).toBeLessThan(3);
  });

  it('holds the sergeant where she is while she is frozen', () => {
    const w = won();
    idle(w, 4);
    const her = ringSergeant(w), x = w.bodies.x[her], y = w.bodies.y[her];
    w.bodies.frozen[her] = 120;
    put(w, 0, ...byRing(w, HOME.way[3]));
    idle(w, 1);
    expect(Math.hypot(w.bodies.x[her] - x, w.bodies.y[her] - y)).toBeLessThan(0.3);
  });

  it('replays alike past the lanterns', () => {
    const w = won(2);
    idle(w, 4);
    put(w, 0, ...byRing(w, [33, -146])); put(w, 1, ...byRing(w, [31, -146]));
    const s = snapshot(w), runs: number[] = [];
    for (let k = 0; k < 2; k++) {
      for (let t = 0; t < T(12); t++) step(w, inputs({ 0: goTo(w, 0, ...lanternAt(w, 0)!), 1: goTo(w, 1, ...lanternAt(w, 1)!) }));
      expect(Math.min(lanternFor(w, 0), lanternFor(w, 1))).toBeGreaterThan(0);
      runs.push(hashWorld(w)); restore(w, s);
      expect(lanternFor(w, 0)).toBe(-1);
    }
    expect(runs[0]).toBe(runs[1]);
  });

  it('takes the sergeant and Bram over from the last fight wherever it leaves them, and brings both to their places', () => {
    const w = won(), two = [ringSergeant(w), courtBram(w)], go = walker(w, 0), bench = benchAt(w)!;
    expect(two.every((i) => i >= 0)).toBe(true);
    // (he had run out after the last goblin, and she was in the middle of a shove)
    put(w, two[1], ...byRing(w, [16, 6])); w.court!.state[CF.shove] = 5;
    let far = 0;
    for (let t = 0; t < T(55); t++) {
      step(w, inputs({ 0: go() }));
      if (t === 0) expect(w.court!.state[CF.shove]).toBe(0);
      if (t > T(12) && lanternFor(w, 0) < 0) far = Math.max(far, ...two.map((i) => Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])));
    }
    expect(far).toBeLessThan(16);
    two.forEach((i, k) => {
      const [x, y] = HOME.walkers[k].at;
      expect(w.home!.walk[k]).toBe(WALK.there);
      expect(Math.hypot(w.bodies.x[i] - bench.x - x, w.bodies.y[i] - bench.y - y), `walker ${k}`).toBeLessThan(1);
    });
  });
});
