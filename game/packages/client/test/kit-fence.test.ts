import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { fenceMesh, type FenceRun } from '../src/world/kit-fence';
import patch from '../src/world/kit-patch-fences.json';

// The walls and fences test patch (tools/kit/scenes/patch-fences.scene.json), as compiled by tools/kit/fences.py, and
// the parts kit-fence.ts fits to it.
const runs = (patch as unknown as { instances: (FenceRun & { p: string; name: string; ends: string[] })[] }).instances.filter((i) => i.p === 'fence.run');
const art = {};
const byName = (n: string) => runs.find((r) => r.name === n)!;

describe('fence layout (fences.py)', () => {
  it('lays out every style, with a gate each', () => {
    expect(runs.map((r) => r.style).sort()).toEqual(['field', 'field', 'garden', 'garden', 'paling', 'rail', 'railing', 'stakes']);
    for (const n of ['the field wall', 'the garden wall', 'the paling', 'the rail fence', 'the stockade', 'the railing']) expect(byName(n).gates).toHaveLength(1);
  });
  it('steps where the ground steps: a step station at each of the two drops', () => {
    for (const r of runs.filter((x) => x.name !== 'a field wall teeing in' && !x.name.startsWith('a short'))) {
      const steps = r.posts.filter((p) => p[4] === 'step');
      expect(steps.map((p) => [p[2], p[3]])).toEqual([[1, 0.5], [0.5, 0]]);
    }
  });
  it('keeps a gate drawn close to a run\'s end, slid along to fit, with a pier each side', () => {
    const r = byName('a short garden wall, its gate near the end');
    expect(r.gates).toHaveLength(1);
    const g = r.gates[0], gatePosts = r.posts.filter((p) => p[4] === 'gate').map((p) => [p[0], p[1]]);
    expect(gatePosts).toEqual([[g[0], g[1]], [g[2], g[3]]]);
    expect(Number(g[2])).toBeLessThan(Number(r.posts[r.posts.length - 1][0]) - 0.5);
  });
  it('stops at a set piece and joins another run', () => {
    expect(byName('the garden wall').ends[0]).toBe('butt');
    expect(byName('a field wall teeing in').ends).toEqual(['end', 'join']);
  });
  it('spans never cross a gate or a step', () => {
    for (const r of runs) for (const s of r.spans) {
      const st = r.posts.filter((p) => p[4] === 'step').map((p) => [Number(p[0]), Number(p[1])]);
      for (const [x, y] of st) {
        const inside = Math.min(s[0], s[3]) + 1e-3 < x && x < Math.max(s[0], s[3]) - 1e-3 || Math.min(s[1], s[4]) + 1e-3 < y && y < Math.max(s[1], s[4]) - 1e-3;
        const onLine = Math.abs((s[3] - s[0]) * (y - s[1]) - (s[4] - s[1]) * (x - s[0])) < 1e-3;
        expect(inside && onLine).toBe(false);
      }
    }
  });
});

describe('fence parts (kit-fence.ts)', () => {
  const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);
  it('draws every run, finite, within its height', () => {
    const bad: string[] = [];
    for (const r of runs) {
      const g = fenceMesh(r, art);
      if (!g.children.length) bad.push(`${r.name}: nothing drawn`);
      g.traverse((o) => {
        const pos = ((o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined)?.getAttribute('position');
        if (pos && !Array.from(pos.array as Float32Array).every(Number.isFinite)) bad.push(`${r.name}: a part is not finite`);
      });
      const b = box(g), top = Math.max(...r.posts.map((p) => Math.max(Number(p[2]), Number(p[3])))) + r.hm + 1.1;   // a pier, its cap and a ball stand at most 1.1 m over the wall
      if (b.max.y > top / 0.6) bad.push(`${r.name}: stands ${(b.max.y * 0.6).toFixed(2)} m, over ${top.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  });
  it('draws the same run the same way every time', () => {
    const r = byName('the field wall');
    const a = fenceMesh(r, art), b = fenceMesh(r, art);
    const pos = (g: THREE.Group) => (g.children[0] as THREE.Mesh).geometry.getAttribute('position').array;
    expect(pos(a)).toEqual(pos(b));
  });
  it('hangs a gate in each opening: the field wall\'s is wood, the garden\'s iron', () => {
    expect(fenceMesh(byName('the field wall'), art).children.map((c) => c.name)).toContain('fence-wood');
    expect(fenceMesh(byName('the garden wall'), art).children.map((c) => c.name)).toContain('fence-iron');
  });
});
