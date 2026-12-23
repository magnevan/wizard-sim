/** The ask to take a lotus comes with its circle: near, on your screen and free. Till then you are shown the way to one. */
import { describe, expect, it } from 'vitest';
import { NO_INPUT, createWorld, loadRoom, siteOf, step, type World } from '@wizard-sim/sim';
import { circleFor, lessonPrompt } from '../src/battery-text';

await loadRoom('opening');
const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const at = (w: World, x: number, y: number): World => { w.bodies.x[0] = x; w.bodies.y[0] = y; step(w, NONE); return w; };

describe('taking a lotus', () => {
  const w = createWorld(1, 2, { room: 'opening', checkpoint: 'battery-well-failing' }), site = siteOf(w.def), [wx, wy] = site.well!;
  w.enc.state[1] = 0; w.enc.state[3] = 0;

  it('asks nothing on the stairs, and points the way to the nearest circle', () => {
    at(w, wx + 1, wy + 22);
    expect(lessonPrompt(w, 0, false, true)).toBeUndefined();
    expect(circleFor(w, 0)).toMatchObject({ near: false });
  });

  it('asks once a free circle is near, and names the one nearest', () => {
    const [x, y] = site.circles[1];
    at(w, x + 2, y + 5);
    expect(circleFor(w, 0)).toEqual({ k: 1, at: site.circles[1], near: true });
    expect(lessonPrompt(w, 0, false, true)?.keys).toBeDefined();
  });

  it('passes over one a friend has, and keeps to the one it showed while two are as near', () => {
    w.battery!.drive[1] = 1;
    expect(circleFor(w, 0)!.k).not.toBe(1);
    const mid = (site.circles[1][0] + site.circles[2][0]) / 2;
    w.battery!.drive[1] = -1;
    w.bodies.x[0] = mid + 0.5; expect(circleFor(w, 0, 1)!.k).toBe(1);
    w.bodies.x[0] = mid - 0.5; expect(circleFor(w, 0, 2)!.k).toBe(2);
  });
});
