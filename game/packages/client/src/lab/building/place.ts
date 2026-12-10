/**
 * A whole building as one group, to stand in a kit scene (a scene's `building` objects; the map editor's main.ts):
 * its footprint's middle on the group's origin and its ground at y 0, plan +y (the side the editor's default view
 * looks at) toward local +z, which kit-render treats as a piece's front.
 */
import * as THREE from 'three';
import { contactShade } from './contact';
import { M, volumeGroup } from './mesh';
import type { Building } from './model';
import { emblems, gilt, paints, picture, plaque, glazing, surface, trimStone, wallStone } from './surface';

export type BuildingMats = Parameters<typeof volumeGroup>[2];
/** What a building is drawn in until it has materials of its own: the kit's stone, slate and timber (surface.ts), and plain colours for the rest. */
export const buildingMats = (): BuildingMats => { const m = {
  wall: wallStone(), trim: trimStone(), roof: surface('slate', { color: 0xdcdcf2, roughness: 0.7, mottle: 0.5 }), frame: gilt(), plaque: plaque(), keystone: plaque('keystone'), doorArt: picture('door-arched', { rough: 0.7, metal: 0, glow: 0.08, plain: 0x7a5234, tint: 0xd6c8b4 }), capital: picture('capital-band', { wrap: 'band', depth: 0.06 }), frieze: picture('frieze-scroll', { wrap: 'band', rough: 0.75, metal: 0, glow: 0.05, plain: 0xdcc9a4, tint: 0xf4ead8 }), art: emblems(), gold: gilt(), door: surface('deck', { color: 0x9a6a48, roughness: 0.8 }),
  glass: glazing(),
}; return { ...m, named: paints(m) }; };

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
  const shade = contactShade(doc);
  if (shade) inner.add(shade);
  inner.position.set((-(f.min[0] + f.max[0]) / 2) * M, 0, (-(f.min[1] + f.max[1]) / 2) * M);
  g.add(inner);
  return g;
}
