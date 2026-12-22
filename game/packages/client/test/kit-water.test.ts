import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { flowOf, MAX_D, shoreAt, shoreField, SWELL, waterMesh, waterTiles } from '../src/world/kit-water';

const decode = (v: number) => (v / 255 - 0.5) * 2 * MAX_D;

describe('kit water', () => {
  it('measures the distance to the shore, but not to the map edge', () => {
    // a 10 x 10 sea in the corner of a 10 x 20 map: its left, top and right sides are the map's edge, its bottom is shore
    const sea = [[[0, 0], [10, 0], [10, 10], [0, 10]]];
    const f = shoreField(sea, { x0: 0, y0: 0, x1: 10, y1: 12 }, 1, [10, 20]);
    const at = (x: number, y: number) => decode(f.data[(y * f.W + x) * 2]);   // R: the shore's distance (G is a lip's cut)
    expect(at(5, 9)).toBeCloseTo(1, 1);        // a cell from the shore
    expect(at(5, 2)).toBeCloseTo(MAX_D, 1);    // far from the shore (the map edge doesn't count)
    expect(at(0, 5)).toBeGreaterThan(3);       // on the map edge: no foam there
    expect(at(5, 11)).toBeLessThan(0);         // beyond the shore: outside the water
  });

  it('stops the water at a fall lip, with no shore foam along it', () => {
    // a stream 4 wide running down to a lip along its bottom edge (y = 10), on a 20 x 20 map
    const stream = [[[8, 0], [12, 0], [12, 10], [8, 10]]];
    const lip = (ax: number, ay: number, bx: number, by: number) => ay === 10 && by === 10;
    const f = shoreField(stream, { x0: 6, y0: 0, x1: 14, y1: 12 }, 1, [20, 20], undefined, lip);
    const sd = (x: number, y: number) => decode(f.data[((y - 0) * f.W + (x - 6)) * 2]);
    const cut = (x: number, y: number) => f.data[((y - 0) * f.W + (x - 6)) * 2 + 1] / 255;
    expect(sd(10, 9)).toBeGreaterThan(1.5);    // a cell before the lip: as far from a shore as its banks are (no foam)
    expect(sd(10, 11)).toBeGreaterThan(1.5);   // past the lip it still reads as water (no foam where the field blends)
    expect(cut(10, 9)).toBeLessThan(0.5);      // before the lip: kept
    expect(cut(10, 10)).toBeCloseTo(0.5, 1);   // the cut lies on the lip's line
    expect(cut(10, 11)).toBeGreaterThan(0.5);  // past it: cut
    expect(cut(10, 5)).toBe(0);                // far up the stream: no cut
    expect(cut(4 + 2, 5)).toBe(0);             // beside the stream, outside its bank: not water past a lip
  });

  it('flows a stream along its length, and lets the sea drift', () => {
    const stream = [[0, 0], [40, 0], [40, 2], [0, 2]];
    const [sx, sy] = flowOf(stream);
    expect(Math.abs(sx)).toBeGreaterThan(Math.abs(sy) * 10);
    expect(flowOf([[0, 0], [20, 0], [20, 18], [0, 18]])).toEqual([0.012, 0.007]);
  });
});

describe('water in tiles', () => {
  /** A grid's triangles, each as its three points' indices. */
  const tris = (g: THREE.BufferGeometry) => Array.from({ length: g.index!.count / 3 }, (_, t) => [0, 1, 2].map((c) => g.index!.getX(t * 3 + c)).join());

  it('holds every triangle of the grid once, on the grid\'s own points', () => {
    const grid = new THREE.PlaneGeometry(100, 70, 100, 70).rotateX(-Math.PI / 2) as THREE.PlaneGeometry, tiles = waterTiles(grid, () => 1);
    expect(tiles.length).toBe(4 * 3);
    expect(tiles.flatMap(tris).sort()).toEqual(tris(grid).sort());
    expect(tiles.every((t) => t.attributes.position === grid.attributes.position)).toBe(true);
  });

  it('leaves out only triangles wholly past the shore', () => {
    // water where x < 0: `far` is the distance to that line
    const grid = new THREE.PlaneGeometry(100, 70, 100, 70).rotateX(-Math.PI / 2) as THREE.PlaneGeometry, x = (k: number) => grid.attributes.position.getX(k);
    const kept = new Set(waterTiles(grid, (k) => -x(k)).flatMap(tris));
    const wrong = tris(grid).filter((t) => kept.has(t) !== t.split(',').some((k) => x(+k) < 0.6));
    expect(wrong).toEqual([]);
  });

  it('bounds each tile round its points and the waves on them', () => {
    const grid = new THREE.PlaneGeometry(100, 70, 100, 70).rotateX(-Math.PI / 2) as THREE.PlaneGeometry, v = new THREE.Vector3();
    let out = 0;
    for (const t of waterTiles(grid, () => 1)) for (let i = 0; i < t.index!.count; i++) for (const dy of [-SWELL, SWELL]) {
      v.fromBufferAttribute(t.attributes.position, t.index!.getX(i)); v.y += dy;
      if (t.boundingSphere!.distanceToPoint(v) > 1e-6 || t.boundingBox!.distanceToPoint(v) > 1e-6) out++;
    }
    expect(out).toBe(0);
  });

  it('sorts every tile of a body as the one grid was: by the grid\'s middle', () => {
    const grid = new THREE.PlaneGeometry(100, 70, 100, 70).rotateX(-Math.PI / 2) as THREE.PlaneGeometry;
    grid.computeBoundingSphere();
    const off = waterTiles(grid, () => 1).map((t) => t.boundingSphere!.center.distanceTo(grid.boundingSphere!.center));
    expect(Math.max(...off)).toBeLessThan(1e-6);
  });

  it('reads the shore field as the GPU does: texel middles, blended between, clamped at the edge', () => {
    const f = { data: new Uint8Array([0, 0, 255, 0, 255, 0, 255, 0]), W: 2, H: 2 };
    expect(shoreAt(f, 0.25, 0.25)).toBeCloseTo(-MAX_D, 5);
    expect(shoreAt(f, 0, 0)).toBeCloseTo(-MAX_D, 5);
    expect(shoreAt(f, 0.5, 0.25)).toBeCloseTo(0, 5);
    expect(shoreAt(f, 0.75, 0.75)).toBeCloseTo(MAX_D, 5);
  });

  it('draws a small part of a sea as wide as the map', () => {
    const sea = waterMesh([[[0, 0], [700, 0], [700, 460], [0, 460]]], 0, [746, 466], { value: 0 });
    const cam = new THREE.PerspectiveCamera(30, 1.6, 1, 300); cam.position.set(350, 60, 290); cam.lookAt(350, 0, 230);
    sea.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const count = (ms: THREE.Object3D[]) => ms.reduce((n, m) => n + (m as THREE.Mesh).geometry.index!.count / 3, 0);
    const seen = sea.children.filter((m) => m.intersectsFrustum(view));
    expect(count(seen)).toBeGreaterThan(0);
    expect(count(seen)).toBeLessThan(count(sea.children) / 6);
  });
});
