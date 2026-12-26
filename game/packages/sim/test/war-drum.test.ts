import { describe, expect, it } from 'vitest';
import { AI, ARCH, FOE_STAGE, KIND, MAX_SEATS, NO_INPUT, T, beater, createWorld, spawnEnemy, startFoes, step, type World } from '../src';
import { DIRECTOR, WAR_DRUM } from '../src/config';

const none = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
/** The test room with a drum at (0, -8), `n` goblins before it, and one wizard at (0, 7) who has health to spare. */
function room(n: number): { w: World; d: number; goblins: number[] } {
  const w = createWorld(7, 1, { room: 'foes' }), b = w.bodies;
  startFoes(w, FOE_STAGE.horn);
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = 0; b.y[0] = 7; b.hp[0] = b.maxHp[0] = 9000;
  const d = spawnEnemy(w, ARCH.wardrum, 0, -8);
  return { w, d, goblins: Array.from({ length: n }, (_, k) => spawnEnemy(w, ARCH.swarmer, k * 1.2 - 1, -7 + (k % 2))) };
}
const until = (w: World, s: number, done: () => boolean): boolean => { for (let k = 0; k < T(s); k++) { step(w, none); if (done()) return true; } return false; };
const goblins = (w: World): number[] => [...w.bodies.kind.keys()].filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === ARCH.swarmer && w.bodies.hp[i] > 0);

describe('the war drum', () => {
  it('is run to and beaten by one goblin, who strikes nobody meanwhile, and calls three more in from off the screen, twice at the most', () => {
    const { w, d, goblins: first } = room(4), b = w.bodies;
    // the goblins hold back from the wizard, so somebody is always free to go
    const back = (): boolean => { b.y[0] = 7; b.x[0] = 0; for (const i of first) if (b.y[i] > 2) b.y[i] = 2; return false; };
    expect(until(w, 12, () => { back(); return beater(w, d) >= 0; })).toBe(true);
    const at = w.clock[0];
    expect(until(w, 12, () => { back(); return goblins(w).length > 4; })).toBe(true);
    expect((w.clock[0] - at) / T(1)).toBeGreaterThan(WAR_DRUM.beats - 1);
    const fresh = goblins(w).filter((i) => !first.includes(i));
    expect(fresh).toHaveLength(3);
    for (const i of fresh) expect(Math.abs(b.x[i] - b.x[0]) > DIRECTOR.viewHalfW || Math.abs(b.y[i] - b.y[0]) > DIRECTOR.viewHalfH).toBe(true);
    until(w, 70, back);
    expect(b.slamX[d]).toBe(2);
    expect(goblins(w)).toHaveLength(10);
  });

  it('starts from the beginning when the one who beats it falls, and is silent for good once it is broken', () => {
    const { w, d } = room(4), b = w.bodies;
    expect(until(w, 14, () => b.grabHp[d] > T(2))).toBe(true);
    const i = beater(w, d);
    b.hp[i] = 0;
    until(w, 0.1, () => false);
    expect(b.grabHp[d]).toBe(0);
    expect(b.ai[d]).toBe(AI.approach);
    b.hp[d] = 0;
    until(w, 25, () => false);
    expect(goblins(w).length).toBeLessThanOrEqual(3);
  });

  it('starts from the beginning when he is thrown off it, and rests by itself after a call', () => {
    const { w, d } = room(4), b = w.bodies;
    expect(until(w, 14, () => b.grabHp[d] > T(2))).toBe(true);
    const i = beater(w, d);
    b.x[i] += 5;
    until(w, WAR_DRUM.off + 0.1, () => { b.vx[i] = b.vy[i] = 0; return false; });
    expect(b.grabHp[d]).toBe(0);
    b.ai[d] = AI.approach; b.slamX[d] = 2; b.aiT[d] = T(1);
    until(w, 1.1, () => false);
    expect(b.aiT[d]).toBe(0);
  });

  it('is left alone with no fight on, and by goblins at blows with a wizard', () => {
    const { w, d } = room(3), b = w.bodies;
    b.kind[0] = KIND.none;
    expect(until(w, 8, () => b.ai[d] === AI.windup)).toBe(false);
    const v = room(2), c = v.w.bodies;
    c.x[0] = 0; c.y[0] = -5;
    const busy = until(v.w, 6, () => { for (const i of v.goblins) if (Math.hypot(c.x[i] - c.x[0], c.y[i] - c.y[0]) > 2) { c.x[i] = c.x[0] + 1; c.y[i] = c.y[0]; } return c.ai[v.d] === AI.windup; });
    expect(busy).toBe(false);
  });
});
