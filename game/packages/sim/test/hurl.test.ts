import { beforeAll, describe, expect, it } from 'vitest';
import { AI, ARCH, HURL, HURLED, KIND, MAX_BODIES, MAX_SEATS, NO_INPUT, T, createWorld, hashWorld, hurlNow, loadRoom, restore, snapshot, spawnEnemy, step, type World } from '../src';

const idle = Array.from({ length: MAX_SEATS }, () => NO_INPUT);
const run = (w: World, until: () => boolean, most = 20): boolean => { for (let n = 0; n < T(most); n++) { step(w, idle); if (until()) return true; } return false; };
const of = (w: World, arch: number): number[] => Array.from({ length: MAX_BODIES }, (_, i) => i).filter((i) => w.bodies.kind[i] === KIND.enemy && w.bodies.arch[i] === arch && w.bodies.hp[i] > 0);
const doing = (w: World, does: number): number => { for (let i = 0; i < MAX_BODIES; i++) if (hurlNow(w, i)?.does === does) return i; return -1; };

/** The fight, noticed, with the wizard as sturdy as it takes. */
function begun(id = 'he-throws'): World {
  const w = createWorld(3, 1, { room: 'challenge', checkpoint: id });
  w.bodies.hp[0] = w.bodies.maxHp[0] = 5000; w.enc.state[2] = 1;
  return w;
}

describe('a brute who throws', () => {
  beforeAll(async () => { await loadRoom('challenge'); });

  it('lifts one beside him and throws it past the wizard, where it lies and then fights on', () => {
    const w = begun(), b = w.bodies, [brute] = of(w, ARCH.brute);
    expect(run(w, () => doing(w, HURLED.held) >= 0)).toBe(true);
    const g = doing(w, HURLED.held);
    expect(run(w, () => hurlNow(w, g)?.does === HURLED.flies, 2)).toBe(true);
    expect(run(w, () => !hurlNow(w, g), 2)).toBe(true);
    const far = (i: number) => Math.hypot(b.x[i] - b.x[brute], b.y[i] - b.y[brute]);
    expect(Math.hypot(b.x[g] - b.x[0], b.y[g] - b.y[0])).toBeLessThan(2);
    expect(far(g)).toBeGreaterThan(far(0));
    expect(b.down[g]).toBeGreaterThan(0);
    expect(run(w, () => !b.down[g] && b.target[g] === 0, 2)).toBe(true);
  });

  it('rests between throws, and throws nobody twice', () => {
    const w = begun(), thrown: number[] = [];
    let last = -Infinity, at = 0, held = -1;
    run(w, () => { at++; const g = doing(w, HURLED.held); if (g >= 0 && g !== held) { expect(at - last).toBeGreaterThan(T(HURL.rest)); expect(thrown).not.toContain(g); thrown.push(g); last = at; } held = g; w.bodies.x[0] = w.starts![0][0]; return false; }, 25);
    expect(thrown.length).toBeGreaterThan(1);
  });

  it('drops who he holds when he is stunned or dies, and one killed in his hand is thrown nowhere', () => {
    for (const end of ['stun', 'dies', 'goblin'] as const) {
      const w = begun(), b = w.bodies, [brute] = of(w, ARCH.brute);
      expect(run(w, () => doing(w, HURLED.held) >= 0)).toBe(true);
      const g = doing(w, HURLED.held);
      run(w, () => false, 0.5);
      if (end === 'stun') b.stun[brute] = T(1); else b.hp[end === 'dies' ? brute : g] = 0;
      run(w, () => false, 0.05);
      expect(doing(w, HURLED.held)).toBe(-1); expect(doing(w, HURLED.flies)).toBe(-1); expect(doing(w, HURLED.throws)).toBe(-1);
      if (end !== 'goblin') expect(b.down[g]).toBeGreaterThan(0);
    }
  });

  it('knows nothing of who had a slot before: one who comes later walks in, and can be thrown', () => {
    for (const when of [HURLED.held, HURLED.flies, HURLED.no] as const) {
      const w = begun(), b = w.bodies, [brute] = of(w, ARCH.brute);
      expect(run(w, () => doing(w, when || HURLED.flies) >= 0)).toBe(true);
      const g = doing(w, when || HURLED.flies);
      if (when === HURLED.no) run(w, () => !hurlNow(w, g), 2);
      b.kind[g] = KIND.none;
      expect(spawnEnemy(w, ARCH.swarmer, b.x[brute] + 9, b.y[brute] - 3)).toBe(g);
      expect(hurlNow(w, g)).toBeNull(); expect(w.hurls!.flown[g]).toBe(0);
      run(w, () => false, 0.1);
      expect(Math.hypot(b.x[g] - b.x[brute], b.y[g] - b.y[brute])).toBeGreaterThan(6);
      expect(doing(w, HURLED.held)).toBe(-1);
    }
  });

  it('a goblin whose wizard is suddenly gone lets its blow go and comes back to him', () => {
    const w = begun(), b = w.bodies, [g] = of(w, ARCH.swarmer);
    w.hurls!.rest.fill(T(60));
    b.x[0] = b.x[g] - 0.8; b.y[0] = b.y[g];
    expect(run(w, () => b.ai[g] === AI.windup, 3)).toBe(true);
    b.x[0] -= 12;
    run(w, () => false, 0.1);
    expect(b.ai[g]).toBe(AI.approach);
  });

  it('is in no other fight, and its state goes with a snapshot', () => {
    expect(begun('on-his-feet').hurls).toBeNull();
    const w = begun();
    run(w, () => doing(w, HURLED.flies) >= 0);
    const kept = snapshot(w), go = (): number => { run(w, () => false, 4); return hashWorld(w); }, once = go();
    restore(w, kept);
    expect(go()).toBe(once);
  });
});
