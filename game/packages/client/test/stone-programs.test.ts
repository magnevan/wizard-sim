import { describe, expect, it } from 'vitest';
import { STONE_MATS, stoneDecl, stoneFrag, stoneKey } from '../src/world/kit-stones';

const code = (i: number) => stoneDecl(i) + stoneFrag(i);

describe('laid floors share shader programs', () => {
  it('gives two floors one key exactly when their code is the same', () => {
    const wrong: string[] = [];
    for (let a = 0; a < STONE_MATS.length; a++) for (let b = 0; b < a; b++) {
      if ((stoneKey(a) === stoneKey(b)) !== (code(a) === code(b))) wrong.push(`${STONE_MATS[a]} / ${STONE_MATS[b]}`);
      if ((stoneKey(a, true) === stoneKey(b, true)) !== (stoneDecl(a) === stoneDecl(b))) wrong.push(`${STONE_MATS[a]} / ${STONE_MATS[b]} (short)`);
    }
    expect(wrong).toEqual([]);
  });

  // each costs seconds of Direct3D compile: what differs between floors goes in a uniform (STONE_PAINT), not the code
  it('keeps the laid floors to four programs', () => {
    expect(new Set(STONE_MATS.map((_, i) => stoneKey(i))).size).toBeLessThanOrEqual(4);
  });
});
