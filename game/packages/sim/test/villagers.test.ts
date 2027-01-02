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

  it('give once, however often they are frightened off as they do', () => {
    const v = room(1, undefined, 3, 'trip5'), m = markerOf(v.def, 'hut-at-0')!;
    hold(v, 4);
    let scares = 0, wait = 0, e = -1;
    hold(v, 110, () => {
      if (stopPhase(v, 'hut') !== STOP_PHASE.won) fell(v);
      const giver = folk(v).find((i) => folkDoes(v, i)!.does === D.gives);
      if (e < 0 && scares < 3 && giver !== undefined && folkDoes(v, giver)!.t === 120) { e = spawnEnemy(v, ARCH.swarmer, m.x + 6, m.y + 8); scares++; wait = 90; }
      if (e >= 0 && --wait < 0) { v.bodies.kind[e] = KIND.none; e = -1; }
    });
    expect(scares).toBe(1); // (what was handed over isn't said again)
    restore(w, after);
    expect(packHas(v, 'provisions')).toBe(packHas(w, 'provisions'));
  });

  it('speak of what still waits, not of what you have beaten since you saved them', () => {
    const v = room(1, undefined, 3, 'trip5'), heard: string[] = [];
    hold(v, 4);
    while (stopPhase(v, 'hut') !== STOP_PHASE.won) hold(v, 0.1, () => fell(v));
    expect(applyCheat(v, { do: 'gmSkip', arg: STOPS.findIndex((q) => q.id === 'barrow') })).toBe(true);
    hold(v, 40, () => { const l = folkLine(v, [0]); if (l) heard.push(l.text); });
    expect(heard.length).toBeGreaterThan(20);
    expect(toldOf(v).map((k) => STOPS[k].id)).not.toContain('barrow');
    expect(heard.some((t) => /calling them out/.test(t))).toBe(false);
  });

  it('are still there when a game master passes the place by again', () => {
    restore(w, after);
    w.bodies.x[0] += 60; // (one can't be passed by under a wizard's eyes)
    expect(applyCheat(w, { do: 'gmSkip', arg: STOPS.findIndex((q) => q.id === 'hut') })).toBe(true);
    expect(folk(w).length).toBe(0);
    let seen = 0;
    hold(w, 20, () => { seen = Math.max(seen, folk(w).length); });
    expect(seen).toBe(2);
  });

  it('come home when they find themselves where there is no way back from', () => {
    restore(w, after);
    const m = markerOf(w.def, 'hut-at-0')!;
    for (const i of folk(w)) { w.bodies.x[i] = m.x; w.bodies.y[i] = m.y - 9; }
    const e = spawnEnemy(w, ARCH.swarmer, m.x + 6, m.y + 8);
    hold(w, 34); w.bodies.kind[e] = KIND.none; hold(w, 12);
    expect(phase(w)).toBe(HOME_PHASE.lives);
    expect(folk(w).every((i) => w.bodies.y[i] > m.y)).toBe(true);
  });

  it('is the same again from a snapshot', () => {
    restore(w, after); hold(w, 20); const one = hashWorld(w);
    restore(w, after); hold(w, 20); expect(hashWorld(w)).toBe(one);
    // and over the thanks and what comes with them
    restore(w, after); applyCheat(w, { do: 'gmSkip', arg: toldOf(w)[0] }); hold(w, 3); const mid = snapshot(w); hold(w, 20); const two = hashWorld(w);
    restore(w, mid); hold(w, 20); expect(hashWorld(w)).toBe(two);
  });
});

describe('the people of the shadow town', () => {
  it('are the town\'s own people too when you start past the town', () => {
    const w = room(1, 'village'), at = w.trip!.place, who = [...w.bodies.kind.keys()].filter((i) => at[i] >= TOWNSFOLK.from);
    expect(who.length).toBeGreaterThan(2);
  });

  it('call you into the light, are afraid without explaining anything, and thank you', () => {
    const w = room(1), m = markerOf(w.def, 'town')!, said: string[] = [], b = w.bodies;
    const wait = (secs: number): void => { for (let t = 0; t < secs * 60; t++) { b.hp[0] = b.maxHp[0]; b.x[0] = m.x; b.y[0] = m.y; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); const l = folkLine(w, [0]); if (l && said[said.length - 1] !== l.text) said.push(l.text); } };
    const beaten = (): void => { for (const i of b.kind.keys()) if (b.kind[i] === KIND.enemy && [ARCH.shade, ARCH.follower, ARCH.tallShade].includes(b.arch[i] as never)) b.hp[i] = 0; };
    wait(13);
    expect(said).toEqual([TOWNSFOLK.come.text, TOWNSFOLK.feet.text, TOWNSFOLK.lamps.text]);
    w.trip!.lamps[2] = 1; wait(4); w.trip!.lamps[2] = 0; wait(4);
    expect(said.slice(3)).toEqual([TOWNSFOLK.burns.text, TOWNSFOLK.out.text]);
    beaten(); wait(6); beaten(); wait(6);
    expect(said.slice(5)).toEqual([TOWNSFOLK.steps.text, TOWNSFOLK.tall.text]);
    const had = packHas(w, 'provisions');
    beaten(); wait(12);
    expect(said.slice(7)).toEqual(TOWNSFOLK.won.map((l) => l.text));
    expect(packHas(w, 'provisions')).toBe(had + 2);
    // (not on the screen of a friend who is somewhere else)
    w.bodies.x[1] = m.x + 200; w.bodies.y[1] = m.y; w.folk!.cues[0] = 1;
    expect(folkLine(w, [0])).toBeDefined(); expect(folkLine(w, [1])).toBeUndefined(); w.folk!.cues[0] = 0;
    const n = said.length; wait(20);
    expect(said.length).toBe(n);
  });
});
