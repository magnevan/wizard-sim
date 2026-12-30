/** The world stands still while the necromancer at the stones calls his next dead (moment.ts). */
import { describe, expect, it } from 'vitest';
import { AI, ARCH, BTN, EL, EV, MAX_SEATS, MOMENT, MOMENTS, NO_INPUT, STOPS, hashWorld, markerOf, moment, momentWaits, restore, snapshot, step, tickOf, wardedLine, type PlayerInput, type World } from '../src/index';
import { foes, room } from './trip-walk';

const AT = STOPS.findIndex((s) => s.id === 'barrow') + 1;
/** Somebody at the keys, who does nothing. */
const HERE: PlayerInput = { ...NO_INPUT, aimY: -40 };
const all = (inp: PlayerInput = HERE): PlayerInput[] => Array.from({ length: MAX_SEATS }, () => inp);
const dead = (w: World): number[] => foes(w).filter((i) => w.trip!.stop[i] === AT && w.bodies.arch[i] !== ARCH.necromancer);
const run = (w: World, ticks: number, until = (): boolean => false, inp = HERE): void => { for (let t = 0; t < ticks && !until(); t++) { for (let q = 0; q < MAX_SEATS; q++) if (w.seats.active[q]) w.bodies.hp[q] = w.bodies.maxHp[q]; step(w, all(inp)); } };
/** So many wizards at the stones with the first of his dead beaten, as he begins to call the next; or, with one of them `far` off, as long after. */
function calls(players = 1, far = 0, buttons = 0): World {
  const w = room(players, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, put = (y: number): void => { for (let q = 0; q < players; q++) { w.bodies.x[q] = mid.x + q; w.bodies.y[q] = mid.y + y; } };
  put(-40); run(w, 2); put(7); run(w, 60 * 12);
  for (const i of dead(w)) w.bodies.hp[i] = 0;
  if (far) { w.bodies.x[players - 1] = mid.x - far; }
  run(w, 60 * 8, () => !!moment(w), { ...HERE, buttons });
  return w;
}

describe('a moment in the fight at the stones', () => {
  it('has a number of its own for each of them', () => { const ids = Object.values(MOMENTS).map((m) => m.id); expect(new Set(ids).size).toBe(ids.length); });
  it('and so has every event and every kind of enemy, which two branches can number alike without a conflict', () => { for (const all of [EV, ARCH]) { const ids = Object.entries(all), twice = ids.filter(([, v], k) => ids.findIndex(([, u]) => u === v) !== k); expect(twice).toEqual([]); } });
  it('stops everything but him for its length, and then his knights come', () => {
    const w = calls(), m = moment(w)!, from = tickOf(w), time = w.clock[0], x = Array.from(w.bodies.x), hp = Array.from(w.bodies.hp);
    expect([m.name, w.bodies.arch[m.by]]).toEqual(['knights', ARCH.necromancer]);
    expect(wardedLine(w, [0])?.text).toContain('Next page');
    for (let t = 0; t < 60; t++) step(w, all({ ...HERE, moveX: 127, press0: 1, buttons: BTN.force }));
    expect([w.clock[0], tickOf(w) - from, Array.from(w.bodies.x), Array.from(w.bodies.hp), w.seats.queueLen[0]]).toEqual([time, 60, x, hp, 0]);
    run(w, 60 * 5, () => !moment(w));
    expect(tickOf(w) - from).toBe(Math.round(MOMENTS.knights.s * 60));
    run(w, 30); expect(dead(w).map((i) => w.bodies.arch[i])).toEqual([ARCH.deadKnight, ARCH.deadKnight]);
  });
  it('goes on once every wizard has held Self, and not for one of them, nor for a tap', () => {
    const w = calls(2), full = Math.round(MOMENT.pass * 60), inp = (a: number, b: number): PlayerInput[] => [{ ...HERE, buttons: a }, { ...HERE, buttons: b }];
    for (let t = 0; t < full + 5; t++) step(w, inp(BTN.self, t % 2 ? BTN.self : 0));
    expect([moment(w)?.pass(0), !!moment(w)]).toEqual([1, true]);
    for (let t = 0; t < full; t++) step(w, inp(0, BTN.self));
    expect(moment(w)).toBeUndefined();
  });
  it('takes no Self that was held before it began, only one pressed in it', () => {
    const w = calls(1, 0, BTN.self), full = Math.round(MOMENT.pass * 60), self = all({ ...HERE, buttons: BTN.self });
    for (let t = 0; t < full + 5; t++) step(w, self);
    expect([!!moment(w), moment(w)?.pass(0)]).toEqual([true, 0]);
    step(w, all()); for (let t = 0; t < full; t++) step(w, self);
    expect(moment(w)).toBeUndefined();
  });
  it('casts nothing pressed in it once it is over, let go or still held', () => {
    for (const button of [BTN.area, BTN.force, BTN.self, BTN.weapon]) for (const till of [30, 220]) {
      const w = calls(); w.seats.queue[0] = EL.fire; w.seats.queueLen[0] = 1;
      for (let t = 0; t < 260; t++) step(w, all({ ...HERE, buttons: t >= 10 && t < till ? button : 0 }));
      expect([button, till, moment(w), w.seats.queueLen[0]]).toEqual([button, till, undefined, 1]);
    }
  });
  it('lets a friend join in the middle of it, and waits for nobody who has left', () => {
    const w = calls(); step(w, [HERE, { ...HERE, buttons: BTN.join }]);
    expect([w.seats.active[1], !!moment(w)]).toEqual([1, true]);
    const v = calls(2), full = Math.round(MOMENT.pass * 60); v.wilds!.idle[1] = 1e6;
    for (let t = 0; t < full; t++) step(v, [{ ...HERE, buttons: BTN.self }, NO_INPUT]);
    expect(moment(v)).toBeUndefined();
  });
  it('is not begun while a friend is far off: he calls them all the same, and says it before', () => {
    const w = calls(2, MOMENT.near + 6);
    expect(moment(w)).toBeUndefined();
    expect(dead(w).length).toBeGreaterThan(0);
  });
  it('comes once a match, and another as the round after it is beaten', () => {
    const w = calls(); run(w, 60 * 4);
    expect(momentWaits(w, 'knights', moment(w)?.by ?? foes(w).find((i) => w.bodies.arch[i] === ARCH.necromancer)!)).toBe(false);
    for (const i of dead(w)) w.bodies.hp[i] = 0;
    run(w, 60 * 8, () => !!moment(w)); expect(moment(w)?.name).toBe('everybody');
  });
  it('plays on the same from a snapshot in the middle of it', () => {
    const w = calls(); run(w, 40);
    const s = snapshot(w); expect(moment(w)).toBeDefined();
    run(w, 400); const once = [hashWorld(w), tickOf(w)];
    restore(w, s); run(w, 400);
    expect([hashWorld(w), tickOf(w)]).toEqual(once);
  });
  it('the dead he calls climb out of the ground: for a second and a half they stay where they are and strike nobody, and can be hurt and beaten', () => {
    const w = calls(2); run(w, 60 * 5, () => !moment(w)); run(w, 5);
    const b = w.bodies, all = dead(w), at = all.map((i) => [b.x[i], b.y[i]]);
    expect(all.length).toBeGreaterThan(1); for (const i of all) expect(b.down[i]).toBeGreaterThan(80);
    // (nobody stands inside another as they come up)
    for (const i of all) for (const j of all) if (i < j) expect(Math.hypot(b.x[i] - b.x[j], b.y[i] - b.y[j])).toBeGreaterThan(b.r[i] + b.r[j] - 0.05);
    for (let t = 0; t < 78; t++) { step(w, [HERE, HERE]); for (const i of all) expect(b.ai[i], `at ${t}`).toBe(AI.approach); }
    expect(all.map((i) => [b.x[i], b.y[i]])).toEqual(at);
    b.hp[all[0]] = 0; run(w, 3); expect(dead(w)).toEqual(all.slice(1));
    run(w, 60 * 2); expect(all.slice(1).some((i, k) => Math.hypot(b.x[i] - at[k + 1][0], b.y[i] - at[k + 1][1]) > 0.5)).toBe(true);
  });
});
