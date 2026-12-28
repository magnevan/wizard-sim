import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FALL, fallMesh, fallStones } from '../src/world/kit-fall';
import { U_PER_M } from '../src/world/kit-water';
import { cullOnceDrawn } from '../src/world/seen-once';

describe('a fall\'s bounds', () => {
  const drop = 18, im = fallMesh([[10, 20], [16, 20], [18, 24]], drop, 0, { value: 0 }).children.filter((m): m is THREE.InstancedMesh => (m as THREE.InstancedMesh).isInstancedMesh);
  const by = (name: string) => im.find((m) => m.geometry.attributes[name])!;
  /** How many of a mesh's copies leave its bounds, by the point and reach `at` gives a copy at the share k of its loop. */
  const strays = (m: THREE.InstancedMesh, at: (i: number, k: number, p: THREE.Vector3, r: number) => [THREE.Vector3, number]) => {
    const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), room = new THREE.Box3();
    let n = 0;
    for (let i = 0; i < m.count; i++) for (let k = 0; k <= 1; k += 0.05) {
      m.getMatrixAt(i, M); M.decompose(p, q, s);
      const [c, r] = at(i, k, p.clone(), s.x);
      if (!room.copy(m.boundingBox!).expandByScalar(1e-4 - r).containsPoint(c)) n++;
    }
    return n;
  };

  it('holds the foot\'s puffs and hopping drops', () => {
    const m = by('aPuff'), a = m.geometry.attributes.aPuff;
    // the most a puff's lumps, swell and bob come to; a drop only shrinks, and hops
    expect(strays(m, (i, k, p, r) => (a.getY(i) > 0 ? [p.setY(p.y + 4 * k * (1 - k) * a.getY(i)), r] : [p, r * 1.65]))).toBe(0);
  });

  it('holds the spray off the brink', () => {
    const m = by('aSpray'), a = m.geometry.attributes.aSpray, d = m.geometry.attributes.aDir, g = 9.81 * U_PER_M * FALL.gravity;
    expect(strays(m, (i, k, p, r) => {
      const t = k / a.getY(i);
      return [p.add(new THREE.Vector3(d.getX(i) * a.getZ(i) * t, a.getW(i) * t - 0.5 * g * t * t, d.getY(i) * a.getZ(i) * t)), r];
    })).toBe(0);
  });

  it('holds the mist as it rises, spreads and drifts', () => {
    const m = by('aMist'), a = m.geometry.attributes.aMist, M = new THREE.Matrix4(), o = new THREE.Vector3();
    const rise = (m.material as THREE.ShaderMaterial).uniforms.fRise.value as number;
    expect(strays(m, (i, k, p) => {
      m.getMatrixAt(i, M); o.setFromMatrixColumn(M, 0).normalize();
      return [p.addScaledVector(o, a.getZ(i) * k).setY(p.y + rise * k), a.getY(i) * (0.6 + 1.1 * k) * Math.SQRT1_2];
    })).toBe(0);
  });
});

describe('a river\'s fall', () => {
  // (the lower water on the right of the way it is listed: here to the south)
  const lip = [[16, 22], [18, 22], [20, 22], [22, 22], [24, 22], [26, 20], [28, 20], [30, 20]], curtain = (river: boolean) => (fallMesh(lip, 2.5, 0, { value: 0 }, river).children[0] as THREE.Mesh).geometry;
  const edge = (x: number) => (x >= 26 ? 20 : x <= 24 ? 22 : 20 + (26 - x));

  it('juts out unevenly past the edge it was dealt, and never stops short of it', () => {
    const p = curtain(true).attributes.position, brink = new Map<number, number>();
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 2.5) { const x = Math.round(p.getX(i)); brink.set(x, Math.max(brink.get(x) ?? -9, p.getZ(i) - edge(p.getX(i)))); }
    const out = [...brink].filter(([x]) => x > 18 && x < 28).map(([, d]) => d);
    expect(Math.min(...out)).toBeGreaterThan(0);
    expect(Math.max(...out) - Math.min(...out)).toBeGreaterThan(0.4);
  });

  it('has rocks in it, all of them by the water and none over the brink by more than itself', () => {
    const stones = fallStones(lip, 1.5, 0);
    expect(stones.length).toBeGreaterThan(8);
    expect(stones.filter((s) => s.y - edge(s.x) < -2 || s.y - edge(s.x) > 9 || s.x < 13 || s.x > 33 || s.h * U_PER_M > 2.5 + s.r)).toEqual([]);
    expect(fallStones(lip, 0.2, 0)).toEqual([]);
  });
});

describe('cullOnceDrawn', () => {
  it('draws a mesh wherever it is until the game\'s camera has drawn it once', () => {
    const m = new THREE.Mesh(), draw = (c: THREE.Camera) => m.onAfterRender(null as never, null as never, c, null as never, null as never, null as never);
    cullOnceDrawn(m);
    draw(new THREE.OrthographicCamera());
    expect(m.frustumCulled).toBe(false);
    draw(new THREE.PerspectiveCamera());
    expect(m.frustumCulled).toBe(true);
    expect(Object.hasOwn(m, 'onAfterRender')).toBe(false);
  });
});
