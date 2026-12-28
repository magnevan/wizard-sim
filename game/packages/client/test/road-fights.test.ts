import { ARCH, GATE, HAUL_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, T, THORNS, folkDoors, haulPhase, markerOf, sledgeNow, step, stopPhase, STOP_PHASE, thornsUp, type World } from '@wizard-sim/sim';
import { describe, expect, it } from 'vitest';
import { GATED, RING, SLEDGE } from '../../sim/test/no-retreat-rooms';
import { foes, room } from '../../sim/test/trip-walk';
import { RoadFights } from '../src/audio/road-fights';
import { VillageLife } from '../src/audio/village-life';
import { seeded } from '../src/audio/variation';

const stand = (w: World, x: number, y: number): void => { w.bodies.x[0] = x; w.bodies.y[0] = y; };
const of = (w: World, id: string): number[] => foes(w).filter((i) => w.trip!.stop[i] === STOPS.findIndex((s) => s.id === id) + 1);
const fell = (w: World, id: string): void => { for (const i of of(w, id)) w.bodies.hp[i] = 0; };
/** Plays on for so many s, the wizard kept whole, and gives what is heard. */
function heard(w: World, ears: RoadFights | VillageLife, secs: number, each = (): void => {}): string[] {
  const out: string[] = [];
  for (let t = 0; t < T(secs); t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; each(); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); for (const { make } of ears.step(w, 1 / 60, 0)) out.push(make().name); }
  return out;
}
const times = (out: string[], name: string): number => out.filter((n) => n === name).length;
const at = (road: string, id: string): { w: World; m: { x: number; y: number }; ears: RoadFights } => { const w = room(1, undefined, 3, road as never), m = markerOf(w.def, id)!; stand(w, m.x - 30, m.y); return { w, m, ears: new RoadFights(seeded(2)) }; };

describe('the fights you can\'t walk away from', () => {
  it('a sledge is heard drawn off, dragged, and let go when the goblin with the rope falls; whoever is on it calls out until freed', () => {
    const { w, m, ears } = at(SLEDGE, 'carried'); heard(w, ears, 0.1); stand(w, m.x - 9, m.y);
    const off = heard(w, ears, 4);
    expect(times(off, 'sledge:start')).toBe(1);
    expect(ears.hums(w)).toHaveLength(1);
    w.bodies.hp[sledgeNow(w)!.by] = 0;
    expect(times(heard(w, ears, 0.2), 'sledge:stop')).toBe(1);
    expect(ears.hums(w)).toEqual([]);
    const s = sledgeNow(w)!, on = heard(w, ears, 20, () => stand(w, s.x - 7, s.y));
    expect(times(on, 'captive:call')).toBeGreaterThan(1); expect(times(on, 'captive:call')).toBeLessThan(5);
    const end = heard(w, ears, 14, () => fell(w, 'carried'));
    expect(haulPhase(w)).toBe(HAUL_PHASE.free);
    expect(times(end, 'captive:free')).toBe(1);
    expect(heard(w, ears, 10)).toEqual([]);
  });
  it('the dead a necromancer holds up fall as one, once, and one of them alone makes no such sound', () => {
    const { w, m, ears } = at('trip2', 'besieged'); heard(w, ears, 0.1); stand(w, m.x, m.y + 7);
    const on = heard(w, ears, 10), dead = of(w, 'besieged').filter((i) => w.bodies.arch[i] === ARCH.skeleton);
    w.bodies.hp[dead[0]] = 0;
    expect([...on, ...heard(w, ears, 1)]).toEqual([]);
    w.bodies.hp[of(w, 'besieged').find((i) => w.bodies.arch[i] === ARCH.necromancer)!] = 0;
    expect(heard(w, ears, 2)).toEqual(['dead:fall']);
  });
  it('the dead alone falling, all at once, are not heard as his fall', () => {
    const { w, m, ears } = at('trip2', 'besieged'); heard(w, ears, 0.1); stand(w, m.x, m.y + 7); heard(w, ears, 8);
    for (const i of of(w, 'besieged')) if (w.bodies.arch[i] === ARCH.skeleton) w.bodies.hp[i] = 0;
    expect(heard(w, ears, 1)).toEqual([]);
  });
  it('thorns are heard to grow and to close once, a gap to grow again, and all of them to wither', () => {
    const { w, m, ears } = at(RING, 'stones'); heard(w, ears, 0.1); stand(w, m.x - 6, m.y);
    const shut = heard(w, ears, THORNS.closes + 2);
    expect(times(shut, 'thorns:grow')).toBeGreaterThan(5); expect(times(shut, 'thorns:shut')).toBe(1);
    expect(thornsUp(w)).toBe(true);
    w.walls.type[w.trip!.thorns[1] - 1] = 0;
    expect(heard(w, ears, THORNS.again + 1, () => stand(w, m.x, m.y))).toEqual(['thorns:grow']);
    const end = heard(w, ears, 60, () => fell(w, 'stones'));
    expect(stopPhase(w, 'stones')).toBe(STOP_PHASE.won); expect(end).toEqual(['thorns:wither']);
  });
  it('the gate\'s stone wakes, lights a carving at a time, runs back once for each time you leave, and opens', () => {
    const { w, m, ears } = at(GATED, 'hold'), hold = (secs: number): string[] => heard(w, ears, secs, () => { fell(w, 'hold'); stand(w, m.x, m.y + 2); });
    heard(w, ears, 0.1);
    const on = hold(12);
    expect(on[0]).toBe('seal:wake'); expect(times(on, 'seal:tick')).toBeGreaterThan(5); expect(times(on, 'seal:tick')).toBeLessThan(10);
    expect(heard(w, ears, 4, () => { fell(w, 'hold'); stand(w, m.x - 9, m.y); })).toEqual(['seal:slips']);
    const end = hold(GATE.secs), c = markerOf(w.def, 'hold-chest')!;
    expect(times(end, 'gate:doors')).toBe(1);
    expect(heard(w, ears, 1, () => stand(w, c.x, c.y))).toEqual(['gate:coffer']);
  });
});

describe('people about their day', () => {
  it('a home by the road: its door, a word to who comes near, then their work, one thing at a time', () => {
    const w = room(1, undefined, 3, 'trip5'), m = markerOf(w.def, 'hut-at-0')!, ears = new VillageLife(seeded(4)), near = (): void => stand(w, m.x + 1, m.y + 7);
    heard(w, ears, 4, near);
    const won = heard(w, ears, 45, () => { near(); if (stopPhase(w, 'hut') !== STOP_PHASE.won) for (const i of foes(w)) if (Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < 40) w.bodies.hp[i] = 0; });
    expect(won).toContain('folk:door-open'); expect(won).toContain('folk:greet');
    const day = heard(w, ears, 90, () => stand(w, m.x + 1, m.y + 12));
    expect(day.some((n) => n === 'folk:graves' || n === 'folk:barrel')).toBe(true);
    expect(day.length).toBeLessThan(50);
    expect(folkDoors(w).length).toBeGreaterThan(0);
  });
  it('nothing is heard of them from far off', () => {
    const w = room(1, undefined, 3, 'trip5'), m = markerOf(w.def, 'hut-at-0')!;
    expect(heard(w, new VillageLife(seeded(4)), 5, () => stand(w, m.x + 60, m.y))).toEqual([]);
    expect(w.bodies.kind[0]).toBe(KIND.wizard);
  });
});
