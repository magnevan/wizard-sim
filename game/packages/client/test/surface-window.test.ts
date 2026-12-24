import { expect, test } from 'vitest';
import * as THREE from 'three';
import { CELL, SURF, createWorld } from '@wizard-sim/sim';
import { floorWindow, SurfGrid } from '../src/view3d/fx/from-sim';
import { FireFloor } from '../src/view3d/fx/fire-floor';

test('the same camera reads the same patch on a bigger map', () => {
  const cam = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 600);
  cam.position.set(0, 31, 30);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const windowFor = (n: number) => floorWindow({ ...w, dims: { w: n * CELL, h: n * CELL, gw: n, gh: n } }, cam);
  const a = windowFor(512), b = windowFor(4096);
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  expect(a.width).toBeLessThan(200);
  expect(a.height).toBeLessThan(160);
  cam.position.x += 20;
  cam.updateMatrixWorld();
  expect(windowFor(512).x).toBeGreaterThan(a.x);
});

test('panning keeps fire ages in world space and drops distant ice, puddles and char', () => {
  const w = createWorld(7, 1, { room: 'sanctum', dummies: false });
  const g = new SurfGrid(() => 0), floor = new FireFloor(g, 7);
  const cell = w.dims.gw * 5 + 11;
  w.surf.life.fill(120);
  w.surf.kind[cell - 1] = SURF.ice;
  w.surf.kind[cell] = SURF.fire;
  w.surf.kind[cell + 1] = SURF.water;
  w.surf.kind[cell + 15] = SURF.fire;
  const draw = (x: number, t: number, width = 10) => {
    g.update(w, { x, z: 3, width, height: 6 });
    floor.update(t, null);
  };
  draw(5, 1);
  expect(g.ice).toEqual([cell - 1]);
  expect(g.water).toEqual([cell + 1]);
  expect(g.count).toBe(1);
  expect(g.localCell(cell)).toBe(26);
  draw(9, 1.1, 12);
  expect(g.worldCell(g.localCell(cell))).toBe(cell);
  expect(g.grid?.image.width).toBe(12);
  expect(floor['ages'].image.data[0]).toBeGreaterThan(1);
  w.surf.kind[cell] = SURF.none;
  draw(9, 1.2, 12);
  expect(floor.group.visible).toBe(true);
  draw(30, 1.3);
  expect(g.ice).toEqual([]);
  expect(g.water).toEqual([]);
  expect(g.count).toBe(0);
  expect(floor.group.visible).toBe(false);
  expect(g.grid?.image.data.every(v => v === 0)).toBe(true);
  floor.dispose();
  g.dispose();
});
