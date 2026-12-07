/**
 * A whole building as one group, to stand in a kit scene (a scene's `building` objects; the map editor's main.ts):
 * its footprint's middle on the group's origin and its ground at y 0, plan +y (the side the editor's default view
 * looks at) toward local +z, which kit-render treats as a piece's front.
 */
import * as THREE from 'three';
import { M, volumeGroup } from './mesh';
import type { Building } from './model';
import { surface } from './surface';

export type BuildingMats = Parameters<typeof volumeGroup>[2];
const std = (c: number, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
/** What a building is drawn in until it has materials of its own: the kit's stone, slate and timber (surface.ts), and plain colours for the rest. */
export const buildingMats = (): BuildingMats => ({
  wall: surface('limestone', { color: 0xfff0d6 }), trim: surface('smooth-stone', { color: 0xd2eef0 }), roof: surface('slate', { color: 0xc6c0ee, roughness: 0.7 }), frame: std(0xc9a24a, 0.5), door: surface('deck', { color: 0x9a6a48, roughness: 0.8 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xffd9a0, roughness: 0.15, transparent: true, opacity: 0.22, depthWrite: false, emissive: 0xffb04a, emissiveIntensity: 0.25 }),
  room: new THREE.MeshStandardMaterial({ color: 0x6a4a22, roughness: 0.9, emissive: 0xffb860, emissiveIntensity: 0.95 }),
  shelf: new THREE.MeshStandardMaterial({ color: 0x4a2f18, roughness: 0.9, emissive: 0x8a4a14, emissiveIntensity: 0.35 }),
});

/** The building's footprint in metres: the box round every volume's outline. */
export function footprint(doc: Building): { min: [number, number]; max: [number, number] } {
  const ps = doc.volumes.flatMap((v) => v.poly);
  if (!ps.length) return { min: [0, 0], max: [0, 0] };
  const xs = ps.map((p) => p[0] * doc.cell), ys = ps.map((p) => p[1] * doc.cell);
  return { min: [Math.min(...xs), Math.min(...ys)], max: [Math.max(...xs), Math.max(...ys)] };
}

export function buildingGroup(doc: Building, mats: BuildingMats): THREE.Group {
  const g = new THREE.Group(), inner = new THREE.Group(), f = footprint(doc);
  for (const v of doc.volumes) if (v.poly.length >= 3) inner.add(volumeGroup(v, doc, mats));
  inner.position.set((-(f.min[0] + f.max[0]) / 2) * M, 0, (-(f.min[1] + f.max[1]) / 2) * M);
  g.add(inner);
  return g;
}
