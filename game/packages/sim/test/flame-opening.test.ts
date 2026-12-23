// The shield fight at the opening's dark pylon (flame.ts withFlame): the same fight as the grey room's (flame.test.ts), where the map has it.
import { describe, expect, it } from 'vitest';
import { BTN, EL, FLAME, FLAME_PHASE, FS, FTAG, KIND, MAX_SEATS, T, armsRoped, createWorld, flameFought, flameOn, flameSite, glassEnd, glassStopped, hashWorld, restore, snapshot, step, type World } from '../src';
import { inputs, phase, play, put, type Plan } from './flame-play';

const open = (players: number): World => createWorld(3, players, { room: 'opening', checkpoint: 'shield' });
const hands = (n: number): { t: number }[] => Array.from({ length: n }, () => ({ t: 0 }));
const site = (w: World) => flameSite(w.def)!;
const tagged = (w: World, tag: number): number[] => [...w.bodies.kind.keys()].filter((i) => i >= MAX_SEATS && w.bodies.kind[i] !== KIND.none && w.flame!.tag[i] === tag);
/** Plays until somebody is at the cart or everyone has gone down once; the health they got there with. */
function crossing(n: number, cross: Plan['cross']): { hp: number[]; fell: boolean } {
  const w = open(n);
  let fell = false;
  play(w, T(60), hands(n), (x) => { for (let i = 0; i < n; i++) fell ||= !!x.bodies.downed[i]; return fell || x.flame!.state[FS.held] === 1; }, { cross });
  return { hp: Array.from({ length: n }, (_, i) => w.bodies.hp[i]), fell };
}

describe('the shield fight in the opening', () => {
  it('lies dormant until the battery\'s glass is back and somebody comes near', () => {
    const w = createWorld(3, 1, { room: 'opening', checkpoint: 'battery-repair' }), o = site(w);
    put(w, 0, o.x + o.pylon, o.y + 5);
    for (let t = 0; t < 30; t++) step(w, inputs({}));
    expect(flameOn(w)).toBe(false);
    const back = open(1);
    step(back, inputs({}));
    expect(flameOn(back)).toBe(true);
  });

  it.each([1, 2, 4])('a scripted party of %i clears it: the wall shuts, with the guard inside and no goblin left', (n) => {
    const w = open(n), o = site(w);
    expect(play(w, T(150), hands(n), (x) => flameOn(x) && phase(x) === FLAME_PHASE.done)).toBeGreaterThan(0);
    for (let t = 0; t < T(12); t++) step(w, inputs({}));
    expect(glassEnd(w)).toBe(FLAME.shut);
    for (let i = 0; i < n; i++) expect(w.bodies.downed[i]).toBe(0);
    for (const i of tagged(w, FTAG.guard)) expect(w.bodies.y[i]).toBeGreaterThan(o.y);
    for (const tag of [FTAG.archer, FTAG.stamper, FTAG.angry, FTAG.pusher]) expect(tagged(w, tag)).toEqual([]);
  }, 60000);

  it('a plain walk across goes down; a ward gets you there badly hurt; glass gets you there whole', () => {
    expect(crossing(1, 'walk').fell).toBe(true);
    const ward = crossing(1, 'ward'), glass = crossing(1, 'long');
    expect(ward.fell || glass.fell).toBe(false);
    expect(ward.hp[0]).toBeGreaterThan(10);
    expect(ward.hp[0]).toBeLessThan(40);
    expect(glass.hp[0]).toBeGreaterThan(80);
  }, 60000);

  it('goblins on ropes let go when somebody comes, and hands held on the well steady it', () => {
    const w = open(1), o = site(w), b = w.bodies;
    step(w, inputs({}));
    expect(armsRoped(w)).toEqual([true, true]);
    put(w, 0, o.x + o.pylon + 8, o.y + 3);
    step(w, inputs({}));
    expect(armsRoped(w)).toEqual([true, false]);
    for (const tag of [FTAG.roped, FTAG.hauler]) for (const i of tagged(w, tag)) b.kind[i] = KIND.none;
    put(w, 0, o.x + o.well[0], o.y + o.well[1] + 1);
    const hold = (s: number): void => { for (let t = 0; t < T(s); t++) step(w, inputs({ 0: { buttons: BTN.use } })); };
    hold(1); step(w, inputs({}));
    expect(phase(w)).toBe(FLAME_PHASE.well);
    hold(FLAME.hands);
    expect(phase(w)).toBe(FLAME_PHASE.cart);
  });

  it('Shield comes in the quiet: this pylon\'s own glass closes, and the wall runs on once somebody has put one up, or after a while', () => {
    const wait = (up: boolean): number => {
      const w = open(1), o = site(w);
      play(w, T(60), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
      let t = 0;
      for (; glassEnd(w) > o.pylon - 1 && t < T(30); t++) step(w, inputs({ 0: up && t >= T(4) ? { aimY: -90, ...(t === T(4) ? { press0: EL.shield } : t < T(4) + 14 ? { buttons: BTN.area } : {}) } : {} }));
      return t / T(1);
    };
    expect(wait(true)).toBeLessThan(6);
    expect(wait(false)).toBeGreaterThan(FLAME.calm);
  }, 60000);

  it('running ahead of the wall does not skip the archers', () => {
    const w = open(1), o = site(w);
    play(w, T(60), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
    let fell = false;
    for (let t = 0; t < T(16) && !fell; t++) { step(w, inputs({ 0: { moveX: -127, moveY: w.bodies.y[0] > o.y + 4.5 ? -30 : 0 } })); fell = !!w.bodies.downed[0]; }
    expect(fell).toBe(true);
    expect(w.flame!.state[FS.held]).toBe(0);
  });

  it('a wizard among the archers when the wall shuts can walk back in by the log road', () => {
    const w = open(1), o = site(w), b = w.bodies;
    play(w, T(110), hands(1), (x) => flameOn(x) && phase(x) === FLAME_PHASE.done);
    put(w, 0, o.x - 12, o.y - 12);
    const go = (x: number, y: number): void => { for (let t = 0; t < T(8); t++) { const dx = o.x + x - b.x[0], dy = o.y + y - b.y[0], d = Math.hypot(dx, dy); if (d < 0.5) return; step(w, inputs({ 0: { moveX: Math.round((dx / d) * 127), moveY: Math.round((dy / d) * 127) } })); } };
    go(-28, -12); go(-28, 6);
    expect(b.y[0]).toBeGreaterThan(o.y + 4);
  }, 60000);

  it('with everybody back over the bridge the fight leaves the fallen to the battery', () => {
    const w = open(1), o = site(w);
    step(w, inputs({}));
    expect(flameFought(w)).toBe(true);
    put(w, 0, o.x + o.pylon + 60, o.y + 5);
    expect(flameFought(w)).toBe(false);
  });

  it('archers who fall are replaced, until somebody has been across', () => {
    const w = open(1), o = site(w), b = w.bodies;
    play(w, T(60), hands(1), (x) => glassStopped(x));
    const kill = (): void => { for (const i of tagged(w, FTAG.archer)) b.kind[i] = KIND.none; };
    const wait = (): void => { for (let t = 0; t < T(FLAME.relief + 4); t++) { put(w, 0, o.x + 14, o.y + 5); step(w, inputs({})); } };
    kill(); wait();
    expect(tagged(w, FTAG.archer).length).toBe(FLAME.archers.length);
    w.flame!.state[FS.crossed] = 1;
    kill(); wait();
    expect(tagged(w, FTAG.archer)).toEqual([]);
  }, 60000);

  it('restores and replays to the same world, from the glass running to the crossing', () => {
    const w = open(2), hold = inputs({ 0: { moveX: -100 }, 1: { moveX: -90 } });
    play(w, T(60), hands(2), (x) => flameOn(x) && phase(x) === FLAME_PHASE.cart);
    const s = snapshot(w);
    for (let t = 0; t < T(9); t++) step(w, hold);
    const end = hashWorld(w);
    restore(w, s);
    for (let t = 0; t < T(9); t++) step(w, hold);
    expect(hashWorld(w)).toBe(end);
  });
});
