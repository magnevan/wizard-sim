/** The classes along the roads of the evening class as they are heard (class-sounds.ts): spells about to come, rods filled and gone dark, and the cliff's bell and chalk. */
import { describe, expect, it } from 'vitest';
import { ARCH, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, STOPS, STOP_PHASE, closedNow, createWorld, markerOf, rodNow, step, stopPhase, type Room, type World } from '@wizard-sim/sim';
import { kept } from '../../sim/test/kept-land';
import { ClassSounds } from '../src/audio/class-sounds';
import { seeded } from '../src/audio/variation';

const ID = 'landb1c30afe' as Room;
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
type At = { x: number; y: number };
const land = (): { w: World; s: ClassSounds } => { kept(ID); return { w: createWorld(3, 1, { room: ID, dummies: false }), s: new ClassSounds(seeded(3)) }; };
const of = (w: World, id: string, arch = -1): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => i >= MAX_SEATS && w.bodies.kind[i] === KIND.enemy && w.bodies.hp[i] > 0 && w.trip!.stop[i] === STOPS.findIndex((s) => s.id === id) + 1 && (arch < 0 || w.bodies.arch[i] === arch));
/** Seat 0 stands at a point, whole; what is heard there meanwhile, by name. */
function hold(q: ReturnType<typeof land>, at: At, secs: number, done: () => boolean = () => false): string[] {
  const heard: string[] = [], b = q.w.bodies;
  for (let t = 0; t < secs * 60 && !done(); t++) { b.hp[0] = b.maxHp[0]; b.x[0] = at.x; b.y[0] = at.y; b.downed[0] = 0; step(q.w, still); heard.push(...q.s.step(q.w).map((h) => h.make().name)); }
  return heard;
}
const count = (heard: string[], name: string): number => heard.filter((n) => n === name).length;

describe('a class along the road', () => {
  it('has each spell told beforehand, and an empty rod heard as it is filled', () => {
    const q = land(), { w } = q, at = markerOf(w.def, 'waterclass-5')!; let casts = 0, was = new Set<number>(), filled = false, empty = -1;
    hold(q, { x: at.x, y: at.y + 45 }, 2.5);
    const heard = hold(q, at, 40, () => {
      const them = of(w, 'waterclass', ARCH.pupil), now = new Set(them.filter((i) => w.klass!.cast[i])); for (const g of of(w, 'waterclass', ARCH.grabber)) w.bodies.stun[g] = 9;
      for (const i of now) if (!was.has(i)) casts++; was = now;
      if (empty < 0) empty = them.find((i) => rodNow(w, i)?.left === 0) ?? -1; else filled ||= (rodNow(w, empty)?.left ?? 0) > 0;
      return filled;
    });
    expect(filled).toBe(true); expect(casts).toBeGreaterThan(2);
    expect(Math.abs(count(heard, 'tell:caster:water') - casts)).toBeLessThanOrEqual(1); expect(count(heard, 'rod:fills')).toBeGreaterThan(0); expect(count(heard, 'rod:fills')).toBeLessThan(5);
  });
  it('has its rods go dark once, as it is beaten', () => {
    const q = land(), { w } = q, at = markerOf(w.def, 'waterclass-5')!;
    hold(q, { x: at.x, y: at.y + 45 }, 2.5); hold(q, at, 2);
    const heard = hold(q, at, 20, () => { for (const i of of(w, 'waterclass')) w.bodies.hp[i] = 0; return false; });
    expect(stopPhase(w, 'waterclass')).toBe(STOP_PHASE.won); expect(closedNow(w)).toBeGreaterThan(0); expect(count(heard, 'rods:dark')).toBe(1);
  });
  it('has the bell and the chalk heard on the road under the cliff, and no rod there', () => {
    const q = land(), { w } = q, at = markerOf(w.def, 'cliff')!;
    hold(q, { x: at.x, y: at.y + 45 }, 2.5);
    const heard = hold(q, at, 45, () => (w.klass!.cliff[0] ?? 0) > 60 * 6);
    expect(count(heard, 'class:bell')).toBe(1); expect(count(heard, 'chalk:lands')).toBeGreaterThan(2); expect(count(heard, 'tell:caster:earth')).toBeGreaterThan(0); expect(count(heard, 'rod:fills')).toBe(0);
  });
});
