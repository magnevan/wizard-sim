import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { AI, ARCH, ARCHETYPES, BODY, KIND, MAX_SEATS, NO_INPUT, createWorld, loadRoom, resetTuning, findTunable, spawnEnemy, step, type World } from '../src';
import { FOE_STAGE } from '../src/foes';

/** A wizard in the middle of the foes room and one enemy, for some ticks. */
function play(pace: number, arch: number, x: number, ticks: number, each: (w: World, e: number) => void, moveX = 0): World {
  findTunable('body.pace')!.set(pace);
  const w = createWorld(3, 1, { room: 'foes', dummies: false }), b = w.bodies;
  for (let i = MAX_SEATS; i < b.kind.length; i++) b.kind[i] = KIND.none;
  b.x[0] = b.y[0] = 0; w.enc.state[1] = FOE_STAGE.cult;
  const e = spawnEnemy(w, arch, x, 0);
  for (let t = 0; t < ticks; t++) { b.hp[0] = b.maxHp[0]; w.enc.state[2] = 0; step(w, Array.from({ length: MAX_SEATS }, (_, p) => (p ? NO_INPUT : { ...NO_INPUT, moveX }))); each(w, e); }
  return w;
}
const speed = (w: World, i: number): number => Math.hypot(w.bodies.vx[i], w.bodies.vy[i]);

describe('one pace for all movement (BODY.pace)', () => {
  beforeAll(() => loadRoom('foes'));
  afterEach(() => resetTuning());

  it('slows a wizard and the goblin who runs after them by the same share', () => {
    const top = (pace: number): [number, number] => { let me = 0, it_ = 0; play(pace, ARCH.swarmer, -6, 60, (w, e) => { me = Math.max(me, speed(w, 0)); it_ = Math.max(it_, speed(w, e)); }, 127); return [me, it_]; };
    const [me, its] = top(1), [slowMe, slowIts] = top(0.8);
    expect(me).toBeCloseTo(BODY.walkSpeed, 1);
    expect([slowMe / me, slowIts / its]).toEqual([expect.closeTo(0.8, 2), expect.closeTo(0.8, 2)]);
  });

  it('a charge runs as far, and takes longer', () => {
    const run = (pace: number): [far: number, ticks: number] => {
      const from: [number, number] = [NaN, NaN], to: [number, number] = [NaN, NaN]; let n = 0, over = false;
      play(pace, ARCH.deadKnight, -8, 300, (w, e) => {
        const b = w.bodies;
        if (b.ai[e] === AI.approach && !n) b.aiT[e] = 200; // (rested since its last one)
        if (b.ai[e] === AI.dash && !over) { if (!n++) { b.y[0] = 9; // (out of its way, so that it runs to the end)
          from[0] = b.x[e]; from[1] = b.y[e]; } to[0] = b.x[e]; to[1] = b.y[e]; } else if (n) over = true;
      });
      return [Math.hypot(to[0] - from[0], to[1] - from[1]), n];
    };
    const [far, ticks] = run(1), [slowFar, slowTicks] = run(0.8);
    expect(far).toBeGreaterThan(3);
    expect(slowFar).toBeCloseTo(far, 0);
    expect(slowTicks / ticks).toBeCloseTo(1 / 0.8, 1);
  });

  it('an arrow flies slower by as much, and as far', () => {
    const arrow = (pace: number): { v: number; far: number } => {
      let v = 0, far = 0;
      play(pace, ARCH.caster, -9, 240, (w) => { const m = w.missiles; for (let j = 0; j < m.life.length; j++) if (!v && m.life[j] > 0 && m.owner[j] >= MAX_SEATS) { v = Math.hypot(m.vx[j], m.vy[j]); far = (v * m.life[j]) / 60; } });
      return { v, far };
    };
    const a = arrow(1), slow = arrow(0.8);
    expect(a.v).toBeCloseTo(ARCHETYPES[ARCH.caster].bolt!.speed, 5);
    expect(slow.v / a.v).toBeCloseTo(0.8, 5);
    expect(slow.far).toBeCloseTo(a.far, 0);
  });
});
