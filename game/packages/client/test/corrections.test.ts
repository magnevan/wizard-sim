import { describe, expect, it } from 'vitest';
import { createWorld } from '@wizard-sim/sim';
import { Corrections } from '../src/view3d/corrections';

/** A rewind that leaves wizard `i` `d` u east of where it was drawn. */
function correct(c: Corrections, w: ReturnType<typeof createWorld>, i: number, d: number, blink = false, ticks = 60) {
  c.before(w);
  const fromX = w.bodies.x.slice(), fromY = w.bodies.y.slice();
  w.bodies.x[i] += d;
  w.events.length = 0;
  if (blink) w.events.push({ kind: 'blink', who: i } as (typeof w.events)[number]);
  if (ticks > 1) for (let k = 0; k < fromX.length; k++) { fromX[k] = w.bodies.x[k]; fromY[k] = w.bodies.y[k]; } // walked there, over many ticks
  c.replayed(w, fromX, fromY);
  c.after(w, 1000);
}

describe('rollback corrections on screen', () => {
  it('a wizard goes on from where it was drawn, however far off the guess was, and glides to where it is', () => {
    for (const d of [0.4, 2, 5, 8]) {
      const c = new Corrections(), w = createWorld(1, 2), x0 = w.bodies.x[1];
      correct(c, w, 1, d);
      let drawn = w.bodies.x[1] + c.x[1], biggest = 0, t = 0;
      c.ease(1000);
      expect(drawn).toBeCloseTo(x0, 9);
      while (Math.abs(c.x[1]) > 0.05 && t < 5) { t += 1 / 60; c.ease(1000 + t * 1000); const x = w.bodies.x[1] + c.x[1]; biggest = Math.max(biggest, x - drawn); drawn = x; }
      expect(biggest).toBeLessThan(Math.max(0.1, d * 0.1));
      expect(t).toBeLessThan(0.8);
    }
  });

  it('a slow page glides too: no frame of its takes most of a big correction', () => {
    const c = new Corrections(), w = createWorld(1, 2);
    correct(c, w, 1, 5);
    let was = c.x[1];
    for (let t = 1100; t < 2500; t += 100) { c.ease(t); expect(c.x[1] - was).toBeLessThan(1.5); was = c.x[1]; }
    expect(Math.abs(was)).toBeLessThan(0.1);
  });

  it('your own wizard glides too', () => {
    const c = new Corrections(), w = createWorld(1, 2);
    correct(c, w, 0, 0.4);
    expect(c.x[0]).toBeCloseTo(-0.4, 9);
  });

  it('a late blink is shown as a blink, and a wizard put elsewhere is there at once', () => {
    const c = new Corrections(), w = createWorld(1, 2);
    correct(c, w, 1, 3, true);
    expect(c.x[1]).toBe(0);
    correct(c, w, 1, 20);
    expect(c.x[1]).toBe(0);
    correct(c, w, 1, 5, false, 1); // put there in one tick, as a retry spot does
    expect(c.x[1]).toBe(0);
  });

  it('another body far off is another creature in the same slot: no slide', () => {
    const c = new Corrections(), w = createWorld(1, 2), i = 10;
    w.bodies.kind[i] = w.bodies.kind[0];
    correct(c, w, i, 5);
    expect(c.x[i]).toBe(0);
  });
});
