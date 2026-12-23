// The goblin with the lantern (garden.ts): seen once whoever comes and however, caught by nobody, and its brass stays.
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, GARDEN, GARDEN_PHASE, KIND, LEAD_GUARD, N_EL, NO_INPUT, T, alive, createWorld, gardenAt, gardenBody, gardenBrass, gardenDived, gardenPhase, gardenTicks, hashWorld, leadRoutes, restore, routeAt, routePoint, snapshot, step, type PlayerInput, type World } from '../src';
import { framed } from '../src/talk';
import { applyHit } from '../src/hit';
import { LESSON_PHASE, TS } from '../src/teaching';

const route = (w: World) => leadRoutes(w.def)[LEAD_GUARD]!;
const put = (w: World, seat: number, x: number, y: number) => { w.bodies.x[seat] = x; w.bodies.y[seat] = y; w.bodies.vx[seat] = w.bodies.vy[seat] = 0; };
/** The point of the route nearest the hook, along it. */
const hook = (w: World) => { const p = gardenAt(w.def, GARDEN.line[1][0]); return routeAt(route(w), p.x, p.y); };
/** The opening, the lamps burst, each seat `at` u along the route from the hook. */
function world(...at: number[]): World {
  const w = createWorld(7, at.length, { room: 'opening' });
  w.teach!.state[TS.phase] = LESSON_PHASE.dead;
  at.forEach((s, k) => put(w, k, ...routePoint(route(w), hook(w) + s)));
  return w;
}
/** Seat s's stick, along the route. */
function onward(w: World, s: number, speed = 1): PlayerInput {
  const r = route(w), at = routeAt(r, w.bodies.x[s], w.bodies.y[s]), [x, y] = routePoint(r, at + 2), dx = x - w.bodies.x[s], dy = y - w.bodies.y[s], d = Math.hypot(dx, dy) || 1;
  return { ...NO_INPUT, moveX: Math.round(dx / d * 127 * speed), moveY: Math.round(dy / d * 127 * speed) };
}
const NONE = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const play = (w: World, ticks: number, input: () => PlayerInput[], each?: () => void) => { for (let k = 0; k < ticks; k++) { step(w, input()); each?.(); } };

describe('the goblin with the lantern', () => {
  it('sets off as the first wizard comes past the tower, crosses ahead of them, and is gone in under 3 s', () => {
    const w = world(-20);
    let started = -1, ran = 0, nearest = Infinity, runs = 0, last = 0;
    play(w, T(12), () => [onward(w, 0)], () => {
      const i = gardenBody(w);
      if (i >= 0 && !last) { runs++; started = routeAt(route(w), w.bodies.x[0], w.bodies.y[0]) - hook(w); }
      if (i >= 0) { ran++; nearest = Math.min(nearest, Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])); expect(framed(w, 0, [w.bodies.x[i], w.bodies.y[i]])).toBe(true); }
      last = i >= 0 ? 1 : 0;
    });
    expect(runs).toBe(1);
    expect(started).toBeGreaterThanOrEqual(GARDEN.past[0]);
    expect(started).toBeLessThan(GARDEN.past[0] + 1);
    expect(ran / 60).toBeLessThan(3);
    expect(nearest).toBeGreaterThan(2.2);
    expect(gardenPhase(w)).toBe(GARDEN_PHASE.over);
  });

  it('leaves the bushes shaking for a moment after it is gone, and only where it was seen to go', () => {
    const w = world(0);
    play(w, 5, () => NONE);
    expect(gardenDived(w)).toBe(-1);
    let last = -1, after = 0;
    play(w, T(GARDEN.for + GARDEN.settle), () => NONE, () => {
      const n = gardenDived(w);
      if (n >= 0) { if (last >= 0) expect(n).toBe(last + 1); last = n; if (gardenBody(w) < 0) after++; }
    });
    expect(after).toBeGreaterThan(T(0.8));
    expect(gardenDived(w)).toBe(-1);
    const later = createWorld(7, 1, { room: 'opening' });
    later.mode.checkpoints!.find((o) => o.id === 'yard')!.apply(later);
    expect(gardenDived(later)).toBe(-1);
  });

  it('is there for whoever hangs back and whoever has run ahead', () => {
    // nobody past the tower yet
    const slow = world(-10);
    play(slow, T(20), () => NONE);
    expect(gardenPhase(slow)).toBe(GARDEN_PHASE.wait);
    // a friend is close behind: it waits till they have it in the picture too
    const both = world(-3, -16);
    let seen = false;
    play(both, T(8), () => [NO_INPUT, onward(both, 1)], () => { const i = gardenBody(both); if (i >= 0) { seen = true; for (const s of [0, 1]) expect(framed(both, s, [both.bodies.x[i], both.bodies.y[i]])).toBe(true); } });
    expect(seen).toBe(true);
    // but not for one who is still at the court, nor once the first is running on
    const far = world(0, -60);
    play(far, 5, () => NONE);
    expect(gardenPhase(far)).toBe(GARDEN_PHASE.run);
    const on = world(-9, -26);
    play(on, T(4), () => [onward(on, 0)]);
    expect(gardenPhase(on)).not.toBe(GARDEN_PHASE.wait);
    // someone who came out well past the tower still sees it all
    const ahead = world(12);
    play(ahead, 5, () => NONE);
    expect(gardenPhase(ahead)).toBe(GARDEN_PHASE.run);
  });

  it('is hurt, moved and caught by nobody, though four of them stand in its way', () => {
    for (const from of [0.8, 1.5, 2.2]) {
      const w = world(0, 1, 2, 3);
      play(w, 2, () => NONE);
      const ahead = gardenAt(w.def, from);
      for (let s = 0; s < 4; s++) put(w, s, ahead.x + (s % 2) * 1.1 - ahead.dy * (s - 1.5) * 1.2, ahead.y + (s % 2) * 0.6 + ahead.dx * (s - 1.5) * 1.2);
      let left = 0;
      const i = gardenBody(w);
      const hp = w.bodies.hp[i], els = new Uint8Array(N_EL).fill(2);
      expect(alive(w, i)).toBe(false);
      play(w, T(GARDEN.for) + 5, () => [0, 1, 2, 3].map(() => ({ ...NO_INPUT, buttons: left % 20 < 2 ? BTN.strike : 0 })), () => {
        if (gardenBody(w) < 0) return;
        left++;
        applyHit(w, i, els, 0, { scale: 1, heal: false, scald: false, freeze: false, frontal: false, dirX: 1, dirY: 0, push: 5, source: 0 } as Parameters<typeof applyHit>[4]);
        expect(w.bodies.hp[i]).toBe(hp);
        const p = gardenAt(w.def, gardenTicks(w) / 60);
        expect(Math.hypot(w.bodies.x[i] - p.x, w.bodies.y[i] - p.y)).toBeLessThanOrEqual(GARDEN.side + 0.01);
      });
      expect(left).toBe(T(GARDEN.for) - 1);
      expect(gardenBody(w)).toBe(-1);
    }
  });

  it('goes round one who steps in its way, without a jump', () => {
    const w = world(0);
    play(w, 2, () => NONE);
    const at = gardenAt(w.def, 1.2);
    put(w, 0, at.x, at.y);
    let near = Infinity, x = NaN, y = NaN;
    play(w, T(GARDEN.for), () => NONE, () => {
      const i = gardenBody(w);
      if (i < 0) return;
      if (x === x) expect(Math.hypot(w.bodies.x[i] - x, w.bodies.y[i] - y) * 60).toBeLessThan(GARDEN.dodge + 11);
      x = w.bodies.x[i]; y = w.bodies.y[i];
      near = Math.min(near, Math.hypot(x - w.bodies.x[0], y - w.bodies.y[0]));
    });
    expect(near).toBeGreaterThan(1.2);
  });

  it('leaves its brass on the road for good, and leaves no body', () => {
    const w = world(0), actors = () => [...w.bodies.arch].filter((a, i) => a === ARCH.actor && w.bodies.kind[i] === KIND.ally).length;
    expect(gardenBrass(w)).toBeUndefined();
    play(w, T(GARDEN.trip) + 3, () => NONE);
    const at = gardenBrass(w)!;
    expect(at).toBeDefined();
    play(w, T(6), () => NONE);
    expect(gardenBrass(w)).toEqual(at);
    expect(gardenBody(w)).toBe(-1);
    expect(actors()).toBe(2);   // the two at the main gate
  });

  it('is long over for a start past it', () => {
    const w = createWorld(7, 1, { room: 'opening' }), c = w.mode.checkpoints!.find((o) => o.id === 'yard')!;
    c.apply(w);
    expect(gardenPhase(w)).toBe(GARDEN_PHASE.over);
    expect(gardenBrass(w)).toBeDefined();
  });

  it('comes out the same after a rollback in the middle of it', () => {
    const w = world(-9, -11), input = () => [onward(w, 0), onward(w, 1, 0.9)];
    play(w, T(1.5), input);
    const kept = snapshot(w), end: number[] = [];
    for (let k = 0; k < 2; k++) { play(w, T(2), input); end.push(hashWorld(w)); restore(w, kept); }
    expect(end[0]).toBe(end[1]);
  });
});
