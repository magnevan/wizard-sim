// The old ward stone by the Water well (old-stone.ts).
import { describe, expect, it } from 'vitest';
import { BASIN, EL, MAX_SEATS, N_EL, WARD, byWell, step, wardsOn, type World } from '../src';
import { dismissShieldAt } from '../src/structures';
import { wardPlace } from '../src/wards';
import { atBasin } from './basin-play';
import { inputs, put } from './flame-play';

const at = (w: World, p: readonly [number, number]): void => { put(w, 0, ...byWell(w, p)); step(w, inputs({})); };

describe('the old ward stone', () => {
  it('gives whoever stands on it a Fire ward of one rune, and takes it back as they step off', () => {
    const w = atBasin(), s = w.seats;
    at(w, [0, 9]);
    expect(s.ward[0]).toBe(WARD.none);
    at(w, BASIN.stone);
    expect(s.ward[0]).toBe(WARD.ward);
    expect([...s.wardEls.subarray(0, N_EL)]).toEqual(Array.from({ length: N_EL }, (_, k) => (k === EL.fire - 1 ? 1 : 0)));
    at(w, [0, 9]);
    expect(s.ward[0]).toBe(WARD.none);
  });

  it('goes beside a ward somebody cast, and leaves that one alone', () => {
    const w = atBasin(), s = w.seats;
    s.ward[0] = WARD.ward; s.wardBy[0] = 0; s.wardEls[EL.life - 1] = 1;
    at(w, BASIN.stone);
    expect(wardsOn(w, 0).length).toBe(2);
    expect(s.wardEls[MAX_SEATS * N_EL + EL.fire - 1]).toBe(1);
    at(w, [0, 9]);
    expect(wardsOn(w, 0).length).toBe(1);
    expect([s.ward[0], s.wardBy[0], s.wardEls[EL.life - 1], s.wardEls[EL.fire - 1]]).toEqual([WARD.ward, 0, 1, 0]);
  });

  it('lends beside your own, and dismissing takes yours, never the stone\'s', () => {
    const w = atBasin(), s = w.seats;
    at(w, BASIN.stone);
    expect(wardPlace(w, 0, 0)).toBe(MAX_SEATS);
    expect(dismissShieldAt(w, 0, w.bodies.x[0], w.bodies.y[0])).toBe(false);
    s.ward[MAX_SEATS] = WARD.ward; s.wardBy[MAX_SEATS] = 0;
    expect(dismissShieldAt(w, 0, w.bodies.x[0], w.bodies.y[0])).toBe(true);
    expect([...wardsOn(w, 0)].map((k) => s.wardBy[k])).toEqual([-2]);
  });

  it('is dark, and gives nothing, until the Shield well has been mended', () => {
    const w = atBasin();
    w.flame!.state[0] = 0;
    at(w, BASIN.stone);
    expect(w.seats.ward[0]).toBe(WARD.none);
  });
});
