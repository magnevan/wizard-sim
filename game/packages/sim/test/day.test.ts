/** The hour of the opening's day (src/day.ts). */
import { describe, expect, it } from 'vitest';
import { BEND_PHASE, DAY, HOME, HOUR, NO_INPUT, RING_PHASE, RS, T, bendPhase, benchAt, createWorld, dayHour, hashWorld, homeDusk, step, type World } from '../src';

const at = (checkpoint?: string, n = 1): World => createWorld(5, n, { room: 'opening', checkpoint });
const run = (w: World, s: number): void => { for (let t = 0; t < s * 60; t++) step(w, [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]); };

describe('the hour', () => {
  it('is right at once wherever a play begins', () => {
    const hours: [string | undefined, number][] = [[undefined, HOUR.dark], ['start', HOUR.dark], ['courtyard', DAY.first], ['yard', HOUR.sunrise], ['infirmary', HOUR.gold], ['ambush', HOUR.gold], ['battery', HOUR.gold], ['shield', HOUR.gold],
      ['water', HOUR.gold], ['yard-fire', HOUR.gold], ['gate', HOUR.gold], ['harbor', HOUR.storm], ['lighthouse', HOUR.storm], ['floes', HOUR.clear], ['quarry', HOUR.clear], ['bend', HOUR.clear], ['court', HOUR.sunset], ['end', HOUR.sunset], ['freeplay', HOUR.gold]];
    for (const [c, h] of hours) {
      const w = at(c);
      expect(dayHour(w), `${c} before its first tick`).toBeCloseTo(h, 5);
      run(w, 0.05);
      expect(dayHour(w), `${c}`).toBeCloseTo(h, 1);
    }
  });

  it('stands still in every other room, and is gold at a point far from the start court', () => {
    expect(dayHour(createWorld(5, 1, { room: 'court' }))).toBeUndefined();
    const w = at(), m = benchAt(w)!;
    w.bodies.x[0] = m.x; w.bodies.y[0] = m.y + 150;
    run(w, 0.05);
    expect(dayHour(w)).toBe(HOUR.gold);
  });

  it('rises toward sunrise once the lanterns have burst, slowly, and waits for them to come on', () => {
    const w = at();
    run(w, 5);
    expect(dayHour(w)).toBe(0);
    w.teach!.state[0] = 2;
    let was = 0;
    for (let s = 0; s < DAY.takes[0]; s += 5) {
      run(w, 5);
      const h = dayHour(w)!;
      expect(h).toBeGreaterThanOrEqual(was); expect(h - was).toBeLessThan(6 / DAY.takes[0]);
      was = h;
    }
    expect(was).toBeCloseTo(DAY.first, 5);
  });

  it('goes back for nobody, and follows the evening on the way back', () => {
    const w = at('end');
    run(w, 20);
    expect(dayHour(w)).toBeCloseTo(HOUR.sunset + homeDusk(w), 5);
    expect(dayHour(w)).toBeGreaterThan(HOUR.sunset + 0.1);
    const h = dayHour(w)!, m = benchAt(w)!;
    w.home!.state[0] = 0; w.ring!.state.fill(0); w.bend!.state[1] = 0;
    w.bodies.x[0] = m.x; run(w, 1);
    expect(dayHour(w)).toBeGreaterThanOrEqual(h);
  });

  it('comes to sunset at the court without the bend, and to the evening without a jump', () => {
    const w = at('bend');
    w.ring!.state[RS.phase] = RING_PHASE.hangs; w.ring!.state[RS.look] = 1;
    run(w, 20);
    expect(bendPhase(w)).not.toBe(BEND_PHASE.won);
    expect(dayHour(w)).toBeGreaterThan(HOUR.clear + 0.2);
    const e = at('end');
    run(e, 1); e.day!.pos[0] = HOUR.clear;
    let was = HOUR.clear as number, most = 0;
    for (let t = 0; t < 100 * 60; t++) { run(e, 1 / 60); const h = dayHour(e)!; most = Math.max(most, h - was); was = h; }
    expect(was).toBeGreaterThan(HOUR.sunset + 0.9);
    expect(most).toBeLessThanOrEqual(DAY.catchUp / T(HOME.dusk.fast) + 1e-9);
  });

  it('is part of the world, so that everybody has the same', () => {
    const a = at(), b = at();
    run(a, 1); run(b, 1);
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.day!.pos[0] += 0.01;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });
});
