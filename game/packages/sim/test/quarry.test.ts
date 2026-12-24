import { beforeAll, describe, expect, it } from 'vitest';
import { createWorld, markerOf, roadIced, step, type World } from '../src';
import { goTo, inputs } from './ice-play';

/** The way from the harbor to the armillary, by stretch: points from the marker `earth-well`, u. */
const WAY: readonly (readonly [string, readonly (readonly [number, number])[]])[] = [
  ['the haul road', [[60, 19], [27, 19]]],
  ['across the quarry floor', [[8, 8]]],
  ['up the cut to the bend', [[-6, 7], [-8, -4], [-8, -36]]],
  ['on over the plateau to the west road', [[74, -36], [94, -16], [94, -8]]],
  ['down to the west gate', [[108, 1], [108, 22]]],
  ['the lawn road to the armillary', [[166, 83], [230, 83]]],
];
const well = (w: World): { x: number; y: number } => markerOf(w.def, 'earth-well')!;

describe('the quarry\'s ground', () => {
  let w: World;
  beforeAll(() => { w = createWorld(5, 1, { room: 'opening', checkpoint: 'quarry' }); });

  it('starts at the haul road\'s foot with its ice gone', () => {
    const foot = markerOf(w.def, 'cliff-road-foot')!;
    expect(roadIced(w)).toBe(false);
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
    const o = well(w), b = w.bodies, push = (x: number, y: number, dx: number, dy: number): [number, number] => {
      b.x[0] = o.x + x; b.y[0] = o.y + y;
      for (let t = 0; t < 120; t++) step(w, inputs({ 0: { moveX: dx * 127, moveY: dy * 127 } }));
      return [b.x[0] - o.x, b.y[0] - o.y];
    };
    expect(push(8, 0, -1, 0)[0]).toBeGreaterThan(2.4);
    expect(push(6, 4, 0, -1)[1]).toBeGreaterThan(-6);
    expect(push(2, -36, 0, 1)[1]).toBeLessThan(-29);
  });
});
