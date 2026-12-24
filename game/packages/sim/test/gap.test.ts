// When the view may go and look at something (gap.ts): never as somebody is about to be hit, at the quarry's hammer, the armillary's ring and the harbor.
import { describe, expect, it } from 'vitest';
import { ARCH, BAY, KIND, LOOKS, LOOSE, MAX_SEATS, QS, QUARRY, RS, T, bySlab, byRing, byStore, createWorld, hammerLook, hitSoon, lookRound, ringLook, spawnEnemy, step, type World } from '../src';
import { inputs, put } from './ice-play';
import { harbor } from './harbor-play';

const idle = (w: World, s: number, each?: () => void): void => { for (let t = 0; t < T(s); t++) { step(w, inputs({})); each?.(); } };
const world = (checkpoint: string): World => createWorld(5, 1, { room: 'opening', checkpoint });
const well = (w: World): void => { w.bodies.hp[0] = w.bodies.maxHp[0]; };
/** A goblin that is after seat 0, u to its side. */
const after = (w: World, dx: number, arch: number = ARCH.swarmer): number => { const i = spawnEnemy(w, arch, w.bodies.x[0] + dx, w.bodies.y[0], {}); w.bodies.target[i] = 0; return i; };
const gone = (w: World): void => { for (let i = MAX_SEATS; i < w.bodies.kind.length; i++) if (w.bodies.kind[i] === KIND.enemy && w.bodies.target[i] === 0) w.bodies.kind[i] = KIND.none; };

describe('a gap to look in', () => {
  it('is none with a goblin within a step or two, and is one with it far off, held, or after nobody', () => {
    const w = world('quarry'), at = (): boolean => hitSoon(w, w.bodies.x[0], w.bodies.y[0], 30);
    expect(at()).toBe(false);
    const i = after(w, 3);
    expect(at()).toBe(true);
    w.bodies.frozen[i] = 60; expect(at()).toBe(false); w.bodies.frozen[i] = 0;
    w.bodies.target[i] = -1; expect(at()).toBe(false); w.bodies.target[i] = 0;
    w.bodies.x[i] += 9; expect(at()).toBe(false);
    // an archer reaches further
    w.bodies.kind[i] = KIND.none; after(w, 11, ARCH.caster); expect(at()).toBe(true);
  });

  /** Seat 0 where the look begins, a goblin at them for `s` s; when the look began, s, or -1. */
  function begins(w: World, look: () => number | undefined, s: number): number {
    let from = -1, t = 0;
    const [x, y] = [w.bodies.x[0], w.bodies.y[0]];
    after(w, 2);
    // (whatever its blows do to them, they stay where they are)
    idle(w, s + 4, () => { if (t === T(s)) gone(w); well(w); put(w, 0, x, y); t++; if (from < 0 && look() !== undefined) from = t / 60; });
    return from;
  }
  it('has the look at the hammer, the ring and the harbor wait for it, and lets them be after a while', () => {
    const stops: (() => [World, () => number | undefined])[] = [
      () => { const w = world('quarry'); idle(w, 0.1); put(w, 0, ...bySlab(w, [11, 12])); return [w, () => hammerLook(w)]; },
      () => { const w = world('court'); idle(w, 0.1); put(w, 0, ...byRing(w, [-30, 5])); return [w, () => ringLook(w)]; },
      () => { const w = harbor(1, 5, true); put(w, 0, ...byStore(w, [BAY.foot[0], BAY.foot[1] - 16])); return [w, () => lookRound(w)]; },
    ];
    for (const [k, stop] of stops.entries()) {
      const soon = begins(...stop(), 3);
      expect(soon, `${k}: once the goblin is gone`).toBeGreaterThan(2.9);
      expect(soon, `${k}: once the goblin is gone`).toBeLessThan(3.6);
      expect(begins(...stop(), LOOKS.waits + 1), `${k}: too late`).toBe(-1);
    }
  });

  it('holds up nothing but the view: the hammer pounds meanwhile, and the ring\'s first sight is played out without it', () => {
    const q = world('quarry'); idle(q, 0.1); put(q, 0, ...bySlab(q, [11, 12]));
    begins(q, () => hammerLook(q), LOOKS.waits + 1);
    expect(q.quarry!.state[QS.blows]).toBeGreaterThan(1);
    const c = world('court'); idle(c, 0.1); put(c, 0, ...byRing(c, [-30, 5]));
    begins(c, () => ringLook(c), LOOKS.waits + 1); idle(c, LOOSE.look);
    expect(c.ring!.state[RS.look]).toBe(T(LOOSE.look));
      });

  it('has the view on its way back from the hammer before a goblin is at somebody', () => {
    const w = world('quarry'); idle(w, 0.1); put(w, 0, ...bySlab(w, [11, 12])); idle(w, 1.5);
    expect(hammerLook(w)).toBeLessThan(QUARRY.back);
    after(w, 2); step(w, inputs({}));
    expect(hammerLook(w)).toBeGreaterThanOrEqual(QUARRY.back - 0.01);
  });
});
