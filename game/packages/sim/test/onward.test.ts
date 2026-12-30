/** The way on (onward.ts): out of one generated land and into the next, with what the party has. */
import { describe, expect, it } from 'vitest';
import { ARCH, KIND, MAX_SEATS, N_EL, NO_INPUT, ONWARD, createWorld, onwardCarry, onwardDark, onwardSays, onwardSeats, packHas, packTake, setTired, step, tiredness, type World } from '../src/index';
import { spawnEnemy } from '../src/spawn';
import { room } from './trip-walk';

const OUT = { x: 0, y: 0 };
const land = (seats: number): World => {
  const w = room(seats, undefined, 3, 'trip'), marks = w.def.markers as { id: string; x: number; y: number }[];
  [OUT.x, OUT.y] = [w.bodies.x[0], w.bodies.y[0]];
  if (!marks.some((m) => m.id === 'onward-0')) marks.push({ id: 'onward-0', ...OUT });
  return w;
};
const still = (w: World, secs: number): void => { for (let t = 0; t < secs * 60; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };

describe('the way on', () => {
  it('waits for everybody, and for no enemy to be near', () => {
    const w = land(2);
    w.bodies.x[1] = OUT.x + ONWARD.reach + 6; still(w, 6);
    expect([onwardSays(w), w.mode.leaveTo!(w)]).toEqual(['friend', undefined]);
    w.bodies.x[1] = OUT.x + 1;
    const foe = spawnEnemy(w, ARCH.swarmer, OUT.x + 20, OUT.y, 0);
    expect(onwardSays(w)).toBe('foe');
    w.bodies.kind[foe] = KIND.none; still(w, 1);
    expect([onwardSays(w), onwardDark(w) > 0, w.mode.leaveTo!(w)]).toEqual(['going', true, undefined]);
    still(w, 3.2);
    expect(w.mode.leaveTo!(w)).toEqual({ room: 'wide' });
  });

  it('goes on for whoever walks past it, and not for somebody in the meadow behind the trees', () => {
    const w = land(2), marks = w.def.markers as { id: string; x: number; y: number }[], b = w.bodies;
    // (a way out of its own, so that the room the other tests share keeps its one)
    const def = { ...w.def, markers: [...marks.filter((m) => !m.id.includes('onward')), { id: 'before-onward-0', x: OUT.x - 18, y: OUT.y }, { id: 'onward-0', ...OUT }, { id: 'past-onward-0', x: OUT.x + 30, y: OUT.y }] };
    (w as { def: typeof def }).def = def;
    const stand = (x: number, y: number): string | undefined => { b.x[0] = OUT.x + x; b.y[0] = OUT.y + y; b.x[1] = OUT.x + 34; b.y[1] = OUT.y - 3; return onwardSays(w); };
    expect([stand(28, 2), stand(0, 0), stand(-20, 0), stand(28, 30)]).toEqual(['going', 'going', 'friend', 'friend']);
    // a land from before its trees closed in: all of the meadow out there
    def.markers.pop(); (w as { def: typeof def }).def = { ...def };
    expect([stand(28, 30), stand(-20, 30), stand(28, 60)]).toEqual(['going', 'friend', 'friend']);
  });

  it('takes health, runes, the pack and the hour along, and gives nobody more than they can have', () => {
    const w = land(2);
    w.bodies.hp[0] = w.bodies.maxHp[0] / 4; w.seats.runes[0] = 0.5; w.seats.runes[N_EL] = 0; packTake(w, 'provisions'); w.day!.pos[0] += 0.4; setTired(w, 0.5, 1);
    const road = onwardCarry(w), at = (): World => createWorld(9, 2, { room: 'trip', party: { v: 1, pools: {}, road } }), n = at();
    expect(n.bodies.hp[0] / n.bodies.maxHp[0]).toBeCloseTo(0.25, 2);
    expect(n.bodies.hp[1]).toBe(n.bodies.maxHp[1]);
    expect([n.seats.runes[0], n.seats.runes[N_EL], n.seats.runes[1]]).toEqual([0.5, 0, w.seats.runes[1]]);
    expect([packHas(n, 'provisions'), packHas(n, 'coin')]).toEqual([packHas(w, 'provisions'), packHas(w, 'coin')]);
    expect([tiredness(n, 0), tiredness(n, 1)].map((v) => Math.round(v * 100))).toEqual([0, 50]);
    expect(n.day!.pos[0]).toBeCloseTo(w.day!.pos[0], 2);
    expect(onwardDark(n)).toBeGreaterThan(0.9); for (const i of [0, 1]) n.bodies.x[i] += 30; still(n, 2); expect(onwardDark(n)).toBe(0);
    const greedy = createWorld(9, 1, { room: 'trip', party: { v: 1, pools: {}, road: [road[0].map(() => 65535), [65535, 65535, 65535, 65535], [1, 2]] } }), fresh = land(1);
    expect([...greedy.seats.runes]).toEqual([...fresh.seats.runes]); expect(greedy.bodies.hp[0]).toBe(fresh.bodies.maxHp[0]);
  });

  it('each player keeps their own where seats close up, and somebody new comes whole', () => {
    const w = land(3);
    w.bodies.hp[2] = w.bodies.maxHp[2] / 2; w.bodies.hp[1] = 1; w.seats.runes[2 * N_EL] = 0; setTired(w, 0.6, 1); setTired(w, 0.3, 2);
    const n = createWorld(9, 3, { room: 'trip', party: { v: 1, pools: {}, road: onwardSeats(onwardCarry(w), [0, 2, -1, -1]) } }), share = (i: number): number => Math.round((n.bodies.hp[i] / n.bodies.maxHp[i]) * 100);
    expect([0, 1, 2].map((i) => Math.round(tiredness(n, i) * 100))).toEqual([0, 30, 0]);
    expect([share(0), share(1), share(2), n.seats.runes[N_EL], n.seats.runes[2 * N_EL]]).toEqual([100, 50, 100, 0, 1]);
  });
});
