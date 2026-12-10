/**
 * Buildings made in the map editor's building mode, drawn in the game: a scene's `building.<name>` instances
 * (tools/kit/compile.py buildings()) are built from their files in tools/kit/buildings, the way the map editor draws
 * them (lab/building/place.ts). The building code, its files and its surfaces load only for a scene that has one.
 * why: code/2026-12-10-buildings-in-the-game
 */
import * as THREE from 'three';
import type { KitData } from '../lab/kit-render';

const FILES = import.meta.glob('../../../../../tools/kit/buildings/*.building.json', { import: 'default' });
const fileOf = (name: string) => `../../../../../tools/kit/buildings/${name}.building.json`;

/** The names of the buildings a compiled scene stands. */
export const buildingsIn = (data: KitData): string[] => [...new Set(data.instances.filter((i) => i.p.startsWith('building.')).map((i) => i.p.slice('building.'.length)))];

/** Wait for the building surfaces' pictures (they load as the buildings are built); at once for a scene without one. */
export async function buildingsDrawn(data: KitData): Promise<void> {
  if (buildingsIn(data).length) await (await import('../lab/building/surface')).surfacesReady();
}

/**
 * Get a scene's buildings ready to draw: their files, the shared mouldings and the building surfaces, and a maker for
 * the `building` class in kit-render. Each building is one group, marked noBatch: its surfaces' shaders read the mesh's
 * own space (the stone's foot, its corners), which kit-batch's merge into world space would lose. Inside that group
 * its parts are merged by material (lab/building/compact.ts).
 */
export async function useBuildings(data: KitData): Promise<void> {
  const names = buildingsIn(data);
  if (!names.length) return;
  const [{ setPieceMaker }, place, trim, { compactBuilding }, lib] = await Promise.all([
    import('../lab/kit-render'), import('../lab/building/place'), import('../lab/building/trim'), import('../lab/building/compact'),
    import('../../../../../tools/kit/buildings/mouldings.json'),
  ]);
  trim.setLibrary((lib.default as unknown as { profiles: Parameters<typeof trim.setLibrary>[0] }).profiles);
  const docs: Record<string, Parameters<typeof place.buildingGroup>[0]> = {};
  await Promise.all(names.map(async (n) => { const f = FILES[fileOf(n)]; if (f) docs[n] = (await f()) as (typeof docs)[string]; }));
  const mats = place.buildingMats();
  // the landings a placement is walked on (compile.py's roles) stay volumes of their own: kit-scene.ts finds them by id
  const compiled = (data as unknown as { buildings?: { src: string; volumes: { id: string; role: string }[] }[] }).buildings ?? [];
  setPieceMaker('building', (it) => {
    const doc = docs[it.p.slice('building.'.length)];
    const g = doc?.volumes.length ? place.buildingGroup(doc, mats) : new THREE.Group();
    compactBuilding(g, new Set(compiled.filter((b) => b.src === it.src).flatMap((b) => b.volumes.filter((v) => v.role === 'landing').map((v) => v.id))));
    g.userData.noBatch = true;
    return g;
  });
}
