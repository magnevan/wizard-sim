/** The trip through generated land (trip.ts): its stops wait until you come, the shadow town's lamps and shades, and whether test wizards can walk it to the end. */
import { describe, expect, it } from 'vitest';
import { ARCH, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, TRIP, hashWorld, markerOf, restore, snapshot, step, stopPhase, townLamp, tripMoves, type World } from '../src';
import { at, foes, room } from './trip-walk';

const still = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };
const put = (w: World, [x, y]: readonly [number, number]): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } };

describe('the trip', () => {
  it('has every marker its stops name', () => {
    const w = room();
    for (const s of STOPS) for (const id of [s.at, `before-${s.id}`, ...s.who.map((p) => p[0]), ...s.more.map((p) => p[0])]) expect(markerOf(w.def, id), id).toBeTruthy();
  });

  it('lays a stop only as somebody comes, and they keep busy until they notice', () => {
    const w = room();
    still(w, 10);
    expect(foes(w).length).toBe(0);
    put(w, at(w, 'before-camp')); still(w, 60 * 5);
    expect(stopPhase(w, 'camp')).toBe(STOP_PHASE.laid);
    expect(foes(w).length).toBe(14);
    put(w, [at(w, 'cut-0')[0] + 4, at(w, 'cut-0')[1]]); still(w, 2);
    expect(stopPhase(w, 'camp')).toBe(STOP_PHASE.fight);
  });

  it('shades keep out of a lit lamp\'s light, and are gone once Fire has lit them all', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!;
    put(w, [l.x + 1.5, l.y]); still(w, 60 * 14);
    expect(foes(w, ARCH.shade).length).toBe(TRIP.town.most);
    for (const i of foes(w, ARCH.shade)) expect(Math.hypot(w.bodies.x[i] - l.x, w.bodies.y[i] - l.y)).toBeGreaterThan(TRIP.town.light - 1);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.lamp) w.bodies.burn[i] = 1;
    still(w, 3);
    expect(foes(w).length).toBe(0);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.won);
  });

  it('a stop can be passed by or laid again before the party gets there', () => {
    const w = room(1, 'ambush');
    tripMoves.skip(w, 'ambush'); put(w, at(w, 'trap')); still(w, 30);
    expect(foes(w).length).toBe(0);
    tripMoves.reset(w, 'ambush'); still(w, 2);
    expect(foes(w).length).toBe(6);
  });

  it('plays on the same from a snapshot, as a rollback needs', () => {
    const w = room(2, 'town'); put(w, at(w, 'town')); still(w, 300);
    const snap = snapshot(w); still(w, 200);
    const h = hashWorld(w); restore(w, snap); still(w, 200);
    expect(hashWorld(w)).toBe(h);
  });
});
