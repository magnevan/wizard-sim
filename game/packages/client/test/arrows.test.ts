/** The archers' arrows (view3d/fx/arrows.ts): what draws them, how each ends, and that a rewind forgets an end. */
import { beforeAll, describe, expect, test } from 'vitest';
import { ARCH, KIND, MAX_SEATS, MISSILE, NO_INPUT, createWorld, loadRoom, looseArrow, restore, snapshot, spawnEnemy, step, type World } from '@wizard-sim/sim';
import type { InstancedMesh } from 'three';
import { ArrowsFx, endOf } from '../src/view3d/fx/arrows';
import { shotKind } from '../src/view3d/fx/weapons';

const IDLE = Array.from({ length: MAX_SEATS }, () => NO_INPUT);

/** An archer at (0, -3) that has just loosed south, wizard 0 at (x, 3). */
function loosed(x: number): { w: World; j: number } {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  w.bodies.x[0] = x; w.bodies.y[0] = 3;
  const a = spawnEnemy(w, ARCH.caster, 0, -3, {});
  looseArrow(w, a, 0, 1, 20);
  return { w, j: w.missiles.alive.indexOf(1) };
}
/** Steps until slot j's arrow has ended. */
function toEnd(w: World, j: number, each: (w: World) => void = () => {}): void {
  for (let k = 0; k < 200 && w.missiles.alive[j]; k++) { step(w, IDLE); each(w); }
  expect(w.missiles.alive[j]).toBe(0);
}

describe('arrows', () => {
  beforeAll(() => loadRoom('sanctum'));

  test('an archer looses an arrow, which no weapon look draws', () => {
    const { w, j } = loosed(0);
    expect(w.missiles.type[j]).toBe(MISSILE.arrow);
    expect(shotKind(w, j)).toBe(0);
  });

  /** What the view shows of the world now: [arrows, splinters]. */
  const shown = (fx: ArrowsFx, w: World): number[] => { fx.update(w, w.clock[0] / 60, 0); return fx.meshes.children.map((m) => (m as InstancedMesh).count); };
  /** The view over a loosed arrow, stepped until it has ended. */
  function seen(x: number, set: (w: World, j: number) => void = () => {}): { w: World; j: number; fx: ArrowsFx } {
    const { w, j } = loosed(x), fx = new ArrowsFx(() => 0);
    set(w, j);
    fx.afterStep(w);
    toEnd(w, j, (s) => fx.afterStep(s));
    return { w, j, fx };
  }

  test('splinters on a body it hurt, one it killed too', () => {
    const a = seen(0);
    expect(shown(a.fx, a.w)).toEqual([0, 7]);
    // sent back at a goblin with a sliver of health
    const b = seen(6, (w, j) => {
      const g = spawnEnemy(w, ARCH.swarmer, 0, -1, {});
      w.bodies.hp[g] = 1; w.missiles.owner[j] = 0;
    });
    expect(b.w.bodies.kind[b.w.missiles.lastHit[b.j]]).toBe(KIND.none);
    expect(shown(b.fx, b.w)).toEqual([0, 7]);
  });

  test('stands in the ground at the end of its flight; swept away without a word, it is knocked off', () => {
    const a = seen(6, (w, j) => { w.missiles.life[j] = 20; });
    expect(shown(a.fx, a.w)).toEqual([1, 0]);
    const { w, j } = loosed(6), fx = new ArrowsFx(() => 0);
    fx.afterStep(w);
    w.missiles.alive[j] = 0;
    step(w, IDLE); fx.afterStep(w);
    expect(shown(fx, w)).toEqual([1, 0]);
    expect(endOf(w, 0, 0, { owner: 0, r: 0.28, until: 99 })).toBe('knocked');
    expect(endOf(w, 0, 0, { owner: 0, r: 0.28, until: 0 })).toBe('ground');
    expect(endOf(w, 999, 0, { owner: 0, r: 0.28, until: 99 })).toBe(null);
  });

  test('turned round by a Mirror it flies on, an arrow still', () => {
    const { w, j } = loosed(6), fx = new ArrowsFx(() => 0);
    fx.afterStep(w);
    for (let k = 0; k < 5; k++) { step(w, IDLE); fx.afterStep(w); }
    w.missiles.vy[j] *= -1; w.missiles.owner[j] = 0; fx.afterStep(w);
    for (let k = 0; k < 3; k++) { step(w, IDLE); fx.afterStep(w); }
    expect(w.missiles.type[j]).toBe(MISSILE.arrow);
    expect(shown(fx, w)).toEqual([1, 0]);
  });

  test('a rewind over the end and the replay show it once', () => {
    const { w, j } = loosed(0), fx = new ArrowsFx(() => 0);
    fx.afterStep(w);
    let before = snapshot(w);
    while (w.missiles.alive[j]) { before = snapshot(w); step(w, IDLE); fx.afterStep(w); }
    expect(shown(fx, w)).toEqual([0, 7]);
    restore(w, before); fx.rewind(w.clock[0]);
    expect(shown(fx, w)).toEqual([1, 0]);
    step(w, IDLE); fx.afterStep(w);
    expect(shown(fx, w)).toEqual([0, 7]);
  });
});
