import { beforeAll, describe, expect, it } from 'vitest';
import { EL, KIND, LAMP_PHASE, MAX_SEATS, QS, QUARRY_PHASE, T, createWorld, lampPhase, markerOf, roadShut, runeMax, step, type World } from '../src';
import { goTo, inputs } from './ice-play';

/** The way from the harbor to the armillary, by stretch: points from the marker `earth-well`, u. */
const WAY: readonly (readonly [string, readonly (readonly [number, number])[]])[] = [
  ['the haul road', [[62.4, 14.5], [29.4, 14.5]]],
  ['across the quarry floor', [[10.4, 3.5]]],
  ['up the cut to the bend', [[-3.6, 2.5], [-5.6, -8.5], [-5.6, -40.5]]],
  ['on over the plateau to the west road', [[76.4, -40.5], [96.4, -20.5], [96.4, -12.5]]],
  ['down to the west gate', [[110.4, -3.5], [110.4, 17.5]]],
  ['the lawn road to the armillary', [[168.4, 78.5], [232.4, 78.5]]],
];
const well = (w: World): { x: number; y: number } => markerOf(w.def, 'earth-well')!;

describe('the quarry\'s ground', () => {
  let w: World;
  beforeAll(() => { w = createWorld(5, 1, { room: 'opening', checkpoint: 'quarry' }); });

  it('starts at the haul road\'s foot with its ice gone, the lighthouse mended and Lightning in hand', () => {
    const foot = markerOf(w.def, 'cliff-road-foot')!;
    expect(roadShut(w)).toBe(false);
    expect(lampPhase(w)).toBe(LAMP_PHASE.mended);
    expect(runeMax(w, 0, EL.lightning)).toBe(1);
    expect(Math.hypot(w.bodies.x[0] - foot.x, w.bodies.y[0] - foot.y)).toBeLessThan(12);
  });

  it('is walked from the harbor to the armillary with nothing in the way', () => {
    const b = w.bodies, o = well(w), took: Record<string, number> = {};
    for (const [name, pts] of WAY) {
      let ticks = 0;
      for (const [x, y] of pts) {
        for (let t = 0; t < 60 * 30 && Math.hypot(b.x[0] - o.x - x, b.y[0] - o.y - y) > 0.6; t++, ticks++) step(w, inputs({ 0: goTo(w, 0, o.x + x, o.y + y) }));
        expect(Math.hypot(b.x[0] - o.x - x, b.y[0] - o.y - y), `${name}, at ${(b.x[0] - o.x).toFixed(1)}, ${(b.y[0] - o.y).toFixed(1)}`).toBeLessThanOrEqual(0.6);
      }
      took[name] = Math.round(ticks / 6) / 10;
    }
    if (process.env.TOLD) console.log(took);
    const all = Object.values(took).reduce((a, s) => a + s, 0);
    expect(all).toBeGreaterThan(60);
    expect(all).toBeLessThan(110);
  });

  it('keeps wizards off the benches and out of the well', () => {
    const st = w.quarry!.state; // (the hammer and its goblins are quarry-hammer.test.ts's)
    st[QS.phase] = QUARRY_PHASE.clear; st[QS.seen] = st[QS.mend] = T(50); st[QS.lift] = 1000;
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) w.bodies.kind[i] = KIND.none;
    const o = well(w), b = w.bodies, push = (x: number, y: number, dx: number, dy: number): [number, number] => {
      b.x[0] = o.x + x; b.y[0] = o.y + y;
      for (let t = 0; t < 120; t++) step(w, inputs({ 0: { moveX: dx * 127, moveY: dy * 127 } }));
      return [b.x[0] - o.x, b.y[0] - o.y];
    };
    // each is stopped at the wall it walks at, and gets as far as that
    const [, toWell] = push(0, 8, 0, -1), [, toFace] = push(13, 6, 0, -1), [, toBench] = push(2, -38, 0, 1);
    expect(toWell).toBeGreaterThan(2.4); expect(toWell).toBeLessThan(4.5);
    expect(toFace).toBeGreaterThan(-8); expect(toFace).toBeLessThan(-3);
    expect(toBench).toBeGreaterThan(-37); expect(toBench).toBeLessThan(-31);
  });
});
