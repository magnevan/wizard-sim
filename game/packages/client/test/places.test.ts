import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CHALLENGES } from '@wizard-sim/sim';
import { PLACES_OF } from '../src/view3d/places';
import { PLACE_ART, placeArtPaths } from '../src/view3d/places/art';
import { MOODS } from '../src/world/mood';

const here = (path: string): boolean => existsSync(new URL(`../../../content/generated/${path}`, import.meta.url));

test('every place of a fight has a light, and every file of its art is there', () => {
  const wrong: string[] = [];
  for (const [look, p] of Object.entries(PLACES_OF)) if (!MOODS[p.mood]?.lamps) wrong.push(`${look}: no mood with lamps called ${p.mood}`);
  const found = new Set(placeArtPaths(here));
  for (const a of Object.values(PLACE_ART)) {
    for (const n of a.models) if (!found.has(`meshy/kit/${n}.glb`)) wrong.push(`no model ${n}`);
    for (const n of a.textures) if (!found.has(`textures/${n}.png`) && !found.has(`textures/${n}.ktx2`)) wrong.push(`no sheet ${n}`);
  }
  for (const f of CHALLENGES) if (f.look && !PLACES_OF[f.look]) wrong.push(`${f.id} asks for ${f.look}, which nobody draws`);
  expect(wrong).toEqual([]);
});
