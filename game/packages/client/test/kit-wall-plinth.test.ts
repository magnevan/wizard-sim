import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { cheekWall, RAMP_FOOT, rampFoot, sceneFindings, WALL_PLINTH, wallFeet, wallPlinth, type KitData } from '../src/world/kit-render';
import { inMasonry, keepOutOfMasonry, setMasonryFeet } from '../src/world/kit-ground';
import type { V3 } from '../src/world/building/model';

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

describe("a ramp's open side ends in a pier, the coping riding the slope on past it to a foot pier", () => {
  // a ramp side along plan y, t 0..20, its wall's outer face at c = 10 u (out toward +c), the paving falling 3 m to 0 at t 20
  const P = (c: number, t: number, z: number): V3 => [c * 0.6, t * 0.6, z];
  const top = (t: number) => 3 - 0.15 * Math.min(20, Math.max(0, t)), cOut = 10, cin = 9, cpo = 10.1, th = 0.16, floor = 0;
  const build = (ownEnd = true) => rampFoot(P, top, 1, cOut, cin, cpo, th, 0, 20, -0.25, floor, [1, 0], [0, 1], ownEnd);
  const across = (p: V3) => p[0] / 0.6, along = (p: V3) => p[1] / 0.6;
  const ph = floor + WALL_PLINTH.h;
  test('the coping never comes within WALL_PLINTH.under of the plinth, and no plinth runs on past the pier', () => {
    const f = build(), b = f.block!;
    for (let t = 0; t <= f.copeEnd; t += 0.05) expect(top(t) - 0.02).toBeGreaterThanOrEqual(ph + WALL_PLINTH.under - 1e-6);
    // (wall points over the paving past the pier: none; the plinth, the pier's base and nothing else is the wall stone here)
    const toe = 20 - RAMP_FOOT.footBlock - RAMP_FOOT.footStep / 0.6 - 1e-6;
    const past = f.wall.flatMap((x) => x.pts).filter((p) => along(p) > b.t + RAMP_FOOT.block / 2 + RAMP_FOOT.pierBase / 0.6 + 1e-6 && along(p) < toe);
    expect(past).toEqual([]);
  });
  test("the pier stands on the ground up to over the coping's end, wider than the plinth", () => {
    const f = build(), b = f.block!;
    const pier = [...f.wall, ...f.cope, ...f.piers].flatMap((x) => x.pts).filter((p) => Math.abs(along(p) - b.t) <= RAMP_FOOT.block / 2 + RAMP_FOOT.pierBase / 0.6 + 1e-6 && p[2] > top(along(p)) - 0.5);
    expect(Math.min(...[...f.wall].flatMap((x) => x.pts).filter((p) => Math.abs(along(p) - b.t) < RAMP_FOOT.block / 2).map((p) => p[2]))).toBeLessThanOrEqual(floor);
    expect(Math.max(...pier.map((p) => p[2]))).toBeCloseTo(b.top, 6);
    expect(b.top).toBeGreaterThan(top(f.copeEnd) + th);
    expect(Math.max(...f.wall.flatMap((x) => x.pts).map(across))).toBeGreaterThan(cOut + WALL_PLINTH.out / 0.6);
  });
  test('past the pier the same coping rides the paving down into a foot pier on the ground', () => {
    const f = build(), b = f.block!, f0 = 20 - RAMP_FOOT.footBlock;
    const tops = f.cope.filter((x) => x.out[2] === 1).flatMap((x) => x.pts).filter((p) => along(p) > b.t + RAMP_FOOT.block / 2 + 0.01 && along(p) < f0 + 0.2 && p[2] < top(along(p)) + th + 0.01);
    expect(tops.length).toBeGreaterThan(0);
    for (const p of tops) expect(p[2] - top(along(p))).toBeCloseTo(RAMP_FOOT.copeH, 6);
    expect(Math.max(...tops.map(along))).toBeGreaterThan(f0);   // (into the foot pier)
    // the foot pier: its base of the walls' stone from under the ground, its shaft and cap over the coping, on the lawn
    const footWall = f.wall.flatMap((x) => x.pts).filter((p) => along(p) > f0 - 0.2);
    expect(Math.min(...footWall.map((p) => p[2]))).toBeLessThanOrEqual(floor);
    const footTop = Math.max(...f.piers.flatMap((x) => x.pts).filter((p) => along(p) > f0 - 0.2).map((p) => p[2]));
    expect(footTop).toBeGreaterThanOrEqual(floor + RAMP_FOOT.footH);
    expect(footTop).toBeGreaterThan(top(f0) + th);
    // and no light stone stands on the wall's face below the coping (one wall stone down to the lawn)
    const face = f.cope.filter((x) => x.out[0] === 1).flatMap((x) => x.pts).filter((p) => along(p) > b.t + RAMP_FOOT.block / 2 + 0.2 && along(p) < f0 - 0.2);
    for (const p of face) expect(p[2]).toBeGreaterThanOrEqual(top(along(p)) - 0.02 - 1e-6);
  });
  test("no pier where the rail ends on a wall's pier", () => {
    const g = build(false);
    expect(g.block).toBeNull();
    expect(g.copeEnd).toBe(20);
  });
});

describe('grass keeps out of masonry the ground map does not know', () => {
  test('a card rooted in a plinth or within MASONRY_CLEAR of it is dropped; one clear of it stays', () => {
    setMasonryFeet([[[0, 0], [4, 0], [4, 1], [0, 1]]]);
    expect(inMasonry(2, 0.5)).toBe(true);
    expect(inMasonry(2, 1.1)).toBe(true);
    expect(inMasonry(2, 1.5)).toBe(false);
    const roots = [2, 0, 0.5, 2, 0, 1.1, 2, 0, 1.6], fans = [0.4, 1, 1, 0.4, 2, 2, 0.4, 3, 3];
    keepOutOfMasonry(roots, fans);
    expect(roots).toEqual([2, 0, 1.6]);
    expect(fans).toEqual([0.4, 3, 3]);
    // (a wide clump keeps half its width off the stone too)
    const r2 = [2, 0, 1.6], f2 = [1.2, 1, 1];
    keepOutOfMasonry(r2, f2);
    expect(r2).toEqual([]);
    setMasonryFeet([]);
  });
});
