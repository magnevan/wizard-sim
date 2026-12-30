/** The war as it is heard: the wagon of ice, its walls, the gate and the shields (war-sounds.ts). */
import { beforeAll, describe, expect, it } from 'vitest';
import { ARCH, EL, KIND, MAX_SEATS, NO_INPUT, N_EL, SIDE, SLEDGE_DOES, T, createWorld, loadRoom, moment, setIce, step, warNow, type World } from '@wizard-sim/sim';
import { applyHit } from '../../sim/src/hit';
import { WarSounds, toldByWar } from '../src/audio/war-sounds';
import { seeded } from '../src/audio/variation';

beforeAll(async () => { await loadRoom('sledge'); });
const still = Array.from({ length: MAX_SEATS }, () => NO_INPUT), now = (w: World) => warNow(w)!;
const count = (heard: string[], name: string): number => heard.filter((n) => n === name).length;
function begin(checkpoint: string) {
  const w = createWorld(3, 1, { room: 'sledge', checkpoint }), s = new WarSounds(seeded(3)), b = w.bodies, heard: string[] = [];
  /** Plays on, unhurt, until `done` or for `secs`; what is heard, by name. */
  const run = (secs: number, done: (w: World) => boolean = () => false): string[] => {
    const from = heard.length;
    for (let t = 0; t < T(secs); t++) { b.hp[0] = b.maxHp[0]; step(w, still); heard.push(...s.step(w, 1 / 60).map((q) => q.make().name)); if (done(w)) break; }
    return heard.slice(from);
  };
  return { w, s, run };
}
const wagon = () => { const g = begin('wagon'); g.run(12, (w) => !moment(w) && now(w).t > 1); return g; };
const west = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.iceWall && w.bodies.x[i] - now(w).x < -1);
const hit = (w: World, el: number): void => { const e = new Uint8Array(N_EL); e[el - 1] = 1; for (const i of west(w)) applyHit(w, i, e, 0, { scale: 1, heal: false, scald: false, freeze: false, source: 0, dirX: 0, dirY: -1, push: 0, spell: true }); };

describe('the war', () => {
  it('has the wagon heard once as it sets off, once as it rams the gate, and then as it is hauled up', () => {
    const { w, s, run } = wagon();
    const down = run(40, (v) => now(v).does === SLEDGE_DOES.stuck);
    expect(count(down, 'war:slides')).toBe(1);
    expect(down.filter((n) => n.startsWith('gate:'))).toHaveLength(1);
    run(20, (v) => now(v).does === SLEDGE_DOES.hauled);
    const { x, y } = now(w);
    expect(s.hums(w, { cx: x, cy: y } as Parameters<WarSounds['hums']>[1]).map((h) => h.plan().name)).toContain('war:hauled');
  });
  it('has its ice heard to crack under Earth and to melt under Fire', () => {
    const { w, s, run } = wagon(), here = { cx: now(w).x, cy: now(w).y } as Parameters<WarSounds['hums']>[1];
    setIce(w, SIDE.west, 1); run(0.1);
    hit(w, EL.earth);
    expect(count(run(0.05), 'ice:cracks')).toBe(1);
    expect(s.hums(w, here).map((h) => h.id)).not.toContain('war|melts');
    hit(w, EL.fire);
    expect(count(run(0.05), 'ice:cracks')).toBe(0);
    expect(s.hums(w, here).map((h) => h.id)).toContain('war|melts');
  });
  it('has no melting heard as a weapon chips the ice, but does as a small flame stays on it', () => {
    const { w, s, run } = wagon(), here = { cx: now(w).x, cy: now(w).y } as Parameters<WarSounds['hums']>[1], hums = (): string[] => s.hums(w, here).map((h) => h.id);
    setIce(w, SIDE.west, 1); run(0.5);
    setIce(w, SIDE.west, 0.98); run(0.5);
    setIce(w, SIDE.west, 0.96); run(0.1);
    expect(hums()).not.toContain('war|melts');
    setIce(w, SIDE.west, 0.95); run(0.1);
    expect(hums()).toContain('war|melts');
  });
  it('has the gate heard to break once, however often it is rammed after that', () => {
    const { run } = wagon(), heard = run(170);
    expect(count(heard, 'gate:breaks')).toBe(1);
    expect(count(heard, 'gate:bumps')).toBeGreaterThan(0);
  });
  it('has a whole side of it heard once as it falls, and its splinters add nothing', () => {
    const { w, s, run } = wagon();
    setIce(w, SIDE.west, 0.02); run(0.1);
    hit(w, EL.earth); step(w, still);
    expect(s.step(w, 1 / 60).map((q) => q.make().name)).toEqual(['ice:falls']);
    const splinters = w.events.filter((e) => e.kind === 'burst' && e.look === EL.ice);
    for (const e of splinters) expect(toldByWar(w, e)).toBe(true);
  });
  it('has the shields heard in step while they are', () => {
    const { w, s, run } = begin('start');
    w.bodies.y[0] -= 12;
    run(20, (v) => now(v).marching > 0 && !moment(v)); run(1);
    const b = w.bodies, i = b.kind.findIndex((k, n) => n >= MAX_SEATS && k === KIND.enemy && b.arch[n] === ARCH.shieldbearer);
    expect(s.hums(w, { cx: b.x[i], cy: b.y[i] } as Parameters<WarSounds['hums']>[1]).map((h) => h.id)).toContain('war|march');
  });
});
