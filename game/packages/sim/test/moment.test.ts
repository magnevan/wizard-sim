/** The world stands still while the necromancer at the stones calls his next dead (moment.ts). */
import { describe, expect, it } from 'vitest';
import { ARCH, BTN, MAX_SEATS, MOMENT, MOMENTS, NO_INPUT, STOPS, hashWorld, markerOf, moment, momentWaits, restore, snapshot, step, tickOf, wardedLine, type PlayerInput, type World } from '../src/index';
import { foes, room } from './trip-walk';

const AT = STOPS.findIndex((s) => s.id === 'barrow') + 1;
const all = (inp: PlayerInput = NO_INPUT): PlayerInput[] => Array.from({ length: MAX_SEATS }, () => inp);
const dead = (w: World): number[] => foes(w).filter((i) => w.trip!.stop[i] === AT && w.bodies.arch[i] !== ARCH.necromancer);
const run = (w: World, ticks: number, until = (): boolean => false): void => { for (let t = 0; t < ticks && !until(); t++) { for (let q = 0; q < MAX_SEATS; q++) if (w.seats.active[q]) w.bodies.hp[q] = w.bodies.maxHp[q]; step(w, all()); } };
/** So many wizards at the stones with the first of his dead beaten, as he begins to call the next; or, with one of them `far` off, as long after. */
function calls(players = 1, far = 0): World {
  const w = room(players, undefined, 3, 'trip2'), mid = markerOf(w.def, 'barrow')!, put = (y: number): void => { for (let q = 0; q < players; q++) { w.bodies.x[q] = mid.x + q; w.bodies.y[q] = mid.y + y; } };
  put(-40); run(w, 2); put(7); run(w, 60 * 12);
  for (const i of dead(w)) w.bodies.hp[i] = 0;
  if (far) { w.bodies.x[players - 1] = mid.x - far; }
  run(w, 60 * 8, () => !!moment(w));
  return w;
}

describe('a moment in the fight at the stones', () => {
  it('stops everything but him for its length, and then his knights come', () => {
    const w = calls(), m = moment(w)!, from = tickOf(w), time = w.clock[0], x = Array.from(w.bodies.x), hp = Array.from(w.bodies.hp);
    expect([m.name, w.bodies.arch[m.by]]).toEqual(['knights', ARCH.necromancer]);
    expect(wardedLine(w, [0])?.text).toContain('Next page');
    for (let t = 0; t < 60; t++) step(w, all({ ...NO_INPUT, moveX: 127, press0: 1, buttons: BTN.force }));
    expect([w.clock[0], tickOf(w) - from, Array.from(w.bodies.x), Array.from(w.bodies.hp), w.seats.queueLen[0]]).toEqual([time, 60, x, hp, 0]);
    run(w, 60 * 5, () => !moment(w));
    expect(tickOf(w) - from).toBe(Math.round(MOMENTS.knights.s * 60));
    run(w, 30); expect(dead(w).map((i) => w.bodies.arch[i])).toEqual([ARCH.deadKnight, ARCH.deadKnight]);
  });
  it('goes on once every wizard has held Self, and not for one of them, nor for a tap', () => {
    const w = calls(2), full = Math.round(MOMENT.pass * 60), inp = (a: number, b: number): PlayerInput[] => [{ ...NO_INPUT, buttons: a }, { ...NO_INPUT, buttons: b }];
    for (let t = 0; t < full + 5; t++) step(w, inp(BTN.self, t % 2 ? BTN.self : 0));
    expect([moment(w)?.pass(0), !!moment(w)]).toEqual([1, true]);
    for (let t = 0; t < full; t++) step(w, inp(0, BTN.self));
    expect(moment(w)).toBeUndefined();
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
});
