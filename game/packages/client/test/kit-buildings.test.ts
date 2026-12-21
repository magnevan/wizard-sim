import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Inst, KitData } from '../src/world/kit-render';
import { volumeGroup } from '../src/world/building/mesh';
import type { Building } from '../src/world/building/model';
import * as place from '../src/world/building/place';
import { landingsOf, useBuildings } from '../src/view3d/kit-buildings';
import yard from '../src/world/kit-buildings.json';

// The game's building maker (view3d/kit-buildings.ts) without a browser: kit-render only hands over the maker, and the
// buildings are built in plain materials without the ground's shade (a canvas picture).
const made = vi.hoisted(() => ({ maker: null as ((it: Inst) => THREE.Group | null) | null, build: 0 }));
vi.mock('../src/world/kit-render', () => ({ setPieceMaker: (_cls: string, make: (it: Inst) => THREE.Group | null) => { made.maker = make; }, buildNumber: () => made.build }));
vi.mock('../src/world/building/place', async (original) => {
  const real = await original<typeof import('../src/world/building/place')>();
  const names = ['wall', 'roof', 'trim', 'gold', 'glass', 'frame', 'door', 'plaque', 'keystone', 'doorArt', 'capital', 'frieze', 'emblem'];
  return {
    ...real,
    buildingMats: () => Object.fromEntries(names.map((n) => [n, new THREE.MeshBasicMaterial({ name: n })])),
    buildingGroup: (doc: Building, mats: place.BuildingMats) => {
      const g = new THREE.Group(), inner = new THREE.Group();
      for (const v of doc.volumes) if (v.poly.length >= 3) inner.add(volumeGroup(v, doc, mats));
      g.add(inner);
      return g;
    },
    mergeBuilding: vi.fn(real.mergeBuilding),
  };
});

const data = yard as unknown as KitData & { buildings: { src: string; volumes: { id: string; role: string }[] }[] };
const meshes = (o: THREE.Object3D) => { const r: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) r.push(c as THREE.Mesh); }); return r; };

describe('buildings in the game: the maker', () => {
  it("reads a building's landings from the compiled scene, and none for a thing that isn't a building", () => {
    const b = data.buildings[0];
    expect([...landingsOf(data, b.src)]).toEqual(b.volumes.filter((v) => v.role === 'landing').map((v) => v.id));
    expect(landingsOf(data, b.src).size).toBeGreaterThan(0);
    expect(landingsOf(data, 'no-such-object').size).toBe(0);
    expect(landingsOf({ ...data, buildings: undefined } as unknown as KitData, b.src).size).toBe(0);
  });

  it('merges a building stood twice once: each placement is its own group sharing the geometry, its landing apart', async () => {
    const one = data.instances.find((i) => i.p.startsWith('building.'))!, b = data.buildings[0];
    // the yard with its building stood a second time, further east
    const two: Inst = { ...one, x: one.x + 40, src: 'b2' };
    const twice = { ...data, instances: [...data.instances, two], buildings: [b, { ...b, src: 'b2' }] } as unknown as KitData;
    await useBuildings(twice);
    const merge = vi.mocked(place.mergeBuilding);
    merge.mockClear();
    const g1 = made.maker!(one)!, g2 = made.maker!(two)!;
    expect(merge).toHaveBeenCalledTimes(1);
    expect(g1).not.toBe(g2);
    expect(g1.userData.noBatch && g2.userData.noBatch).toBe(true);
    const m1 = meshes(g1), m2 = meshes(g2), lands = [...landingsOf(twice, 'b2')];
    expect(m1.length).toBeGreaterThan(5);
    expect(m2.length).toBe(m1.length);
    expect(m2.every((m, i) => m.geometry === m1[i].geometry && m.material === m1[i].material && m.castShadow && m.receiveShadow)).toBe(true);
    for (const g of [g1, g2]) {
      const apart: string[] = [];
      g.traverse((c) => { if (c.userData.vol !== undefined) apart.push(c.userData.vol as string); });
      expect(apart).toEqual(lands);
    }
    // a copy stands where it is put, apart from the first
    g2.position.x = 40;
    expect(new THREE.Box3().setFromObject(g2).min.x - new THREE.Box3().setFromObject(g1).min.x).toBeCloseTo(40, 6);
    // within one build a piece is merged once, even across the build's slices; a later build merges again
    await Promise.resolve();
    made.maker!(one);
    expect(merge).toHaveBeenCalledTimes(1);
    made.build++;
    made.maker!(one);
    expect(merge).toHaveBeenCalledTimes(2);
  });
});
