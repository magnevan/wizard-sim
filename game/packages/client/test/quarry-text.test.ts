/** The words in the quarry (quarry-text.ts): the well's key only by it and between blows' reach, then Earth's, then where the opening ends; and its view, which may not jump. */
import { describe, expect, it } from 'vitest';
import { EL, NO_INPUT, QS, QUARRY, T, bySlab, createWorld, grantRoute, markerOf, step, type World } from '@wizard-sim/sim';
import { THE_END } from '../src/battery-text';
import { quarryPrompt } from '../src/quarry-text';
import { QuarryLook } from '../src/view3d/quarry-look';

const world = (): World => { const w = createWorld(5, 1, { room: 'opening', checkpoint: 'quarry' }); w.quarry!.state[QS.phase] = 3; w.quarry!.state[QS.seen] = T(20); w.quarry!.state[QS.blows] = 4; return w; };
const at = (w: World, mark: string, dx = 0, dy = 0): void => { const m = markerOf(w.def, mark)!; w.bodies.x[0] = m.x + dx; w.bodies.y[0] = m.y + dy; };

describe('the quarry\'s words', () => {
  it('show X held at the well while the hammer pounds, and only there', () => {
    const w = world();
    at(w, 'earth-well', 0, 3.8);
    expect(quarryPrompt(w, 0)?.keys).toEqual([{ key: 'x', hold: true }]);
    at(w, 'earth-well', 0, 12);
    expect(quarryPrompt(w, 0)).toBeUndefined();
  });
  it('show Earth\'s keys until somebody casts it, then the end at the cut', () => {
    const w = world(), st = w.quarry!.state;
    st[QS.mend] = T(6); grantRoute(w, EL.earth, 1);
    at(w, 'earth-well', 0, 4);
    expect(quarryPrompt(w, 0)?.keys[0]).toEqual({ key: 'earth' });
    st[QS.cast] = 1;
    expect(quarryPrompt(w, 0)).toBeUndefined();
    at(w, 'quarry-cut');
    expect(quarryPrompt(w, 0)).toBe(THE_END);
  });
});

describe('the quarry\'s view', () => {
  it('goes to the hammer once as somebody steps on the floor, never jumps, and shows the slab in it', () => {
    const w = createWorld(5, 1, { room: 'opening', checkpoint: 'quarry' }), look = new QuarryLook();
    [w.bodies.x[0], w.bodies.y[0]] = bySlab(w, [8, 14]);
    let last = 0, worst = 0, nearest = 99;
    for (let t = 0; t < T(QUARRY.look + 4); t++) {
      step(w, [{ ...NO_INPUT }]);
      const [ox, oy] = bySlab(w, [0, 0]), f = look.frame(w, ox + 8, oy + 14, 0, 1 / 60, 30), y = 14 + f.y;
      if (t > 1) worst = Math.max(worst, Math.abs(f.y - last));
      last = f.y; nearest = Math.min(nearest, Math.abs(y));
    }
    expect(worst).toBeLessThan(0.45);
    expect(nearest).toBeLessThan(4);
    expect(last).toBeGreaterThan(-6);
  });
});
