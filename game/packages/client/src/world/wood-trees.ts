/**
 * The woods' pine, oak and blossom tree, grown in code (foliage.ts) where their first models stood. They are not "grow" recipes in kit.json, because
 * the scene compiler reads those (what blocks, what is worn): this changes only how they look, on kept roads and lands too. Their
 * models stay in the repo for the paving's outlines (tools/kit/model_base.py) and are not sent to players (view3d/kit-art-for.ts).
 * Only types are imported here: the build runs it too (vite.config.ts).
 * why: code/2026-12-27-painted-crowns
 */
import type { Recipe } from './foliage';

const TREES: Record<string, Recipe> = {
  'setpiece.tree-pine': { kind: 'pine', h: 10.4, r: 1.5, pal: ['pine', 'pine', 'deep'] },
  'setpiece.tree-oak': { kind: 'oak', h: 5.4, r: 2.1, pal: ['canopy', 'lime'] },
  'setpiece.tree-blossom': { kind: 'oak', h: 4.3, r: 1.8, pal: ['mauve'] },
};
/** What an instance's tint (kit.json `vary`) means for a crown, which has palettes in place of a tint. A pine keeps its own. */
const TINTED: Record<string, Partial<Record<string, Recipe>>> = {
  'setpiece.tree-oak': {
    '#ffd890': { kind: 'oak', h: 5.4, r: 2.1, pal: ['turning'] },
    '#f0c070': { kind: 'oak', h: 5.4, r: 2.1, pal: ['turning', 'canopy'] },
    '#e8f0c8': { kind: 'oak', h: 5.4, r: 2.1, pal: ['lime'] },
  },
  'setpiece.tree-blossom': { '#ffd0e8': { kind: 'oak', h: 4.3, r: 1.8, pal: ['pink', 'mauve'] } },
};

/** The recipe of a tree of the woods by its piece name and tint, or undefined for any other piece. */
export const woodTree = (p: string, tint?: string): Recipe | undefined => (tint && TINTED[p]?.[tint]) || TREES[p];
