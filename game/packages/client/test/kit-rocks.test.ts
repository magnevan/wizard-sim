import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { cliffMat, cragGeometry, cragWall, loadRocks, looseMat, rockGeometry, rockMat, packing, PACKED, setCountry, turfOver, WOOD_CLIFF } from '../src/world/kit-rocks';
import { CHALK, chalkSteps, type BankRun } from '../src/world/kit-meadow-bank';
import { setLand } from '../src/world/land-look';

beforeAll(async () => {
  await loadRocks('pass', new THREE.Texture()); await loadRocks('chalk', new THREE.Texture()); await loadRocks('river', new THREE.Texture()); await loadRocks('wood', new THREE.Texture());
});

/** The highest rock over each place along a straight on x, a u apart, in front of or behind the line. */
const tops = (g: THREE.BufferGeometry, from: number, to: number) => {
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), out: number[] = [];
  mesh.updateMatrixWorld();
  for (let x = from; x <= to; x += 0.5) {
    let top = -Infinity;
    for (let z = -0.5; z <= 2; z += 0.25) { ray.set(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0)); const hit = ray.intersectObject(mesh)[0]; if (hit) top = Math.max(top, hit.point.y); }
    out.push(top);
  }
  return out;
};

afterEach(() => setLand());

describe('the pass\'s cliffs of crags', () => {
  beforeEach(() => setLand('pass'));
  it('closes a straight and a bend without a gap', () => {
    const g = cragWall([[0, 0], [14, 0], [20, 8]], 5, 0, false, 2.4)!;
    for (const y of tops(g, 0, 14)) expect(y).toBeGreaterThan(2);
  });
  it('covers a short face, a tall one and one that stops at both ends', () => {
    for (const [long, h] of [[1, 5], [30, 20], [6, 3]]) {
      const g = cragWall([[0, 0], [long, 0]], h, 0, true, 1.2, [true, true])!;
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeGreaterThan(h * 0.9);
      expect(g.boundingBox!.min.y).toBeLessThan(0);
      expect([...g.getAttribute('position').array].every(Number.isFinite)).toBe(true);
    }
  });
  it('stands a lone crag in the ground at about its height', () => {
    const g = cragGeometry(0.3, 6, 3, 4)!;
    g.computeBoundingBox();
    expect(g.boundingBox!.min.y).toBeLessThan(0);
    expect(g.boundingBox!.max.y).toBeGreaterThan(1.5);
  });
});

describe('the green country\'s cliffs', () => {
  afterEach(() => setCountry(false));
  it('are mossy crags there, and not in a hand-made room or on a land with its own rock', () => {
    expect(cliffMat()).toBeNull(); expect(turfOver()).toBe(false);
    setCountry(true);
    expect(cliffMat()).not.toBeNull(); expect(rockMat()).toBeNull(); expect(turfOver()).toBe(true);
    for (const y of tops(cragWall([[0, 0], [14, 0]], 5, 0, true, 1.2, undefined, WOOD_CLIFF)!, 0, 14)) expect(y).toBeGreaterThan(2);
    setLand('pass'); expect(cliffMat()).toBe(rockMat()); expect(turfOver()).toBe(false);
  });
});

describe('each land\'s own rock', () => {
  it('is another on the pass than on chalk, and none in the plain country', () => {
    expect(rockMat()).toBeNull();
    expect(cragWall([[0, 0], [9, 0]], 5, 0, false, 2.4)).toBeNull();
    setLand('pass'); const pass = rockMat();
    setLand('chalk'); expect(rockMat()).not.toBe(pass);
    expect(rockGeometry([{ x: 0, y: 0, h: 0, r: 1, seed: 3 }], 'ledge', (m) => m)).not.toBeNull();   // (chalk has no ledges: blocks stand in)
  });
  it('fills the ground a boulder takes up, whichever its shape, so nobody is stopped by nothing', () => {
    for (const land of ['pass', 'chalk']) {
      setLand(land);
      for (let k = 0; k < 12; k++) {
        const g = cragGeometry(k * 0.61, 3.6, 3.6, 1.9)!;
        g.computeBoundingBox();
        const { min, max } = g.boundingBox!;
        expect(max.x - min.x).toBeGreaterThan(3); expect(max.z - min.z).toBeGreaterThan(3);
      }
    }
  });
  it('breaks out of a chalk step only where the step can be seen, clear of its loose ends, with the drop on its right', () => {
    const run = (oy: number): BankRun => ({ h: 1.2, pts: Array.from({ length: 41 }, (_, i) => ({ x: i, y: 0, ox: 0, oy, drop: 1.2 })) });
    // (seen from behind: only lone stones on its brim)
    const away = chalkSteps([run(-1)], () => 1, (m) => m);
    expect(away.walls).toEqual([]); expect(away.broken.length).toBeGreaterThan(5);
    expect(away.broken.every((s) => s.h > 0.9)).toBe(true);
    // (and a line drawn the other way round is turned)
    const back = run(1); back.pts.reverse();
    for (const { pts } of chalkSteps([back], () => 1, (m) => m).walls) expect(pts[pts.length - 1][0]).toBeGreaterThan(pts[0][0]);
    const { walls, broken } = chalkSteps([run(1)], () => 1, (m) => m);
    expect(walls.length).toBeGreaterThan(3); expect(broken.length).toBeGreaterThan(5);
    for (const { pts, h, low } of walls) {
      const a = pts[0], b = pts[pts.length - 1];
      expect(b[0] - a[0]).toBeGreaterThan(0);
      expect(b[0] - a[0]).toBeLessThan(CHALK.piece[1] + 1.1);
      expect(Math.min(a[0], 40 - b[0])).toBeGreaterThan(2);
      expect([h, low]).toEqual([1.2, 0].map((v) => expect.closeTo(v, 6)));
    }
    expect(chalkSteps([run(1)], () => 0, (m) => m).walls).toEqual([]);
  });
});

describe('the green country\'s river stones', () => {
  const stone = { x: 3, y: 4, h: 0, r: 0.6, seed: 0.4 };
  beforeEach(() => setCountry(true)); afterEach(() => setCountry(false));
  it('lays none in a room that is no open country, though the sheet is still there', () => { setCountry(false); expect(looseMat()).toBeNull(); expect(rockGeometry([stone], 'broken', (m) => m)).toBeNull(); });
  it('has loose stones and no rock of its own', () => {
    expect(rockMat()).toBeNull(); expect(looseMat()).not.toBeNull();
    expect(cragGeometry(1, 3, 2, 2)).toBeNull();
    setLand('pass'); expect(looseMat()).toBe(rockMat());
  });
  it('draws a small stone with far fewer triangles', () => {
    const n = (kind: 'broken' | 'pebble') => rockGeometry([stone], kind, (m) => m)!.index!.count / 3;
    expect(n('pebble')).toBeLessThan(n('broken') / 2);
  });
  it('is dark up to just over the water, and only in the water', () => {
    const tone = (wet?: number) => { const g = rockGeometry([{ ...stone, wet }], 'broken', (m) => m)!, at = g.getAttribute('position'), c = g.getAttribute('color'); return [...Array(at.count).keys()].map((i) => [at.getY(i), c.getZ(i)]); };
    for (const [y, c] of tone(0.1)) if (y < 0.1) expect(c).toBeLessThan(0.6);
    expect(Math.min(...tone().filter(([y]) => y < 0.1).map(([, c]) => c))).toBe(1);
  });
});

describe('the stones something was wedged with', () => {
  const foot = { x: 40, y: 60, h: 1.5, a: 2, b: 1.4, rot: 0.7 };
  it('stand round its foot, never inside it or far off, and the same ones each time', () => {
    const s = packing([foot]);
    expect(s.length).toBeGreaterThan(8);
    expect(s).toEqual(packing([foot]));
    const off = s.map((q) => { const x = q.x - foot.x, y = q.y - foot.y, c = Math.cos(foot.rot), n = Math.sin(foot.rot); return Math.hypot((x * c + y * n) / foot.a, (y * c - x * n) / foot.b); });
    expect(off.filter((d) => d < 1 || d > 1.7)).toEqual([]);
    expect(s.every((q) => q.h === foot.h && q.r >= PACKED.r[0] && q.r <= PACKED.r[1])).toBe(true);
  });
  it('leave a doorway free to walk through', () => {
    const c = Math.cos(foot.rot), n = Math.sin(foot.rot), across = packing([{ ...foot, open: true }]).map((q) => Math.abs((q.x - foot.x) * c + (q.y - foot.y) * n) - q.r);
    expect(across.length).toBeGreaterThan(0);
    expect(Math.min(...across)).toBeGreaterThan(foot.a * 0.6);
  });
  it('are for what people stood up', () => {
    expect(['dress.standing-stone', 'dress.stone-doorway', 'dress.barrel', 'dress.standing-torch'].map((p) => PACKED.what.test(p))).toEqual([true, true, false, false]);
  });
});
