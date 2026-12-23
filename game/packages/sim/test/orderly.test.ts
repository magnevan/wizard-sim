// The drum room's orderly (orderly.ts), played with real inputs: her lamp heals, dims with the break, is
// spent once the lesson is over, and the fainted get up either way.
import { describe, expect, it } from 'vitest';
import {
  DA, DRUM, DRUM_PHASE, DS, KIND, MAX_SEATS, ORDERLY, T, YARD_LESSON, alive, drumAt, orderlyAt, orderlyLight, orderlyPlace, safeRadius, step, strawPos,
  type World,
} from '../src';
import { drum, goWild, inputs, phase, put, run, stand } from './drum-play';

const beside = (w: World, i: number, dx = 2) => { const [x, y] = orderlyAt(w); put(w, i, x + dx, y); };
const hp = (w: World, i: number) => w.bodies.hp[i] / w.bodies.maxHp[i];
/** Walks seat 0 into the wild straw until it faints. */
function faint(w: World): void {
  w.bodies.hp[0] = 1;
  for (let t = 0; t < 300 && !w.drum!.faintT[0]; t++) { stand(w, 0, DRUM.ring, 0.25); step(w, inputs({})); }
  expect(w.drum!.faintT[0]).toBeGreaterThan(0);
}

describe('the orderly', () => {
  it('stands at the south-west edge, clear of the ring and the props, and is no body: nothing counts her or can touch her', () => {
    const w = drum();
    const [x, y] = orderlyAt(w), [cx, cy] = drumAt(w), r = Math.hypot(x - cx, y - cy);
    expect(y).toBeGreaterThan(cy + 6);
    expect(x).toBeLessThan(cx - 6);
    for (const [x1, y1, x2, y2] of w.def.propRock) { // the bench south-west of her, for one
      const dx = x2 - x1, dy = y2 - y1, t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
      expect(Math.hypot(x - x1 - t * dx, y - y1 - t * dy)).toBeGreaterThan(ORDERLY.reach);
    }
    expect(r - ORDERLY.reach).toBeGreaterThan(DRUM.ring + DRUM.pairHalf);
    for (let i = 0; i < w.bodies.kind.length; i++) if (alive(w, i)) expect(Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y)).toBeGreaterThan(ORDERLY.reach);
    expect(w.seats.active.filter((a) => a)).toHaveLength(1);
  });

  it('heals a wizard beside her from empty to full in ORDERLY.fill s, and nobody farther off', () => {
    const w = drum(2);
    beside(w, 0, ORDERLY.reach - 0.2);
    beside(w, 1, ORDERLY.reach + 0.3);
    w.bodies.hp[0] = w.bodies.hp[1] = 0.01;
    run(w, T(ORDERLY.fill) - 3);
    expect(hp(w, 0)).toBeLessThan(1);
    expect(hp(w, 0)).toBeGreaterThan(0.95);
    run(w, 4);
    expect(hp(w, 0)).toBe(1);
    expect(hp(w, 1)).toBeLessThan(0.01);
  });

  it('heals slower while the drum is loose, not at all once she has run to the old soldier, and again when it is calm', () => {
    const w = drum();
    goWild(w);
    beside(w, 0);
    const max = w.bodies.maxHp[0];
    w.bodies.hp[0] = 0.2 * max;
    run(w, 120);
    expect(hp(w, 0)).toBeCloseTo(0.2 + 120 / T(ORDERLY.dimFill), 2);
    run(w, T(DRUM.stopAt) - w.drum!.state[DS.fight] + 2);
    expect(phase(w)).toBe(DRUM_PHASE.split);
    run(w, T(ORDERLY.setOff) + 2);
    expect(orderlyPlace(w).gone).toBeGreaterThan(0);
    w.bodies.hp[0] = 0.4 * max;
    run(w, 60);
    expect(hp(w, 0)).toBeCloseTo(0.4, 6);
    run(w, T(YARD_LESSON.longest));
    expect([phase(w), orderlyLight(w)]).toEqual([DRUM_PHASE.done, 0]);
    run(w, T(DRUM.replay));
    expect(orderlyLight(w)).toBe(1);
    expect(hp(w, 0)).toBeGreaterThan(0.4);
  });

  it('gets a fainted wizard up half healed where they lie after the faint time, with her line', () => {
    const w = drum();
    w.bodies.hp[0] = 0; // felled while calm
    run(w, 1);
    const [x, y] = [w.bodies.x[0], w.bodies.y[0]];
    expect(w.bodies.down[0]).toBe(T(DRUM.faint));
    run(w, T(DRUM.faint) - 1, { 0: { moveY: -127 } });
    expect(w.bodies.hp[0]).toBe(ORDERLY.fainted);
    expect([w.bodies.x[0], w.bodies.y[0]]).toEqual([x, y]);
    run(w, 1);
    expect(hp(w, 0)).toBeCloseTo(ORDERLY.raise, 6);
    expect(w.bodies.down[0]).toBe(0);
    expect(w.drum!.raiseT[0]).toBeGreaterThan(0);
    expect(w.events.some((e) => e.kind === 'heal' && e.who === 0)).toBe(true);
  });

  it('gets them up in the wild phase too', () => {
    const w = drum();
    goWild(w);
    faint(w);
    run(w, T(DRUM.faint));
    expect(hp(w, 0)).toBeCloseTo(ORDERLY.raise, 6);
    expect(w.bodies.down[0]).toBe(0);
    expect(w.drum!.raiseT[0]).toBeGreaterThan(0);
  });

  it('doesn’t heal a fainted wizard early, even beside her, and forgets one who leaves', () => {
    const w = drum(2);
    beside(w, 0);
    w.bodies.hp[0] = 0;
    run(w, 30);
    expect(w.bodies.hp[0]).toBe(ORDERLY.fainted);
    w.seats.active[0] = 0; w.bodies.kind[0] = KIND.none;
    run(w, 1);
    expect(Array.from(w.drum!.faintT)).toEqual(new Array(MAX_SEATS).fill(0));
  });
});

describe('the floor the straw can’t reach', () => {
  it('is safe all round inside safeRadius, and not just past it', () => {
    const w = drum();
    goWild(w);
    run(w, 60);
    const hurt = (r: number): boolean => {
      let any = false;
      for (let t = 0; t < T(DRUM.wildTurn); t++) {
        stand(w, 0, r, 0.25);
        w.bodies.hp[0] = w.bodies.maxHp[0]; w.drum!.hitT.fill(0); w.drum!.shoveT.fill(0);
        step(w, inputs({}));
        if (w.bodies.hp[0] < w.bodies.maxHp[0]) any = true;
      }
      return any;
    };
    // a pair's two goblins hang at the one distance
    const [cx, cy] = drumAt(w), [x, y] = strawPos(w, 0, w.drum!.arm[DA.angle]);
    expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(safeRadius() + w.bodies.r[0] + 0.3, 6);
    expect(hurt(safeRadius() - 0.02)).toBe(false);
    expect(hurt(safeRadius() + 0.1)).toBe(true);
  });
});

describe('a blow that empties a wizard in her light', () => {
  it('still drops them: she doesn’t heal them back before they fall', () => {
    const w = drum();
    beside(w, 0);
    w.bodies.hp[0] = -5; // as a swing leaves them, before the core has seen it
    run(w, 1);
    expect(w.drum!.faintT[0]).toBeGreaterThan(0);
    expect(w.bodies.hp[0]).toBe(ORDERLY.fainted);
  });
});
