/** Who comes into a fight on the trip: from out of every player's sight, round what is in the way, and again after a lost try; and how the stops ahead answer the way it was won (trip.ts). */
import { describe, expect, it } from 'vitest';
import { AI, ARCH, GM_ARG, KIND, MAX_SEATS, NO_INPUT, SCREEN, STOPS, STOP_PHASE, TRIP, cheatInput, createWorld, lurks, markerOf, placeAt, step, stopPhase, stopsNow, tripMoves, tripSpots, type Room, type World } from '../src';
import { PARTY } from '../src/config';
import { clearWay, onFoot } from '../src/nav';
import { onScreen, wayIn } from '../src/jobs';
import { spawnEnemy } from '../src/spawn';
import { registerRoom } from '../src/world';
import { at, foes, room as roomOf } from './trip-walk';

const room = (seats = 1, road: Room = 'trip'): World => roomOf(seats, undefined, 3, road);
const awake = { ...NO_INPUT, aimX: 32 };
const go = (w: World, ticks: number, each?: () => void): void => { for (let t = 0; t < ticks; t++) { step(w, Array.from({ length: MAX_SEATS }, () => awake)); each?.(); } };
const put = (w: World, [x, y]: readonly [number, number], seat = 0): void => { w.bodies.x[seat] = x; w.bodies.y[seat] = y; };
const stopOf = (id: string): number => STOPS.findIndex((s) => s.id === id);
const of = (w: World, id: string): number[] => foes(w).filter((i) => w.trip!.stop[i] === stopOf(id) + 1);
/** Steps with everybody held where they are, and whole. */
const hold = (w: World, secs: number, each?: () => void): void => {
  const b = w.bodies, was = [0, 1, 2, 3].map((s) => [b.x[s], b.y[s]] as const);
  go(w, secs * 60, () => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { b.hp[s] = b.maxHp[s]; put(w, was[s], s); } each?.(); });
};
const CUTTERS = STOPS[stopOf('cutters')], RUNNER = CUTTERS.runner!;
const byCutters = (w: World): [number, number] => { const [x, y] = at(w, CUTTERS.who[RUNNER.n][0]); return [x + 5, y + 4]; };
const fetched = (w: World): number[] => of(w, 'cutters').filter((i) => CUTTERS.who[w.trip!.place[i]]?.[2] === RUNNER.wakes);

describe('who comes into a fight on the trip', () => {
  it('nobody appears on the screen of anybody playing, wherever in the fight each of them stands', () => {
    const seen: string[] = [];
    let came = 0;
    for (const id of ['cutters', 'ambush']) for (const [dx, dy] of [[0, 0], [30, 0], [-30, 0], [0, 18], [0, -18]]) {
      const w = room(2), b = w.bodies, [x, y] = id === 'cutters' ? byCutters(w) : at(w, 'trap');
      put(w, [x, y]); put(w, [x + dx, y + dy], 1); go(w, 3);
      let had = new Set(of(w, id));
      hold(w, 14, () => {
        const now = of(w, id);
        for (const i of now) if (!had.has(i)) { came++; if (onScreen(w, b.x[i], b.y[i])) seen.push(`${id}, friend at ${dx}, ${dy}: ${Math.round(b.x[i] - b.x[0])}, ${Math.round(b.y[i] - b.y[0])}`); }
        had = new Set(now);
      });
    }
    expect(seen).toEqual([]); expect(came).toBeGreaterThan(20);
  });

  it('a runner whose place a land has far away still brings his friends', () => {
    const def = room().def, far = RUNNER.to;
    registerRoom('trip-far' as Room, { ...def, id: 'trip-far' as Room, markers: [...def.markers.map((m) => (m.id === far ? { ...m, x: m.x + 700 } : m)), { ...def.markers[0], id: 'road-0-0' }] }); // (that marker makes it a wide land)
    const w = room(1, 'trip-far' as Room);
    put(w, byCutters(w)); go(w, 3); expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight);
    let near = Infinity;
    hold(w, 30, () => { for (const i of fetched(w)) if (!lurks(w, i)) near = Math.min(near, Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])); });
    expect(near).toBeLessThan(14);
  });

  it('those who were fetched wait at the stop after a lost try, and fight in the next', () => {
    const w = room(), b = w.bodies;
    put(w, byCutters(w)); go(w, 3); hold(w, 20);
    expect(fetched(w).filter((i) => !lurks(w, i)).length).toBeGreaterThan(0);
    for (let n = 0; n < 2; n++) { b.hp[0] = -200; go(w, 60 * (TRIP.again + 1)); }
    const [x, y] = at(w, CUTTERS.who[RUNNER.n][0]), wait = fetched(w);
    expect(wait.length).toBeGreaterThan(0);
    hold(w, 20);
    for (const i of wait) { expect(lurks(w, i)).toBe(true); expect(Math.hypot(b.x[i] - x, b.y[i] - y)).toBeLessThan(TRIP.strays); }
    put(w, byCutters(w)); go(w, 3);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight);
    for (const i of fetched(w)) expect(lurks(w, i)).toBe(false);
  });

  it('a crew the runner only wakes stays where it lives after a lost try', () => {
    const w = room(), b = w.bodies, k = stopOf('village'), r = STOPS[k].runner!, [x, y] = at(w, STOPS[k].who[r.n][0]);
    put(w, [x + 4, y + 3]); go(w, 3); expect(stopPhase(w, 'village')).toBe(STOP_PHASE.fight);
    const crew = (): number[] => of(w, 'village').filter((i) => STOPS[k].who[w.trip!.place[i]]?.[2] === r.wakes), where = (): string[] => crew().map((i) => `${w.trip!.place[i]}: ${Math.round(b.x[i])}, ${Math.round(b.y[i])}`).sort();
    const drum = (): number[] => crew().filter((i) => b.arch[i] === ARCH.wardrum).flatMap((i) => [b.x[i], b.y[i]]), had = drum();
    expect(had).toHaveLength(2);
    hold(w, 15); expect(stopsNow(w).find((s) => s.id === 'village')!.runner).toBe('there');
    for (let n = 0; n < 2; n++) { b.hp[0] = -200; go(w, 60 * (TRIP.again + 1)); }
    expect(drum()).toEqual(had);
    for (const i of crew()) { const [px, py] = at(w, STOPS[k].who[w.trip!.place[i]][0]); expect(Math.hypot(b.x[i] - px, b.y[i] - py), where().join('; ')).toBeLessThan(TRIP.strays); }
  });

  it('nobody comes in round a friend who is far away', () => {
    const w = room(2), b = w.bodies, [x, y] = byCutters(w);
    put(w, [x, y]); put(w, at(w, 'way-0'), 1); go(w, 2);
    expect(Math.hypot(b.x[1] - x, b.y[1] - y)).toBeGreaterThan(80);
    for (let a = 0; a < 16; a++) { const m = wayIn(w, x + Math.cos(a * 0.39) * 6, y + Math.sin(a * 0.39) * 6, 0); if (m) expect(Math.hypot(m[0] - x, m[1] - y)).toBeLessThan(50); }
  });

  it('whoever has rock between them and a wizard far off goes round it', () => {
    const w = room(), b = w.bodies, [x, y] = byCutters(w), k = stopOf('cutters');
    put(w, [x, y]); go(w, 3); hold(w, 10);
    const from: [number, number][] = [];
    for (let a = 0; a < 48 && from.length < 5; a++) for (const r of [38, 46]) {
      const px = x + Math.cos((a * Math.PI) / 24) * r, py = y + Math.sin((a * Math.PI) / 24) * r;
      if (px < 2 || py < 2 || px > w.dims.gw * 0.5 || py > w.dims.gh * 0.5) continue;
      if (Math.abs(py - y) > 25 && !clearWay(w, px, py, x, y) && onFoot(w, px, py, x, y)) { from.push([px, py]); break; }
    }
    expect(from.length).toBeGreaterThan(2);
    const stuck: string[] = [];
    for (const p of from) {
      const i = spawnEnemy(w, ARCH.swarmer, ...p); w.trip!.stop[i] = k + 1; w.trip!.place[i] = 0;
      let near = Infinity;
      hold(w, 25, () => { near = Math.min(near, Math.hypot(b.x[i] - x, b.y[i] - y)); });
      if (near > 5) stuck.push(`${Math.round(p[0] - x)}, ${Math.round(p[1] - y)}: no nearer than ${Math.round(near)}`);
      b.kind[i] = KIND.none;
    }
    expect(stuck).toEqual([]);
  });

  it('an archer doesn\'t leave a fight for the shelter of a brute far away', () => {
    const w = createWorld(3, 1, { room: 'yard', dummies: false }), b = w.bodies, x = b.x[0], y = b.y[0];
    const i = spawnEnemy(w, ARCH.caster, x + 9, y), j = spawnEnemy(w, ARCH.brute, x + 40, y);
    let most = 0;
    hold(w, 6, () => { b.x[j] = x + 40; b.y[j] = y; b.ai[j] = AI.approach; most = Math.max(most, Math.hypot(b.x[i] - x, b.y[i] - y)); });
    expect(most).toBeLessThan(16);
  });
});

describe('the stops ahead', () => {
  const size = (w: World, id: string): number => stopsNow(w).find((s) => s.id === id)!.size;
  const fight = (each: (w: World) => void): World => {
    const w = room(2);
    put(w, byCutters(w)); put(w, byCutters(w), 1); go(w, 30);
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.fight);
    each(w);
    for (let n = 0; n < 4 && stopPhase(w, 'cutters') === STOP_PHASE.fight; n++) { for (const i of foes(w)) w.bodies.hp[i] = 0; go(w, 10); }
    expect(stopPhase(w, 'cutters')).toBe(STOP_PHASE.won);
    return w;
  };
  const whole = (w: World): void => { for (const s of [0, 1]) { w.bodies.hp[s] = w.bodies.maxHp[s]; w.bodies.downed[s] = 0; } };

  it('grow after an easy fight only: not once somebody fell or was nearly down in it, healed or not', () => {
    expect(size(fight(whole), 'camp')).toBe(1);
    expect(size(fight((w) => { w.bodies.hp[1] = w.bodies.maxHp[1] * (TRIP.easy - 0.05); go(w, 1); whole(w); }), 'camp')).toBe(0);
    expect(size(fight((w) => { w.bodies.hp[1] = -5; go(w, 3); whole(w); }), 'camp')).toBe(0);
    expect(size(fight((w) => { w.bodies.hp[1] = w.bodies.maxHp[1] * (TRIP.easy + 0.1); go(w, 1); whole(w); }), 'camp')).toBe(1);
  });

  it('don\'t grow after a fight they were nearly down in, walked away from and came back to whole', () => {
    const w = fight((v) => {
      v.bodies.hp[1] = v.bodies.maxHp[1] * 0.1; go(v, 1);
      hold(v, 0); for (const s of [0, 1]) put(v, at(v, 'way-0'), s);
      for (let n = 0; n < 10 && stopPhase(v, 'cutters') === STOP_PHASE.fight; n++) { whole(v); go(v, 60); }
      expect(stopPhase(v, 'cutters')).not.toBe(STOP_PHASE.fight);
      whole(v); put(v, byCutters(v)); put(v, byCutters(v), 1); go(v, 30);
      expect(stopPhase(v, 'cutters')).toBe(STOP_PHASE.fight);
    });
    expect(size(w, 'camp')).toBe(0);
  });

  it('don\'t grow after a fight that was lost before it was won', () => {
    const w = fight((v) => {
      for (let n = 0; n < 2; n++) { v.bodies.hp[0] = v.bodies.hp[1] = -200; go(v, 60 * (TRIP.again + 1)); }
      put(v, byCutters(v)); put(v, byCutters(v), 1); whole(v); go(v, 30);
      expect(stopPhase(v, 'cutters')).toBe(STOP_PHASE.fight);
    });
    expect(size(w, 'camp')).toBeLessThan(1);
  });

  it('take the crews somebody added along, and a new one starts as big as they have grown', () => {
    const w = room(2);
    go(w, 1);
    const [a, b] = tripSpots(w).slice(-2).map((p) => p.id), spot = (id: number) => stopsNow(w).find((s) => s.spot === id)!;
    expect(tripMoves.add(w, 2, a)).toBe(true); expect(spot(a).size).toBe(0);
    put(w, byCutters(w)); put(w, byCutters(w), 1); go(w, 30);
    for (let n = 0; n < 4; n++) { whole(w); for (const i of foes(w)) w.bodies.hp[i] = 0; go(w, 10); }
    expect(spot(a).size).toBe(1);
    expect(tripMoves.add(w, 2, b)).toBe(true); expect(spot(b).size).toBe(1);
  });
});

describe('a game master\'s moves', () => {
  it('reset and skip take a crew that somebody added, by its spot, through a player\'s input', () => {
    const w = room(); go(w, 1);
    const id = tripSpots(w).at(-1)!.id, now = () => stopsNow(w).find((s) => s.spot === id)!;
    const sent = (what: 'gmReset' | 'gmSkip'): void => step(w, [cheatInput(w, 0, NO_INPUT, { do: what, arg: GM_ARG.spot(id) })]);
    expect(placeAt(w, id)).toBe(-1);
    tripMoves.add(w, 2, id);
    sent('gmSkip'); expect(now().phase).toBe(STOP_PHASE.won);
    sent('gmReset'); expect(now().phase).toBe(STOP_PHASE.ahead);
    expect(placeAt(w, id)).toBe(now().k);
  });

  it('reach every stop there is, also those past the thirty-second', () => {
    const def = room().def, [x, y] = at(room(), 'way-9'), all = STOPS.flatMap((s, k) => (k >= 32 && !markerOf(def, s.at) && s.who.length ? [{ s, k }] : []));
    expect(all.length).toBeGreaterThan(1);
    for (const { s, k } of all) {
      const ids = new Set([s.at, `before-${s.id}`, `behind-${s.id}`, ...s.who.map((p) => p[0]), ...s.more.map((p) => p[0])]);
      const id = `trip-late-${k}` as Room;
      registerRoom(id, { ...def, id, markers: [...def.markers, ...[...ids].filter((m) => !markerOf(def, m)).map((m) => ({ ...def.markers[0], id: m, x, y }))] });
      const w = room(1, id); go(w, 1);
      for (const by of [2, -1]) {
        step(w, [cheatInput(w, 0, NO_INPUT, { do: 'gmScale', arg: GM_ARG.stop(k, by) })]);
        expect(stopsNow(w).find((q) => q.k === k)?.size, s.id).toBe(by);
      }
      expect(stopsNow(w).filter((q) => q.size).map((q) => q.id)).toEqual([s.id]);
    }
  });

  it('a friend brings a round of a stop\'s own list, or the share of it that the crowd knob asks for, and nobody who is alone meets more', () => {
    const size = (seats: number, crowd: number): number[] => { PARTY.crowd = crowd; const w = room(seats); return stopsNow(w).map((s) => s.foes + s.later); };
    const was = PARTY.crowd;
    try {
      const one = size(1, 0), two = size(2, 0), more = size(2, 0.75), ids = stopsNow(room()).map((s) => s.id);
      expect(size(1, 0.75)).toEqual(one); expect(size(2, 0.1)).toEqual(two);
      const k = ids.indexOf('camp'), s = STOPS[stopOf('camp')], solo = s.who.length + s.more.length;
      expect(one[k]).toBe(solo); expect(more[k] - one[k]).toBe(Math.round(0.75 * solo));
      expect(more.filter((n, i) => ids[i] !== 'town' && n <= two[i])).toEqual([]);
      const four = size(4, 0), many = size(4, 2); // (JOINING.most in trip.ts)
      expect(many.filter((n, i) => n > Math.max(one[i] + 30, four[i]))).toEqual([]);
    } finally { PARTY.crowd = was; }
  });

  it('a friend brings the big ones more health when the knob says so, and the small ones none', () => {
    const most = (seats: number, health: number, arch: number): number => { PARTY.health = health; const w = room(seats); put(w, at(w, 'fire')); go(w, 2); return Math.max(0, ...foes(w).filter((i) => w.bodies.arch[i] === arch && w.trip!.place[i]).map((i) => w.bodies.maxHp[i])); };
    const was = PARTY.health;
    try {
      const big = most(2, 0, ARCH.shieldbearer), small = most(2, 0, ARCH.swarmer);
      expect(Math.min(big, small)).toBeGreaterThan(0);
      expect(most(2, 0.5, ARCH.shieldbearer)).toBeCloseTo(big * 1.5); expect(most(1, 0.5, ARCH.shieldbearer)).toBeCloseTo(big); expect(most(2, 0.5, ARCH.swarmer)).toBeCloseTo(small);
    } finally { PARTY.health = was; }
  });
});
