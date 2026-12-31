import { expect, it } from 'vitest';
import * as THREE from 'three';
import { ARCH, MAX_SEATS, createWorld, devSpawnEnemy } from '@wizard-sim/sim';
import { endsAtWall } from '../src/view3d/fx/arcane';
import { FluidCasts } from '../src/view3d/fx/fluid-casts';
import { FluidFlame, type Ground } from '../src/view3d/fx/fluid';

/** A renderer that draws nothing: only where the box stands is asked for. */
const blind = new Proxy({}, { get: (_, k) => (k === 'domElement' ? { width: 1, height: 1 } : k === 'getClearColor' ? (c: THREE.Color) => c : () => 0) }) as THREE.WebGLRenderer;
const at = (x: number, cell = 0.18): Ground => ({ at: () => 1, x, z: 0, emits: [], cell, life: 0.64 });
type S = Record<'uCell' | 'uSmoke' | 'uLife', { value: number }>;
const air = (f: FluidFlame): S => (f as unknown as { S: S }).S;
const boxX = (f: FluidFlame): number => (f as unknown as { box: THREE.Vector3 }).box.x;

it('an aura\'s box is with a wearer who blinked at once, and glides after one who walks', () => {
  const f = new FluidFlame(), step = (x: number): number => { f.step(blind, 1 / 60, null, null, [], 0, 'fire', at(x)); return boxX(f); };
  const start = step(0);
  expect(step(0.2) - start).toBeLessThan(0.1);
  expect(step(10) - start).toBeCloseTo(10);
  f.dispose();
});

it('a wider aura cast over a small one gets the coarser air it needs to fit', () => {
  const f = new FluidFlame();
  for (const cell of [0.18, 0.24]) f.step(blind, 1 / 60, null, null, [], 0, 'fire', at(0, cell));
  expect(air(f).uCell.value).toBeCloseTo(0.24);
  f.dispose();
});

it('an aura goes out as quietly as it burned', () => {
  const f = new FluidFlame();
  f.step(blind, 1 / 60, null, null, [], 0, 'fire', at(0));
  const { uSmoke: { value: smoke }, uLife: { value: life } } = air(f);
  f.step(blind, 1 / 60, null, null, [], 0, 'fire');
  expect([air(f).uSmoke.value, air(f).uLife.value]).toEqual([smoke, life]);
  f.dispose();
});

it('auras leave a goblin\'s fire its box, and their wearer\'s spray its smoke, also as they die down', () => {
  const f = new FluidCasts(new THREE.Scene(), () => 0) as unknown as { cast(slot: number, kind: string, part?: string): Held; box(c: Held): unknown };
  type Held = { flame: unknown; wave: unknown; worn: boolean };
  const fake = { forget: () => {}, dispose: () => {} };
  for (let i = 0; i < MAX_SEATS; i++) for (const part of ['', 'aura']) { const c = f.cast(i, 'fire', part); c.flame = fake; c.wave = part ? null : {}; expect(c.worn).toBe(!!part); }
  expect(f.box(f.cast(MAX_SEATS + 3, 'fire'))).not.toBeNull();
  for (let i = 0; i < MAX_SEATS; i++) expect(f.cast(i, 'fire', 'aura').flame).toBe(fake);
});

it('of many auras two move their air each frame, in turns, and none loses time; two are never made to wait', () => {
  type Held = { flame: unknown; aura: unknown; slot: number };
  const run = (n: number): { most: number; time: number[] } => {
    const f = new FluidCasts(new THREE.Scene(), () => 0) as unknown as { cast(slot: number, kind: string, part?: string): Held; step(r: THREE.WebGLRenderer): void; dt: number };
    const time = Array.from({ length: n }, () => 0);
    let most = 0, now = 0;
    for (let i = 0; i < n; i++) {
      const c = f.cast(i, 'fire', 'aura');
      c.aura = at(i * 3);
      c.flame = { group: new THREE.Group(), lean: new THREE.Vector4(), busy: true, step: (_: unknown, dt: number) => { time[i] += dt; now++; } };
    }
    for (let k = 0; k < 40; k++) { f.dt = 1 / 60; now = 0; f.step(blind); most = Math.max(most, now); }
    return { most, time };
  };
  for (const [n, frames] of [[2, 40], [4, 39]]) {
    const { most, time } = run(n);
    expect(most).toBe(2);
    for (const s of time) expect(s).toBeGreaterThanOrEqual(frames / 60 - 1e-6);
  }
});

it('a beam\'s fire burns in small boxes of its own, and its old hit burns out while a new one starts', () => {
  type Held = { flame: FluidFlame | null; aura: Ground | null; x: number };
  const f = new FluidCasts(new THREE.Scene(), () => 0) as unknown as Omit<FluidCasts, 'casts'> & { casts: Map<string, Held>; dt: number };
  const w = createWorld(7, 1), foe = devSpawnEnemy(w, ARCH.swarmer, 5, 0);
  const hit = (x: number, spot: 0 | 1, z = 0): Ground => ({ at: null, x: x + 1.8, z, spot, emits: [{ a: [x - 1, 1, z], b: [x, 1, z], r: 0.3, hot: 1, v: [20, 0, 0] }] });
  const frame = (t: number, air: Ground): void => { f.update(w, t, [], undefined, undefined, new Map([[0, [air]]])); f.dt = 1 / 60; f.step(blind); };
  frame(1, hit(w.bodies.x[foe], 0));
  const first = f.casts.get('0firebeam0')!;
  expect(first.flame!.size).toBe('small');
  frame(1.02, hit(-9, 1));
  expect(f.casts.get('0firebeam1')!.x).toBeCloseTo(-7.2);
  expect(first.flame!.busy).toBe(true);
  expect(first.aura).toBeNull();
  f.dispose();
});

it('a beam\'s torn fire flies on by as much as each frame\'s own speed, however long its box has burned', () => {
  const f = new FluidFlame('small'), S = (f as unknown as { S: Record<'uEmRun', { value: THREE.Vector4[] }> }).S;
  const step = (x: number, torn = true): void => f.step(blind, 0.02, null, null, [], 0, 'fire', { at: null, x: 0, z: 0, emits: [{ a: [0, 1, 0], b: [1, 1, 0], r: 0.3, hot: 1, v: [x, 0, 0], torn }] });
  for (let i = 0; i < 500; i++) step(20);
  const was = S.uEmRun.value[0].x;
  step(-20);
  expect(S.uEmRun.value[0].x - was).toBeCloseTo(-0.32);
  f.step(blind, 0.02, null, null, [], 0, 'fire');
  expect(S.uEmRun.value[0].length()).toBe(0);
  f.dispose();
});

it('a beam is stopped by a wall where no body but its own caster stands', () => {
  const w = createWorld(7, 1), foe = devSpawnEnemy(w, ARCH.swarmer, 5, 0), { x, y } = w.bodies;
  const ends = (ex: number, ey: number): boolean => endsAtWall(w, { slot: 0, n: 2, age: 1, x: x[0], z: y[0], ang: Math.atan2(ey - y[0], ex - x[0]), reach: Math.hypot(ex - x[0], ey - y[0]), hit: true, el: 1, el2: -1, n2: 0, share2: 0 });
  expect(ends(x[foe] - 0.3, y[foe])).toBe(false);
  expect(ends(x[0] - 1, y[0])).toBe(true);
});
