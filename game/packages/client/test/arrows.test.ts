/** The archers' arrows (view3d/fx/arrows.ts): what draws them, how each ends, and that a rewind forgets an end. */
import { beforeAll, describe, expect, test } from 'vitest';
import { ARCH, MAX_SEATS, MISSILE, NO_INPUT, createWorld, loadRoom, looseArrow, spawnEnemy, step, type World } from '@wizard-sim/sim';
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

  test('ends on a body it hit, knocked off what stopped it, or in the ground', () => {
    const hit = loosed(0);
    toEnd(hit.w, hit.j);
    expect(endOf(hit.w, hit.j)).toBe('body');
    const miss = loosed(6);
    miss.w.missiles.life[miss.j] = 20;
    toEnd(miss.w, miss.j);
    expect(endOf(miss.w, miss.j)).toBe('ground');
    miss.w.missiles.life[miss.j] = 5;   // stopped with flight left in it
    expect(endOf(miss.w, miss.j)).toBe('knocked');
  });

  test('is drawn in flight and stood in the ground after, until a rewind takes it back', () => {
    const { w, j } = loosed(6), fx = new ArrowsFx(() => 0), shown = () => { fx.update(w, w.clock[0] / 60, 0); return (fx.meshes.children[0] as InstancedMesh).count; };
    w.missiles.life[j] = 20;
    fx.afterStep(w);
    expect(shown()).toBe(1);
    toEnd(w, j, (x) => fx.afterStep(x));
    expect(shown()).toBe(1);
    fx.rewind(w.clock[0] - 1);
    expect(shown()).toBe(0);
    fx.dispose();
  });
});
