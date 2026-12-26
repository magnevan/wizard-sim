/**
 * Buildings made in the map editor's building mode, drawn in the game: a scene's `building.<name>` instances
 * (tools/kit/compile.py buildings()) are built from their files in tools/kit/buildings, the way the map editor draws
 * them (world/building/place.ts). The building code, its files and its surfaces load only for a scene that has one.
 * why: code/2026-12-10-buildings-in-the-game
 */
import * as THREE from 'three';
import type { KitData } from '../world/kit-render';

const FILES = import.meta.glob('../../../../../tools/kit/buildings/*.building.json', { import: 'default' });
const fileOf = (name: string) => `../../../../../tools/kit/buildings/${name}.building.json`;

/** The names of the buildings a compiled scene stands. */
export const buildingsIn = (data: KitData): string[] => [...new Set(data.instances.filter((i) => i.p.startsWith('building.')).map((i) => i.p.slice('building.'.length)))];

/**
 * The ids of the landing volumes of the building a scene object (`src`) stands: compile.py's `buildings` marks them
 * (low flat volumes on the ground, with their steps). The one reading of that mark: the merge keeps these volumes
 * apart (useBuildings) and the scene walks on exactly them (KitScene), so the two can't come to differ.
 */
export function landingsOf(data: KitData, src: unknown): Set<string> {
  const bs = (data as unknown as { buildings?: { src: string; volumes: { id: string; role: string }[] }[] }).buildings ?? [];
  return new Set(bs.find((b) => b.src === src)?.volumes.filter((v) => v.role === 'landing').map((v) => v.id) ?? []);
}

/** Wait for the building surfaces' pictures (they load as the buildings are built); at once for a scene without one. */
export async function buildingsDrawn(data: KitData): Promise<void> {
  if (buildingsIn(data).length) await (await import('../world/building/surface')).surfacesReady();
}

/**
 * Get a scene's buildings ready to draw: their files, the shared mouldings and the building surfaces, and a maker for
 * the `building` class in kit-render. Each building is one group, marked noBatch: its surfaces' shaders read the mesh's
 * own space (the stone's foot, its corners), which kit-batch's merge into world space would lose. Within its group it
 * is merged by material (place.ts mergeBuilding), its landings kept apart for kit-scene's walking. A building stood
 * more than once is merged once: each placement is a copy that shares the first's geometry and materials (a range
 * piece once for each length, storeys and roof it is stood with, and any building once for each look).
 */
export async function useBuildings(data: KitData): Promise<void> {
  const names = buildingsIn(data);
  if (!names.length) return;
  const [{ setPieceMaker, buildNumber }, place, trim, range, looks, lib] = await Promise.all([
    import('../world/kit-render'), import('../world/building/place'), import('../world/building/trim'), import('../world/building/range'), import('../world/building/looks'),
    import('../../../../../tools/kit/buildings/mouldings.json'),
  ]);
  trim.setLibrary((lib.default as unknown as { profiles: Parameters<typeof trim.setLibrary>[0] }).profiles);
  const docs: Record<string, Parameters<typeof place.buildingGroup>[0]> = {};
  await Promise.all(names.map(async (n) => { const f = FILES[fileOf(n)]; if (f) docs[n] = (await f()) as (typeof docs)[string]; }));
  const worn = data.instances.some((i) => i.look) || Object.values(docs).some((d) => d.look), mats = place.buildingMats(worn), merged = new Map<string, THREE.Group>();
  let mergedIn = -1;
  setPieceMaker('building', (it) => {
    // the merged buildings are kept for one build: a later one merges again. (By the build's number, not a microtask:
    // the build runs in slices. why: code/2026-12-21-sliced-scene-build)
    if (mergedIn !== buildNumber()) { merged.clear(); mergedIn = buildNumber(); }
    const name = it.p.slice('building.'.length), doc = docs[name] && looks.inLook(range.rangeOf(docs[name], it.range), it.look);
    let g = new THREE.Group();
    if (doc?.volumes.length) {
      const apart = landingsOf(data, it.src), drops = (it as { footings?: Record<string, number> }).footings, key = `${name}|${it.look ?? ''}|${range.rangeKey(it.range)}|${[...apart].sort().join()}|${JSON.stringify(drops ?? {})}`;
      let first = merged.get(key);
      if (!first) {
        merged.set(key, (first = place.mergeBuilding(place.buildingGroup(doc, mats, drops), apart)));
      }
      g = first.clone();
    }
    g.userData.noBatch = true;
    return g;
  });
}
