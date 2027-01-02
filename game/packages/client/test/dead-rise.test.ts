/** The dead climbing out of the ground (view3d/dead-rise.ts). */
import { KIND, MAX_BODIES, MAX_SEATS, type World } from '@wizard-sim/sim';
import { describe, expect, it, vi } from 'vitest';
import { Object3D, Vector3 } from 'three';
import { RISE } from '../src/art/live-pose';
import { DeadRise, climbAt } from '../src/view3d/dead-rise';

const A = MAX_SEATS, B = MAX_SEATS + 1;
function world(): World {
  const f = (): Float64Array => new Float64Array(MAX_BODIES);
  return { def: {}, clock: [100], dims: { w: 2, h: 2, gw: 4, gh: 4 }, terrain: { water: new Uint8Array(16) }, bodies: { kind: new Uint8Array(MAX_BODIES), arch: new Uint8Array(MAX_BODIES), hp: f(), x: f(), y: f(), r: f().fill(0.5), down: new Int32Array(MAX_BODIES), frozen: new Int32Array(MAX_BODIES) } } as unknown as World;
}
const put = (w: World, i: number, down: number): void => { w.bodies.kind[i] = KIND.enemy; w.bodies.hp[i] = 10; w.bodies.down[i] = down; };
const next = (w: World, d: DeadRise): void => { w.clock[0]++; for (const i of [A, B]) if (w.bodies.down[i] > 0) w.bodies.down[i]--; d.afterStep(w); };

describe('the dead climb out of the ground', () => {
  it('starts deep and lying, ends on its knee on the ground, from where the ordinary get-up goes on', () => {
    expect(climbAt(0).below).toBeGreaterThan(1.5);
    expect(climbAt(1)).toEqual({ below: 0, t: RISE.knee });
    for (let k = 0; k < 1; k += 0.05) { expect(climbAt(k + 0.05).below).toBeLessThanOrEqual(climbAt(k).below); expect(climbAt(k + 0.05).t).toBeGreaterThanOrEqual(climbAt(k).t); }
  });
  it('somebody new who is down climbs; somebody who stood there and is knocked down does not', () => {
    const w = world(), later = vi.fn(), d = new DeadRise(new Object3D(), later);
    put(w, A, 0); d.afterStep(w);
    put(w, B, 90); next(w, d); w.bodies.down[A] = 40; next(w, d);
    expect(d.bodyFx(w, A, 0)).toBeNull();
    expect(d.bodyFx(w, B, 0)).toMatchObject({ move: 'rise' });
    for (let k = 0; k < 90; k++) next(w, d);
    expect(d.bodyFx(w, B, 0)).toBeNull();
    expect(later).toHaveBeenCalledOnce();
  });
  it('one that falls as it climbs is let go, and the next in its place climbs anew', () => {
    const w = world(), d = new DeadRise(new Object3D(), () => {});
    d.afterStep(w); put(w, A, 90); next(w, d); w.bodies.kind[A] = KIND.none; next(w, d);
    expect(d.bodyFx(w, A, 0)).toBeNull();
    put(w, A, 90); next(w, d);
    expect(d.bodyFx(w, A, 0)!.lift).toBeLessThan(-1.5);
  });
  it('one frozen on the way lies on the ground, and does not slide up through it in its ice', () => {
    const w = world(), d = new DeadRise(new Object3D(), () => {});
    d.afterStep(w); put(w, A, 90); next(w, d);
    for (let k = 0; k < 20; k++) next(w, d);
    expect(d.bodyFx(w, A, 0)!.lift).toBeLessThan(-1);
    w.bodies.frozen[A] = 60; for (let k = 0; k < 12; k++) next(w, d);
    expect(d.bodyFx(w, A, 0)!.lift).toBeCloseTo(0);
  });
  it('one that was only foreseen leaves no clods', () => {
    const root = new Object3D(), w = world(), d = new DeadRise(root, () => {}), sync = (): boolean => { d.sync(w, 0, (x, y) => new Vector3(x, 0, y)); return root.children[0].visible; };
    d.afterStep(w); put(w, A, 90); next(w, d); expect(sync()).toBe(true);
    w.bodies.kind[A] = KIND.none; next(w, d); expect(sync()).toBe(false);
  });
});
