import { beforeAll, describe, expect, it } from 'vitest';
import { CHALLENGES, DOOR, GUARD_POST, KIND, MAX_SEATS, NO_INPUT, PLACES, T, TERRAIN, challengeNow, createWorld, fallsBack, hashWorld, indoorsClip, loadRoom, postNow, quantize, restore, snapshot, step, type World } from '../src/index';
import { ARCH } from '../src/archetypes';
import { hitDoor } from '../src/post';
import { spawnEnemy } from '../src/spawn';
import { AI } from '../src/world';

const f = CHALLENGES.find((c) => c.id === 'guard-post')!, [px, py] = PLACES[f.place], still = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, secs: number): void => { for (let t = 0; t < T(secs); t++) step(w, still); };
const put = (w: World, x: number, y: number, s = 0): void => { w.bodies.x[s] = px + x; w.bodies.y[s] = py + y; w.bodies.vx[s] = w.bodies.vy[s] = 0; };
const world = (players = 1): World => createWorld(7, players, { room: 'challenge', checkpoint: 'guard-post' });
const foes = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy);
const tough = (w: World): void => { w.bodies.hp[0] = w.bodies.maxHp[0] = 1e6; };

beforeAll(async () => { await loadRoom('challenge'); });

describe('the guard post', () => {
  /** Seat s walks for so many s; how far it got, in the fight's own u. */
  const walk = (w: World, secs: number, mx: number, my = 0, s = 0): number => { for (let t = 0; t < T(secs); t++) step(w, still.map((q, k) => (k === s ? quantize({ ...q, moveX: 127 * mx, moveY: 127 * my }) : q))); return w.bodies.x[s] - px; };

  it('has shut doors that a wizard walks through inward and not back, once the fight is on', () => {
    const w = world(2); w.enc.state[2] = 1; tough(w); run(w, 0.1);
    for (const i of foes(w)) w.bodies.hp[i] = 0;
    expect([...w.post!.is]).toEqual([DOOR.shut, DOOR.shut, DOOR.none, DOOR.none]); expect(w.walls.owner[w.post!.slot[0]]).toBe(TERRAIN);
    put(w, 5, 2.3); put(w, 2, -3, 1);
    const jumps: number[] = []; let was = 5;
    for (let t = 0; t < 60; t++) { const x = walk(w, 1 / 60, 1); jumps.push(x - was); was = x; }
    expect(was).toBeGreaterThan(9); expect(Math.max(...jumps)).toBeLessThan(0.3); // (no jump in the doorway)
    expect(walk(w, 2, -1)).toBeGreaterThan(8);
    put(w, 7.55, 2.3); expect(walk(w, 1, -1)).toBeGreaterThan(8); // (not even from just past its middle)
    expect(w.post!.is[0]).toBe(DOOR.shut);
  });

  it('is not left again by a knock or a Retreat', () => {
    for (const from of [7.6, 8.2, 9, 11]) for (const v of [10, 20, 30, 36]) {
      const w = world(); w.enc.state[2] = 1; tough(w); run(w, 0.1); for (const i of foes(w)) w.bodies.hp[i] = 0;
      put(w, from, 2.3); w.bodies.kx[0] = -v; run(w, 0.8);
      expect(w.bodies.x[0] - px, `from ${from} at ${v}`).toBeGreaterThan(7.5);
    }
  });

  it('lets a wizard back out while they make ready', () => {
    const w = world(); put(w, 10, 2.3); expect(walk(w, 1, -1)).toBeLessThan(6);
  });

  it('keeps out whoever is at a wizard\'s heels', () => {
    const w = world(), b = w.bodies; tough(w); w.enc.state[2] = 1; put(w, 4, 2.3); run(w, 0.1);
    for (const i of foes(w)) b.hp[i] = 0;
    const mine = [0, 1, 2, 3, 4].map((k) => spawnEnemy(w, ARCH.swarmer, px + 3, py + 0.5 + k * 0.9));
    walk(w, 2.5, 1);
    expect(b.x[0] - px).toBeGreaterThan(10); expect(w.post!.is[0]).toBe(DOOR.shut);
    expect(mine.filter((i) => b.x[i] > px + 7.5)).toEqual([]);
  });

  it('has no furniture that holds a brute off a wizard who stands beside it', () => {
    const held: string[] = [];
    for (const [x, y, from] of [[-4, 6, 4], [-4.2, 6.2, 6], [0.8, 6, -5], [0.8, 6.3, -4.5], [5, -6, -4], [-5.3, -6, 6], [-0.3, -6, 5.5], [10.5, 6, 17], [15.8, 6, 9], [22.2, 6.2, 20], [24.2, 6, 20], [14, -6, 9]]) for (const fy of from === 20 ? [4.5] : [y, y - Math.sign(y) * 1.5]) { // (20 is where the straw is)
      const w = world(), b = w.bodies; w.enc.state[2] = 1; tough(w); put(w, x, y); run(w, 0.1);
      for (const i of foes(w)) b.hp[i] = 0;
      spawnEnemy(w, ARCH.brute, px + from, py + fy); const hp = b.hp[0];
      for (let t = 0; t < T(12) && b.hp[0] >= hp; t++) { put(w, x, y); step(w, still); } // (the next group comes at 16 s)
      if (b.hp[0] >= hp) held.push(`${x},${y} from ${from},${fy}`);
    }
    expect(held).toEqual([]);
  }, 60000);

  it('has shut doors that stop a Blink and every spell like its walls', () => {
    const w = world(), way = (): number => indoorsClip(w, px + 4, py + 2.3, px + 11, py + 2.3);
    expect(way()).toBeLessThan(0.5);
    hitDoor(w, 0, 1e3, spawnEnemy(w, ARCH.brute, px + 3, py)); expect(way()).toBe(1);
  });

  it('has doors that a brute breaks in a few blows and a goblin in many, and a wizard not at all', () => {
    const w = world(), p = w.post!, hp = GUARD_POST.slipHp, g = spawnEnemy(w, ARCH.swarmer, px + 3, py + 2), b = spawnEnemy(w, ARCH.brute, px + 3, py);
    hitDoor(w, 0, 20, 0); expect(p.hp[0]).toBe(hp);
    hitDoor(w, 0, 20, g); expect(p.hp[0]).toBeCloseTo(hp - 10, 9);
    hitDoor(w, 0, 20, b); expect(p.hp[0]).toBeCloseTo(hp - 30, 9);
    hitDoor(w, 0, 100, b); expect(p.is[0]).toBe(DOOR.broken); expect(w.walls.type[p.slot[0]]).toBe(0);
    put(w, 10, 2.3); tough(w); w.enc.state[2] = 1; expect(walk(w, 1, -1)).toBeLessThan(6.5); // (and then the way is open to everybody)
  });

  it('is not won by hiding behind both doors, and each of them still buys some seconds', () => {
    const w = world(); tough(w); put(w, 25, 2); w.enc.state[2] = 1;
    const broke = [0, 0];
    for (let s = 1; s < 80 && !broke[1]; s++) { run(w, 1); for (const d of [0, 1]) if (!broke[d] && w.post!.is[d] === DOOR.broken) broke[d] = s; }
    expect(broke[0]).toBeGreaterThan(10); expect(broke[1] - broke[0]).toBeGreaterThan(6); expect(broke[1]).toBeLessThan(50); expect(broke[1]).toBeGreaterThan(0);
  });

  it('keeps a brute\'s slam on its own side of a shut door', () => {
    const hurt = (shut: boolean): number => {
      const w = world(), b = w.bodies; w.enc.state[2] = 1; run(w, 0.1); for (const i of foes(w)) b.hp[i] = 0; tough(w);
      const i = spawnEnemy(w, ARCH.brute, px + 6.2, py + 2.3); if (!shut) hitDoor(w, 0, 1e3, i);
      let lost = 0;
      for (let t = 0; t < T(4) && (!shut || w.post!.is[0] === DOOR.shut); t++) { put(w, 8.6, 2.3); b.x[i] = px + 6.2; b.y[i] = py + 2.3; const was = b.hp[0]; step(w, still); lost += was - b.hp[0]; }
      return lost;
    };
    expect(hurt(false)).toBeGreaterThan(0);
    expect(hurt(true)).toBe(0);
  });

  it('says to fall back to whoever is losing a room with a whole door behind it, and to nobody else', () => {
    const w = world(); tough(w); w.enc.state[2] = 1; put(w, 2, 0); run(w, 0.1); for (const i of foes(w)) w.bodies.hp[i] = 0; run(w, 0.1);
    expect(fallsBack(w, 0)).toBe(false); expect(fallsBack(w, 1)).toBe(false);
    for (let k = 0; k < 6; k++) spawnEnemy(w, ARCH.swarmer, px - 1, py - 3 + k);
    expect(fallsBack(w, 0)).toBe(true);
    for (const i of foes(w)) { w.bodies.x[i] = px + 6.5; w.bodies.y[i] = py + 2; } put(w, 9, 2.3); expect(fallsBack(w, 0)).toBe(false); // (they are behind a shut door)
    hitDoor(w, 0, 1e3, foes(w)[0]); expect(fallsBack(w, 0)).toBe(true);
    put(w, 23, 0); expect(fallsBack(w, 0)).toBe(false);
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

  it('goes on the same from a snapshot, with a wizard in a doorway and the hatch astir', () => {
    const w = world(2); put(w, 7.6, 2.3); run(w, 0.1); w.enc.state[2] = T(61); run(w, 3);
    const other = world(2); restore(other, snapshot(w));
    run(w, 5); run(other, 5);
    expect(hashWorld(other)).toBe(hashWorld(w));
  });
});
