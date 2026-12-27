/** The couple in the house by the road (villagers.ts), from the calls behind the door to the thanks once what sent the dead is beaten. */
import { describe, expect, it } from 'vitest';
import { applyCheat, ARCH, FOLK_DOES, folkDoes, folkDoors, folkLine, HOME_PHASE, KIND, markerOf, MAX_SEATS, NO_INPUT, packHas, restore, hashWorld, snapshot, step, STOP_PHASE, stopPhase, STOPS, toldOf, TOWNSFOLK, type World } from '../src';
import { spawnEnemy } from '../src/spawn';
import { room } from './trip-walk';

const D = FOLK_DOES;
const phase = (w: World): number => w.folk!.state[0];
const folk = (w: World): number[] => Array.from(w.bodies.kind.keys()).filter((i) => folkDoes(w, i));
const door = (w: World) => folkDoors(w)[0];
/** A wizard who can't be hurt stands before the house for so many s; `each` may look every tick. */
function hold(w: World, secs: number, each = (): void => {}): void {
  const m = markerOf(w.def, 'hut-at-0')!;
  for (let t = 0; t < secs * 60; t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = m.x + 1; w.bodies.y[0] = m.y + 7; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); each(); }
}
const fell = (w: World): void => { const m = markerOf(w.def, 'hut-at-0')!; for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && Math.hypot(w.bodies.x[i] - m.x, w.bodies.y[i] - m.y) < 40) w.bodies.hp[i] = 0; };
/** Everything beaten at the house, and the couple's lines as they are said. */
function saved(): { w: World; said: string[]; hear: () => void } {
  const w = room(1, undefined, 3, 'trip5'), said: string[] = [], hear = (): void => { const l = folkLine(w, [0]); if (l && said[said.length - 1] !== l.text) said.push(l.text); };
  hold(w, 4, hear);
  hold(w, 45, () => { if (stopPhase(w, 'hut') !== STOP_PHASE.won) fell(w); hear(); });
  return { w, said, hear };
}

describe('the couple in the house by the road', () => {
  const { w, said, hear } = saved(), after = snapshot(w);

  it('call from inside, come out, say where it came from and share what they have', () => {
    expect(said[0]).toMatch(/door/);
    expect(folk(w).length).toBe(2);
    expect(said.some((t) => /stones/.test(t) && !/\{/.test(t))).toBe(true);
    expect(toldOf(w).map((k) => STOPS[k].id)).toEqual(['barrow']);
    expect(packHas(w, 'provisions')).toBeGreaterThan(0);
    expect(phase(w)).toBe(HOME_PHASE.lives);
  });

  it('go about their yard, each at more than one thing, and never stand still for long', () => {
    restore(w, after);
    const did = [new Set<number>(), new Set<number>()], idle = [0, 0];
    let most = 0;
    hold(w, 60, () => { for (const i of folk(w)) { const d = folkDoes(w, i)!; did[d.who].add(d.does); idle[d.who] = d.does === D.stands ? idle[d.who] + 1 : 0; most = Math.max(most, idle[d.who]); } });
    expect(did[0].has(D.tends) && did[0].has(D.looks)).toBe(true);
    expect(did[1].has(D.fetches) && did[1].has(D.in)).toBe(true);
    expect(most).toBeLessThan(60 * 8);
  });

  it('run in from an enemy, and come out once it is quiet', () => {
    restore(w, after);
    const e = spawnEnemy(w, ARCH.swarmer, door(w).x + 9, door(w).y + 5);
    hold(w, 7);
    expect(phase(w)).toBe(HOME_PHASE.hides);
    expect(folk(w).length).toBe(0);
    expect(door(w).open).toBe(false);
    w.bodies.kind[e] = KIND.none;
    const seen = new Set<number>();
    hold(w, 20, () => { for (const i of folk(w)) seen.add(folkDoes(w, i)!.who); });
    expect(seen.size).toBe(2);
  });

  it('thank you once for the place they spoke of', () => {
    restore(w, after);
    const coins = packHas(w, 'coin'), before = said.length;
    expect(applyCheat(w, { do: 'gmSkip', arg: toldOf(w)[0] })).toBe(true); // (beaten, as far as they know)
    hold(w, 25, hear);
    expect(said.length).toBeGreaterThan(before);
    expect(packHas(w, 'coin')).toBe(coins + 12);
    expect(toldOf(w)).toEqual([]);
    hold(w, 60);
    expect(packHas(w, 'coin')).toBe(coins + 12);
  });

  it('is the same again from a snapshot', () => {
    restore(w, after); hold(w, 20); const one = hashWorld(w);
    restore(w, after); hold(w, 20); expect(hashWorld(w)).toBe(one);
  });
});

describe('the people of the shadow town', () => {
  it('call you into the light, say what lights a lamp, count the lamps with you and thank you', () => {
    const w = room(1), m = markerOf(w.def, 'town')!, said: string[] = [];
    const wait = (secs: number): void => { for (let t = 0; t < secs * 60; t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.x[0] = m.x; w.bodies.y[0] = m.y; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); const l = folkLine(w, [0]); if (l && said[said.length - 1] !== l.text) said.push(l.text); } };
    const light = (n: number): void => { w.trip!.lamps[n] = 1; };
    wait(12);
    expect(said).toEqual([TOWNSFOLK.come.text, TOWNSFOLK.lamps.text]);
    light(2); wait(4); light(3); wait(4);
    expect(said.slice(2)).toEqual([TOWNSFOLK.one.text.replace('{n}', 'Two'), TOWNSFOLK.last.text]);
    wait(32);
    expect(said.at(-1)).toBe(TOWNSFOLK.stuck.text);
    const had = packHas(w, 'provisions');
    light(4); wait(12);
    expect(said.slice(-2)).toEqual(TOWNSFOLK.won.map((l) => l.text));
    expect(packHas(w, 'provisions')).toBe(had + 2);
    const n = said.length; wait(20);
    expect(said.length).toBe(n);
  });
});
