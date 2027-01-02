/**
 * What of the kit each fight's own place stands things in itself from (places.ts): models by their name (content/generated/meshy/kit), and the
 * sheets their colours are on (kit.json's `atlas`). The build ships these beside what the scenes use (vite.config.ts), so this file reads nothing else.
 */
import type { OwnPlace } from '@wizard-sim/sim';

export interface PlaceArt { readonly models: readonly string[]; readonly textures: readonly string[] }
export const PLACE_ART: Readonly<Partial<Record<OwnPlace, PlaceArt>>> = {
  barn: { models: ['barrel', 'yoke-buckets', 'stolen-sacks', 'baskets'], textures: ['finds'] },
  post: { models: ['barrel', 'crates', 'cracked-pot', 'small-sled', 'firewood', 'feast-table', 'cot', 'straw-bales', 'bedroll', 'snow-shovel', 'toppled-chair', 'stolen-sacks', 'cooking-pot'], textures: ['finds', 'taken', 'rocks', 'country-paving'] },
};

/** Its files, by path under content/generated/; `has`: is that file there? */
export const placeArtPaths = (has: (path: string) => boolean): string[] => Object.values(PLACE_ART).flatMap((a) => [
  ...a.models.map((n) => `meshy/kit/${n}.glb`), ...a.textures.flatMap((n) => [`textures/${n}.png`, `textures/${n}.ktx2`]),
]).filter(has);
