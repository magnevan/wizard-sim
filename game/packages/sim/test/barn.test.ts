/** The barn with no silver in it (barn.ts), and the village that comes at the end (neighbours.ts). On the first road, with the story's markers put on it. */
import { describe, expect, it } from 'vitest';
import { barnBeaten, barnLurks, BARN, BARN_PHASE as P, barnPhase, barnTold, CHAIR_PHASE, chairNow, folkDoes, KIND, markerOf, MAX_BODIES, MAX_SEATS, neighbourAt, NEIGHBOURS, NO_INPUT, packHas, step, stopLine, STOP_PHASE, STOPS, taleEnded, type Room, type World } from '../src';
import { registerRoom, ROOMS } from '../src/world';
import { STOP_SLOTS } from '../src/trip-stops';
import { layStop } from '../src/trip';
import { room } from './trip-walk';

const ID = 'landb1000009' as Room;
let made = false;
/** Marta by the road at way-6, and her door further along it. */
const land = (seats = 1): World => {
  room(1, undefined, 3, 'trip');
  if (!made) {
    made = true;
    const def = ROOMS['trip' as Room], like = def.markers.find((m) => m.id === 'fire')!, at = def.markers.find((m) => m.id === 'way-6')!, put = (id: string, x: number, y: number) => ({ ...like, id, x, y });
    registerRoom(ID, { ...def, id: ID, markers: [...def.markers, { ...like, id: 'tale-chief' }, put('silver', at.x, at.y), put('silver-0', at.x, at.y - 1), put('silver-door', at.x + 6, at.y), put('before-calm-barn', at.x - 12, at.y), put('behind-calm-barn', at.x + 12, at.y)] });
  }
  return room(seats, undefined, 3, ID);
};
const k = (id: string): number => STOPS.findIndex((s) => s.id === id), beat = (w: World, id: string): void => { w.trip!.stops[k(id) * STOP_SLOTS] = STOP_PHASE.won; };
const barn = (w: World) => markerOf(w.def, 'silver-0')!, door = (w: World) => markerOf(w.def, 'silver-door')!;
const comers = (w: World): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && !w.trip!.stop[i] && w.trip!.place[i] === 254);
function hold(w: World, x: number, y: number, secs: number, done = (): boolean => false): string[] {
  const said: string[] = [], b = w.bodies;
  for (let t = 0; t < secs * 60 && !done(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = x; b.y[0] = y; b.stun[0] = b.down[0] = 0; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT));
    const l = stopLine(w, [0]); if (l && said.at(-1) !== l.text) said.push(l.text);
  }
  return said;
}
/** A leader is beaten, she has said what there is to say, and the party has been away and stands by her again. */
function called(w: World): void {
  const m = barn(w); beat(w, 'bridge'); hold(w, m.x, m.y + 40, 2); hold(w, m.x, m.y + 1.8, 24);
  expect(barnPhase(w)).toBe(P.waits); expect(barnTold(w)).toBe(true);
  hold(w, m.x - BARN.off - 2, m.y, 1); hold(w, m.x, m.y + 1.8, 5, () => barnPhase(w) !== P.waits);
}

describe('the barn with no silver in it', () => {
  it('has nobody to call before one of the three is beaten', () => {
    const w = land(), m = barn(w); hold(w, m.x, m.y + 40, 2); hold(w, m.x, m.y + 1.8, 14); hold(w, m.x - 8, m.y, 1); hold(w, m.x, m.y + 1.8, 6);
    expect(barnPhase(w)).toBe(P.waits); expect(barnTold(w)).toBe(false);
  });
  it('they come once she shouts, from out of sight and with eyes for the door only, and look in', () => {
    const w = land(), b = w.bodies; called(w); expect(barnPhase(w)).toBe(P.comes);
    const all = comers(w), d = door(w); expect(all).toHaveLength(BARN.who.length);
    for (const i of all) { expect(Math.hypot(b.x[i] - b.x[0], b.y[i] - b.y[0])).toBeGreaterThan(BARN.unseen - 3); expect(barnLurks(w, i)).toBe(true); }
    const said = hold(w, d.x, d.y + 9, 60, () => barnPhase(w) !== P.comes);
    expect(said.some((t) => t.includes('ladder'))).toBe(true); expect(Math.min(...all.map((i) => Math.hypot(b.x[i] - d.x, b.y[i] - d.y)))).toBeLessThan(BARN.door + 1);
  });
  it('is up as soon as one of them is hurt', () => {
    const w = land(); called(w); const d = door(w), [i] = comers(w); hold(w, d.x, d.y + 9, 1); expect(barnPhase(w)).toBe(P.comes);
    w.bodies.hp[i] -= 5; hold(w, d.x, d.y + 9, 0.1); expect(barnPhase(w)).toBe(P.fights); expect(barnLurks(w, i)).toBe(false);
  });
  it('beaten, it pays, is off the map, and leaves the camp half as full', () => {
    const w = land(), full = land(); called(w); const coins = packHas(w, 'coin'), d = door(w);
    const camp = (q: World): number => { const n = k('camp'); layStop(q, n); return Array.from(q.bodies.kind).filter((kind, i) => kind === KIND.enemy && q.trip!.stop[i] === n + 1).length; };
    for (const i of comers(w)) w.bodies.hp[i] = 0;
    hold(w, d.x, d.y + 9, 3); expect(barnBeaten(w)).toBe(true); expect(packHas(w, 'coin')).toBe(coins + BARN.coins); expect(barnTold(w)).toBe(false);
    expect(camp(w)).toBeLessThanOrEqual(Math.ceil(camp(full) * 0.6));
    // (who comes there because the party has it easy closes the way out behind it all the same: trip.ts `closes`)
    const after = (by: number): number => { const q = land(), n = k('camp'), m = markerOf(q.def, 'fire')!; q.trip!.barn[0] = P.beaten; q.trip!.stops[n * STOP_SLOTS + 3] = by; hold(q, m.x, m.y - 60, 2); hold(q, m.x, m.y - 8, 12); return Array.from(q.bodies.kind).filter((kind, i) => kind === KIND.enemy && q.trip!.stop[i] === n + 1).length; };
    expect(after(3)).toBeGreaterThan(after(0));
  });
  it('with everybody down she can shout again', () => {
    const w = land(), b = w.bodies; called(w); hold(w, door(w).x, door(w).y + 9, 1); w.bodies.hp[comers(w)[0]] -= 5; hold(w, door(w).x, door(w).y + 9, 0.2);
    for (let t = 0; t < 60 * 20 && barnPhase(w) !== P.waits; t++) { b.hp[0] = Math.min(b.hp[0], -50); step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT)); }
    expect(barnPhase(w)).toBe(P.waits); expect(comers(w)).toHaveLength(0); expect(barnTold(w)).toBe(true); expect(b.hp[0]).toBeGreaterThan(0);
  });
});

describe('the village at the end', () => {
  /** He falls for the third time, with so many of the three beaten first. */
  function last(on: readonly string[]): World {
    const w = land(), f = markerOf(w.def, 'fire')!, b = w.bodies; for (const id of ['bridge', 'village', 'potmakers']) beat(w, id);
    hold(w, f.x, f.y - 60, 2);
    for (let t = 0; t < 60 * 120; t++) {
      const c = chairNow(w); if (!c) { hold(w, f.x, f.y - 60, 1 / 60); continue; }
      if (c.phase === CHAIR_PHASE.afoot || c.phase === CHAIR_PHASE.sulks) break;
      if (c.phase === CHAIR_PHASE.borne && c.t > 1) for (const i of c.bearers) if (i >= 0) b.hp[i] = 0;
      if (on.length < 3 && w.trip!.chair[5] === 2 && c.phase === CHAIR_PHASE.borne) for (const s of ['bridge', 'village', 'potmakers']) if (!on.includes(s)) w.trip!.stops[k(s) * STOP_SLOTS] = STOP_PHASE.ahead;
      hold(w, c.x, c.y + 8, 1 / 60);
    }
    return w;
  }
  it('comes with pitchforks and stands round him, and he sits down without a fight', () => {
    const w = last(['bridge', 'village', 'potmakers']), all = Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => neighbourAt(w, i) >= 0), c = chairNow(w)!;
    expect(c.phase).toBe(CHAIR_PHASE.sulks); expect(all).toHaveLength(NEIGHBOURS.who.length);
    for (const i of all) expect(folkDoes(w, i)?.fork).toBe(true);
    expect(all.filter((i) => Math.hypot(w.bodies.x[i] - c.x, w.bodies.y[i] - c.y) < 8).length).toBeGreaterThanOrEqual(all.length - 1);
    hold(w, c.x, c.y + 8, 40, () => taleEnded(w)); expect(taleEnded(w)).toBe(true);
    hold(w, c.x, c.y + 90, 2); expect(Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => neighbourAt(w, i) >= 0)).toHaveLength(0);
  }, 30000);
  it('stays at home while one of the three still stands: he fights on foot', () => {
    expect(chairNow(last([]))!.phase).toBe(CHAIR_PHASE.afoot);
  }, 30000);
});
