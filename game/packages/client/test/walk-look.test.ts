/** The view on the way down the screen (view3d/walk-look.ts): ahead walking down, back walking up, and never in the way of an aim or another look. */
import { describe, expect, it } from 'vitest';
import type { RoomDef } from '@wizard-sim/sim';
import { DOWN_LEAD, NORTH_ROOM, WalkLook } from '../src/view3d/walk-look';

const ROOM = {} as RoomDef, FPS = 60, SPEED = 5.5;

/** A walker, whose view it is; `go` walks for s seconds along (dx, dy) and gives how far ahead the view was each frame. */
function walker(fps = FPS) {
  const look = new WalkLook();
  let x = 100, y = 50;
  look.frame(ROOM, x, y, 0, 1 / fps, 30);
  const go = (dx: number, dy: number, s: number, o: { half?: number; still?: boolean; taken?: boolean; viewH?: number } = {}): number[] => Array.from({ length: Math.round(s * fps) }, () => {
    x += dx * SPEED / fps; y += dy * SPEED / fps;
    return look.frame(ROOM, x, y, o.half ?? 0, 1 / fps, o.viewH ?? 30, o.still, o.taken);
  });
  return { look, go, put: (nx: number, ny: number) => { x = nx; y = ny; } };
}
const last = (a: number[]): number => a.at(-1)!;

describe('the view on the way down', () => {
  it('goes ahead walking down, stays there standing or going sideways, and goes back walking up', () => {
    const w = walker();
    expect(last(w.go(0, 1, 5))).toBeCloseTo(DOWN_LEAD, 1);
    expect(last(w.go(0, 0, 3))).toBeCloseTo(DOWN_LEAD, 1);
    expect(last(w.go(1, 0, 3))).toBeCloseTo(DOWN_LEAD, 1);
    expect(last(w.go(0, -1, 6))).toBeCloseTo(0, 1);
    expect(last(w.go(-1, 0, 3))).toBeCloseTo(0, 1);
  });

  it('never moves faster than the walk that calls for it doubles, at any frame rate', () => {
    for (const fps of [20, 60, 144]) {
      const w = walker(fps), a = [0, ...w.go(0, 1, 3), ...w.go(0, -1, 3), ...w.go(0.7, 0.7, 3)];
      expect(Math.max(...a.slice(1).map((v, k) => Math.abs(v - a[k]) * fps))).toBeLessThan(2 * SPEED);
    }
  });

  it('holds still while they cast, and leaves the view to another look', () => {
    const w = walker(), at = last(w.go(0, 1, 1));
    expect(w.go(0, 1, 1, { still: true }).every((v) => v === at)).toBe(true);
    expect(last(w.go(0, 1, 6, { taken: true }))).toBeCloseTo(0, 1);
  });

  it('keeps the northmost of a spread party in the picture, and grows with the view', () => {
    expect(last(walker().go(0, 1, 5, { half: NORTH_ROOM - 2 }))).toBeCloseTo(2, 1);
    expect(last(walker().go(0, 1, 5, { half: NORTH_ROOM + 4 }))).toBe(0);
    expect(last(walker().go(0, 1, 5, { viewH: 60 }))).toBeCloseTo(2 * DOWN_LEAD, 1);
  });

  it('stands still under somebody who stands, wherever the walk left it, and goes less far on a slant', () => {
    const w = walker();
    w.go(0, 1, 1);
    const stood = w.go(0, 0, 3).slice(FPS);   // (the walk's own last bit runs out first)
    expect(Math.max(...stood) - Math.min(...stood)).toBe(0);
    expect(stood[0]).toBeGreaterThan(1);
    const slant = last(walker().go(Math.SQRT1_2, Math.SQRT1_2, 5));
    expect(slant).toBeGreaterThan(2); expect(slant).toBeLessThan(DOWN_LEAD - 1);
  });

  it('takes no step aside, shove, leap or new middle for a way to go', () => {
    const w = walker();
    expect(last(w.go(0, 1, 0.2))).toBe(0);
    expect(last(w.go(0, 0, 1))).toBe(0);
    for (const leap of [1.5, 3, 12]) { w.put(100, 50 + leap); expect(last(w.go(0, 0, 0.5))).toBe(0); w.put(100, 50); w.go(0, 0, 0.5); }
  });

  it('starts anew in a new room, or set down far away', () => {
    const w = walker();
    w.go(0, 1, 3);
    w.put(300, 300);
    expect(w.go(0, 0, 0.1)[0]).toBe(0);
    w.go(0, 1, 3);
    expect(w.look.frame({} as RoomDef, 0, 0, 0, 1 / FPS, 30)).toBe(0);
  });
});
