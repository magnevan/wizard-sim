import { beforeAll, describe, expect, it } from 'vitest';
import { CHALLENGES, DOOR, GUARD_POST, KIND, MAX_SEATS, NO_INPUT, PLACES, T, TERRAIN, challengeNow, createWorld, hashWorld, indoorsClip, loadRoom, postNow, restore, snapshot, step, type World } from '../src/index';
import { ARCH } from '../src/archetypes';
import { hitDoor } from '../src/post';
import { spawnEnemy } from '../src/spawn';
import { AI } from '../src/world';

const f = CHALLENGES.find((c) => c.id === 'guard-post')!, [px, py] = PLACES[f.place], still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, secs: number): void => { for (let t = 0; t < T(secs); t++) step(w, still); };
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = px + x; w.bodies.y[s] = py + y; w.bodies.vx[s] = w.bodies.vy[s] = 0; };
const at = (d: number): [number, number] => [f.post!.doors[d][4], f.post!.doors[d][5]];
const world = (players = 1): World => createWorld(7, players, { room: 'challenge', checkpoint: 'guard-post' });
const foes = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy);
const tough = (w: World): void => { w.bodies.hp[0] = w.bodies.maxHp[0] = 1e6; };

beforeAll(async () => { await loadRoom('challenge'); });

describe('the guard post', () => {
  it('has a door that whoever stands by its bar shuts, and opens again after stepping away, and not with somebody in it', () => {
    const w = world(2), is = (): number => w.post!.is[0], doorway = [7.5, 2.3] as const;
    put(w, 12, 2, 1); put(w, ...at(0)); run(w, 0.5); expect(is()).toBe(DOOR.open);
    run(w, 0.6); expect(is()).toBe(DOOR.shut);
    expect(w.walls.owner[w.post!.slot[0]]).toBe(TERRAIN);
    run(w, 3); expect(is()).toBe(DOOR.shut); // (whoever stays there doesn't open it again)
    put(w, 12, -3); run(w, 0.1); put(w, ...at(0)); run(w, 1.1); expect(is()).toBe(DOOR.open);
    put(w, 12, -3); put(w, ...doorway, 1); run(w, 0.1); put(w, ...at(0)); run(w, 2); expect(is()).toBe(DOOR.open);
    put(w, 12, 4, 1); run(w, 0.1); expect(is()).toBe(DOOR.shut);
  });

  it('has shut doors that stop a Blink like its walls, which nothing breaks', () => {
    const w = world(), way = (): number => indoorsClip(w, px + 11, py + 2.3, px + 4, py + 2.3);
    expect(way()).toBe(1);
    put(w, ...at(0)); run(w, 1.2);
    expect(way()).toBeLessThan(0.5);
  });

  it('has doors that a brute breaks in seconds and a goblin hardly marks, and a wizard not at all', () => {
    const w = world(), p = w.post!; put(w, ...at(0)); run(w, 1.2);
    const g = spawnEnemy(w, ARCH.swarmer, px + 3, py + 2), b = spawnEnemy(w, ARCH.brute, px + 3, py);
    hitDoor(w, 0, 100, 0); expect(p.hp[0]).toBe(GUARD_POST.hp);
    hitDoor(w, 0, 100, g); expect(p.hp[0]).toBeCloseTo(GUARD_POST.hp - 15, 9);
    hitDoor(w, 0, 100, b); expect(p.hp[0]).toBeCloseTo(GUARD_POST.hp - 115, 9);
    hitDoor(w, 0, 100, b); expect(p.is[0]).toBe(DOOR.broken);
    expect([...w.walls.type].filter((_, k) => k === p.slot[0])).toEqual([0]);
    put(w, 12, -3); run(w, 0.1); put(w, ...at(0)); run(w, 1.5); expect(p.is[0]).toBe(DOOR.broken);
  });

  it('lets brutes through to the door past the crowd before it, so hiding behind both is no way to win', () => {
    const w = world(); tough(w);
    put(w, ...at(0)); run(w, 1.2); put(w, ...at(1)); run(w, 1.2); put(w, 25, 2);
    w.enc.state[2] = 1;
    let broke = 0, second = 0;
    for (let s = 0; s < 100 && !second; s++) { run(w, 1); if (!broke && w.post!.is[0] === DOOR.broken) broke = s; if (w.post!.is[1] === DOOR.broken) second = s; }
    expect(broke).toBeGreaterThan(30); expect(second).toBeGreaterThan(broke); expect(second).toBeLessThan(95);
  });

  it('keeps a brute\'s slam on its own side of a shut door', () => {
    const hurt = (shut: boolean): number => {
      const w = world(), b = w.bodies; put(w, ...at(0)); if (shut) { run(w, 1.2); expect(w.post!.is[0]).toBe(DOOR.shut); }
      tough(w); put(w, 8.6, 2.3); const i = spawnEnemy(w, ARCH.brute, px + 6.2, py + 2.3); let lost = 0;
      for (let t = 0; t < T(4) && (!shut || w.post!.is[0] === DOOR.shut); t++) { const was = b.hp[0]; step(w, still); put(w, 8.6, 2.3); b.x[i] = px + 6.2; b.y[i] = py + 2.3; lost += was - b.hp[0]; }
      return lost;
    };
    expect(hurt(false)).toBeGreaterThan(0);
    expect(hurt(true)).toBe(0);
  });

  it('has a hatch that rattles first, and lets them out one after another in the middle room', () => {
    const w = world(); tough(w); put(w, 25, 2);
    // (all before it have come, and are gone)
    for (const i of foes(w)) w.bodies.kind[i] = 0;
    const k = f.groups.findIndex((g) => g.hatch); w.enc.state[1] |= ((1 << k) - 1) << 8; w.enc.state[2] = T(1);
    run(w, 1); expect(postNow(w)).toMatchObject({ open: false }); expect(postNow(w)!.rattles).toBeGreaterThan(0.5); expect(foes(w)).toHaveLength(0); expect(challengeNow(w)!.over).toBeUndefined();
    run(w, GUARD_POST.rattles - 0.9); expect(foes(w)).toHaveLength(1);
    const [i] = foes(w); expect(Math.hypot(w.bodies.x[i] - px - f.post!.hatch[0], w.bodies.y[i] - py - f.post!.hatch[1])).toBeLessThan(1.5); expect(w.bodies.ai[i]).not.toBe(AI.windup);
    run(w, f.groups[k].who.length * GUARD_POST.every); expect(foes(w)).toHaveLength(f.groups[k].who.length);
  });

  it('is won when help comes, whoever still stands', () => {
    const w = world(); tough(w); put(w, 25, 2);
    w.enc.state[2] = 1; w.post!.n[0] = T(f.post!.help - 1);
    run(w, 0.8); expect(challengeNow(w)!.over).toBeUndefined();
    run(w, 0.4); expect(challengeNow(w)!.over).toBe('won');
  });

  it('goes on the same from a snapshot, with a door shut and the hatch astir', () => {
    const w = world(2); put(w, ...at(0)); run(w, 1.5); w.enc.state[2] = T(61); run(w, 3);
    const other = world(2); restore(other, snapshot(w));
    run(w, 5); run(other, 5);
    expect(hashWorld(other)).toBe(hashWorld(w));
  });
});
