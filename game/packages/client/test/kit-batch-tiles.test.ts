import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { batchKit } from '../src/view3d/kit-batch';
import { contactFilm } from '../src/world/kit-contact';
import { tilesOf } from '../src/view3d/kit-tiles';

/** A floor lying flat, `w` u wide and deep, in cells of `cell` u, its middle at the origin. */
function floor(w: number, cell: number, mat: THREE.Material = new THREE.MeshStandardMaterial()): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w, w / cell, w / cell), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = 3; m.userData.floor = { mat: 'lawn' }; m.receiveShadow = true;
  return m;
}
/** Each triangle's corners in the world, sorted, so two sets of them can be compared. */
function soup(meshes: THREE.Mesh[]): string[] {
  const out: string[] = [], v = new THREE.Vector3();
  for (const m of meshes) {
    const ix = m.geometry.index!, pos = m.geometry.attributes.position;
    for (let i = 0; i < ix.count; i += 3) out.push([0, 1, 2].map((c) => v.fromBufferAttribute(pos, ix.getX(i + c)).applyMatrix4(m.matrixWorld).toArray().join(',')).join(' '));
  }
  return out.sort();
}
/** Straight down onto a square of the map, `r` u each way. */
function downOn(x: number, z: number, r: number): THREE.Camera {
  const cam = new THREE.PerspectiveCamera(2 * Math.atan(r / 100) * (180 / Math.PI), 1, 1, 300);
  cam.position.set(x, 103, z); cam.up.set(0, 0, -1); cam.lookAt(x, 0, z); cam.updateMatrixWorld(true);
  return cam;
}
const drawnBefore = (b: ReturnType<typeof batchKit>) => {   // as after the frames behind the loading screen
  for (const m of b.meshes) (m as { onAfterRender: (...a: unknown[]) => void }).onAfterRender(null, null, downOn(0, 0, 10));
};

describe('kit batching: map-wide meshes in tiles', () => {
  it('draws every triangle of a floor once, where it was, and parks the floor for the rays', () => {
    const scene = new THREE.Scene(), kit = new THREE.Group(), f = floor(384, 4);
    scene.matrixAutoUpdate = false; scene.add(kit); kit.add(f); kit.updateMatrixWorld(true);
    const whole = soup([f]), b = batchKit(kit);
    scene.add(b.group); scene.updateMatrixWorld();
    expect(b.stats.tiled).toBe(1);
    expect(b.meshes.length).toBeGreaterThan(20);
    expect(soup(b.meshes)).toEqual(whole);
    for (const m of b.meshes) {
      expect(m.geometry.attributes.position).toBe(f.geometry.attributes.position);
      expect(m.receiveShadow).toBe(true);
      expect(new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).x).toBeLessThan(65);
    }
    expect(f.visible).toBe(false);
    const hits = new THREE.Raycaster(new THREE.Vector3(150, 50, -120), new THREE.Vector3(0, -1, 0)).intersectObject(f);
    expect(hits[0].point.y).toBeCloseTo(3);
  });

  it('draws only the tiles in view, however much ground there is, once each source has been drawn', () => {
    const shown = (w: number) => {
      const kit = new THREE.Group(); kit.add(floor(w, 4));
      const b = batchKit(kit), cam = downOn(30, 30, 20);
      const seen = () => { b.cull(cam, null); return b.meshes.filter((m) => m.parent!.visible); };
      const early = seen().filter((m) => !m.frustumCulled).length;   // (behind the loading screen, one tile a source wherever it is)
      drawnBefore(b);
      return { early, tris: seen().reduce((n, m) => n + m.geometry.index!.count / 3, 0) };
    };
    const small = shown(384), big = shown(768);
    expect(small.early).toBe(1);
    expect(small.tris).toBeGreaterThan(0);
    expect(big.tris).toBe(small.tris);
  });

  it('puts a tiled piece back whole while it is cut, on every layer it had', () => {
    const kit = new THREE.Group(), f = floor(400, 4), rest = new THREE.Mesh(f.geometry, new THREE.MeshStandardMaterial());
    rest.layers.enable(7); f.add(rest); kit.add(f);
    const b = batchKit(kit);
    expect(b.meshes.some((m) => m.layers.mask === rest.layers.mask)).toBe(true);
    b.cut(f, true);
    expect([f.visible, rest.visible, b.meshes.some((m) => m.visible)]).toEqual([true, true, false]);
    b.cut(f, false);
    expect([f.visible, b.meshes.every((m) => m.visible)]).toEqual([false, true]);
  });

  it('draws a floor too small to cut as one tile, standing where it stood, and never merges two', () => {
    const kit = new THREE.Group(), mat = new THREE.MeshStandardMaterial(), a = floor(8, 4, mat), c = floor(8, 4, mat);
    c.position.x = 9; kit.add(a, c);
    const b = batchKit(kit);
    expect(b.meshes.map((m) => m.matrix.equals(m === b.meshes[0] ? a.matrixWorld : c.matrixWorld))).toEqual([true, true]);
  });

  it('keeps a long triangle from widening the tiles of short ones, and leaves small or light meshes whole', () => {
    const short = new THREE.PlaneGeometry(384, 384, 96, 96).rotateX(-Math.PI / 2).toNonIndexed().attributes.position.array as Float32Array;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...short, -192, 0, -192, 192, 0, -192, 192, 0, 192], 3));
    const tiles = tilesOf(g, new THREE.Matrix4())!, long = short.length / 3;
    expect(tiles.filter((t) => t.includes(long)).map((t) => t.length)).toEqual([3]);
    expect(tiles.reduce((n, t) => n + t.length, 0)).toBe(long + 3);
    expect(tilesOf(new THREE.PlaneGeometry(400, 400, 4, 4), new THREE.Matrix4())).toBeNull();
    expect(tilesOf(new THREE.PlaneGeometry(40, 40, 40, 40).rotateX(-Math.PI / 2), new THREE.Matrix4())).toBeNull();
  });
});

describe('the film under standing things', () => {
  it('is cut into tiles in its own draw order, and frees them with the batch', () => {
    const feet = Array.from({ length: 400 }, (_, i) => { const x = (i % 20) * 12, y = Math.floor(i / 20) * 12; return { pts: [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]] as [number, number][], h: 0 }; });
    const kit = new THREE.Group(), film = contactFilm(feet).mesh!;
    kit.add(film);
    const b = batchKit(kit);
    expect(b.stats.tiled).toBe(1);
    expect(b.meshes.length).toBeGreaterThan(4);
    expect(new Set(b.meshes.map((m) => m.renderOrder))).toEqual(new Set([film.renderOrder]));
    let freed = 0;
    for (const m of b.meshes) m.geometry.addEventListener('dispose', () => freed++);
    b.dispose();
    expect(freed).toBe(b.meshes.length);
  });
});
