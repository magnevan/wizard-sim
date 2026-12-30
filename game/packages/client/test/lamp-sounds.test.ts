/** The lamps' land after dark and by day as it is heard (lamp-sounds.ts): the pack, the deer, and the stag being shot once more. On a land dealt with the story. */
import { describe, expect, it } from 'vitest';
import { ECHO, HOUR, KIND, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, T, WOLVES, echoWays, echoesNow, markerOf, step, type Room, type World } from '@wizard-sim/sim';
import { STOP_SLOTS } from '../../sim/src/trip-stops';
import { kept } from '../../sim/test/kept-land';
import { room } from '../../sim/test/trip-walk';
import { LampSounds } from '../src/audio/lamp-sounds';
import { seeded } from '../src/audio/variation';

const ID = 'landb18fe3d9' as Room, still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const land = (): World => { kept(ID); return room(1, undefined, 3, ID); };
const night = (w: World): void => { w.trip!.far[0] = 0.8; w.day!.pos[0] = HOUR.late; };
/** Seat 0 stands at a spot, unhurt, for `secs`; what is heard, by name. */
function hold(w: World, s: LampSounds, at: { x: number; y: number }, secs: number): string[] {
  const b = w.bodies, heard: string[] = [];
  for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; b.kx[0] = b.ky[0] = 0; step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => q.make().name)); }
  return heard;
}
const count = (heard: string[], name: string): number => heard.filter((n) => n === name).length;

describe('the lamps', () => {
  it('has a pack call once as it finds you, by day and after dark', () => {
    for (const dark of [false, true]) {
      const w = land(), s = new LampSounds(seeded(3)), m = markerOf(w.def, 'road-0-6')!;
      if (dark) night(w); else w.day!.pos[0] = HOUR.clear;
      expect(count(hold(w, s, m, WOLVES.first + 6), 'wolf:howl')).toBe(1);
    }
  });
  it('has the deer heard as they start and run at you after dark, and not by day', () => {
    const w = land(), s = new LampSounds(seeded(3)), by = { x: w.deer!.at[7] + 5, y: w.deer!.at[8] + 4 };
    expect(hold(w, s, by, 3).filter((n) => n.startsWith('deer'))).toEqual([]);
    night(w);
    const heard = hold(w, s, by, 8);
    expect(count(heard, 'deer:starts')).toBeGreaterThan(1);
    expect(count(heard, 'deer:runs')).toBeGreaterThan(1);
  });
  it('has the stag shot again, one shot and one cry a round', () => {
    const w = land(), s = new LampSounds(seeded(3)), town = markerOf(w.def, 'town')!;
    night(w);
    w.trip!.stops[STOPS.findIndex((q) => q.id === 'town') * STOP_SLOTS] = STOP_PHASE.won;
    expect(echoesNow(w, echoWays(w), ECHO.round * 3 + 9).map((e) => e.who)).toContain('stag');
    for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy) w.bodies.kind[i] = KIND.none;
    const heard = hold(w, s, town, ECHO.round);
    expect(count(heard, 'deer:falls')).toBe(1);
    expect(count(heard, 'strike:caster')).toBe(1);
  });
});
