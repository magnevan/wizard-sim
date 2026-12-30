/** The land stories as they are heard: the chief in his chair (job-sounds.ts) and the yoke with its roots (furrow-sounds.ts). */
import { describe, expect, it } from 'vitest';
import { ARCH, CHAIR_PHASE, KIND, MAX_SEATS, NO_INPUT, STOPS, T, THING, YOKE_PHASE, chairNow, createWorld, furrowSite, giveThing, markerOf, moveThing, oxNow, step, thingOf, yokeNow, type Room, type World } from '@wizard-sim/sim';
import { registerRoom, ROOMS } from '../../sim/src/world';
import { FURROW_SOUNDS, FurrowSounds } from '../src/audio/furrow-sounds';
import { JobSounds } from '../src/audio/job-sounds';
import { SceneSounds } from '../src/audio/scene-sounds';
import type { Beat } from '../src/audio/set-pieces';
import { StagSounds } from '../src/audio/stag-sounds';
import { seeded } from '../src/audio/variation';

const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const names = (beats: Beat[]): string[] => beats.map((q) => q.make().name);

describe('the chief in his chair', () => {
  const ID = 'landb1000031' as Room;
  /** Seat 0 stands at (x, y), unhurt, for `secs`; what is heard, by name. */
  const hold = (w: World, s: JobSounds, x: number, y: number, secs: number): string[] => {
    const b = w.bodies, heard: string[] = [];
    for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; b.x[0] = x; b.y[0] = y; b.stun[0] = b.down[0] = 0; step(w, still); heard.push(...names(s.step(w)), ...names(scenes.step(w))); }
    return heard;
  };
  const scenes = new SceneSounds(seeded(3));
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
    const down = hold(w, s, x, y, 6);
    expect(chairNow(w)!.phase).toBe(CHAIR_PHASE.down);
    expect(down.filter((n) => n === 'pole:drops' || n === 'chair:falls')).toEqual(['pole:drops', 'chair:falls']);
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
    // he strains on, his hooves slipping, and nothing new happens
    expect(run(2).filter((n) => !n.startsWith('thorns') && n !== 'ox:step')).toEqual([]);
    const roots = (): number[] => [...b.kind.keys()].filter((i) => b.kind[i] === KIND.enemy && b.arch[i] === ARCH.yokeRoot);
    const before = yokeNow(w)!.roots.length;
    for (const i of roots()) b.hp[i] = 0;
    expect(run(0.5).filter((n) => n === 'root:snap')).toHaveLength(1);
    expect(yokeNow(w)!.roots.length).toBe(before - 1);
  });
  it('is heard as the last roots take him at the door, once', () => {
    const w = createWorld(11, 1, { room: 'furrow', checkpoint: 'yoke-3' }), s = new FurrowSounds(seeded(3)), hook = markerOf(w.def, 'hook-0')!, b = w.bodies;
    const go = (secs: number): string[] => { const heard: string[] = []; for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy && b.arch[i] !== ARCH.yoke) b.kind[i] = KIND.none; step(w, still); heard.push(...names(s.step(w, 1 / 60))); } return heard; };
    go(3);
    moveThing(w, thingOf(w, THING.bell)!.k, hook.x, hook.y, true);
    expect(go(25).filter((n) => n === 'root:bite')).toHaveLength(1);
  });
});

describe('the ox', () => {
  it('is heard as he walks, by the ground he covers', () => {
    const w = createWorld(11, 1, { room: 'furrow' }), s = new FurrowSounds(seeded(3)), b = w.bodies;
    w.yoke = null;
    const run = (secs: number): { heard: string[]; went: number } => { const heard: string[] = [], from = oxNow(w)!.went; for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none; step(w, still); heard.push(...names(s.step(w, 1 / 60))); } return { heard, went: oxNow(w)!.went - from }; };
    run(4);
    const o = oxNow(w)!, turn = o.face * Math.PI * 2;
    moveThing(w, thingOf(w, THING.bell)!.k, o.chest[0] + Math.cos(turn) * 16, o.chest[1] + Math.sin(turn) * 16);
    const { heard, went } = run(6);
    expect(went).toBeGreaterThan(4);
    expect(Math.abs(heard.filter((n) => n === 'ox:step').length - went / FURROW_SOUNDS.stride)).toBeLessThan(1.5);
  });
});

describe('the bell of the ox', () => {
  it('clonks as it is carried, by the ground it covers, and as it is taken and put down; it is still while it lies', () => {
    const w = createWorld(11, 1, { room: 'furrow' }), s = new FurrowSounds(seeded(3)), b = w.bodies, k = thingOf(w, THING.bell)!.k;
    w.yoke = null;
    const run = (secs: number, vx = 0): string[] => { const heard: string[] = []; for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; b.x[0] += vx / 60; for (let i = MAX_SEATS; i < b.kind.length; i++) if (b.kind[i] === KIND.enemy) b.kind[i] = KIND.none; step(w, still); heard.push(...names(s.step(w, 1 / 60)).filter((n) => n.startsWith('ox:bell'))); } return heard; };
    expect(run(2)).toEqual([]);
    giveThing(w, k, 0);
    expect(run(1)).toEqual(['ox:bell-set']);
    const from = b.x[0], heard = run(4, 5), went = b.x[0] - from;
    expect(went).toBeGreaterThan(8); expect(new Set(heard)).toEqual(new Set(['ox:bell-walks']));
    expect(heard.length).toBeGreaterThanOrEqual(Math.floor(went / (FURROW_SOUNDS.clonks + FURROW_SOUNDS.more)) - 1); expect(heard.length).toBeLessThanOrEqual(went / FURROW_SOUNDS.clonks + 1);
    moveThing(w, k, b.x[0], b.y[0]);
    expect(run(1)).toEqual(['ox:bell-set']);
  });
});

describe('the antlers', () => {
  it('are heard as they come off the shaman, and not when they are put back on him', () => {
    const w = createWorld(7, 1, { room: 'stag', checkpoint: 'start' }), s = new StagSounds(seeded(3)), t = thingOf(w, THING.antlers);
    if (!t) throw new Error('no antlers in the room');
    const on = (fixed: boolean): string[] => { moveThing(w, t.k, t.x, t.y, fixed); return names(s.step(w)); };
    on(true);
    expect(on(false)).toContain('antlers:fall');
    expect(on(true)).not.toContain('antlers:fall');
  });
});
