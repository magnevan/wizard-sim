// The harbor's last fight (floes.ts): goblins drift past the lighthouse on floes, land soaked on a wave, and the road is clear when the last one falls; with real inputs.
import { describe, expect, it } from 'vitest';
import { ARCH, FL, FLOES, FLOE_PHASE, IS, KIND, LS, MAX_SEATS, T, byStore, cellAt, createWorld, floeAt, floePhase, floeSize, harborFought, hashWorld, iceSite, idles, isWet, lampAt, restore, rides, roadIced, snapshot, step, thinFrom, waveReach, type World } from '../src';
import { hands, inputs, put } from './ice-play';
import { backOver, floes, from, lastFight, lastInput } from './harbor-play';

/** At the mended lighthouse, nobody having cast Lightning yet. */
const mended = (n = 1): World => createWorld(5, n, { room: 'opening', checkpoint: 'floes' });
const run = (w: World, s: number, each?: () => boolean | void): number => { for (let t = 0; t < T(s); t++) { step(w, inputs({})); if (each?.()) return t / 60; } return -1; };
const theirs = (w: World, tag?: number): number[] => { const out: number[] = []; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.ice!.ours[i] && (tag === undefined || w.ice!.ours[i] === tag)) out.push(i); return out; };
const whole = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.bodies.hp[s] = 100; };

describe('the floes', () => {
  it('set out once Lightning has been cast, and without that after a while', () => {
    const cast = mended(), not = mended();
    run(cast, 3); expect(floePhase(cast)).toBe(FLOE_PHASE.none);
    cast.lamp!.state[LS.cast] = 1; run(cast, FLOES.after + 0.1); expect(floePhase(cast)).toBe(FLOE_PHASE.coming);
    run(not, FLOES.anyway - 0.5); expect(floePhase(not)).toBe(FLOE_PHASE.none);
    run(not, 1); expect(floePhase(not)).toBe(FLOE_PHASE.coming);
  });

  it('pass the rock over open water, clear of it, and wait until somebody is back on the quay', () => {
    const w = mended(), off: string[] = [], [ox, oy] = byStore(w, [0, 0]), { bay } = iceSite(w);
    w.lamp!.state[LS.cast] = 1;
    run(w, 40, () => {
      for (let k = 0; k < 3; k++) {
        const p = floeAt(w, k), r = p ? floeSize(w, k) + 0.4 : 0;
        if (p) for (let a = 0; a < 12; a++) { const x = p[0] + r * Math.cos(a * 0.5236), y = p[1] + r * Math.sin(a * 0.5236); if (!bay[cellAt(w, ox + x, oy + y)]) off.push(`${k}: ${p.map(Math.round)}`); }
      }
    });
    expect([...new Set(off)]).toEqual([]);
    expect([0, 1, 2].map((k) => w.floes!.state[FL.in + k])).toEqual([0, 0, 0]);
    expect(theirs(w)).toHaveLength(2 * FLOES.crew[0] + FLOES.alone);
    expect(theirs(w).every((i) => rides(w, i) && idles(w, i) && !w.ice!.wetT[i])).toBe(true);
    // the first of them in the picture from the crossing: at most 14 u up and 26 aside
    const [x, y] = floeAt(w, 0)!; expect(Math.abs(x + 30)).toBeLessThan(26); expect(51.5 - y).toBeLessThan(14);
    put(w, 0, ...byStore(w, [-3, 48]));
    expect(run(w, 12, () => w.floes!.state[FL.in] > 0)).toBeGreaterThanOrEqual(0);
  });

  it.each([1, 4])('land everybody on the quay, soaked by the wave they came on (%i)', (n) => {
    const w = floes(n), dry: string[] = [], sea: string[] = [], since = new Map<number, number>(), wet = new Set<number>();
    run(w, 100, () => {
      whole(w);
      for (const i of theirs(w, 3)) { since.set(i, (since.get(i) ?? 0) + 1); if (since.get(i) === 1 && w.ice!.wetT[i]) sea.push(`${from(w, i)}`); if (isWet(w, i)) wet.add(i); if (since.get(i) === T(1.5)) { if (!wet.has(i)) dry.push(`${from(w, i).map(Math.round)}`); w.bodies.hp[i] = 0; } }
      return floePhase(w) === FLOE_PHASE.won;
    });
    expect(floePhase(w)).toBe(FLOE_PHASE.won);
    expect(sea).toEqual([]);
    expect(since.size).toBe(n === 1 ? 2 * FLOES.crew[0] + FLOES.alone : 3 * (FLOES.crew[0] + FLOES.crew[1] * (n - 1)));
    expect(dry.length, dry.join(' ')).toBeLessThanOrEqual(since.size / 10);
  });

  it('bring a brute last, by the haul road', () => {
    const w = mended(); w.lamp!.state[LS.cast] = 1; run(w, 20);
    expect(theirs(w).filter((i) => w.bodies.arch[i] === ARCH.brute).map((i) => w.floes!.on[i])).toEqual([3]);
    const y = FLOES.lands.map((l) => l.ashore[1]); expect(y[0]).toBeGreaterThan(y[1]); expect(y[1]).toBeGreaterThan(y[2]);
  });

  it('lose whoever is knocked off, who swims', () => {
    const w = mended(); w.lamp!.state[LS.cast] = 1; run(w, 14);
    const i = theirs(w)[0]; w.bodies.x[i] += 5; step(w, inputs({})); step(w, inputs({})); step(w, inputs({}));
    expect(rides(w, i)).toBe(false); expect(w.ice!.wetT[i]).toBeGreaterThan(0);
  });
});

describe('the fight', () => {
  // (one fight can cost three times what the next does, on nothing but which body slots the goblins get: the average of four counts.
  // With Cold they strike the frozen up close and catch each other's Lightning, so it may cost them a little more.)
  it.each([1, 2, 3, 4].flatMap((n) => (['lightning', 'coldlightning'] as const).map((how) => [n, how] as const)))('is won by %i with %s, one down at the most', (n, how) => {
    const runs = [5, 6, 7, 8].map((seed) => lastFight(n, how, seed)), mean = (of: (r: (typeof runs)[0]) => number): number => runs.reduce((a, r) => a + of(r), 0) / runs.length;
    for (const r of runs) { expect(r.seconds).toBeGreaterThan(20); expect(r.seconds).toBeLessThan(75); }
    expect(mean((r) => r.hurt) / n).toBeLessThan(n === 1 || how === 'coldlightning' ? 140 : 110); expect(mean((r) => r.downs)).toBeLessThanOrEqual(1);
  }, 60000);

  it('starts and ends with a friend down on the lighthouse\'s rock, who is up again at the end, and clears the road', () => {
    const w = floes(2), h = hands();
    put(w, 1, ...byStore(w, [-60, 55]));
    let fought = false;
    for (let t = 0; t < T(120) && floePhase(w) !== FLOE_PHASE.won; t++) { if (t > 60 && !w.bodies.downed[1]) w.bodies.hp[1] = 0; step(w, inputs({ 0: lastInput(w, 0, 1, h, 'coldlightning') })); fought ||= harborFought(w); if (floePhase(w) !== FLOE_PHASE.won) expect(w.ice!.state[IS.road]).toBe(0); }
    expect(fought).toBe(true); expect(floePhase(w)).toBe(FLOE_PHASE.won);
    step(w, inputs({}));
    expect(w.bodies.downed[1]).toBe(0);
    run(w, 5); expect(roadIced(w)).toBe(false); expect(harborFought(w)).toBe(false);
  });

  it('comes to the quay by itself after a while, and waits there for wizards who stay by the lighthouse', () => {
    const w = mended(); w.lamp!.state[LS.cast] = 1; put(w, 0, lampAt(w)[0], lampAt(w)[1] + 4);
    run(w, 110, () => whole(w));
    expect([0, 1, 2].every((k) => w.floes!.state[FL.in + k] > 0)).toBe(true);
    expect(theirs(w, 3)).toHaveLength(11);
    for (const i of theirs(w, 3)) expect(from(w, i)[0]).toBeGreaterThan(-14);
    put(w, 0, ...byStore(w, [-3, 40]));
    expect(run(w, 12, () => theirs(w).some((i) => Math.hypot(...[0, 1].map((a) => from(w, i)[a] - from(w, 0)[a])) < 1.5))).toBeGreaterThan(0);
  });

  it('puts everybody back on their feet on the quay when all are down, and goes on', () => {
    const w = floes(1); run(w, 32);
    const left = theirs(w).length;
    for (let t = 0; t < T(20) && !(t > 60 && !w.bodies.downed[0]); t++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; step(w, inputs({})); w.floes!.state[FL.gap] = 0; }
    expect(w.bodies.downed[0]).toBe(0); expect(from(w, 0)[0]).toBeGreaterThan(-15); expect(theirs(w)).toHaveLength(left);
  });

  it('plays on the same from a snapshot in the middle', () => {
    const w = floes(2); run(w, 27);
    const s = snapshot(w); run(w, 5);
    const then = hashWorld(w);
    restore(w, s); run(w, 5);
    expect(hashWorld(w)).toBe(then);
  });
});

it.each([1, 4])('everybody gets back over the gap on the ice one of them lays, in under 25 s (%i)', (n) => {
  const { arrived, falls } = backOver(n);
  expect(arrived).toHaveLength(n); expect(Math.max(...arrived)).toBeLessThan(25); expect(falls).toBeLessThanOrEqual(1);
});

it('the waves break over the quay\'s long side once the ice is gone, and not before', () => {
  const w = mended(), at = byStore(w, [-8.5, 13]);
  run(w, 5); expect(waveReach(w)).toBeGreaterThan(4);
  let wet = 0; run(w, 7, () => { put(w, 0, ...at); if (isWet(w, 0)) wet++; }); expect(wet).toBeGreaterThan(0);
  expect(thinFrom(-10)).toBeGreaterThan(13);
  const before = createWorld(5, 1, { room: 'opening', checkpoint: 'harbor' }); before.ice!.state[IS.look] = 1e6; wet = 0;
  run(before, 8, () => { put(before, 0, ...byStore(before, [-8.5, 30])); before.bodies.hp[0] = 100; before.ice!.state[IS.gust] = 999; if (before.lamp!.waved[0]) wet++; }); expect(wet).toBe(0);
});

describe('goblins off their floe', () => {
  it('swim to the quay from all round the lighthouse\'s rock, once nobody is near', () => {
    const lost: string[] = [];
    for (const [at, dx, dy] of [[10, 0, 6], [13, 6, 0], [13, 0, 6], [16, 0, 6]] as const) {
      const w = floes(1), b = w.bodies, mine: number[] = [];
      put(w, 0, ...byStore(w, [-50, 53]));
      for (let t = 0; t < T(62); t++) {
        if (t === T(at)) for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.floes!.on[i] === 1) { mine.push(i); b.x[i] += dx; b.y[i] += dy; b.lastHit[i] = w.clock[0]; }
        if (t === T(26)) put(w, 0, ...byStore(w, [-3, 45]));
        step(w, inputs({})); b.hp[0] = 100;
      }
      for (const i of mine) if (from(w, i)[0] < -24) lost.push(`${at} ${dx},${dy}: ${from(w, i).map(Math.round)}`);
    }
    expect(lost).toEqual([]);
  });

  it('get past the broken end of the causeway from the south', () => {
    const w = floes(1), b = w.bodies, mine: number[] = [];
    run(w, 3); put(w, 0, ...byStore(w, [-3, 45]));
    for (let i = MAX_SEATS; i < b.kind.length; i++) if (w.floes!.on[i] === 1) { const at = ([[-36.5, 57], [-45, 66], [-55, 64], [-34, 60]] as const)[mine.length]; mine.push(i); [b.x[i], b.y[i]] = byStore(w, at); }
    expect(mine).toHaveLength(4);
    run(w, 45, () => { b.hp[0] = 100; });
    expect(mine.map((i) => from(w, i)).filter(([x]) => x < -24)).toEqual([]);
  });

  it('wait on the quay for the one by the lighthouse, wherever else a friend is', () => {
    const w = mended(2); w.lamp!.state[LS.cast] = 1; put(w, 1, w.bodies.x[0] + 230, w.bodies.y[0]);
    run(w, 118, () => whole(w));
    expect(theirs(w, 3).length).toBeGreaterThan(12);
    for (const i of theirs(w, 3)) expect(from(w, i)[0]).toBeGreaterThan(-14);
  });

  it('lay no ice while they drift frozen', () => {
    const w = mended(); w.lamp!.state[LS.cast] = 1; run(w, 8);
    const n = w.live.n; run(w, 6, () => { for (const i of theirs(w)) w.bodies.frozen[i] = 9; });
    expect(w.live.n).toBe(n);
  });
});

it('every floe goes under in the end, also when all of them are won out at sea', () => {
  const w = mended(); w.lamp!.state[LS.cast] = 1; run(w, 24);
  for (const i of theirs(w)) w.bodies.hp[i] = 0;
  put(w, 0, ...byStore(w, [-3, 40]));
  run(w, 70, () => floePhase(w) === FLOE_PHASE.won); expect(floePhase(w)).toBe(FLOE_PHASE.won);
  run(w, 8); expect([0, 1, 2].map((k) => floeAt(w, k))).toEqual([undefined, undefined, undefined]);
});
