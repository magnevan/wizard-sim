// The harbor's waves that hit (storm.ts): when they come, how far in they run, and that a rollback or a turned knob keeps them whole.
import { afterEach, describe, expect, it } from 'vitest';
import { ICE_PHASE, IS, STORM, STORM_EDGES, T, WAVE, WAVE_GO, byStore, hashWorld, inlandAt, resetTuning, restore, snapshot, step, underWave, washAt, waveCrest, waveEvery, waveReach, type World } from '../src';
import { inputs, put } from './ice-play';
import { harbor } from './harbor-play';

const run = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, inputs({})); };
/** Once the first wave, which meets the lighthouse's rock first, has crossed to just before the quay. */
const stormy = (): World => { const w = harbor(1); put(w, 0, ...byStore(w, [4, 40])); do step(w, inputs({})); while (waveCrest(w) + w.ice!.state[IS.waves] * apart() < quayAt - WAVE.pace); return w; };
const quayAt = Math.min(...STORM_EDGES.quay.at.map(([x, y]) => x * WAVE_GO[0] + y * WAVE_GO[1])), apart = (): number => (WAVE.pace * waveEvery()) / T(1);
/** On the outer landing, a few u in from its west side. */
const spot = (w: World): [number, number] => byStore(w, [-17, 55]);
/** The ticks, of the next `n`, in which (x, y) is under water. */
const wetTicks = (w: World, x: number, y: number, n: number): number[] => { const out: number[] = []; for (let t = 0; t < n; t++) { step(w, inputs({})); if (underWave(w, x, y)) out.push(t); } return out; };
afterEach(resetTuning);

describe('the waves that hit', () => {
  it('come every STORM.every seconds and leave the landing dry in between', () => {
    const w = stormy(), [x, y] = spot(w), wet = wetTicks(w, x, y, T(18)), starts = wet.filter((t, k) => k === 0 || t !== wet[k - 1] + 1);
    expect(starts.length).toBe(3);
    expect(starts[1] - starts[0]).toBe(T(STORM.every)); expect(starts[2] - starts[1]).toBe(T(STORM.every));
    expect(wet.length / 3).toBeGreaterThan(T(1)); expect(wet.length / 3).toBeLessThan(T(4));
  });

  it('run in STORM.reach and no further, and never up to the quay\'s inner side', () => {
    const w = stormy(), at = [-19, 55], most = new Map<number, number>();
    for (let t = 0; t < T(12); t++) {
      step(w, inputs({}));
      // straight in from the edge, the wave's way
      for (let u = 1; u < 12; u += 0.5) if (underWave(w, ...byStore(w, [at[0] + WAVE_GO[0] * u, at[1] + WAVE_GO[1] * u]))) most.set(u, 1);
      expect(underWave(w, ...byStore(w, [4, 40]))).toBe(false);
    }
    const far = Math.max(...most.keys());
    expect(far).toBeLessThanOrEqual(STORM.reach); expect(far).toBeGreaterThan(STORM.reach - 1.5);
  });

  it('reach a place later the further along their way its edge lies', () => {
    const w = stormy(), first = (x: number, y: number): number => { const c = restoreInto(w), t = wetTicks(c, ...byStore(c, [x, y]), T(7)); return t[0]; };
    const north = inlandAt(w, ...byStore(w, [-18.5, 50.5]))!.edge, south = inlandAt(w, ...byStore(w, [-18.5, 57.5]))!.edge;
    expect(south).toBeGreaterThan(north + 2);
    expect(first(-18.5, 57.5) - first(-18.5, 50.5)).toBeGreaterThan(((south - north) / WAVE.pace) * T(1) * 0.7);
  });

  it('break over the low end of the lighthouse\'s rock first, and stop below its dry rise', () => {
    const w = stormy(), wet = (x: number, y: number): boolean => wetTicks(restoreInto(w), ...byStore(w, [x, y]), T(6)).length > 0;
    expect(STORM_EDGES.saddle.at.every(([x, y]) => x * WAVE_GO[0] + y * WAVE_GO[1] < quayAt)).toBe(true);
    expect(wet(-57, 50)).toBe(true); expect(wet(-45, 52)).toBe(true);
    // (the old road's lower half, and the rise)
    expect(wet(-50, 58)).toBe(false); expect(wet(-76, 46)).toBe(false); expect(inlandAt(w, ...byStore(w, [-76, 46]), STORM_EDGES.saddle)).toBeNull();
  });

  it('run in as one front, with no jump where an edge bends', () => {
    const w = stormy(), comes = (e: typeof STORM_EDGES.quay, x: number, y: number): number => { const p = inlandAt(w, ...byStore(w, [x, y]), e); return p && p.in < STORM.reach ? p.edge : NaN; };
    for (const e of Object.values(STORM_EDGES)) {
      const xs = e.at.map((p) => p[0]), ys = e.at.map((p) => p[1]);
      let most = 0;
      for (let y = Math.min(...ys); y < Math.max(...ys) + 8; y += 0.25) for (let x = Math.min(...xs); x < Math.max(...xs) + 8; x += 0.25) {
        const here = comes(e, x, y);
        for (const d of [comes(e, x + 0.25, y) - here, comes(e, x, y + 0.25) - here]) if (Math.abs(d) > most) most = Math.abs(d);
      }
      expect(most).toBeGreaterThan(0); expect(most).toBeLessThan(2.5);
    }
  });

  it('take no way in over water, or to floor above the edge\'s own', () => {
    const w = stormy();
    expect(inlandAt(w, ...byStore(w, [-24, 54]))).toBeNull();
    expect(inlandAt(w, ...byStore(w, [-11.5, 60.5]))).toBeNull();
    expect(inlandAt(w, ...spot(w))!.in).toBeGreaterThan(1);
    // (the jetty's paving, over its rubble end and over its north side)
    expect(inlandAt(w, ...byStore(w, [-14, 55]))!.in).toBeLessThan(STORM.reach); expect(inlandAt(w, ...byStore(w, [-11, 53]))!.in).toBeLessThan(STORM.reach);
  });

  it('hold back while the goblins swim to the landing, and come again after', () => {
    const w = stormy(), st = w.ice!.state, reach = (phase: number, since: number): number => { st[IS.phase] = phase; st[IS.since] = since; return waveReach(w); };
    expect(reach(ICE_PHASE.store, 500)).toBe(STORM.reach);
    expect(reach(ICE_PHASE.crack, 0)).toBe(STORM.reach); expect(reach(ICE_PHASE.crack, T(2))).toBe(0);
    expect(reach(ICE_PHASE.swim, 0)).toBe(0); expect(reach(ICE_PHASE.over, 0)).toBe(0); expect(reach(ICE_PHASE.over, T(3))).toBe(STORM.reach);
  });

  it('come out the same after a rollback', () => {
    const w = stormy(); run(w, 200);
    const s = snapshot(w); run(w, 400);
    const then = [hashWorld(w), washAt(w, ...spot(w)), w.ice!.state[IS.wave], w.ice!.state[IS.waves]];
    restore(w, s); run(w, 400);
    expect([hashWorld(w), washAt(w, ...spot(w)), w.ice!.state[IS.wave], w.ice!.state[IS.waves]]).toEqual(then);
  });

  it('follow the knobs as they are turned, and drain before the next one comes when they come quickly', () => {
    const w = stormy(); run(w, 330);
    STORM.every = 2.5; STORM.reach = 10;
    step(w, inputs({}));
    expect(w.ice!.state[IS.wave]).toBeLessThan(waveEvery());
    const wet = wetTicks(w, ...byStore(w, [-19, 54]), T(7.5));
    expect(wet.length).toBeGreaterThan(0); expect(wet.length).toBeLessThan(T(7.5) - 10);
    expect(waveCrest(w)).toBeLessThan(200);
    STORM.every = 0; expect(waveEvery()).toBe(T(2));
    STORM.reach = 0;
    expect(wetTicks(w, ...spot(w), T(5))).toEqual([]);
  });
});

function restoreInto(w: World): World { const c = stormy(); restore(c, snapshot(w)); return c; }
