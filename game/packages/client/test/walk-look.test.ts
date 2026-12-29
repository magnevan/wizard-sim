/** The view on the way down the screen (view3d/walk-look.ts): ahead walking down, back walking up, and never in the way of an aim or another look. */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, KIND, MAX_SEATS, NO_INPUT, THING, createWorld, oxNow, step, thingOf, type RoomDef } from '@wizard-sim/sim';
import { DOWN_LEAD, NORTH_ROOM, OX_LEAD, WalkLook, foeBelow, oxBelow } from '../src/view3d/walk-look';

const ROOM = {} as RoomDef, FPS = 60, SPEED = 5.5;

/** A walker, whose view it is; `go` walks for s seconds along (dx, dy) and gives how far ahead the view was each frame. */
function walker(fps = FPS) {
  const look = new WalkLook();
  let x = 100, y = 50;
  look.frame(ROOM, x, y, 0, 1 / fps, 30);
  const go = (dx: number, dy: number, s: number, o: { half?: number; still?: boolean; taken?: boolean; foe?: boolean; ox?: boolean; viewH?: number } = {}): number[] => Array.from({ length: Math.round(s * fps) }, () => {
    x += dx * SPEED / fps; y += dy * SPEED / fps;
    return look.frame(ROOM, x, y, o.half ?? 0, 1 / fps, o.viewH ?? 30, o.still, o.taken, o.foe, o.ox);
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

  it('stands still under somebody who stands, wherever the walk left it', () => {
    const w = walker();
    w.go(0, 1, 1);
    const stood = w.go(0, 0, 3).slice(FPS);   // (the walk's own last bit runs out first)
    expect(Math.max(...stood) - Math.min(...stood)).toBe(0);
    expect(stood[0]).toBeGreaterThan(1);
  });

  it('heeds the way they go over a few units, not the moment: mostly sideways is sideways', () => {
    const way = (deg: number): [number, number] => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180)];
    expect(last(walker().go(...way(35), 8))).toBe(0);
    expect(last(walker().go(...way(60), 8))).toBeCloseTo(DOWN_LEAD, 0);
    // a road that bends down for a moment, and back
    const road = walker();
    for (let k = 0; k < 6; k++) { expect(last(road.go(1, 0, 1))).toBe(0); expect(last(road.go(...way(60), 0.5))).toBe(0); }
    // and up for a moment, once the view is ahead
    const w = walker(), at = last(w.go(0, 1, 5));
    w.go(1, 0, 2);
    expect(last(w.go(...way(-25), 4))).toBeCloseTo(at, 1);
    expect(last(w.go(...way(-60), 6))).toBeCloseTo(0, 1);
  });

  it('is not set off by its own slide, which bends the walk to a mouse held still on the screen', () => {
    for (const [deg, most] of [[30, 0], [35, 0], [90, DOWN_LEAD]]) {
      const look = new WalkLook(), a = deg * Math.PI / 180;
      let x = 100, y = 50, ahead = look.frame(ROOM, x, y, 0, 1 / FPS, 30);
      for (let k = 0; k < 8 * FPS; k++) {
        const h = Math.atan2(8 * Math.sin(a) + ahead, 8 * Math.cos(a));
        x += Math.cos(h) * SPEED / FPS; y += Math.sin(h) * SPEED / FPS;
        ahead = look.frame(ROOM, x, y, 0, 1 / FPS, 30);
      }
      expect(ahead).toBeCloseTo(most, 1);
    }
  });

  it('goes down for an enemy coming from under the panel, standing or going sideways, but not while they cast or walk away up', () => {
    expect(last(walker().go(0, 0, 4, { foe: true }))).toBeCloseTo(DOWN_LEAD, 1);
    const w = walker();
    expect(last(w.go(1, 0, 4, { foe: true }))).toBeCloseTo(DOWN_LEAD, 1);
    expect(last(w.go(1, 0, 3))).toBeCloseTo(DOWN_LEAD, 1);   // (in sight now, and the view stays)
    expect(last(w.go(0, -1, 6, { foe: true }))).toBeCloseTo(0, 1);
    expect(last(walker().go(0, 0, 2, { foe: true, still: true }))).toBe(0);
    // one glimpsed for a moment, or met while casting, doesn't leave the view sliding on without them
    const cast = walker(), brief = walker();
    cast.go(0, 0, 2, { foe: true, still: true });
    expect(last(cast.go(1, 0, 4))).toBe(0);
    const seen = last(brief.go(1, 0, 0.3, { foe: true }));
    expect(seen).toBeGreaterThan(0); expect(last(brief.go(1, 0, 4))).toBeCloseTo(seen, 1);
    expect(last(brief.go(0, -1, 5))).toBeCloseTo(0, 1);
    // backing off up the screen with stops to look round doesn't sway it; standing for good does bring it down
    const kite = walker();
    kite.go(0, -1, 3);
    for (let k = 0; k < 4; k++) { expect(last(kite.go(0, 0, 1, { foe: true }))).toBe(0); expect(last(kite.go(0, -1, 1.5, { foe: true }))).toBe(0); }
    expect(last(kite.go(0, 0, 6, { foe: true }))).toBeCloseTo(DOWN_LEAD, 0);
    expect(last(walker().go(0, 0, 2, { foe: true, taken: true }))).toBe(0);
  });

  it('counts an enemy as coming from under the panel only when it is there and after them', () => {
    const w = createWorld(1, 1), b = w.bodies, i = MAX_SEATS + 1, at = (dx: number, dy: number): boolean => { b.x[i] = b.x[0] + dx; b.y[i] = b.y[0] + dy; return foeBelow(w, b.x[0], b.y[0], 30, (s) => s === 0); };
    for (let k = MAX_SEATS; k < b.kind.length; k++) b.kind[k] = KIND.none;
    b.kind[i] = KIND.enemy; b.arch[i] = ARCH.swarmer; b.hp[i] = 10; b.target[i] = 0;
    expect([at(0, 10), at(8, 15), at(0, 4), at(0, -10), at(18, 10), at(0, 30)]).toEqual([true, true, false, false, false, false]);
    // one after a friend elsewhere, or after an ally; and one no arrow points to
    for (const t of [1, MAX_SEATS]) { b.target[i] = t; expect(at(0, 10)).toBe(false); }
    b.target[i] = 0; b.arch[i] = ARCH.heap; expect(at(0, 10)).toBe(false); b.arch[i] = ARCH.swarmer;
    b.hp[i] = 0; expect(at(0, 10)).toBe(false);
    b.hp[i] = 10; b.kind[i] = KIND.ally; expect(at(0, 10)).toBe(false);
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

  it('goes back a little to an ox who follows, also as they walk away from him, and not for the one who has no bell', () => {
    expect(last(walker().go(0, -1, 6, { ox: true }))).toBeCloseTo(OX_LEAD, 1);
    const w = createWorld(1, 2, { room: 'furrow' }), [x, y] = oxNow(w)!.chest, bell = thingOf(w, THING.bell)!;
    const sees = (seat: number, up: number): boolean => oxBelow(w, x, y - up, 30, (s) => s === seat);
    expect(sees(0, 9)).toBe(false);
    w.bodies.x[0] = bell.x; w.bodies.y[0] = bell.y;
    step(w, Array.from({ length: MAX_SEATS }, (_, s) => (s ? NO_INPUT : { ...NO_INPUT, buttons: BTN.use })));
    expect([sees(0, 9), sees(1, 9), sees(0, -9), sees(0, 25)]).toEqual([true, false, false, false]);
  });
});
