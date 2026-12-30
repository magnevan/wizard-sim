/** The last fight of "The supper bell" as it is heard (bell-sounds.ts). */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, BELL_PHASE, BELL_SPOT, EV, KIND, MAX_SEATS, NO_INPUT, T, TROLL, bellSite, createWorld, loadRoom, step, trollNow, type World } from '@wizard-sim/sim';
import { A, S, setBell } from '../../sim/src/bell';
import { BellSounds } from '../src/audio/bell-sounds';
import type { Beat } from '../src/audio/set-pieces';
import { seeded } from '../src/audio/variation';

beforeAll(async () => { await loadRoom('bell'); });
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
interface Heard { name: string; aimed?: number; tick: number }
function round(phase: number, fed = false, checkpoint = 'gate'): { w: World; run: (secs: number, each?: () => void) => Heard[] } {
  const w = createWorld(11, 1, { room: 'bell', checkpoint }), s = new BellSounds(seeded(3));
  setBell(w, bellSite(w), phase, { fed });
  return { w, run: (secs, each) => {
    const heard: Heard[] = [];
    for (let t = 0; t < T(secs); t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; w.bodies.downed[0] = 0; each?.(); step(w, still); heard.push(...s.step(w, 1 / 60).map((q: Beat) => ({ name: q.make().name, aimed: q.aimed, tick: w.clock[0] }))); }
    return heard;
  } };
}
const count = (heard: Heard[], name: string): number => heard.filter((q) => q.name === name).length;
/** Seat 0 at the hammer of arch k, with no goblins about. */
const at = (w: World, k: number) => (): void => {
  const b = w.bodies, a = bellSite(w).arches[k];
  for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && [ARCH.swarmer, ARCH.caster, ARCH.shieldbearer, ARCH.firepot, ARCH.brute].includes(b.arch[i])) b.kind[i] = KIND.none;
  b.x[0] = a.x + BELL_SPOT.x; b.y[0] = a.y + BELL_SPOT.y;
};

describe('the supper bell', () => {
  it('has each slow knock heard once, the troll hear them, and its fists announced to whoever stands there', () => {
    const { w, run } = round(BELL_PHASE.gate), heard = [...run(2.2, at(w, 1)), ...run(9, () => { if (trollNow(w)!.does !== TROLL.sniffs) at(w, 1)(); })];
    expect(count(heard.filter((q) => q.tick <= T(2.2)), 'chain:slow')).toBe(3);
    expect(count(heard, 'chain:quick')).toBe(0); expect(count(heard, 'troll:hears')).toBeGreaterThan(0);
    const draws = heard.find((q) => q.name === 'troll:draws')!, fists = heard.find((q) => q.name === 'troll:fists')!;
    expect(draws.aimed).toBe(0); expect(fists.tick).toBeGreaterThan(draws.tick);
  });
  it('has a goblin heard to knock fast, and a wrapped link only to thud', () => {
    const { w, run } = round(BELL_PHASE.gate), far = (): void => { w.bodies.x[0] = 0; w.bodies.y[0] = 24; };
    expect(count(run(8, far), 'chain:quick')).toBeGreaterThan(4);
    const other = round(BELL_PHASE.gate), heard = other.run(2.2, () => { other.w.bell!.state[S.wrapped + 1] = 1; at(other.w, 1)(); });
    expect(count(heard, 'chain:wrapped')).toBe(3); expect(count(heard, 'chain:slow')).toBe(0);
  });
  it('has the tower come down as one sound, and stew thrown and landing', () => {
    const { w, run } = round(BELL_PHASE.yard, false, 'yard'), b = w.bodies, near = (): void => { const s = bellSite(w); b.x[0] = s.tower.x; b.y[0] = s.tower.y + 8; };
    const heard = run(8, near);
    expect(count(heard, 'stew:thrown')).toBeGreaterThan(0); expect(count(heard, 'stew:lands')).toBeGreaterThan(0);
    b.hp[w.bell!.state[S.leg] - 1] = 0; b.hp[w.bell!.state[S.leg + 1] - 1] = 0;
    const falls = run(0.2, near);
    expect(count(falls, 'tower:falls')).toBe(1); expect(count(falls, 'tower:leg')).toBeLessThanOrEqual(1);
  });
  it('has the lids rattle before they run, and one heard as it comes off', () => {
    const { w, run } = round(BELL_PHASE.larder, true, 'larder-fed'), g = bellSite(w).gate;
    const heard = run(25, () => { w.bodies.x[0] = g.x; w.bodies.y[0] = g.y - 7; });
    expect(count(heard, 'lids:shake')).toBeGreaterThan(0);
    const other = round(BELL_PHASE.larder, false, 'larder');
    let off = false;
    expect(count(other.run(9, () => { if (!off && other.w.clock[0] > T(7)) { off = true; other.w.events.length = 0; other.w.bell!.at[A.lid] = 0.01; other.w.bodies.hp[other.w.bell!.state[S.cook] - 1] -= 5; } }), 'lids:off')).toBe(1);
  });
  it('has the troll draw back before it swats at whoever walks into it as it sits', () => {
    const { w, run } = round(BELL_PHASE.larder, true, 'larder-fed'), g = bellSite(w).gate;
    run(30, () => { if (trollNow(w)!.does !== TROLL.licks) { w.bodies.x[0] = g.x; w.bodies.y[0] = g.y - 9; } });
    expect(trollNow(w)!.does).toBe(TROLL.licks);
    const heard = run(8, () => { const t = trollNow(w)!.i; w.bodies.x[0] = w.bodies.x[t]; w.bodies.y[0] = w.bodies.y[t] - 2.3; }), draws = heard.find((q) => q.name === 'troll:draws');
    expect(draws?.aimed).toBe(0); expect(heard.some((q) => q.name === 'troll:fists' && q.tick > draws!.tick)).toBe(true);
  });
  it('says nothing in other rooms, whose notes have the same numbers', () => {
    const w = createWorld(3, 1), s = new BellSounds(seeded(3));
    w.events.push({ tick: 0, kind: 'note', who: -1, x: 0, y: 0, ev: EV.stewLands });
    expect(s.step(w, 1 / 60)).toEqual([]);
  });
});
