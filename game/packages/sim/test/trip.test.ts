/** The trip through generated land (trip.ts): its stops wait until you come, the shadow town's lamps and shades, and whether test wizards can walk it to the end. */
import { describe, expect, it } from 'vitest';
import { ARCH, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, TRIP, hashWorld, markerOf, restore, snapshot, step, stopPhase, townLamp, tripMoves, tripSpots, TRIP_CREWS, type World } from '../src';
import { spawnEnemy } from '../src/spawn';
import { joinSeat } from '../src/world';
import { wayTo } from '../src/nav';
import { at, foes, room } from './trip-walk';

const still = (w: World, ticks: number): void => { for (let t = 0; t < ticks; t++) step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); };
const put = (w: World, [x, y]: readonly [number, number]): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = x + s; w.bodies.y[s] = y; } };

describe('the trip', () => {
  it('has every marker its stops name', () => {
    const w = room();
    for (const s of STOPS) for (const id of [s.at, `before-${s.id}`, ...s.who.map((p) => p[0]), ...s.more.map((p) => p[0])]) expect(markerOf(w.def, id), id).toBeTruthy();
  });

  // (a house that the scene script stood on the road, or a lamp it shut in, can't be seen in its own numbers)
  it('can be walked from end to end, and every lamp and everybody walked up to', () => {
    const w = room(1, 'town'), b = w.bodies;
    /** Follows the way from one marker to another in half-u steps: how far from it that ends. */
    const reach = (from: string, to: string): number => {
      const [gx, gy] = at(w, to);
      [b.x[0], b.y[0]] = at(w, from);
      for (let n = 0; n < 900; n++) {
        const [tx, ty] = wayTo(w, 0, gx, gy), dx = tx - b.x[0], dy = ty - b.y[0], d = Math.hypot(dx, dy);
        if (d < 0.05) break;
        const k = Math.min(1, 0.5 / d);
        b.x[0] += dx * k; b.y[0] += dy * k;
      }
      return Math.hypot(b.x[0] - gx, b.y[0] - gy);
    };
    let ways = 0;
    while (markerOf(w.def, `way-${ways}`)) ways++;
    const legs = Array.from({ length: ways - 1 }, (_, n) => [`way-${n}`, `way-${n + 1}`]);
    legs.push([`way-${ways - 1}`, 'village'], ...STOPS.flatMap((s) => s.who.map((p) => [`before-${s.id}`, p[0]])));
    for (const [from, name] of [['town', 'lamp'], ['town', 'folk'], ['town', 'shade'], ['village', 'villager']]) for (let n = 0; markerOf(w.def, `${name}-${n}`); n++) legs.push([from, `${name}-${n}`]);
    for (const [from, to] of legs) expect(reach(from, to), `${from} to ${to}`).toBeLessThan(1);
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
    expect(foes(w, ARCH.shade).length).toBe(TRIP.town.most + TRIP.town.round * (5 - TRIP.town.lit));
    for (const i of foes(w, ARCH.shade)) expect(Math.hypot(w.bodies.x[i] - l.x, w.bodies.y[i] - l.y)).toBeGreaterThan(TRIP.town.light - 1);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
    const burn = (secs: number): void => { for (let t = 0; t < secs * 60; t++) { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.lamp) w.bodies.burn[i] = 1; still(w, 1); } };
    burn(TRIP.town.catches / 2);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight); // (one touch isn't enough)
    burn(TRIP.town.catches);
    expect(foes(w).length).toBe(0);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.won);
  });

  it('a stop can be passed by or laid again before the party gets there', () => {
    const w = room(1, 'ambush');
    put(w, at(w, 'way-0')); expect(tripMoves.skip(w, 'ambush')).toBe(true); put(w, at(w, 'trap')); still(w, 30);
    expect(foes(w).length).toBe(0);
    expect(tripMoves.reset(w, 'ambush')).toBe(false); // (not under their eyes)
    put(w, at(w, 'way-0')); expect(tripMoves.reset(w, 'ambush')).toBe(true);
    put(w, at(w, 'trap')); still(w, 2);
    expect(foes(w).length).toBe(6);
  });

  it('a stop ahead can be made bigger or smaller, and never one in sight, in a fight or beaten', () => {
    const count = (id: string, by: number): number => {
      const w = room(1, 'camp');
      put(w, at(w, 'way-0')); expect(tripMoves.scale(w, id, by)).toBe(true);
      const m = at(w, STOPS.find((s) => s.id === id)!.at);
      put(w, [m[0] + 60, m[1]]); w.bodies.hp[0] = 1e6; still(w, 1);
      return foes(w).filter((i) => w.bodies.arch[i] !== ARCH.lamp).length;
    };
    for (const id of STOPS.map((s) => s.id)) {
      const n = [-2, 0, 3].map((by) => count(id, by));
      expect(n[0], id).toBeGreaterThan(1); expect(n[0], id).toBeLessThan(n[1]); expect(n[2], id).toBeGreaterThan(n[1]);
    }
    const w = room(1, 'camp');
    put(w, [at(w, 'fire')[0] + 20, at(w, 'fire')[1]]); still(w, 1);
    expect(tripMoves.scale(w, 'camp', 1)).toBe(false);
    expect(tripMoves.scale(w, 'nowhere', 1)).toBe(false);
  });

  it('a crew can be added at every free spot ahead, reached on foot, beaten and rolled back', () => {
    const w = room(1, 'camp');
    put(w, at(w, 'way-0')); still(w, 1);
    const spots = tripSpots(w);
    expect(spots.length).toBeGreaterThan(5);
    expect(tripMoves.add(w, 0, 0)).toBe(false);
    expect(tripMoves.add(w, TRIP_CREWS.length, spots[0].id)).toBe(false);
    for (const p of spots) TRIP_CREWS.forEach((c, crew) => {
      const v = room(1, 'camp');
      put(v, at(v, 'way-0')); still(v, 1);
      expect(tripMoves.add(v, crew, p.id)).toBe(true);
      expect(tripMoves.add(v, crew, p.id)).toBe(false);
      put(v, [p.x + 30, p.y]); step(v, Array.from({ length: MAX_SEATS }, () => NO_INPUT));
      const own = foes(v).filter((i) => v.trip!.stop[i] > STOPS.length);
      expect(own.length, `${c.id} at ${p.id}`).toBe(c.who.length);
      // everybody stands on ground that joins the road
      for (const i of own) {
        const [x, y] = [v.bodies.x[i], v.bodies.y[i]];
        [v.bodies.x[0], v.bodies.y[0]] = [p.x, p.y];
        for (let n = 0; n < 20 && Math.hypot(v.bodies.x[0] - x, v.bodies.y[0] - y) > 0.3; n++) { const [a, b] = wayTo(v, 0, x, y), d = Math.hypot(a - v.bodies.x[0], b - v.bodies.y[0]) || 1, k = Math.min(1, 0.5 / d); v.bodies.x[0] += (a - v.bodies.x[0]) * k; v.bodies.y[0] += (b - v.bodies.y[0]) * k; }
        expect(Math.hypot(v.bodies.x[0] - x, v.bodies.y[0] - y), `${c.id} at ${p.id}`).toBeLessThan(0.7);
      }
    });
    const back = snapshot(w), p = spots[2];
    tripMoves.add(w, 3, p.id); put(w, [p.x + 5, p.y]); still(w, 60);
    expect(w.trip!.stops[STOPS.length * 4]).toBe(STOP_PHASE.fight);
    for (const i of foes(w)) w.bodies.hp[i] = 0;
    still(w, 5);
    expect(w.trip!.stops[STOPS.length * 4]).toBe(STOP_PHASE.won);
    restore(w, back);
    expect(tripSpots(w)).toEqual(spots);
  });

  /** Everybody falls at once; steps until they are up. */
  const wipe = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) w.bodies.hp[s] = -200; still(w, 60 * (TRIP.again + 1)); };

  it('gets the party up before the fight they fell in, and on quiet road where they lie', () => {
    const w = room(2, 'village');
    // (they ran past the town: it is still on)
    expect(tripMoves.reset(w, 'town')).toBe(true); put(w, at(w, 'town')); still(w, 10);
    expect(stopPhase(w, 'town')).toBe(STOP_PHASE.fight);
    put(w, at(w, 'raid-3')); still(w, 60);
    expect(stopPhase(w, 'village')).toBe(STOP_PHASE.fight);
    wipe(w);
    expect(Math.abs(w.bodies.x[0] - at(w, 'before-village')[0])).toBeLessThan(3);
    const q = room(1, 'camp');
    put(q, at(q, 'way-0')); expect(tripMoves.skip(q, 'camp')).toBe(true); put(q, at(q, 'way-2')); still(q, 5); wipe(q);
    expect(q.bodies.downed[0]).toBe(0);
    expect(Math.hypot(q.bodies.x[0] - at(q, 'way-2')[0], q.bodies.y[0] - at(q, 'way-2')[1])).toBeLessThan(3);
    expect(stopPhase(q, 'camp')).toBe(STOP_PHASE.won);
  });

  it('brings a late friend in beside the others', () => {
    const w = room(1, 'town'); still(w, 5);
    joinSeat(w, 1); still(w, 2);
    expect(Math.abs(w.bodies.x[1] - w.bodies.x[0])).toBeLessThan(3);
  });

  it('shades go round a lamp\'s light to somebody behind it', () => {
    const w = room(1, 'town'), l = townLamp(w, 0)!;
    put(w, [l.x, l.y + TRIP.town.light + 2]); still(w, 1);
    const i = spawnEnemy(w, ARCH.shade, l.x + 1, l.y - TRIP.town.light - 2);
    let near = Infinity;
    for (let t = 0; t < 60 * 8; t++) { still(w, 1); w.bodies.hp[0] = w.bodies.maxHp[0]; near = Math.min(near, Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])); }
    expect(near).toBeLessThan(1.6);
  });

  it('plays on the same from a snapshot, as a rollback needs', () => {
    const w = room(2, 'town'); put(w, at(w, 'town')); still(w, 300);
    const snap = snapshot(w); still(w, 200);
    const h = hashWorld(w); restore(w, snap); still(w, 200);
    expect(hashWorld(w)).toBe(h);
  });
});
