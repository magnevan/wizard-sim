/**
 * A wizard's nav field is built before anything steers by it (nav.ts tickNav): on the first tick of a world, after
 * replaceWorld or a new Survive run, and on the tick a seat joins. After that the seats take turns, one field a tick.
 */
import { describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, BTN, CELL, DT, KIND, MAX_SEATS, NO_INPUT, TEAM, WALL, createWorld, hashWorld, replaceWorld, restore, snapshot, spawnBody, step, type World } from '../src';
import { T } from '../src/config';
import { tickNav } from '../src/nav';

const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const cells = (w: World) => w.nav.win[0] * w.nav.win[1];
const fieldOf = (w: World, s: number) => w.nav.field.subarray(s * cells(w), (s + 1) * cells(w));
/** Seat `s`'s field is a real one: 0 at its wizard's cell and nowhere else. */
function valid(w: World, s: number): boolean {
  const f = fieldOf(w, s), ww = w.nav.win[0];
  const cx = Math.floor((w.bodies.x[s] + w.dims.w / 2) / CELL) - w.nav.origin[s * 2], cy = Math.floor((w.bodies.y[s] + w.dims.h / 2) / CELL) - w.nav.origin[s * 2 + 1];
  return f[cy * ww + cx] === 0 && f.reduce((n, v) => n + (v === 0 ? 1 : 0), 0) === 1;
}
/**
 * The Sanctum with `seat`'s wizard at (4.1, 0.1), the others far off in a corner, a rock wall east of it and a
 * swarmer behind the wall: no clear line, so the swarmer walks by `seat`'s field.
 */
function behindRock(w: World, seat: number): number {
  const b = w.bodies, wl = w.walls, a = ARCHETYPES[ARCH.swarmer];
  for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { b.x[s] = -11; b.y[s] = 4 + s; b.hp[s] = b.maxHp[s] = 1e6; }
  b.x[seat] = 4.1; b.y[seat] = 0.1;
  wl.type[0] = WALL.rock; wl.owner[0] = seat; wl.born[0] = w.clock[0]; wl.hp[0] = wl.maxHp[0] = 1e4;
  wl.x1[0] = 6; wl.y1[0] = -2; wl.x2[0] = 6; wl.y2[0] = 2;
  const e = spawnBody(w, -1, KIND.enemy, TEAM.enemies, 8.26, 0.24, a.hp, a.radius);
  b.arch[e] = ARCH.swarmer;
  return e;
}
/** How far the swarmer gets in `n` ticks, against a detour's pace (80% of its speed). */
function progress(w: World, e: number, n: number): number {
  const x0 = w.bodies.x[e], y0 = w.bodies.y[e];
  for (let t = 0; t < n; t++) step(w, idle);
  return Math.hypot(w.bodies.x[e] - x0, w.bodies.y[e] - y0) / (n * ARCHETYPES[ARCH.swarmer].speed * 0.8 * DT);
}

describe('nav fields from the first tick', () => {
  it('a fresh world: an enemy behind rock walks round it toward seats 1-3 from tick 0', () => {
    const got: number[] = [];
    for (let seat = 1; seat < MAX_SEATS; seat++) {
      const w = createWorld(5, MAX_SEATS, { room: 'sanctum', dummies: false });
      const e = behindRock(w, seat);
      step(w, idle);
      expect(w.bodies.target[e]).toBe(seat);
      expect([0, 1, 2, 3].map((s) => valid(w, s))).toEqual([true, true, true, true]);
      got.push(progress(w, e, 3));
    }
    for (const p of got) expect(p).toBeGreaterThan(0.9);
  });

  it('after replaceWorld: the same', () => {
    const w = createWorld(3, 1, { room: 'sanctum', dummies: false });
    for (let t = 0; t < 40; t++) step(w, idle);
    replaceWorld(w, createWorld(5, 2, { room: 'sanctum', dummies: false }));
    const e = behindRock(w, 1);
    expect(progress(w, e, 4)).toBeGreaterThan(0.9);
    expect(valid(w, 1)).toBe(true);
  });

  it('a seat that joins mid-run has its field on the tick it joins', () => {
    const w = createWorld(5, 1, { room: 'sanctum', dummies: false });
    for (let t = 0; t < 21; t++) step(w, idle); // off seat 1's turn
    const join = idle.map((inp, s) => (s === 1 ? { ...inp, buttons: BTN.join } : inp));
    step(w, join);
    expect(w.seats.active[1]).toBe(1);
    expect(valid(w, 1)).toBe(true);
  });

  it('after the first tick the seats take turns: one field a tick', () => {
    const w = createWorld(5, MAX_SEATS, { room: 'court' });
    const b = w.bodies, built: number[] = [];
    for (let s = 0; s < MAX_SEATS; s++) b.hp[s] = b.maxHp[s] = 1e6;
    for (let t = 0; t < 60; t++) {
      // every wizard changes cell every tick and drifts (four steps on, three back), so a rebuilt field differs from the one before
      for (let s = 0; s < MAX_SEATS; s++) b.x[s] += (t % 7 < 4 ? 1 : -1) * CELL;
      const before = Array.from({ length: MAX_SEATS }, (_, s) => fieldOf(w, s).slice());
      step(w, idle);
      built.push(before.filter((f, s) => fieldOf(w, s).some((v, c) => v !== f[c])).length);
    }
    expect(built[0]).toBe(MAX_SEATS);
    expect(Math.max(...built.slice(1))).toBe(1);
    expect(built.slice(1).reduce((a, n) => a + n, 0)).toBeGreaterThanOrEqual(12); // each seat about every 0.3 s
  });

  it('a built field never reads as unbuilt: a wizard on its window\'s first cell, one boxed in by rock', () => {
    const w = createWorld(5, MAX_SEATS, { room: 'sanctum', dummies: false });
    const b = w.bodies, wl = w.walls;
    b.x[1] = -w.dims.w / 2 + 0.1; b.y[1] = -w.dims.h / 2 + 0.1; // the grid's corner: its window's cell 0
    b.x[2] = 0.1; b.y[2] = 0.1; // walled in so tight that no cell but its own is reachable
    const box = [[-0.5, -0.5, 0.5, -0.5], [0.5, -0.5, 0.5, 0.5], [0.5, 0.5, -0.5, 0.5], [-0.5, 0.5, -0.5, -0.5]];
    box.forEach(([x1, y1, x2, y2], k) => { wl.type[k] = WALL.rock; wl.owner[k] = 2; wl.hp[k] = wl.maxHp[k] = 1e4; wl.x1[k] = x1; wl.y1[k] = y1; wl.x2[k] = x2; wl.y2[k] = y2; });
    tickNav(w);
    expect([0, 1, 2, 3].map((s) => valid(w, s))).toEqual([true, true, true, true]);
    expect(fieldOf(w, 1)[0]).toBe(0);
    expect(fieldOf(w, 2).filter((v) => v > 0 && v < 0x3fffffff - 1).length).toBe(0); // every other cell unreachable
    // From here a seat is rebuilt only on its turn: a mark left in its field's last cell (not 0) is overwritten once a period.
    const period = T(0.3), last = cells(w) - 1, rebuilt = [0, 0, 0, 0];
    for (let t = 0; t < 2 * period; t++) {
      for (let s = 0; s < MAX_SEATS; s++) fieldOf(w, s)[last] = 7;
      tickNav(w);
      const n = [0, 1, 2, 3].filter((s) => fieldOf(w, s)[last] !== 7);
      expect(n.length).toBeLessThanOrEqual(1);
      for (const s of n) rebuilt[s]++;
    }
    expect(rebuilt).toEqual([2, 2, 2, 2]);
  });

  it('the first ticks resimulated from a snapshot of the fresh world land on the same world', () => {
    const fresh = () => { const w = createWorld(5, MAX_SEATS, { room: 'sanctum', dummies: false }); behindRock(w, 2); return w; };
    const straight = fresh();
    for (let t = 0; t < 30; t++) step(straight, idle);
    const w = fresh(), snap = snapshot(w);
    for (let t = 0; t < 7; t++) step(w, idle);
    restore(w, snap);
    for (let t = 0; t < 30; t++) step(w, idle);
    expect(hashWorld(w)).toBe(hashWorld(straight));
    const other = createWorld(9, 1, { room: 'sanctum' });
    for (let t = 0; t < 5; t++) step(other, idle);
    replaceWorld(other, fresh());
    for (let t = 0; t < 30; t++) step(other, idle);
    expect(hashWorld(other)).toBe(hashWorld(straight));
  });

  it('worlds stepping in turn play as each does alone (the room rock kept outside state is per room)', () => {
    const rooms = ['court', 'infirmary', 'court', 'practice', 'survive', 'court'] as const; // more worlds than rock grids are kept
    const make = () => rooms.map((room, k) => createWorld(5 + k, 2, { room }));
    const alone = make().map((w) => { for (let t = 0; t < 40; t++) step(w, idle); return hashWorld(w); });
    const together = make();
    for (let t = 0; t < 40; t++) for (const w of together) step(w, idle);
    expect(together.map(hashWorld)).toEqual(alone);
  });
});
