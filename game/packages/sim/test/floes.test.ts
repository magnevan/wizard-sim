// The harbor's last fight (floes.ts): goblins drift past the lighthouse on floes, land soaked on a wave, and the road is clear when the last one falls; with real inputs.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, EL, EV, FL, FLOES, FLOE_PHASE, IS, KIND, LS, MAX_SEATS, N_EL, T, braces, castOnFloes, byStore, cellAt, createWorld, floeAt, floeBroke, floePhase, floeSize, floeSunk, freezeRound, harborFought, hashWorld, iceSite, idles, isWet, lampAt, openWater, restore, rides, roadShut, rousedBy, snapshot, step, thinFrom, waveReach, type World } from '../src';
import { heldBlow } from '../src/blows';
import { aimAt, begin, casting, hands, inputs, put, rune } from './ice-play';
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
  // With Cold they all go up to the same frozen goblins and catch each other's spells, three of them worst, so it costs more, and
  // more again with the shorter freezes of design/2026-12-29-numbers-from-an-evening. Four with Lightning fall 0 to 4 times a fight, 0.9 on average, so their average takes sixteen fights.)
  it.each([1, 2, 3, 4].flatMap((n) => (['lightning', 'coldlightning'] as const).map((how) => [n, how] as const)))('is won by %i with %s', (n, how) => {
    const runs = Array.from({ length: n === 4 && how === 'lightning' ? 16 : 4 }, (_, k) => lastFight(n, how, 5 + k)), mean = (of: (r: (typeof runs)[0]) => number): number => runs.reduce((a, r) => a + of(r), 0) / runs.length;
    for (const r of runs) { expect(r.seconds).toBeGreaterThan(20); expect(r.seconds).toBeLessThan(75); }
    expect(mean((r) => r.hurt) / n).toBeLessThan(how === 'coldlightning' && n % 2 ? (n === 3 ? 230 : 200) : n === 1 || how === 'coldlightning' ? 140 : 110); expect(mean((r) => r.downs)).toBeLessThanOrEqual(how === 'coldlightning' && n === 3 ? 2.5 : 1);
  }, 240_000);

  it('starts and ends with a friend down on the lighthouse\'s rock, who is up again at the end, and clears the road', () => {
    const w = floes(2), h = hands();
    put(w, 1, ...byStore(w, [-60, 55]));
    let fought = false;
    for (let t = 0; t < T(120) && floePhase(w) !== FLOE_PHASE.won; t++) { if (t > 60 && !w.bodies.downed[1]) w.bodies.hp[1] = 0; step(w, inputs({ 0: lastInput(w, 0, 1, h, 'coldlightning') })); fought ||= harborFought(w); if (floePhase(w) !== FLOE_PHASE.won) expect(w.ice!.state[IS.road]).toBe(0); }
    expect(fought).toBe(true); expect(floePhase(w)).toBe(FLOE_PHASE.won);
    step(w, inputs({}));
    expect(w.bodies.downed[1]).toBe(0);
    run(w, 5); expect(roadShut(w)).toBe(false); expect(harborFought(w)).toBe(false);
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

describe('a wizard who comes out to the floes', () => {
  /** The first floe where it waits, seat 0 beside it on ice whose edge is `gap` u from its rim. */
  const beside = (gap: number): { w: World; hold: () => void } => {
    const w = floes(1), at = [-28, 41] as const;
    put(w, 0, ...byStore(w, [-3, 25]));
    while (w.floes!.state[FL.t] < T(26)) { step(w, inputs({})); w.floes!.state[FL.waited] = 0; w.floes!.state[FL.in] = 0; }
    const r = floeSize(w, 0), x = at[0] + r + gap + 2;
    const hold = (): void => { freezeRound(w, ...byStore(w, [x, at[1]]), 2); w.bodies.hp[0] = 100; w.floes!.state[FL.waited] = 0; };
    hold(); put(w, 0, ...byStore(w, [x, at[1]]));
    return { w, hold };
  };
  const crew = (w: World, k = 0): number[] => theirs(w).filter((i) => w.floes!.on[i] === k + 1);
  /** How far a body looks off the way to seat 0, turns. */
  const off = (w: World, i: number): number => { const a = w.bodies.face[i] - Math.atan2(w.bodies.y[0] - w.bodies.y[i], w.bodies.x[0] - w.bodies.x[i]) / (2 * Math.PI); return Math.abs(a - Math.round(a)); };

  it('is faced by everybody on it, who shake their weapons and stay where the ice falls short', () => {
    const { w, hold } = beside(2.2), on = crew(w);
    expect(on).toHaveLength(4);
    run(w, 3, hold);
    expect(crew(w)).toEqual(on);
    expect(on.map((i) => braces(w, i))).toEqual([true, true, true, true]);
    for (const i of on) expect(off(w, i)).toBeLessThan(0.02);
    // frozen, one does neither
    w.bodies.frozen[on[0]] = T(1); expect(braces(w, on[0])).toBe(false);
  });

  it('has them over the ice at him one after the other once it touches', () => {
    const { w, hold } = beside(0.3), landed: number[] = [], first = new Map<number, number>();
    run(w, 6, () => { hold(); for (const i of theirs(w, 3)) if (!first.has(i)) { first.set(i, w.clock[0]); landed.push(i); expect(openWater(w, w.bodies.x[i], w.bodies.y[i])).toBe(false); } });
    expect(landed).toHaveLength(4);
    const at = [...first.values()]; for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1]).toBeGreaterThanOrEqual(T(FLOES.each1));
    expect(theirs(w, 3).some((i) => Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0]) < 1.6)).toBe(true);
  });

  it('has nobody jump on to a scrap of ice that leads nowhere', () => {
    const { w, hold } = beside(4), [x, y] = floeAt(w, 0)!, r = floeSize(w, 0), on = crew(w);
    run(w, 3, () => { hold(); freezeRound(w, ...byStore(w, [x + r + 0.6, y]), 0.9); });
    expect(crew(w)).toEqual(on); expect(braces(w, on[0])).toBe(true);
  });

  it('plays on the same from a snapshot while they come over', () => {
    const { w, hold } = beside(0.3); expect(run(w, 3, () => { hold(); return theirs(w, 3).some((i) => w.floes!.air[i] > 0) || w.floes!.state[FL.over] > 0; })).toBeGreaterThanOrEqual(0);
    const s = snapshot(w); run(w, 2, hold); const then = hashWorld(w), left = crew(w).length;
    expect(left).toBeLessThan(4);
    restore(w, s); run(w, 2, hold); expect(hashWorld(w)).toBe(then);
  });

  it('who draws the second crew off after a landing doesn\'t bring the brute in early', () => {
    const w = floes(1), st = w.floes!.state; put(w, 0, ...byStore(w, [-3, 40]));
    expect(run(w, 60, () => { whole(w); return st[FL.in] > 0; })).toBeGreaterThan(0);
    run(w, 4, () => { whole(w); });
    for (const i of crew(w, 1)) { w.floes!.on[i] = 0; w.ice!.ours[i] = 3; put(w, i, ...byStore(w, [-5, 30])); }
    expect(run(w, 30, () => { whole(w); return st[FL.in + 1] > 0; })).toBeGreaterThanOrEqual(0);
    expect(run(w, 40, () => { whole(w); return st[FL.in + 2] > 0; })).toBeGreaterThanOrEqual(FLOES.next - 0.1);
  });

  it('meets the brute before the others', () => {
    const w = floes(1); let first = -1;
    put(w, 0, ...byStore(w, [-3, 40]));
    run(w, 60, () => {
      w.floes!.state[FL.waited] = 0; w.floes!.state[FL.in] = 0; w.bodies.hp[0] = 100;
      if (w.floes!.state[FL.t] < T(34)) return false;
      const [x, y] = floeAt(w, 2)!; freezeRound(w, ...byStore(w, [x - 4.4, y]), 2.4);
      if (w.floes!.state[FL.t] === T(34)) put(w, 0, ...byStore(w, [x - 5, y]));
      for (let i = MAX_SEATS; first < 0 && i < w.bodies.kind.length; i++) if (w.floes!.air[i]) first = i;
      return first >= 0;
    });
    expect(first).toBeGreaterThan(0); expect(w.bodies.arch[first]).toBe(ARCH.brute);
  });

  it('is answered from afar by the crew of whoever he hits, for a while', () => {
    const w = floes(1); run(w, 26, () => { w.floes!.state[FL.waited] = 0; w.floes!.state[FL.in] = 0; }); put(w, 0, ...byStore(w, [-3, 25]));
    run(w, 0.1); expect(rousedBy(w, 0)).toBe(-1);
    w.bodies.lastHit[crew(w)[0]] = w.clock[0];
    expect(rousedBy(w, 0)).toBe(0); expect(rousedBy(w, 1)).toBe(-1);
    run(w, FLOES.angry + 0.1); expect(rousedBy(w, 0)).toBe(-1);
  });

  it('who beats a whole crew out there has no landing to wait for', () => {
    const w = floes(1); put(w, 0, ...byStore(w, [-29, 51.5]));
    run(w, 23, () => { freezeRound(w, ...byStore(w, [-29, 51.5]), 2); w.floes!.state[FL.in] = 0; });
    for (const i of crew(w)) w.bodies.hp[i] = 0;
    const st = w.floes!.state;
    expect(run(w, 12, () => { freezeRound(w, ...byStore(w, [-29, 51.5]), 2); return st[FL.in] > 0; })).toBeGreaterThanOrEqual(0);
    // the next still waits for somebody on the quay
    run(w, 10, () => { freezeRound(w, ...byStore(w, [-29, 51.5]), 2); });
    expect(st[FL.in + 1]).toBe(0);
    put(w, 0, ...byStore(w, [-3, 40]));
    expect(run(w, 12, () => st[FL.in + 1] > 0)).toBeGreaterThanOrEqual(0);
  });
});

describe('Fire on a floe', () => {
  const crew = (w: World, k: number): number[] => theirs(w).filter((i) => w.floes!.on[i] === k + 1);
  /** Floe k waiting off the quay, seat 0 (and friends) on the quay 13 u from it; `hold` keeps them unhurt and it waiting. */
  const waiting = (k: number, n = 1): { w: World; hold: () => void } => {
    const w = floes(n), st = w.floes!.state, spot = byStore(w, [-15, [41, 23, 15][k]]);
    const hold = (): void => { whole(w); for (let s = 0; s < n; s++) put(w, s, spot[0], spot[1] + s * 1.5); st[FL.waited] = 0; for (let j = 0; j < 3; j++) if (!floeBroke(w, j)) st[FL.in + j] = 0; };
    while (st[FL.t] < T(k === 2 ? 34 : 28)) { hold(); step(w, inputs({})); }
    return { w, hold };
  };
  /** Seat 0 places one Fire after another on floe k: casts until it broke, or -1. */
  const burn = (w: World, k: number, hold: () => void, el: number = EL.fire): number => {
    const h = hands(); let casts = 0;
    for (let t = 0; t < T(12) && !floeBroke(w, k); t++) {
      hold();
      const c = casting(h);
      if (!c && rune(w, 0, el) >= 1) { begin(h, el, BTN.area, 6); casts++; }
      step(w, inputs({ 0: { ...aimAt(w, 0, ...byStore(w, floeAt(w, k)!)), ...c } }));
    }
    return floeBroke(w, k) ? casts : -1;
  };
  const spell = (by: Partial<Record<number, number>>): Uint8Array => { const c = new Uint8Array(N_EL); for (const [e, n] of Object.entries(by)) c[+e - 1] = n!; return c; };

  it.each([0, 2])('melts it in three casts from the quay, and it takes down whoever is on it (%i)', (k) => {
    const { w, hold } = waiting(k), size = floeSize(w, k), on = crew(w, k);
    expect(burn(w, k, hold)).toBe(3);
    expect(floeSize(w, k)).toBeCloseTo(size * (1 - FLOES.shrinks));
    // nobody has been squeezed off it
    expect(crew(w, k)).toEqual(on); expect(on.every((i) => braces(w, i))).toBe(true);
    run(w, FLOES.goes + 0.1, hold);
    expect(crew(w, k)).toEqual([]); expect(on.every((i) => w.bodies.kind[i] === KIND.none)).toBe(true); expect(floeAt(w, k)).toBeUndefined();
  });

  it('is only Fire: Water, Cold, steam and healing Fire leave it whole, and a flame held on it melts it by and by', () => {
    const { w } = waiting(0), all = (): boolean => true, heat = w.floes!.heat;
    for (const c of [spell({ [EL.water]: 3 }), spell({ [EL.cold]: 3 }), spell({ [EL.fire]: 2, [EL.water]: 1 }), spell({ [EL.fire]: 2, [EL.life]: 1 })]) castOnFloes(w, c, 0, all);
    expect([...heat]).toEqual([0, 0, 0]);
    castOnFloes(w, spell({ [EL.fire]: 1 }), 0, all, 0.1);
    expect(heat[0]).toBeCloseTo(0.1 / 3);
  });

  it('counts a cast once by its Fire, however it reaches the ice, and a held one by how long it is held', () => {
    const told: Record<string, number> = {};
    const { w, hold } = waiting(0), s0 = snapshot(w), b = w.bodies;
    /** Runes of heat that the floe has had, with seat 0 `off` u from its rim on ice that doesn't reach it. */
    const heatOf = (off: number, els: readonly number[], button: number, held: number, by?: () => void): number => {
      restore(w, s0);
      for (const el of [EL.fire, EL.lightning, EL.earth]) w.party!.pools[el - 1] = w.seats.runes[el - 1] = 2;
      const [x, y] = byStore(w, floeAt(w, 0)!), at = x + floeSize(w, 0) + off;
      for (let t = 0; t < T(3); t++) {
        hold(); freezeRound(w, at, y, 1); put(w, 0, at, y);
        for (const i of crew(w, 0)) b.hp[i] = 30;
        if (by && t === 5) by();
        const go = els.length + 1, el = els[t];
        step(w, inputs({ 0: { ...aimAt(w, 0, x, y), ...(by ? {} : el ? { press0: el } : t >= go && t < go + held ? { buttons: button } : {}) } }));
      }
      return w.floes!.heat[0] * FLOES.melts[0];
    };
    told.place = heatOf(8, [EL.fire], BTN.area, 6); told.ring = heatOf(1.5, [EL.fire], BTN.weapon, 6);
    told.rock = heatOf(6, [EL.fire, EL.earth], BTN.force, 6); told.strike = heatOf(6, [EL.fire, EL.lightning], BTN.area, 6);
    told.sweep = heatOf(1, [], 0, 0, () => {
      w.seats.weapon[0] = EL.fire; w.seats.weaponUses[0] = 5; w.seats.weaponEls.set(spell({ [EL.fire]: 1 }), 0);
      for (let j = 0; j < 12; j++) heldBlow(w, 0, 0.5, 'sweep', { arc: [j / 12, (j + 1) / 12], reach: 3 });
    });
    for (const [how, heat] of Object.entries(told)) expect(heat, how).toBeCloseTo(1, 1);
    for (const [how, els] of [['flame', [EL.fire]], ['arc', [EL.fire, EL.lightning]]] as const) { const h = heatOf(3, els, BTN.force, 60); expect(h, how).toBeGreaterThan(0.5); expect(h, how).toBeLessThan(1.3); }
  });

  it('puts out whoever burns or is scalded as they go under, with one puff each', () => {
    const { w, hold } = waiting(0), on = crew(w, 0); let puffs = 0;
    w.floes!.heat[0] = 1; run(w, FLOES.thaws + 0.1, hold); expect(floeBroke(w, 0)).toBe(true);
    for (const i of on) { w.bodies.burn[i] = 300; w.bodies.burnPool[i] = 5; w.bodies.scald[i] = 1; }
    run(w, FLOES.goes - 0.2, () => { hold(); puffs += w.events.filter((e) => e.kind === 'note' && e.ev === EV.quench).length; });
    expect(puffs).toBe(on.length); for (const i of on) expect(w.bodies.burn[i]).toBe(0);
  });

  it('that melts the first as it comes in leaves the next waiting for somebody on the quay', () => {
    const w = floes(1), st = w.floes!.state; put(w, 0, ...byStore(w, [-3, 40]));
    run(w, 60, () => { whole(w); return st[FL.in] > 0; });
    w.floes!.heat[0] = 1; w.floes!.melt[0] = 0.99; put(w, 0, lampAt(w)[0], lampAt(w)[1] + 4);
    run(w, 20, () => whole(w)); expect(st[FL.in + 1]).toBe(0);
    put(w, 0, ...byStore(w, [-3, 25])); expect(run(w, 12, () => { whole(w); return st[FL.in + 1] > 0; })).toBeGreaterThanOrEqual(0);
  });

  it('takes more of it for a party', () => { const { w } = waiting(0, 4); castOnFloes(w, spell({ [EL.fire]: 1 }), 0, () => true); expect(w.floes!.heat[0]).toBeCloseTo(1 / 6); });

  it('keeps even a full crew aboard while it shrinks', () => {
    const { w, hold } = waiting(2, 4), on = crew(w, 2);
    expect(on.length).toBe(10); w.floes!.heat[2] = 1; run(w, FLOES.thaws + 0.1, hold);
    expect(floeBroke(w, 2)).toBe(true); expect(crew(w, 2)).toEqual(on);
  });

  it('does nothing for goblins who have jumped', () => {
    const w = floes(1); put(w, 0, ...byStore(w, [-3, 40]));
    run(w, 60, () => { whole(w); return theirs(w, 3).length === 4; });
    castOnFloes(w, spell({ [EL.fire]: 5 }), 0, () => true); run(w, 0.5, () => whole(w));
    expect(w.floes!.heat[0]).toBe(0); expect(theirs(w, 3)).toHaveLength(4);
  });

  it.each([[1, 'as they wait'], [4, 'as they wait'], [1, 'as they drift by'], [1, 'as they come in']] as const)('wins the fight and opens the road with all three melted (%i, %s)', (n, when) => {
    const w = floes(n), st = w.floes!.state;
    for (let s = 0; s < n; s++) put(w, s, ...byStore(w, [-3, 40 - s]));
    let ashore = 0;
    run(w, 90, () => {
      whole(w); ashore = Math.max(ashore, theirs(w, 3).length);
      for (let k = 0; k < 3; k++) if (floeAt(w, k) && (when === 'as they drift by' || (when === 'as they wait' ? st[FL.t] > T(34) : st[FL.in + k] > 0))) w.floes!.heat[k] = 1;
      if (when === 'as they wait' && st[FL.t] <= T(34)) { st[FL.waited] = 0; st[FL.in] = 0; }
      return floePhase(w) === FLOE_PHASE.won;
    });
    expect(floePhase(w)).toBe(FLOE_PHASE.won); expect(ashore).toBe(0);
    run(w, 6, () => whole(w)); expect(roadShut(w)).toBe(false); expect([0, 1, 2].map((k) => floeSunk(w, k))).toEqual([1, 1, 1]);
  });

  it('that melts the last before its turn leaves the others to come as ever', () => {
    const { w, hold } = waiting(2), st = w.floes!.state; w.floes!.heat[2] = 1; run(w, FLOES.thaws + FLOES.goes + 0.2, hold);
    expect(floeAt(w, 2)).toBeUndefined(); expect(st[FL.gap]).toBeGreaterThanOrEqual(T(999));
    put(w, 0, ...byStore(w, [-3, 40]));
    expect(run(w, 90, () => { whole(w); for (const i of theirs(w, 3)) w.bodies.hp[i] = 0; return floePhase(w) === FLOE_PHASE.won; })).toBeGreaterThan(5);
  });

  it('plays on the same from a snapshot as it melts and goes under', () => {
    const { w, hold } = waiting(0); w.floes!.heat[0] = 1; run(w, FLOES.thaws / 2, hold);
    const s = snapshot(w); run(w, 3, hold); const then = hashWorld(w);
    restore(w, s); run(w, 3, hold); expect(hashWorld(w)).toBe(then);
  });
});
