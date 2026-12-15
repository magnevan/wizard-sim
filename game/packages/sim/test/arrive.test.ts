// Coming into a room by a gate (arrive.ts): the court's east gate and the infirmary's main gate lead to each other.
import { describe, expect, it } from 'vitest';
import { CELL, MAX_SEATS, NO_INPUT, arriveCheckpoint, createWorld, hereCheckpoint, hereOf, joinSeat, markerOf, step, type PlayerInput, type Room, type World } from '../src';
import { COURT, COURT_GATES, type Gate } from '../src/court';
import { INFIRMARY_GATES } from '../src/infirmary';

const NONE: PlayerInput[] = [NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT];
const run = (w: World, ticks: number) => { for (let i = 0; i < ticks; i++) step(w, NONE); };
const put = (w: World, i: number, id: string) => { const m = markerOf(w.def, id)!; w.bodies.x[i] = m.x; w.bodies.y[i] = m.y; w.bodies.vx[i] = w.bodies.vy[i] = 0; };
const GATES: Record<string, readonly Gate[]> = { court: COURT_GATES, infirmary: INFIRMARY_GATES };

/** Walks seat 0 into gate `id` of `from`, then builds the next room the way the client does, from what leaveTo said. */
function through(from: Room, id: string, players = MAX_SEATS): World {
  const w = createWorld(7, 1, { room: from });
  put(w, 0, id);
  run(w, 1);
  const to = w.mode.leaveTo?.(w);
  expect(to, `${from} ${id}`).toBeDefined();
  return createWorld(7, players, { room: to!.room as Room, checkpoint: to!.arrive === undefined ? undefined : arriveCheckpoint(to!.arrive) });
}

/** Everything wrong with where the seats stand: inside a gate's reach, off the walk grid. */
function problems(w: World): string[] {
  const d = w.def, out: string[] = [];
  for (let i = 0; i < MAX_SEATS; i++) {
    if (!w.seats.active[i]) continue;
    const x = w.bodies.x[i], y = w.bodies.y[i];
    if (d.terrain[Math.floor((y + d.h / 2) / CELL)]?.[Math.floor((x + d.w / 2) / CELL)] !== '.') out.push(`seat ${i} off the floor at ${x}, ${y}`);
    for (const [g] of GATES[d.id] ?? []) {
      const m = markerOf(d, g)!;
      if (Math.hypot(x - m.x, y - m.y) < COURT.reach + 0.5) out.push(`seat ${i} within ${g}'s reach`);
    }
  }
  return out;
}

describe('coming in by a gate', () => {
  it('the court\'s east gate comes into the infirmary by its main gate, and back', () => {
    const inf = through('court', 'gate-battery');
    expect(inf.mode.id).toBe('infirmary');
    const gate = markerOf(inf.def, 'gate-court')!;
    for (let i = 0; i < MAX_SEATS; i++) expect(Math.hypot(inf.bodies.x[i] - gate.x, inf.bodies.y[i] - gate.y)).toBeLessThan(COURT.reach + 4);
    const court = through('infirmary', 'gate-court');
    expect(court.mode.id).toBe('court');
    const east = markerOf(court.def, 'gate-battery')!;
    for (let i = 0; i < MAX_SEATS; i++) expect(Math.hypot(court.bodies.x[i] - east.x, court.bodies.y[i] - east.y)).toBeLessThan(COURT.reach + 4);
  });

  it('the party comes in clear of every gate, on the floor, apart, and stays put', () => {
    for (const [from, id] of [['court', 'gate-battery'], ['infirmary', 'gate-court']] as const) {
      const w = through(from, id);
      expect(problems(w), `${from} ${id}`).toEqual([]);
      for (let i = 0; i < MAX_SEATS; i++) for (let j = i + 1; j < MAX_SEATS; j++) {
        expect(Math.hypot(w.bodies.x[i] - w.bodies.x[j], w.bodies.y[i] - w.bodies.y[j])).toBeGreaterThan(2 * w.bodies.r[i]);
      }
      run(w, 30);
      expect(w.mode.leaveTo?.(w), `${from} ${id}`).toBeUndefined();
      expect(problems(w), `${from} ${id}`).toEqual([]);
    }
  });

  it('a seat that joins later comes in by the gate too', () => {
    const w = through('court', 'gate-battery', 1);
    joinSeat(w, 2);
    expect([w.bodies.x[2], w.bodies.y[2]]).toEqual(w.starts[2]);
    expect(w.starts).not.toBe(w.def.starts);
  });

  it('the other gates and an unknown marker start at the room\'s starts', () => {
    const yard = createWorld(7, 1, { room: 'court' });
    put(yard, 0, 'gate-yard');
    run(yard, 1);
    expect(yard.mode.leaveTo?.(yard)?.arrive).toBeUndefined();
    for (const checkpoint of [undefined, arriveCheckpoint('no-such-gate'), 'start']) {
      const w = createWorld(7, MAX_SEATS, { room: 'infirmary', checkpoint });
      expect(w.starts, String(checkpoint)).toBe(w.def.starts);
      for (let i = 0; i < MAX_SEATS; i++) expect([w.bodies.x[i], w.bodies.y[i]]).toEqual(w.def.starts[i]);
    }
  });

  it('two peers build the same world from the same arrival', () => {
    const a = createWorld(9, 2, { room: 'court', checkpoint: arriveCheckpoint('gate-battery') });
    const b = createWorld(9, 2, { room: 'court', checkpoint: arriveCheckpoint('gate-battery') });
    run(a, 10); run(b, 10);
    expect(Array.from(a.bodies.x)).toEqual(Array.from(b.bodies.x));
    expect(Array.from(a.bodies.y)).toEqual(Array.from(b.bodies.y));
  });
});

describe('starting at a point (here:x,y, the F9 pins\' Go)', () => {
  it('stands every seat near the point, on the floor and apart, the same on every build', () => {
    const at = markerOf(createWorld(7, 1, { room: 'district' }).def, 'stop-2')!;
    const cp = hereCheckpoint(at.x, at.y);
    expect(hereOf(cp)).toEqual([Math.round(at.x * 10) / 10, Math.round(at.y * 10) / 10]);
    const a = createWorld(7, MAX_SEATS, { room: 'district', checkpoint: cp }), b = createWorld(7, MAX_SEATS, { room: 'district', checkpoint: cp });
    const bad: string[] = [];
    for (let i = 0; i < MAX_SEATS; i++) {
      const x = a.bodies.x[i], y = a.bodies.y[i], d = a.def;
      if (Math.hypot(x - at.x, y - at.y) > 4) bad.push(`seat ${i} ${Math.hypot(x - at.x, y - at.y).toFixed(1)} u off`);
      if (d.terrain[Math.floor((y + d.h / 2) / CELL)]?.[Math.floor((x + d.w / 2) / CELL)] !== '.') bad.push(`seat ${i} off the floor`);
      for (let k = 0; k < i; k++) if (Math.hypot(x - a.bodies.x[k], y - a.bodies.y[k]) < 0.9) bad.push(`seats ${k} and ${i} overlap`);
      if (x !== b.bodies.x[i] || y !== b.bodies.y[i]) bad.push(`seat ${i} differs between builds`);
    }
    expect(bad).toEqual([]);
  });

  it('a point on rock moves to the nearest floor; a bad checkpoint keeps the starts', () => {
    const w0 = createWorld(7, 1, { room: 'court' });
    const wall = w0.def.rock[0];
    const w = createWorld(7, 1, { room: 'court', checkpoint: hereCheckpoint(wall[0], wall[1]) });
    expect(Math.hypot(w.bodies.x[0] - wall[0], w.bodies.y[0] - wall[1])).toBeLessThan(7);
    expect(hereOf('here:nope')).toBeUndefined();
    const bad = createWorld(7, 1, { room: 'court', checkpoint: 'here:nope' });
    expect([bad.bodies.x[0], bad.bodies.y[0]]).toEqual([w0.bodies.x[0], w0.bodies.y[0]]);
  });
});
