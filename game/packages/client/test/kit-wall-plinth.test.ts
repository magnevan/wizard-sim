import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { cheekWall, sceneFindings, WALL_PLINTH, wallFeet, wallPlinth, type KitData } from '../src/lab/kit-render';
import type { V3 } from '../src/lab/building/model';

// kit-drawn walls (a ramp's open side, a flight's cheek) stand on the buildings' plinth course, ringed by contact
describe('kit wall plinths', () => {
  // a wall along plan y from t 0..10, its face at x = 2 u, out toward +x, the floor at 1 m
  const P = (c: number, t: number, z: number): V3 => [c * 0.6, t * 0.6, z];
  test("a plinth is drawn in the wall's own stone, bevelled, and its foot rings it with film but no lawn lap", () => {
    const n = wallFeet().length;
    const faces = wallPlinth(P, 2, 1, 0, 10, 0.75, 1, [1, 0], [0, 1]);
    expect(faces.some((f) => f.alt)).toBe(false);
    expect(faces.some((f) => f.out[2] > 0 && Math.abs(f.out[0]) > 0)).toBe(true);   // the bevel
    const top = Math.max(...faces.flatMap((f) => f.pts.map((p) => p[2])));
    expect(top).toBeCloseTo(1 + WALL_PLINTH.h, 6);
    const feet = wallFeet().slice(n);
    expect(feet.length).toBe(1);
    expect(feet[0].h).toBe(1);
    expect(feet[0].lap).toBe(false);
    // every corner of the plinth's foot (its faces' lowest points) lies within 0.1 m of the foot's outline
    const lows = faces.flatMap((f) => f.pts).filter((p) => p[2] < 0.76);
    const dist = (p: V3) => Math.min(...feet[0].pts.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
    expect(Math.max(...lows.map(dist))).toBeLessThan(0.1);
  });
  test("a flight's cheek is one wall mesh with a foot attribute, its courses level: v is the height on every upright face", () => {
    const it = { p: 'connector.flight', x: 0, y: 0, x2: 4, y2: 0, dx: 0, dy: 1, len: 6, n: 6, h: 3, low: 0, rot: 0 };
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.matrix.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1));
    const n = wallFeet().length;
    cheekWall(g, it as never, 1, 4, 6, 0.1, { wall: new THREE.MeshStandardMaterial() });
    const meshes = g.children as THREE.Mesh[];
    expect(meshes.length).toBe(1);
    const geo = meshes[0].geometry, foot = geo.getAttribute('foot'), uv = geo.getAttribute('uv'), nor = geo.getAttribute('normal'), pos = geo.getAttribute('position');
    expect(foot).toBeTruthy();
    // (courses are laid on v in metres: on an upright face v must be the point's height, never a distance up a slope)
    const bad: string[] = [];
    for (let i = 0; i < pos.count; i++) if (Math.abs(nor.getY(i)) < 0.05 && Math.abs(uv.getY(i) - pos.getY(i) * 0.6) > 1e-4) bad.push(`${i}: v ${uv.getY(i).toFixed(3)} at height ${(pos.getY(i) * 0.6).toFixed(3)}`);
    expect(bad).toEqual([]);
    expect(wallFeet().length).toBe(n + 2);   // (the plinth, and the wall's own foot past its end)
  });
  test("a cheek's top follows the flight's line in the world, and its plinth stays under it at the foot, on a turned, mirrored flight", () => {
    // a flight running -x down from a head along plan y 10..14 (the basis mirrored: across +z, out -x)
    const it = { p: 'connector.flight', x: 20, y: 10, x2: 20, y2: 14, dx: -1, dy: 0, len: 6, n: 6, h: 3, low: 0, rot: 0 };
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.matrix.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(20, 0, 10);
    cheekWall(g, it as never, -1, 4, 6, 0.1, { wall: new THREE.MeshStandardMaterial() });
    g.updateMatrixWorld(true);
    const [wall] = g.children as THREE.Mesh[];
    const world = (m: THREE.Mesh) => { const p = m.geometry.getAttribute('position'), v = new THREE.Vector3(), out: THREE.Vector3[] = []; for (let i = 0; i < p.count; i++) out.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()); return out; };
    const M = 1 / 0.6, all = world(wall), ws = all.filter((v) => v.z > 9.39), ps = all.filter((v) => v.z <= 9.39);
    // (world u; heights: scene y is metres times M) the cheek lies on plan y 9.4..10, x 13.9..20, its top 3.1 m at the head
    expect(ps.length).toBeGreaterThan(0);
    for (const v of ws) { expect(v.z).toBeLessThan(10.01); expect(v.x).toBeGreaterThan(13.89); expect(v.x).toBeLessThan(20.01); }
    expect(Math.max(...ws.map((v) => v.y)) / M).toBeCloseTo(3.1, 3);
    // the plinth stands outside the cheek (y below 9.4) and never above the cheek's top where it is
    const topAt = (x: number) => (3.1 - (3 * (20 - x)) / 6) * M;
    for (const v of ps) { expect(v.z).toBeGreaterThan(9.39 - 0.22 / 0.6 - 1e-6); expect(v.y).toBeLessThanOrEqual(topAt(v.x) + 1e-6); }
  });
});

describe('plinth under a sloped wall top', () => {
  const P = (c: number, t: number, z: number): V3 => [c * 0.6, t * 0.6, z];
  test('ends where the slope comes down to it: no plinth point within WALL_PLINTH.under of the sloped top, and the rest of the foot still ringed', () => {
    // a ramp side falling from 3 m at t 0 to the floor (0 m) at t 10
    const topAt = (t: number) => 3 - 0.3 * t, n = wallFeet().length;
    const faces = wallPlinth(P, 2, 1, 0, 10, -0.25, 0, [1, 0], [0, 1], topAt);
    const bad = faces.flatMap((f) => f.pts).filter((p) => p[2] > topAt(p[1] / 0.6) - WALL_PLINTH.under + 1e-9);
    expect(bad).toEqual([]);
    const tEnd = Math.max(...faces.flatMap((f) => f.pts.map((p) => p[1] / 0.6)));
    expect(tEnd).toBeCloseTo((3 - WALL_PLINTH.under - WALL_PLINTH.h) / 0.3, 6);
    const feet = wallFeet().slice(n), reach = Math.max(...feet.flatMap((f) => f.pts.map((q) => q[1] / 0.6)));
    expect(feet.length).toBe(2);
    expect(reach).toBeCloseTo(10, 6);
  });
  test('a slope below the course all along leaves no plinth', () => {
    expect(wallPlinth(P, 2, 1, 0, 10, -0.25, 0, [1, 0], [0, 1], () => 0.3)).toEqual([]);
  });
});

describe('scene findings read bridge tails without a built kit', () => {
  test("a bridge's tail ending on a ramp's paving is drawn as the bridge, not a wall: no coping-end", () => {
    const sec = (x: number, y: number, x2: number, y2: number, v?: string) => ({ p: 'edge.parapet.straight', x, y, x2, y2, h: 0, low: -11, rot: 0, len: Math.hypot(x2 - x, y2 - y), v });
    const ramp = { p: 'connector.flight', style: 'ramp', x: 0, y: 0, x2: 8, y2: 0, dx: 0, dy: 1, len: 20, h: 4, low: 0, rot: 0, src: 'r' };
    const tail = { ...sec(0, 5, 1, 6), p: 'edge.parapet.chamfer' };
    const d = { G: 1, instances: [ramp, sec(-4, 5, -2, 5, 'bridge'), sec(-2, 5, 0, 5, 'bridge'), tail] } as unknown as KitData;
    expect(sceneFindings(d).filter((x) => x.code === 'coping-end')).toEqual([]);
  });
});
