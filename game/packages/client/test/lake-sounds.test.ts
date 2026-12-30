/** The lake and its Landlord as they are heard (lake-sounds.ts), and his two moments with the brass arm (scene-sounds.ts). */
import { beforeAll, describe, expect, it } from 'vitest';
import { LAKE, LORD, MAX_SEATS, NO_INPUT, T, createWorld, landlordNow, loadRoom, step, type World } from '@wizard-sim/sim';
import { LakeSounds } from '../src/audio/lake-sounds';
import { SceneSounds } from '../src/audio/scene-sounds';
import { seeded } from '../src/audio/variation';

beforeAll(() => loadRoom('lake'));
const count = (heard: string[], name: string): number => heard.filter((n) => n === name).length;
const at = (checkpoint: string): { w: World; s: LakeSounds; scenes: SceneSounds } => ({ w: createWorld(3, 1, { room: 'lake', checkpoint }), s: new LakeSounds(seeded(3)), scenes: new SceneSounds(seeded(3)) });
/** Plays on, unhurt, until `done` or for `secs`; what is heard, by name. */
function run({ w, s, scenes }: ReturnType<typeof at>, secs: number, done: (w: World) => boolean = () => false, aim?: [number, number]): string[] {
  const heard: string[] = [], still = Array.from({ length: MAX_SEATS }, () => (aim ? { ...NO_INPUT, aimX: aim[0], aimY: aim[1] } : NO_INPUT));
  for (let t = 0; t < T(secs); t++) { w.bodies.hp[0] = w.bodies.maxHp[0]; step(w, still); for (const q of [...s.step(w, 1 / 60), ...scenes.step(w)]) heard.push(q.make().name); if (done(w)) break; }
  return heard;
}
const lord = (w: World): number => landlordNow(w)!.does;

describe('the lake', () => {
  it('has a wave told by the bell, piled up and rolled in, and his lane torn open behind it and shut, once each', () => {
    const q = at('start');
    let waved = false;
    const heard = run(q, 15, (w) => { waved ||= lord(w) === LORD.wave; return waved && lord(w) === LORD.wades; });
    expect(waved).toBe(true);
    for (const name of ['church:bell', 'wave:piles', 'wave:rolls', 'lane:opens', 'lane:shuts']) expect([name, count(heard, name)]).toEqual([name, 1]);
    expect(heard.indexOf('church:bell')).toBeLessThan(heard.indexOf('wave:piles'));
  });
  it('has him climb out, swing and dive back in, over bubbles', () => {
    const q = at('church');
    let bubbles = false, climbed = false;
    const heard = run(q, 12, (w) => { bubbles ||= q.s.hums(w, { cx: 14, cy: -20 } as Parameters<LakeSounds['hums']>[1]).some((h) => h.id === 'lake|bubbles'); climbed ||= lord(w) === LORD.drops; return climbed && lord(w) === LORD.under; });
    expect(bubbles).toBe(true);
    for (const name of ['landlord:climbs', 'ram:swing', 'landlord:dives']) expect([name, count(heard, name)]).toEqual([name, 1]);
  });
  it('has the arm in the square heard only while it turns, and its stop', () => {
    const q = at('calm'), b = q.w.bodies, l = { cx: LAKE.square.x, cy: LAKE.square.y } as Parameters<LakeSounds['hums']>[1], turns = (): boolean => q.s.hums(q.w, l).some((h) => h.id.startsWith('lake|arm'));
    b.x[0] = LAKE.square.x + 1.4; b.y[0] = LAKE.square.y;
    run(q, 2, undefined, [0, 10]); expect(turns()).toBe(false);
    run(q, 1, undefined, [10, 0]); expect(turns()).toBe(true);
    expect(count(run(q, 1, undefined, [0, 0]), 'arm:stops')).toBeLessThanOrEqual(1);
  });
  it('has the arm heaved at and torn out, and the lake fall in after it', () => {
    const q = at('start');
    run(q, 3); q.w.bodies.hp[landlordNow(q.w)!.body] = 1; // (as much as a round lets him lose)
    const heard = run(q, 20, (w) => landlordNow(w)!.round === 1);
    expect(count(heard, 'arm:heaves')).toBe(3); expect(count(heard, 'arm:loose')).toBe(1); expect(count(heard, 'lake:floods')).toBe(1);
    expect(heard.indexOf('arm:loose')).toBeLessThan(heard.indexOf('lake:floods'));
  });
  it('has the arm fall when it slips from him', () => {
    const q = at('church');
    run(q, 1); q.w.bodies.hp[landlordNow(q.w)!.body] = 1;
    expect(count(run(q, 20, (w) => landlordNow(w)!.round === 2), 'arm:drops')).toBe(1);
  });
  it('says nothing where there is no lake', () => {
    const w = createWorld(3, 1), s = new LakeSounds(seeded(3));
    expect(s.step(w, 1 / 60)).toEqual([]); expect(s.hums(w, { cx: 0, cy: 0 } as Parameters<LakeSounds['hums']>[1])).toEqual([]);
  });
});
