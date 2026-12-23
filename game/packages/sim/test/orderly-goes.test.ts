// The orderly's way to the old soldier once the opening's drum has split (orderly.ts orderlyPlace), and what she says there.
import { describe, expect, it } from 'vitest';
import {
  DRUM, DRUM_PHASE, DS, OLD, ORDERLY, PT, T, YARD_LESSON, breakLoose, captionNow, createWorld, drumAt, drumOver, endDrum, lampSpent, orderlyAt, orderlyPlace, speakerAt, step, yardSteps, type World,
} from '../src';
import { drum, inputs, phase, put, run } from './drum-play';

/** The opening's yard with a wizard on its floor and the drum loose, stopped by itself. */
function stopping(): World {
  const w = createWorld(7, 1, { room: 'opening', checkpoint: 'yard' });
  step(w, inputs({}));
  const [x, y] = yardSteps(w);
  put(w, 0, x, y - 2);
  run(w, 5);
  breakLoose(w);
  for (let t = 0; t < T(DRUM.stopAt + 5) && phase(w) !== DRUM_PHASE.split; t++) { put(w, 0, x, y - 2); step(w, inputs({ 0: { moveX: t & 1 ? 1 : -1 } })); }
  expect(phase(w)).toBe(DRUM_PHASE.split);
  return w;
}

describe('the orderly after the drum', () => {
  it('keeps to her place while the drum is calm or loose', () => {
    const w = createWorld(7, 1, { room: 'opening', checkpoint: 'yard' });
    step(w, inputs({}));
    expect(orderlyPlace(w)).toMatchObject({ x: orderlyAt(w)[0], y: orderlyAt(w)[1], gone: 0 });
    breakLoose(w);
    run(w, T(4));
    expect(orderlyPlace(w)).toMatchObject({ x: orderlyAt(w)[0], y: orderlyAt(w)[1], gone: 0 });
  });

  it('runs to the old soldier without a jump, clear of the straw, then kneels there while the lesson goes on, and speaks once it is over and her lamp out', () => {
    const w = stopping(), [cx, cy] = drumAt(w), bad: string[] = [];
    let at = orderlyPlace(w), said = -1;
    for (let t = 0; t < T(YARD_LESSON.limit + DRUM.over + 5); t++) {
      run(w, 1);
      const to = orderlyPlace(w);
      if (Math.hypot(to.x - at.x, to.y - at.y) > ORDERLY.run / 60 + 1e-6) bad.push(`jump at ${t}`);
      if (Math.hypot(to.x - cx, to.y - cy) < DRUM.ring + DRUM.pairHalf) bad.push(`in the straw at ${t}`);
      at = to;
      if (said < 0 && captionNow(w, [0])?.key === 'lampOut') said = lampSpent(w);
      if (phase(w) === DRUM_PHASE.split) expect(lampSpent(w)).toBe(-Infinity);
    }
    expect(bad).toEqual([]);
    const [bx, by] = w.bout!.at;
    expect(Math.hypot(at.x - bx, at.y - by)).toBeLessThan(2.5);
    expect(said).toBeGreaterThanOrEqual(ORDERLY.flicker + ORDERLY.dying);
    expect(drumOver(w)).toBe(true);
    expect(speakerAt(w, 'orderly')).toEqual([at.x, at.y]);
    w.inf!.phase[OLD] = PT.down; // carried down to the well
    expect(orderlyPlace(w)).toMatchObject({ x: orderlyAt(w)[0], y: orderlyAt(w)[1] });
  });

  it('is by him already where nobody saw the drum end, in the practice room too', () => {
    const w = stopping();
    endDrum(w);
    expect(lampSpent(w)).toBeGreaterThan(ORDERLY.speak);
    const p = drum();
    endDrum(p);
    expect(orderlyPlace(p).knelt).toBeGreaterThan(0);
  });
});
