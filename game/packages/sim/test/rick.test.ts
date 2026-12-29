/** The hay Pots burns and the barn it creeps towards (rick.ts), and the tag on the sack (sack.ts). On the first road, with the story's markers put on it. */
import { describe, expect, it } from 'vitest';
import { barnAlight, KIND, markerOf, MAX_BODIES, MAX_SEATS, NO_INPUT, packHas, RICK, RICK_PHASE as P, rickPhase, step, stopLine, STOP_PHASE, STOPS, type Room, type World } from '../src';
import { EL } from '../src/elements';
import { layStop } from '../src/trip';
import { STOP_SLOTS } from '../src/trip-stops';
import { floorDisc } from '../src/surfaces';
import { registerRoom, ROOMS } from '../src/world';
import { room } from './trip-walk';

const ID = 'landb1000010' as Room, CREW = STOPS.findIndex((s) => s.id === 'potmakers');
let made = false;
/** Pots's place at way-7, the hay beside it. */
const land = (): World => {
  room(1, undefined, 3, 'trip');
  if (!made) {
    made = true;
    const def = ROOMS['trip' as Room], like = def.markers.find((m) => m.id === 'fire')!, at = def.markers.find((m) => m.id === 'way-7')!, put = (id: string, x: number, y: number) => ({ ...like, id, x, y });
    registerRoom(ID, { ...def, id: ID, markers: [...def.markers, { ...like, id: 'tale-chief' }, put('potmakers', at.x, at.y), ...Array.from({ length: 7 }, (_, n) => put(`potmakers-${n}`, at.x + n - 3, at.y)), put('before-potmakers', at.x - 14, at.y), put('behind-potmakers', at.x + 14, at.y), put('rick', at.x - 6, at.y), put('rick-barn', at.x - 6, at.y - 6), put('sack', at.x, at.y + 30)] });
  }
  const w = room(1, undefined, 3, ID);
  layStop(w, CREW); return w;
};
const own = (w: World): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.trip!.stop[i] === CREW + 1);
function hold(w: World, off: number, secs: number, done = (): boolean => false): string[] {
  const said: string[] = [], b = w.bodies, m = markerOf(w.def, 'potmakers')!;
  for (let t = 0; t < secs * 60 && !done(); t++) {
    b.hp[0] = b.maxHp[0]; b.x[0] = m.x + off; b.y[0] = m.y; b.stun[0] = b.down[0] = 0; step(w, Array.from({ length: MAX_SEATS }, () => NO_INPUT));
    const l = stopLine(w, [0]); if (l && said.at(-1) !== l.text) said.push(l.text);
  }
  return said;
}
const wet = (w: World): void => { const m = markerOf(w.def, 'rick')!, to = markerOf(w.def, 'rick-barn')!; for (let q = 0; q <= 8; q++) floorDisc(w, m.x + ((to.x - m.x) * q) / 8, m.y + ((to.y - m.y) * q) / 8, RICK.round + 0.8, EL.water); };
const burning = (): World => { const w = land(); hold(w, 11, 6, () => rickPhase(w) === P.burns); expect(rickPhase(w)).toBe(P.burns); return w; };

describe('the hay Pots burns', () => {
  it('stands whole until somebody comes into view, then he throws, says so, and it burns', () => {
    const w = land(); hold(w, 26, 3); expect(rickPhase(w)).toBe(P.whole);
    expect(hold(w, 11, 6, () => rickPhase(w) === P.burns)).toContain("First one's free!"); expect(rickPhase(w)).toBe(P.burns);
  });
  it('is saved by Water before it reaches the barn, and that pays', () => {
    const w = burning(), c = packHas(w, 'coin'); hold(w, 11, 8); expect(barnAlight(w)).toBe(false);
    wet(w); hold(w, 11, 3, () => rickPhase(w) !== P.burns); expect(rickPhase(w)).toBe(P.saved); expect(packHas(w, 'coin') - c).toBe(RICK.coins);
    hold(w, 11, 20); expect(packHas(w, 'coin') - c).toBe(RICK.coins);
  });
  it('dies down short of the barn once he is gone', () => {
    const w = burning(); hold(w, 11, 8); for (const i of own(w)) w.bodies.hp[i] = 0;
    hold(w, 11, 40, () => rickPhase(w) !== P.burns); expect(rickPhase(w)).toBe(P.saved); expect(barnAlight(w)).toBe(false);
  });
  it('pays also if he falls as he throws, before the pot has left his hand or while it flies', () => {
    for (const late of [0.05, RICK.swings + 0.1]) {
      const w = land(), c = packHas(w, 'coin'); hold(w, 11, 6, () => rickPhase(w) === P.thrown); hold(w, 11, late); expect(rickPhase(w)).toBe(P.thrown);
      for (const i of own(w)) w.bodies.hp[i] = 0;
      hold(w, 11, 40, () => rickPhase(w) === P.saved); expect(rickPhase(w)).toBe(P.saved); expect(packHas(w, 'coin') - c).toBeGreaterThanOrEqual(RICK.coins);
    }
  });
  it('reaches the barn if nobody does anything, can be put out there still, and is lost after that', () => {
    const w = burning(); hold(w, 11, 60, () => barnAlight(w)); expect(barnAlight(w)).toBe(true); wet(w); hold(w, 11, 3, () => rickPhase(w) !== P.burns); expect(rickPhase(w)).toBe(P.saved);
    const v = burning(), c = packHas(v, 'coin'); hold(v, 11, 110, () => rickPhase(v) !== P.burns); expect(rickPhase(v)).toBe(P.lost); expect(packHas(v, 'coin')).toBe(c);
  });
  it('is forgotten when they run from it', () => { const w = burning(); hold(w, RICK.gone + 20, 3); expect(rickPhase(w)).toBe(P.whole); });
});
describe('the sack nobody touched', () => {
  it('has a tag to read once the camp is quiet', () => {
    const w = land(), m = markerOf(w.def, 'sack')!, read = (): boolean => { w.bodies.x[0] = m.x; w.bodies.y[0] = m.y + 1; return !!stopLine(w, [0])?.text.includes('Your share'); };
    expect(read()).toBe(false); w.trip!.stops[STOPS.findIndex((s) => s.id === 'camp') * STOP_SLOTS] = STOP_PHASE.won; expect(read()).toBe(true);
  });
});
