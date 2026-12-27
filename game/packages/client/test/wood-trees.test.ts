import { describe, expect, it } from 'vitest';
import kit from '../../../../tools/kit/kit.json';
import { kitArtFor } from '../src/view3d/kit-art-for';
import { woodTree } from '../src/world/wood-trees';

const PIECES = ['setpiece.tree-pine', 'setpiece.tree-oak', 'setpiece.tree-blossom'];

describe('the trees of the woods', () => {
  it('are grown, and their old models are not sent to players', () => {
    const data = { floors: [], instances: PIECES.map((p) => ({ p, x: 0, y: 0, rot: 0 })) };
    for (const p of PIECES) expect(woodTree(p)).toBeDefined();
    expect(kitArtFor(data as never, kit.pieces as never, () => true).models.filter((m) => m.startsWith('tree-'))).toEqual([]);
  });
  it('leave every other piece alone', () => {
    expect(woodTree('setpiece.tree-old')).toBeUndefined();
    expect(woodTree('setpiece.bush-gold', '#ffd890')).toBeUndefined();
  });
  it('take their colours from the tints kit.json gives them', () => {
    const tints = (p: string) => (kit.pieces as unknown as Record<string, { vary: { tints: string[] } }>)[p].vary.tints;
    expect(tints('setpiece.tree-oak').filter((t) => woodTree('setpiece.tree-oak', t) !== woodTree('setpiece.tree-oak'))).toHaveLength(3);
    expect(tints('setpiece.tree-blossom').filter((t) => woodTree('setpiece.tree-blossom', t) !== woodTree('setpiece.tree-blossom'))).toHaveLength(1);
  });
});
