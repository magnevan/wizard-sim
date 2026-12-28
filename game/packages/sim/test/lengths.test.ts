import { beforeEach, describe, expect, it } from 'vitest';
import { ARCH, ARCHETYPES, FIGHTS, KEYED_EL, KIND, LENGTHS, MAX_SEATS, N_EL, NO_INPUT, ROOMS, RUNES, T, buffers, createWorld, groupFor, joinSeat, lengthsNow, regenOf, runeMax, step, type World } from '../src';

const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, s: number): void => { for (let k = 0; k < T(s); k++) step(w, none); };
const foes = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0);
const living = (w: World): number[] => foes(w).filter((i) => w.bodies.arch[i] !== ARCH.wardrum);
const fell = (w: World, leave = 0): void => { for (const i of living(w).slice(leave)) w.bodies.hp[i] = 0; };
const at = (id: string, n = 1): World => createWorld(3, n, { room: 'lengths', checkpoint: id });
/** Nobody can hurt the wizards, who stand by the gate. */
const byGate = (w: World): void => { for (let s = 0; s < MAX_SEATS; s++) if (w.seats.active[s]) { w.bodies.x[s] = 150.5 + s; w.bodies.y[s] = 38.5; w.bodies.hp[s] = w.bodies.maxHp[s] = 1e6; } };
const health = (k: number, n = 1): number => FIGHTS[k].groups.flatMap((g) => groupFor(g, n)).reduce((sum, [a]) => sum + (a === ARCH.wardrum ? 0 : ARCHETYPES[a].hp), 0);

describe('one fight in three lengths', () => {
  let w: World;
  beforeEach(() => { w = at('short'); });

  it('stands on the fourth road\'s own ground, and gives a wizard what the roads give', () => {
    expect(ROOMS.lengths.terrain).toBe(ROOMS.trip4.terrain);
    const road = createWorld(3, 1, { room: 'trip4' });
    for (let e = 1; e <= N_EL; e++) expect(runeMax(w, 0, e)).toBe(runeMax(road, 0, e));
    expect(regenOf(w, 0)).toBe(LENGTHS.regen);
    expect(regenOf(road, 0)).toBe(RUNES.regen);
  });

  it('is one, two to three and four to five wizards\' runes long, and grows by less than a wizard for each friend', () => {
    expect([0, 1, 2].map((k) => health(k))).toEqual([278, 639, 1210]);
    for (const k of [0, 1, 2]) { const four = health(k, 4) / health(k); expect(four).toBeGreaterThan(2.4); expect(four).toBeLessThan(3.1); }
  });

  it('waits at the gate until a wizard comes near', () => {
    const was = foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]]);
    run(w, 5);
    expect(foes(w).map((i) => [w.bodies.x[i], w.bodies.y[i]])).toEqual(was);
    expect(lengthsNow(w, 0)).toEqual({ next: 'short', ready: true, won: undefined });
    byGate(w); run(w, 0.5);
    expect(living(w)).toHaveLength(6);
    expect(lengthsNow(w, 0)).toBeUndefined();
  });

  it('brings each next group when only a few are left, out of sight of the wizards', () => {
    w = at('long'); byGate(w); run(w, 0.5);
    for (let k = 1; k < 4; k++) {
      const were = new Set(living(w));
      fell(w, LENGTHS.few + 1); run(w, 0.2);
      expect(living(w)).toHaveLength(LENGTHS.few + 1);
      fell(w, LENGTHS.few); step(w, none); step(w, none);
      const came = living(w).filter((i) => !were.has(i) || w.bodies.hp[i] === w.bodies.maxHp[i] && Math.abs(w.bodies.y[i] - 45) > 5);
      expect(living(w).length).toBe(LENGTHS.few + FIGHTS[2].groups[k].who.length);
      for (const i of came.filter((q) => !were.has(q))) expect(Math.hypot(w.bodies.x[i] - w.bodies.x[0], w.bodies.y[i] - w.bodies.y[0])).toBeGreaterThan(18);
    }
    fell(w); run(w, 0.5);
    expect(lengthsNow(w, 0)?.won?.name).toBe('long');
  });

  it('says how it went, then sets out the next one with everybody whole', () => {
    byGate(w); run(w, 0.5);
    w.bodies.hp[0] -= 30; w.seats.runes[0] = 0; run(w, 0.1);
    w.bodies.hp[0] = w.bodies.maxHp[0] = 100;
    fell(w); run(w, 0.2);
    const won = lengthsNow(w, 0)!;
    expect(won.next).toBe('standard');
    expect(won.won!.name).toBe('short');
    expect(won.won!.lost).toBeGreaterThanOrEqual(30);
    expect(won.won!.runes).toBeLessThan(6.5);
    run(w, LENGTHS.rest + 0.2);
    expect(w.lengths!.state[0]).toBe(1);
    expect(w.bodies.hp[0]).toBe(w.bodies.maxHp[0]);
    for (let e = 1; e <= KEYED_EL; e++) expect(w.seats.runes[e - 1]).toBe(runeMax(w, 0, e));
    expect(lengthsNow(w, 0)).toMatchObject({ next: 'standard', ready: true, won: { name: 'short' } });
  });

  it('counts a friend from when they join, and tells nothing to one who comes after', () => {
    byGate(w); run(w, 0.5);
    joinSeat(w, 1); byGate(w); run(w, 0.3);
    fell(w); run(w, 0.2);
    expect(lengthsNow(w, 1)!.won!.runes).toBeGreaterThan(5);
    joinSeat(w, 2); run(w, 0.2);
    expect(lengthsNow(w, 2)!.won).toBeUndefined();
  });

  it('starts the same one over when everybody is down', () => {
    w = at('standard'); byGate(w); run(w, 0.2);
    for (let k = 0; k < T(20) && w.lengths!.state[2]; k++) { if (!w.bodies.downed[0]) w.bodies.hp[0] = 0; step(w, none); }
    expect(w.lengths!.state[0]).toBe(1);
    expect(w.lengths!.state[1]).toBe(1);
    expect(living(w)).toHaveLength(5);
    expect(w.bodies.downed[0]).toBe(0);
  });

  it('fits a party of four, and keeps all it knows among what is rolled back', () => {
    w = at('long', 4); byGate(w); run(w, 0.5);
    for (let k = 0; k < 4; k++) { fell(w); run(w, 0.3); }
    expect(lengthsNow(w, 3)?.won?.name).toBe('long');
    const v = at('short'); joinSeat(v, 1); run(v, 0.2);
    for (const b of [w.lengths!.state, w.lengths!.last, w.lengths!.seats]) expect(buffers(w)).toContain(b);
  });
});
