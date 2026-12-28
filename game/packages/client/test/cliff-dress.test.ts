import { beforeAll, describe, expect, it, afterEach } from 'vitest';
import * as THREE from 'three';
import { cliffIvy, footPlants, rimStones } from '../src/world/cliff-dress';
import { cliffFront, cliffOut } from '../src/world/kit-cliff';
import { cragWall, loadRocks, setCountry, WOOD_CLIFF } from '../src/world/kit-rocks';

beforeAll(() => loadRocks('wood', new THREE.Texture()));
afterEach(() => setCountry(false));

/** A cliff 60 u long whose drop is toward the camera, or (`away`) from it. */
const line = (away = false) => { const l = Array.from({ length: 31 }, (_, i) => [i * 2, 40]); return away ? l.reverse() : l; };
const FACE = cliffOut(false) + 1.6;
const wall = (pts: number[][], h: number) => { setCountry(true); return cragWall(pts, h, 0, false, FACE, undefined, WOOD_CLIFF)!; };
const cards = (g: THREE.Group) => { const out: THREE.Vector3[] = []; g.updateMatrixWorld(true); g.traverse((o) => { const m = o as THREE.Mesh; if (!m.userData.foliage) return; const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i += 4) out.push(new THREE.Vector3().fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m.matrixWorld)); }); return out; };

describe('what grows on the green cliffs', () => {
  it('hangs ivy from the brink down the face, in front of the stones', () => {
    const rock = wall(line(), 6), at = cards(cliffIvy(rock, line(), 6, 0, false, () => true)!), mesh = new THREE.Mesh(rock, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    mesh.updateMatrixWorld();
    expect(at.length).toBeGreaterThan(300); expect(Math.min(...at.map((p) => p.y))).toBeGreaterThan(-0.3); expect(Math.max(...at.map((p) => p.y))).toBeLessThan(6.4); expect(at.some((p) => p.y < 3)).toBe(true);
    const low = at.filter((p) => p.y < 5.5), buried = low.filter((p) => { const hit = new THREE.Raycaster(new THREE.Vector3(p.x, p.y, 60), new THREE.Vector3(0, 0, -1)).intersectObject(mesh)[0]; return hit && hit.point.z > p.z + 0.15; });
    expect(buried.length / low.length).toBeLessThan(0.08);
  });
  it('leaves a low step and a face turned from the camera bare', () => {
    expect(cliffIvy(wall(line(), 1.5), line(), 1.5, 0, false, () => true)).toBeNull();
    expect(cliffIvy(wall(line(true), 6), line(true), 6, 0, false, () => true)).toBeNull();
    expect(cliffIvy(wall(line(), 6), line(), 6, 0, false, () => false)).toBeNull();
  });
  it('sinks boulders in open turf only, behind the edge', () => {
    const all = rimStones(line(), 3, false, () => true);
    expect(all.length).toBeGreaterThan(4);
    for (const s of all) expect(s.y).toBeLessThan(40.2);
    expect(rimStones(line(), 3, false, (_, y) => y < 40.6).length).toBe(all.length);   // (asked about the turf behind the edge, never out over the drop)
    expect(rimStones(line(), 3, false, () => false)).toEqual([]);
  });
  it('hangs none past the stone at a face\'s end', () => {
    const all = cards(cliffIvy(wall(line(), 6), line(), 6, 0, false, () => true)!);
    for (const p of all) { expect(p.x).toBeGreaterThan(-3); expect(p.x).toBeLessThan(63); }
  });
  it('stands its plants out past the foot of the stones', () => {
    const at = footPlants(line(), false);
    expect(at.length).toBeGreaterThan(10);
    for (const [, y] of at) expect(y).toBeGreaterThan(40 + cliffFront(false));
  });
});
