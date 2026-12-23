import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { packStones, unpackStones } from '../src/world/stones-pack';

const dir = join(__dirname, '../../../content/generated/layouts');

describe('stone layouts by columns', () => {
  for (const f of readdirSync(dir).filter((n) => n.endsWith('-stones.json'))) {
    it(`${f} comes back exactly`, () => {
      const layout = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      const { packed, ...head } = JSON.parse(JSON.stringify(packStones(layout)));
      const back = { ...head, stones: unpackStones(packed) };
      // (compared as text: a deep compare of 90,000 stones takes many seconds)
      const text = (l: typeof layout) => l.stones.map((s: Record<string, unknown>) => JSON.stringify(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1)))).join('\n');
      expect(text(back) === text(layout)).toBe(true);
      expect({ ...head }).toEqual((({ stones: _, ...rest }) => rest)(layout));
    });
  }
});
