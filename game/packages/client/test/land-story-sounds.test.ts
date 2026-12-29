/** The land stories as they are heard: the chief in his chair (job-sounds.ts) and the yoke with its roots (furrow-sounds.ts). */
import { describe, expect, it } from 'vitest';
import { ARCH, CHAIR_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, T, THING, YOKE_PHASE, chairNow, createWorld, furrowSite, markerOf, moveThing, step, thingOf, yokeNow, type Room, type World } from '@wizard-sim/sim';
import { registerRoom, ROOMS } from '../../sim/src/world';
import { FurrowSounds } from '../src/audio/furrow-sounds';
import { JobSounds } from '../src/audio/job-sounds';
import type { Beat } from '../src/audio/set-pieces';
import { seeded } from '../src/audio/variation';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const names = (beats: Beat[]): string[] => beats.map((q) => q.make().name);

describe('the chief in his chair', () => {
  const ID = 'landb1000031' as Room;
  /** Seat 0 stands at (x, y), unhurt, for `secs`; what is heard, by name. */
  const hold = (w: World, s: JobSounds, x: number, y: number, secs: number): string[] => {
    const b = w.bodies, heard: string[] = [];
    for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; b.x[0] = x; b.y[0] = y; b.stun[0] = b.down[0] = 0; step(w, still); heard.push(...names(s.step(w))); }
    return heard;
  };
  it('grunts with each ham, crashes down once and is heaved up again', () => {
    createWorld(3, 1, { room: 'trip' as Room, dummies: false });
    const def = ROOMS['trip' as Room];
    registerRoom(ID, { ...def, id: ID, markers: [...def.markers, { ...def.markers.find((m) => m.id === 'fire')!, id: 'tale-chief' }] });
    const w = createWorld(3, 1, { room: ID, dummies: false }), s = new JobSounds(seeded(3)), b = w.bodies, camp = markerOf(w.def, STOPS.find((q) => q.id === 'camp')!.at)!;
    hold(w, s, camp.x, camp.y - 60, 2);
    const at = chairNow(w)!, x = at.x, y = at.y + 9;
    const threw = hold(w, s, x, y, 5).filter((n) => n.startsWith('strike')).length;
    expect(threw).toBeGreaterThan(0);
    for (const i of chairNow(w)!.bearers) if (i >= 0) b.hp[i] = 0;
    const down = hold(w, s, x, y, 3);
    expect(chairNow(w)!.phase).toBe(CHAIR_PHASE.down);
    expect(down.filter((n) => n === 'chair:falls')).toHaveLength(1);
    let up: string[] = [];
    for (let t = 0; t < 40 && chairNow(w)?.phase === CHAIR_PHASE.down; t++) up = [...up, ...hold(w, s, x, y, 1)];
    expect(up.filter((n) => n === 'chair:up')).toHaveLength(1);
  });
});

describe('the yoke', () => {
  it('is heard as its roots go down, draw tight and are cut, and not while nothing changes', () => {
    const w = createWorld(11, 1, { room: 'furrow', checkpoint: 'yoke' }), s = new FurrowSounds(seeded(3)), b = w.bodies, mid = furrowSite(w).mid;
    const quiet = (): void => { for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && ![ARCH.yoke, ARCH.yokeRoot, ARCH.fern].includes(b.arch[i] as never)) b.kind[i] = KIND.none; };
    const run = (secs: number): string[] => { const heard: string[] = []; for (let t = 0; t < T(secs); t++) { step(w, still); quiet(); heard.push(...names(s.step(w, 1 / 60))); } return heard; };
    const begins = run(4);
    expect(yokeNow(w)!.phase).toBe(YOKE_PHASE.fights);
    expect(begins.filter((n) => n === 'root:bite')).toHaveLength(1);
    const bell = thingOf(w, THING.bell)!.k;
    moveThing(w, bell, mid.x - 17, mid.y);
    const pulls = [...begins, ...run(8)]; // (he may lean on one before the bell calls him)
    expect(pulls.filter((n) => n === 'root:taut').length).toBeGreaterThanOrEqual(1);
    expect(pulls.filter((n) => n === 'root:taut').length).toBeLessThanOrEqual(2);
    const roots = (): number[] => [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy && b.arch[i] === ARCH.yokeRoot);
    const before = yokeNow(w)!.roots.length;
    for (const i of roots()) b.hp[i] = 0;
    expect(run(0.5).filter((n) => n === 'root:snap')).toHaveLength(1);
    expect(yokeNow(w)!.roots.length).toBe(before - 1);
  });
});
