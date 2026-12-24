import { expect, test } from 'vitest';
import type * as THREE from 'three';
import { SURF, createWorld } from '@wizard-sim/sim';
import { SurfGrid } from '../src/view3d/fx/from-sim';
import { WetGround } from '../src/view3d/fx/wet-ground';

/** A floor with one cell of interest near the party, drawn at chosen times: [water, ice, damp, frost] of it, 0..255. */
function floor(others?: Set<number>) {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), g = new SurfGrid(() => 0), wet = new WetGround(g, () => 0, others);
  const cell = w.dims.gw * Math.floor(w.dims.gh / 2) + Math.floor(w.dims.gw / 2);
  w.bodies.x[0] = w.bodies.y[0] = 0;
  const lay = (kind: number, life = 600) => { w.surf.kind[cell] = kind; w.surf.life[cell] = life; };
  const at = (t: number): number[] => {
    g.update(w); wet.update(w, t, []);
    const px = (wet['cells'] as THREE.DataTexture).image.data as Uint8Array, i = g.localCell(cell) * 4;
    return [...px.slice(i, i + 4)];
  };
  return { lay, at, wet, done: () => { wet.dispose(); g.dispose(); } };
}
/** Draws every tick from a to b (s) and gives the last. */
const run = (f: ReturnType<typeof floor>, a: number, b: number): number[] => { let o: number[] = []; for (let t = a; t <= b + 1e-6; t += 0.1) o = f.at(t); return o; };

test('water spreads in, dries over its last second and leaves the ground damp for a while', () => {
  const f = floor();
  f.at(0);
  expect(f.wet.decal.mesh.visible).toBe(false);
  f.lay(SURF.water);
  expect(f.at(0.1)[0]).toBe(0);
  expect(run(f, 0.2, 1)).toEqual([255, 0, 255, 0]);
  expect(f.wet.decal.mesh.visible).toBe(true);
  f.lay(SURF.water, 30);
  expect(f.at(1.1)[0]).toBeLessThan(120);
  f.lay(SURF.none, 0);
  const [water, , damp] = run(f, 1.2, 3);
  expect(water).toBe(0);
  expect(damp).toBeGreaterThan(100);
  run(f, 3.1, 7);
  expect(f.wet.decal.mesh.visible).toBe(false);
  f.done();
});

test('water that freezes turns to ice, and the frost creeps in over it', () => {
  const f = floor();
  f.at(0); f.lay(SURF.water); run(f, 0.1, 1); f.lay(SURF.ice);
  const early = run(f, 1.1, 1.7), late = run(f, 1.8, 7);
  expect(early.slice(0, 2)).toEqual([0, 255]);
  expect(early[3]).toBeLessThan(60);
  expect(late[3]).toBe(255);
  f.done();
});

test('what lay there before the view looked is drawn as it stands, and a rewind drops what it undid', () => {
  const f = floor();
  f.lay(SURF.ice);
  expect(f.at(50)).toEqual([0, 255, 255, 255]);
  f.lay(SURF.none, 0);
  f.at(50.1); f.at(40);
  expect(f.wet.decal.mesh.visible).toBe(false);
  f.done();
});

test("a weapon's frost is left to the weapon", () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const f = floor(new Set([w.dims.gw * Math.floor(w.dims.gh / 2) + Math.floor(w.dims.gw / 2)]));
  f.lay(SURF.ice);
  expect(f.at(1)[1]).toBe(0);
  f.done();
});

test("a weapon's frost seen before the weapon has claimed it leaves no damp behind", () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false }), others = new Set<number>(), f = floor(others);
  f.at(0); f.lay(SURF.ice); f.at(0.1);
  others.add(w.dims.gw * Math.floor(w.dims.gh / 2) + Math.floor(w.dims.gw / 2));
  expect(run(f, 0.2, 1)).toEqual([0, 0, 0, 0]);
  f.done();
});

test('ground wetted again while still damp stays dark', () => {
  const f = floor();
  f.at(0); f.lay(SURF.water); run(f, 0.1, 1); f.lay(SURF.none, 0);
  const left = run(f, 1.1, 2)[2];
  f.lay(SURF.water);
  for (let t = 2.1; t < 3; t += 0.1) expect(f.at(t)[2]).toBeGreaterThanOrEqual(left - 6);
  f.done();
});

test('water that was there for only a frame leaves next to no damp', () => {
  const f = floor();
  f.at(0); f.lay(SURF.water); f.at(0.1); f.at(0.12); f.lay(SURF.none, 0); f.at(0.14);
  expect(run(f, 0.2, 1)[2]).toBeLessThan(30);
  f.done();
});
