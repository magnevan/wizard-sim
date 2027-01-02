import { describe, expect, it } from 'vitest';
import { EL, EV, WALL, blinkOpen, createWorld, type SimEvent, type World } from '@wizard-sim/sim';
import { Dashes } from '../src/view3d/dash';
import { dashAt, dashPast, dashSecs, dashes } from '../src/view3d/fx/dash-time';

const world = (): World => createWorld(7, 2, { room: 'sanctum', dummies: false });
/** Seat 0 has just Blinked `d` u along +x from where it stood. */
function blinked(w: World, d: number): SimEvent {
  const b = w.bodies, x = b.x[0], y = b.y[0];
  b.x[0] = x + d;
  return { tick: w.clock[0], kind: 'blink', who: 0, x, y, x2: x + d, y2: y } as SimEvent;
}
const NONE = { x: new Float64Array(4096), y: new Float64Array(4096) };
const still = (w: World) => ({ x: NONE.x.subarray(0, w.bodies.x.length), y: NONE.y.subarray(0, w.bodies.x.length) });

describe('a Blink that is run', () => {
  it('passes each point of its way when it says it does', () => {
    for (const d of [2, 8, 20]) for (const p of [0, 0.3, 0.8, 1]) expect(dashAt(dashPast(p, d), d)).toBeCloseTo(p, 6);
    expect(dashSecs(60)).toBeLessThanOrEqual(0.12);
  });

  it('is only one over open ground, cast by a wizard', () => {
    const w = world(), e = blinked(w, 5);
    expect(blinkOpen(w, 0, e.x, e.y, e.x2!, e.y2!)).toBe(true);
    expect(dashes(w, e)).toBe(true);
    expect(dashes(w, { ...e, x2: e.x + 0.4 })).toBe(false);
    expect(dashes(w, { ...e, ev: EV.back })).toBe(false);
    expect(dashes(w, { ...e, look: EL.fire })).toBe(false);
    const wl = w.walls;
    wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.hp[0] = wl.maxHp[0] = 200; wl.x1[0] = wl.x2[0] = e.x + 2.5; wl.y1[0] = e.y - 1; wl.y2[0] = e.y + 1;
    expect(dashes(w, e)).toBe(false);
  });

  it('draws the body from where it left to where it is, and then leaves it there', () => {
    const w = world(), e = blinked(w, 5), run = new Dashes(), t0 = w.clock[0];
    w.events = [e]; run.afterStep(w);
    run.frame(w, t0, still(w)); expect(run.x[0]).toBeCloseTo(-5);
    run.frame(w, t0 + 2, still(w)); expect(run.x[0]).toBeGreaterThan(-5); expect(run.x[0]).toBeLessThan(0);
    run.frame(w, t0 + 20, still(w)); expect(run.x[0]).toBe(0);
  });

  it("runs a friend's that comes late from the present, and none that was taken back", () => {
    const w = world(), e = blinked(w, 5), run = new Dashes();
    w.events = [e]; run.replayStep(w); w.clock[0] += 6; run.replayed(w);
    run.frame(w, w.clock[0], still(w)); expect(run.x[0]).toBeCloseTo(-5);
    expect(run.late(0, e.tick)).toBe(6);
    w.bodies.x[0] = e.x;
    run.frame(w, w.clock[0], still(w)); expect(run.x[0]).toBe(0);
  });
});
