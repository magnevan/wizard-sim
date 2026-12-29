import { describe, expect, it } from 'vitest';
import {
  AIM_UNIT, ARCH, ARM, CLIMBS, DRY, EV, KIND, LAKE, LANDLORD, LORD, MAX_BODIES, MAX_SEATS, NO_INPUT, SAFE, T, WALL, airAt, alive, armNow, createWorld, dryNow, hashWorld, landlordNow, markerOf, quantize, restore, snapshot, step, waterOn, waveNow,
  type PlayerInput, type World,
} from '../src/index';

const world = (seats = 1, checkpoint?: string): World => createWorld(7, seats, { room: 'lake', checkpoint });
const idle = (): PlayerInput[] => Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const keep = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s] && !w.bodies.downed[s]) w.bodies.hp[s] = w.bodies.maxHp[s]; };
const run = (w: World, ticks: number, each?: (w: World) => PlayerInput[] | void): void => { for (let k = 0; k < ticks; k++) step(w, each?.(w) ?? idle()); };
const put = (w: World, s: number, x: number, y: number): void => { w.bodies.x[s] = x; w.bodies.y[s] = y; w.bodies.kx[s] = w.bodies.ky[s] = 0; };
/** Seat 0 aims at a point and nothing else. */
const aims = (w: World, x: number, y: number): PlayerInput[] => { const all = idle(); all[0] = quantize({ ...NO_INPUT, aimX: (x - w.bodies.x[0]) / AIM_UNIT, aimY: (y - w.bodies.y[0]) / AIM_UNIT }); return all; };
const until = (w: World, done: (w: World) => boolean, s = 60, each?: (w: World) => PlayerInput[] | void): boolean => { for (let k = 0; k < T(s); k++) { keep(w); step(w, each?.(w) ?? idle()); if (done(w)) return true; } return false; };
const lord = (w: World) => landlordNow(w)!;

describe('the lake', () => {
  it('has its shore, its high ground and its marks where the scene has them', () => {
    const w = world();
    for (const [id, x, y] of [['lake-0', 0, 0], ['arm-well', LAKE.square.x, LAKE.square.y]] as const) expect([markerOf(w.def, id)!.x, markerOf(w.def, id)!.y]).toEqual([x, y]);
    expect(airAt(w, markerOf(w.def, 'arm-shore')!.x, 0)).toBeGreaterThan(1);
    for (const [x, y] of [...SAFE, ...CLIMBS]) expect(airAt(w, x, y)).toBeGreaterThan(1);
    for (const m of w.def.markers.filter((q) => q.id.startsWith('door-'))) expect(airAt(w, m.x, m.y)).toBeGreaterThan(1);
  });

  it('is dry on the road, in the street and on the square, and water everywhere else', () => {
    const w = world(1, 'calm');
    for (const [x, y] of [[-45, 0], [-20, 3], [14, 6], [14, 20], [40, 0], [14, -9]]) expect(airAt(w, x, y), `${x},${y}`).toBeGreaterThan(0);
    for (const [x, y] of [[-45, 10], [-10, 25], [35, 15], [48, -10]]) expect(airAt(w, x, y), `${x},${y}`).toBeLessThan(0);
  });

  it('stops a ray at its wall, and never says that there is more air than there is', () => {
    const w = world(1, 'calm');
    expect(waterOn(w, 14, 6, 0, 1, 40)).toBeCloseTo(LAKE.square.r, 0);
    const wrong: string[] = [];
    for (let n = 0; n < 4000; n++) {
      const x = -60 + ((n * 37) % 120), y = -40 + ((n * 53) % 80), air = airAt(w, x, y), a = n * 0.7;
      if (air > 0.05 && airAt(w, x + Math.cos(a) * air * 0.98, y + Math.sin(a) * air * 0.98) < -0.02) wrong.push(`${x},${y}`);
    }
    expect(wrong).toEqual([]);
  });

  it('holds a wizard at its wall, and carries one it closes over to dry ground, soaked', () => {
    const w = world(1, 'calm');
    put(w, 0, 14, 20);
    run(w, 90, () => { const all = idle(); all[0] = quantize({ ...NO_INPUT, moveY: 127 }); return all; });
    expect(w.bodies.y[0]).toBeGreaterThan(21); expect(w.bodies.y[0]).toBeLessThan(22);
    expect(w.bodies.wet[0]).toBe(0);
    put(w, 0, 40, 12);
    run(w, 1); expect(w.bodies.wet[0]).toBeGreaterThan(0);
    run(w, 90);
    expect(airAt(w, w.bodies.x[0], w.bodies.y[0])).toBeGreaterThan(0.2);
  });

  it('opens a lane where somebody points the arm in the square, and closes it when they leave', () => {
    const w = world(1, 'calm');
    put(w, 0, 14, 7.5);
    run(w, T(2), () => aims(w, 14, 40));
    expect(armNow(w, ARM.well).held).toBe(true);
    expect(airAt(w, 14, 32)).toBeGreaterThan(2);
    expect(dryNow(w, DRY.square).half).toBeCloseTo(LAKE.square.r * LAKE.well.keeps, 5);
    const was = armNow(w, ARM.well).a;
    run(w, 60, () => aims(w, 40, 6));
    expect(Math.abs(armNow(w, ARM.well).a - was)).toBeCloseTo(LAKE.turns.well, 3);
    put(w, 0, 14, 2);
    run(w, T(1.5));
    expect(airAt(w, 14, 32)).toBeLessThan(0);
    expect(dryNow(w, DRY.square).half).toBe(LAKE.square.r);
  });
});

describe('the Landlord', () => {
  it('tolls the bell, sends a wave over the square, and is bare in its lane', () => {
    const w = world();
    expect(until(w, (q) => q.events.some((e) => e.ev === EV.lakeBell))).toBe(true);
    const t = w.clock[0];
    expect(until(w, (q) => lord(q).does === LORD.wave)).toBe(true);
    expect((w.clock[0] - t) / 60).toBeCloseTo(LANDLORD.bell + LANDLORD.wave.piles, 1);
    const hp = w.bodies.hp[0], { body } = lord(w);
    let hit = false;
    for (let k = 0; k < T(LANDLORD.lane.open); k++) { step(w, idle()); hit ||= w.bodies.hp[0] < hp; }
    expect(hit).toBe(true);
    expect(airAt(w, w.bodies.x[body], w.bodies.y[body])).toBeGreaterThan(0);
  });

  it('has no wave behind a wall somebody raised, as far as the wall goes', () => {
    const w = world();
    until(w, (q) => !!waveNow(q));
    const { x, y, ux, uy } = waveNow(w)!, wl = w.walls, [px, py] = [x + ux * 9, y + uy * 9];
    expect(waveNow(w)!.parts).toBe((1 << LANDLORD.wave.parts) - 1);
    // a wall across the middle of its way, and a wizard behind it
    wl.type[0] = WALL.rock; wl.owner[0] = 0; wl.hp[0] = wl.maxHp[0] = 400; wl.x1[0] = px - uy * 1.6; wl.y1[0] = py + ux * 1.6; wl.x2[0] = px + uy * 1.6; wl.y2[0] = py - ux * 1.6;
    const hp = w.bodies.hp[0];
    let parts = 31;
    for (let k = 0; k < T(2.4); k++) { put(w, 0, px + ux * 1.5, py + uy * 1.5); step(w, idle()); parts = waveNow(w)?.parts || parts; }
    expect(w.bodies.hp[0]).toBe(hp);
    expect(parts & 4).toBe(0); expect(parts & 1).toBe(1);
    expect(wl.hp[0]).toBeLessThan(400);
  });

  it('is laid bare by the arm, and wades off faster than it turns', () => {
    const w = world();
    until(w, (q) => lord(q).does === LORD.wades);
    put(w, 0, 14, 7.5);
    const at = (q: World): PlayerInput[] => { const { body } = lord(q); put(q, 0, 14, 7.5); return aims(q, q.bodies.x[body], q.bodies.y[body]); };
    expect(until(w, (q) => lord(q).does === LORD.caught, 20, at)).toBe(true);
    expect(until(w, (q) => airAt(q, q.bodies.x[lord(q).body], q.bodies.y[lord(q).body]) < 0, 8, at)).toBe(true);
  });

  it('goes through all three rounds, a third of his health in each', () => {
    const w = world(2);
    const seen: number[] = [];
    const wound = (q: World): void => { const { body, does } = lord(q); if (does !== LORD.comes && does !== LORD.grips && does !== LORD.quiet) q.bodies.hp[body] = 1; };
    until(w, (q) => lord(q).does === LORD.wades); wound(w);
    expect(until(w, (q) => lord(q).round === 1)).toBe(true);
    expect(lord(w).share).toBeCloseTo(2 / 3); seen.push(lord(w).round);
    for (let s = 0; s < 2; s++) expect(airAt(w, w.bodies.x[s], w.bodies.y[s])).toBeGreaterThan(0);
    expect(airAt(w, 14, 6)).toBeLessThan(0);
    expect(until(w, (q) => lord(q).does === LORD.winded)).toBe(true);
    const { body } = lord(w);
    expect(airAt(w, w.bodies.x[body], w.bodies.y[body])).toBeGreaterThan(0);
    wound(w);
    expect(until(w, (q) => lord(q).round === 2)).toBe(true);
    run(w, T(1)); expect(airAt(w, 14, 6)).toBeGreaterThan(10);
    expect(until(w, (q) => lord(q).does === LORD.waits)).toBe(true);
    // the arm on the ground has him, and he comes
    const at = (q: World): PlayerInput[] => { put(q, 0, 14, 7.5); return aims(q, q.bodies.x[body], q.bodies.y[body]); };
    expect(until(w, (q) => lord(q).does === LORD.spent, 20, at)).toBe(true);
    wound(w); run(w, 2);
    expect(lord(w).does).toBe(LORD.beaten);
  });

  it('starts the round over with everybody down, and his wounds stay', () => {
    const w = world(1, 'church');
    until(w, (q) => lord(q).does === LORD.winded);
    w.bodies.hp[lord(w).body] -= w.bodies.maxHp[lord(w).body] * 0.1;
    run(w, 1);
    const share = lord(w).share;
    for (let k = 0; k < T(40) && lord(w).does !== LORD.quiet; k++) { w.bodies.hp[0] = Math.min(w.bodies.hp[0], 0); step(w, idle()); }
    expect(lord(w).round).toBe(1); expect(lord(w).share).toBeCloseTo(share, 5);
  });

  it('goes on the same from a snapshot', () => {
    const w = world(2);
    run(w, T(12));
    const s = snapshot(w); run(w, T(8)); const h = hashWorld(w);
    restore(w, s); run(w, T(8));
    expect(hashWorld(w)).toBe(h);
    let foes = 0;
    for (let i = MAX_SEATS; i < MAX_BODIES; i++) if (w.bodies.kind[i] === KIND.enemy && alive(w, i) && w.bodies.arch[i] !== ARCH.landlord) foes++;
    expect(foes).toBeGreaterThan(0);
  });
});
